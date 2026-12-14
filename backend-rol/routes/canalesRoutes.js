const express = require('express');
const router = express.Router();
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');
const { enviarPushAUsuarios } = require('../utils/push');
const { emitirAClub } = require('../utils/socketNotifier');

/**
 * 📡 Asegura las tablas de Canales de Comunicación y Confirmaciones de Lectura.
 */
async function asegurarTablasCanales() {
  try {
    await db.promise().query(`
      CREATE TABLE IF NOT EXISTS canales_mensajes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        canal VARCHAR(50) NOT NULL DEFAULT 'beta_testers',
        titulo VARCHAR(200) NOT NULL,
        mensaje TEXT NOT NULL,
        autor_id INT NULL,
        club_id INT NOT NULL DEFAULT 1,
        creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_canal_fecha (canal, creado_en)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.promise().query(`
      CREATE TABLE IF NOT EXISTS canales_confirmaciones (
        id INT AUTO_INCREMENT PRIMARY KEY,
        mensaje_id INT NOT NULL,
        usuario_id INT NOT NULL,
        confirmado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_canal_msg_user (mensaje_id, usuario_id),
        INDEX idx_msg (mensaje_id),
        CONSTRAINT fk_canal_conf_msg FOREIGN KEY (mensaje_id) REFERENCES canales_mensajes(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } catch (err) {
    console.warn('⚠️ Nota sobre tablas de canales:', err.message);
  }
}

async function tieneAccesoCanalBeta(usuarioReq) {
  if (usuarioReq.rol === 'admin' || usuarioReq.rol === 'superadmin') return true;
  const [rows] = await db.promise().query(
    'SELECT IFNULL(es_beta_tester, 0) AS es_beta_tester FROM usuarios WHERE id = ? LIMIT 1',
    [usuarioReq.id]
  );
  return Boolean(rows?.[0]?.es_beta_tester);
}

// 1. CONTADOR RÁPIDO DE MENSAJES SIN CONFIRMAR (para badge en Navbar)
router.get('/beta-testers/pendientes', verificarToken, async (req, res) => {
  try {
    const permitido = await tieneAccesoCanalBeta(req.usuario);
    if (!permitido) return res.json({ acceso: false, pendientes: 0 });

    const [rows] = await db.promise().query(
      `SELECT COUNT(*) AS pendientes
       FROM canales_mensajes m
       LEFT JOIN canales_confirmaciones c
         ON c.mensaje_id = m.id AND c.usuario_id = ?
       WHERE m.canal = 'beta_testers' AND c.id IS NULL`,
      [req.usuario.id]
    );
    res.json({ acceso: true, pendientes: Number(rows?.[0]?.pendientes || 0) });
  } catch (err) {
    console.error('Error consultando pendientes del canal beta:', err);
    res.status(500).json({ error: 'Error al consultar el canal.' });
  }
});

// 2. OBTENER MENSAJES Y CONFIRMACIONES DEL CANAL BETA TESTERS
router.get('/beta-testers', verificarToken, async (req, res) => {
  try {
    const permitido = await tieneAccesoCanalBeta(req.usuario);
    if (!permitido) {
      return res.status(403).json({ error: 'Este canal es exclusivo para Pioneros de la Beta de la App y Administradores.' });
    }

    const [mensajes] = await db.promise().query(
      `SELECT m.id, m.canal, m.titulo, m.mensaje, m.creado_en,
              u.nombre AS autor_nombre, u.avatar AS autor_avatar
       FROM canales_mensajes m
       LEFT JOIN usuarios u ON m.autor_id = u.id
       WHERE m.canal = 'beta_testers'
       ORDER BY m.creado_en DESC, m.id DESC`
    );

    const [confirmaciones] = await db.promise().query(
      `SELECT c.mensaje_id, c.usuario_id, c.confirmado_en,
              u.nombre, u.avatar, IFNULL(u.es_beta_tester, 0) AS es_beta_tester
       FROM canales_confirmaciones c
       JOIN usuarios u ON c.usuario_id = u.id
       JOIN canales_mensajes m ON c.mensaje_id = m.id
       WHERE m.canal = 'beta_testers'
       ORDER BY c.confirmado_en ASC`
    );

    const [testersRows] = await db.promise().query(
      `SELECT id, nombre, avatar FROM usuarios WHERE IFNULL(es_beta_tester, 0) = 1 ORDER BY nombre ASC`
    );

    const confPorMensaje = {};
    for (const c of confirmaciones) {
      if (!confPorMensaje[c.mensaje_id]) confPorMensaje[c.mensaje_id] = [];
      confPorMensaje[c.mensaje_id].push(c);
    }

    const mensajesEnriquecidos = mensajes.map((m) => {
      const lista = confPorMensaje[m.id] || [];
      return {
        ...m,
        ya_confirme: lista.some((c) => Number(c.usuario_id) === Number(req.usuario.id)),
        total_confirmados: lista.length,
        confirmados: lista,
      };
    });

    res.json({
      mensajes: mensajesEnriquecidos,
      total_testers: testersRows.length,
      testers: testersRows,
    });
  } catch (err) {
    console.error('Error cargando canal beta testers:', err);
    res.status(500).json({ error: 'No se pudo cargar el Canal de Beta Testers.' });
  }
});

// 3. PUBLICAR MENSAJE EN EL CANAL BETA TESTERS (Solo Admin / Superadmin) + PUSH A TESTERS
router.post('/beta-testers/mensajes', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo administradores pueden publicar en el Canal Beta.' });
  }

  const titulo = String(req.body?.titulo || '').trim();
  const mensaje = String(req.body?.mensaje || '').trim();
  const enviarPush = req.body?.enviar_push !== false;

  if (!titulo || !mensaje) {
    return res.status(400).json({ error: 'Debés escribir un título y un mensaje.' });
  }

  try {
    const [insertRes] = await db.promise().query(
      `INSERT INTO canales_mensajes (canal, titulo, mensaje, autor_id, club_id)
       VALUES ('beta_testers', ?, ?, ?, ?)`,
      [titulo.slice(0, 200), mensaje, req.usuario.id, req.usuario.club_id || 1]
    );

    // Emitir actualización por Socket.io
    const io = req.app.get('io');
    if (io) {
      io.emit('actualizacion-canales', { canal: 'beta_testers' });
      emitirAClub(io, 'actualizacion-canales', { canal: 'beta_testers' });
    }

    let pushEnviados = 0;
    if (enviarPush) {
      const [testers] = await db.promise().query(
        'SELECT id FROM usuarios WHERE IFNULL(es_beta_tester, 0) = 1'
      );
      const ids = testers.map((t) => t.id);
      if (ids.length > 0) {
        const resPush = await enviarPushAUsuarios(ids, {
          titulo: `📡 Canal Beta: ${titulo}`,
          cuerpo: `${mensaje.slice(0, 180)} — Entrá al Canal Beta para confirmar lectura.`,
          url: '/',
        });
        pushEnviados = resPush?.enviados || 0;
      }
    }

    res.status(201).json({
      id: insertRes.insertId,
      mensaje: 'Mensaje publicado en el Canal Beta.',
      push_enviados: pushEnviados,
    });
  } catch (err) {
    console.error('Error publicando en canal beta:', err);
    res.status(500).json({ error: 'No se pudo publicar el mensaje.' });
  }
});

// 4. CONFIRMAR LECTURA DE UN MENSAJE DEL CANAL
router.post('/mensajes/:id/confirmar', verificarToken, async (req, res) => {
  const mensajeId = parseInt(req.params.id, 10);
  if (!mensajeId || isNaN(mensajeId)) {
    return res.status(400).json({ error: 'ID de mensaje inválido.' });
  }

  try {
    const permitido = await tieneAccesoCanalBeta(req.usuario);
    if (!permitido) {
      return res.status(403).json({ error: 'No tenés acceso a este canal.' });
    }

    await db.promise().query(
      'INSERT IGNORE INTO canales_confirmaciones (mensaje_id, usuario_id) VALUES (?, ?)',
      [mensajeId, req.usuario.id]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('actualizacion-canales', { canal: 'beta_testers', mensajeId });
    }

    res.json({ ok: true, confirmado: true });
  } catch (err) {
    console.error('Error confirmando mensaje del canal:', err);
    res.status(500).json({ error: 'No se pudo registrar tu confirmación.' });
  }
});

// 5. ELIMINAR MENSAJE DEL CANAL (Solo Admin / Superadmin)
router.delete('/mensajes/:id', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo administradores pueden eliminar mensajes del canal.' });
  }

  try {
    await db.promise().query('DELETE FROM canales_mensajes WHERE id = ?', [req.params.id]);
    const io = req.app.get('io');
    if (io) io.emit('actualizacion-canales', { canal: 'beta_testers' });
    res.json({ ok: true });
  } catch (err) {
    console.error('Error eliminando mensaje de canal:', err);
    res.status(500).json({ error: 'No se pudo eliminar el mensaje.' });
  }
});

module.exports = { router, asegurarTablasCanales };
