const express = require('express');
const router = express.Router();
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');
const {
  estaConfigurado,
  getPublicKey,
  enviarPushAUsuarios,
  enviarPushAdmins
} = require('../utils/push');

// 🛡️ Por ahora, todo el módulo de App/Push está restringido a Administradores y Superadmin
const soloAdmins = (req, res, next) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'El canal de notificaciones Push está reservado por ahora al Alto Mando.' });
  }
  next();
};

// GET /api/push/estado - Clave pública VAPID, dispositivos suscriptos e historial del canal
router.get('/estado', verificarToken, soloAdmins, async (req, res) => {
  try {
    const [[totalRow]] = await db.promise().query(
      `SELECT COUNT(*) AS total
       FROM push_suscripciones ps
       JOIN usuarios u ON u.id = ps.usuario_id
       WHERE u.rol IN ('admin', 'superadmin')`
    );

    const [misDispositivos] = await db.promise().query(
      'SELECT id, endpoint, dispositivo, created_at FROM push_suscripciones WHERE usuario_id = ? ORDER BY created_at DESC',
      [req.usuario.id]
    );

    const [historial] = await db.promise().query(
      "SELECT id, enviado_por_nombre, titulo, cuerpo, destinatarios, enviados_ok, created_at FROM push_historial WHERE canal = 'admins' ORDER BY created_at DESC LIMIT 20"
    );

    res.json({
      configurado: estaConfigurado(),
      publicKey: getPublicKey(),
      totalSuscripciones: totalRow?.total || 0,
      misDispositivos: misDispositivos || [],
      historial: historial || []
    });
  } catch (err) {
    console.error('Error al obtener estado push:', err);
    res.status(500).json({ error: 'Error al consultar el estado del canal de notificaciones.' });
  }
});

// POST /api/push/suscribir - Registrar suscripción del dispositivo actual
router.post('/suscribir', verificarToken, soloAdmins, async (req, res) => {
  if (!estaConfigurado()) {
    return res.status(503).json({ error: 'El servidor aún no tiene configuradas las claves VAPID.' });
  }

  const { subscription, dispositivo } = req.body || {};
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;

  if (!endpoint || !p256dh || !auth || typeof endpoint !== 'string' || !endpoint.startsWith('https://')) {
    return res.status(400).json({ error: 'Suscripción Push inválida.' });
  }

  const nombreDispositivo = typeof dispositivo === 'string' ? dispositivo.trim().slice(0, 120) : 'Dispositivo Admin';

  try {
    await db.promise().query(
      `INSERT INTO push_suscripciones (usuario_id, endpoint, p256dh, auth, dispositivo)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         usuario_id = VALUES(usuario_id),
         p256dh = VALUES(p256dh),
         auth = VALUES(auth),
         dispositivo = VALUES(dispositivo)`,
      [req.usuario.id, endpoint.slice(0, 500), p256dh.slice(0, 255), auth.slice(0, 255), nombreDispositivo]
    );

    res.status(201).json({ mensaje: 'Dispositivo suscripto al canal de notificaciones.' });
  } catch (err) {
    console.error('Error guardando suscripción push:', err);
    res.status(500).json({ error: 'No se pudo guardar la suscripción.' });
  }
});

// POST /api/push/desuscribir - Quitar suscripción del dispositivo actual
router.post('/desuscribir', verificarToken, soloAdmins, async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint || typeof endpoint !== 'string') {
    return res.status(400).json({ error: 'Endpoint requerido.' });
  }

  try {
    await db.promise().query(
      'DELETE FROM push_suscripciones WHERE endpoint = ? AND usuario_id = ?',
      [endpoint, req.usuario.id]
    );
    res.json({ mensaje: 'Suscripción eliminada.' });
  } catch (err) {
    console.error('Error eliminando suscripción push:', err);
    res.status(500).json({ error: 'No se pudo eliminar la suscripción.' });
  }
});

// POST /api/push/probar - Enviar una notificación de prueba solo al usuario actual
router.post('/probar', verificarToken, soloAdmins, async (req, res) => {
  if (!estaConfigurado()) {
    return res.status(503).json({ error: 'El servidor aún no tiene configuradas las claves VAPID.' });
  }

  const resultado = await enviarPushAUsuarios([req.usuario.id], {
    titulo: '🔔 Prueba del Canal de Mando',
    cuerpo: `¡Funciona, ${req.usuario.nombre}! Recibirás alertas aquí incluso con la app cerrada.`,
    url: '/'
  });

  if (resultado.total === 0) {
    return res.status(400).json({ error: 'No tienes ningún dispositivo suscripto todavía. Activa las notificaciones primero.' });
  }

  res.json({ mensaje: `Notificación de prueba enviada (${resultado.enviados}/${resultado.total}).`, ...resultado });
});

// POST /api/push/canal-admins - Difusión manual al canal de Administradores
router.post('/canal-admins', verificarToken, soloAdmins, async (req, res) => {
  if (!estaConfigurado()) {
    return res.status(503).json({ error: 'El servidor aún no tiene configuradas las claves VAPID.' });
  }

  const { titulo, cuerpo, url } = req.body || {};
  if (typeof titulo !== 'string' || typeof cuerpo !== 'string' || !titulo.trim() || !cuerpo.trim()) {
    return res.status(400).json({ error: 'Debes completar título y mensaje.' });
  }

  const tituloLimpio = titulo.trim().slice(0, 140);
  const cuerpoLimpio = cuerpo.trim().slice(0, 400);
  const urlSegura = (typeof url === 'string' && url.startsWith('/')) ? url.slice(0, 120) : '/';

  const resultado = await enviarPushAdmins({
    titulo: tituloLimpio,
    cuerpo: cuerpoLimpio,
    url: urlSegura,
    enviadoPor: { id: req.usuario.id, nombre: req.usuario.nombre },
    registrarHistorial: true
  });

  res.json({
    mensaje: resultado.total > 0
      ? `Aviso enviado a ${resultado.enviados} de ${resultado.total} dispositivo(s) del Alto Mando.`
      : 'Aviso registrado en el historial, pero aún no hay dispositivos suscriptos.',
    ...resultado
  });
});

module.exports = router;
