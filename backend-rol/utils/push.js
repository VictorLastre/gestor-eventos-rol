const webpush = require('web-push');
const db = require('../config/db');

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:asociacionderollapampa@gmail.com';

let vapidConfigurado = false;

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    vapidConfigurado = true;
  } catch (err) {
    console.error('❌ Error al configurar claves VAPID de Web Push:', err.message);
  }
} else {
  console.warn('⚠️ VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY no configuradas: las notificaciones Web Push permanecerán desactivadas hasta definirlas.');
}

const estaConfigurado = () => vapidConfigurado;
const getPublicKey = () => VAPID_PUBLIC_KEY;

// Crea las tablas necesarias de forma idempotente al arrancar el servidor
const asegurarTablasPush = () => {
  const sqlSuscripciones = `
    CREATE TABLE IF NOT EXISTS push_suscripciones (
      id INT AUTO_INCREMENT PRIMARY KEY,
      usuario_id INT NOT NULL,
      endpoint VARCHAR(500) NOT NULL UNIQUE,
      p256dh VARCHAR(255) NOT NULL,
      auth VARCHAR(255) NOT NULL,
      dispositivo VARCHAR(120) DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_push_usuario (usuario_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;

  const sqlHistorial = `
    CREATE TABLE IF NOT EXISTS push_historial (
      id INT AUTO_INCREMENT PRIMARY KEY,
      enviado_por_id INT DEFAULT NULL,
      enviado_por_nombre VARCHAR(120) DEFAULT 'Sistema',
      canal VARCHAR(50) DEFAULT 'admins',
      titulo VARCHAR(140) NOT NULL,
      cuerpo VARCHAR(400) NOT NULL,
      destinatarios INT DEFAULT 0,
      enviados_ok INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;

  db.query(sqlSuscripciones, (err) => {
    if (err) console.error('❌ Error creando tabla push_suscripciones:', err.message);
  });

  db.query(sqlHistorial, (err) => {
    if (err) console.error('❌ Error creando tabla push_historial:', err.message);
  });
};

// Envía una notificación push a todas las suscripciones activas de una lista de usuarios
const enviarPushAUsuarios = async (usuarioIds, { titulo, cuerpo, url = '/' }) => {
  if (!vapidConfigurado || !Array.isArray(usuarioIds) || usuarioIds.length === 0) {
    return { total: 0, enviados: 0, fallidos: 0 };
  }

  try {
    const placeholders = usuarioIds.map(() => '?').join(',');
    const [suscripciones] = await db.promise().query(
      `SELECT id, endpoint, p256dh, auth FROM push_suscripciones WHERE usuario_id IN (${placeholders})`,
      usuarioIds
    );

    if (!suscripciones || suscripciones.length === 0) {
      return { total: 0, enviados: 0, fallidos: 0 };
    }

    const payload = JSON.stringify({
      title: titulo,
      body: cuerpo,
      url,
      icon: '/icon-192.png',
      badge: '/icon-192.png'
    });

    let enviados = 0;
    let fallidos = 0;

    await Promise.all(
      suscripciones.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth }
            },
            payload,
            {
              TTL: 86400,       // 24 hs de retención si el celu está sin señal
              urgency: 'high'   // ⚡ Prioridad alta en FCM/Android (evita demoras por modo Doze/ahorro de batería)
            }
          );
          enviados++;
        } catch (err) {
          fallidos++;
          // Si la suscripción expiró o el usuario revocó permisos, la limpiamos automáticamente
          if (err.statusCode === 404 || err.statusCode === 410) {
            db.query('DELETE FROM push_suscripciones WHERE id = ?', [sub.id], () => {});
          } else {
            console.warn(`⚠️ Error enviando push a suscripción #${sub.id}:`, err.statusCode || err.message);
          }
        }
      })
    );

    return { total: suscripciones.length, enviados, fallidos };
  } catch (err) {
    console.error('❌ Error general en enviarPushAUsuarios:', err.message);
    return { total: 0, enviados: 0, fallidos: 0 };
  }
};

// Envía una notificación al canal exclusivo de Administradores y Superadmins
const enviarPushAdmins = async ({ titulo, cuerpo, url = '/', enviadoPor = null, registrarHistorial = true }) => {
  try {
    const [admins] = await db.promise().query(
      "SELECT id FROM usuarios WHERE rol IN ('admin', 'superadmin')"
    );
    const adminIds = (admins || []).map((a) => a.id);
    const resultado = await enviarPushAUsuarios(adminIds, { titulo, cuerpo, url });

    if (registrarHistorial) {
      await db.promise().query(
        'INSERT INTO push_historial (enviado_por_id, enviado_por_nombre, canal, titulo, cuerpo, destinatarios, enviados_ok) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          enviadoPor?.id || null,
          enviadoPor?.nombre || 'Sistema',
          'admins',
          String(titulo).slice(0, 140),
          String(cuerpo).slice(0, 400),
          resultado.total,
          resultado.enviados
        ]
      ).catch((e) => console.error('Error guardando push_historial:', e.message));
    }

    return resultado;
  } catch (err) {
    console.error('❌ Error en enviarPushAdmins:', err.message);
    return { total: 0, enviados: 0, fallidos: 0 };
  }
};

// Envía una notificación Push a todos los usuarios suscriptos de una sede (o solo a DMs si soloDMs = true)
const enviarPushClub = async (clubId, { titulo, cuerpo, url = '/', soloDMs = false }) => {
  if (!vapidConfigurado) return { total: 0, enviados: 0, fallidos: 0 };
  try {
    let sql = 'SELECT id FROM usuarios WHERE 1=1';
    const params = [];
    if (clubId && clubId !== 'todos') {
      sql += ' AND IFNULL(club_id, 1) = ?';
      params.push(parseInt(clubId, 10) || 1);
    }
    if (soloDMs) {
      sql += " AND rol IN ('dm', 'admin', 'superadmin')";
    }
    const [usuarios] = await db.promise().query(sql, params);
    const ids = (usuarios || []).map((u) => u.id);
    return await enviarPushAUsuarios(ids, { titulo, cuerpo, url });
  } catch (err) {
    console.error('❌ Error en enviarPushClub:', err.message);
    return { total: 0, enviados: 0, fallidos: 0 };
  }
};

module.exports = {
  estaConfigurado,
  getPublicKey,
  asegurarTablasPush,
  enviarPushAUsuarios,
  enviarPushAdmins,
  enviarPushClub
};
