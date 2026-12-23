const express = require('express');
const router = express.Router();
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');
const { enviarPushAUsuarios } = require('../utils/push');
const { emitirAClub } = require('../utils/socketNotifier');
const { generarFichaPersonajePDF, PERSONAJES_DEMO } = require('../utils/generarPdfPrueba');
const { PASOS_RUTINA_BETA, publicarPasoBeta } = require('../cron/rutinaBetaTesters');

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

    await db.promise().query(`
      CREATE TABLE IF NOT EXISTS beta_campana_testeo (
        id INT PRIMARY KEY DEFAULT 1,
        activa TINYINT(1) NOT NULL DEFAULT 0,
        iniciada_en DATETIME NULL,
        ultimo_paso_enviado INT NOT NULL DEFAULT 0,
        evento_prueba_id INT NULL,
        club_id INT NOT NULL DEFAULT 1,
        autor_id INT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await db.promise().query('INSERT IGNORE INTO beta_campana_testeo (id) VALUES (1)');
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

// =========================================================================
// 🧪 KIT AUTOMÁTICO DE TESTEO 14 DÍAS (Solo Admin / Superadmin)
// =========================================================================

function soloAdmins(req, res, next) {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo administradores pueden usar el Kit de Testeo Beta.' });
  }
  next();
}

// Estado del kit (jornada de prueba + rutina automática)
router.get('/beta-kit/estado', verificarToken, soloAdmins, async (req, res) => {
  try {
    await db.promise().query('INSERT IGNORE INTO beta_campana_testeo (id) VALUES (1)');
    const [[row]] = await db.promise().query('SELECT * FROM beta_campana_testeo WHERE id = 1');

    let eventoExiste = false;
    if (row?.evento_prueba_id) {
      const [ev] = await db.promise().query('SELECT id FROM eventos WHERE id = ? LIMIT 1', [row.evento_prueba_id]);
      eventoExiste = Boolean(ev && ev.length > 0);
    }

    const diasTranscurridos = row?.iniciada_en
      ? Math.max(0, Math.floor((Date.now() - new Date(row.iniciada_en).getTime()) / (24 * 60 * 60 * 1000)))
      : 0;

    res.json({
      activa: Boolean(row?.activa),
      iniciada_en: row?.iniciada_en || null,
      ultimo_paso_enviado: Number(row?.ultimo_paso_enviado || 0),
      total_pasos: PASOS_RUTINA_BETA.length,
      evento_prueba_id: eventoExiste ? row.evento_prueba_id : null,
      evento_existe: eventoExiste,
      dias_transcurridos: diasTranscurridos,
    });
  } catch (err) {
    console.error('Error consultando beta-kit:', err);
    res.status(500).json({ error: 'No se pudo consultar el estado del kit.' });
  }
});

// 1-clic: Crear Jornada de Prueba Beta + 2 Mesas + 4 Personajes Pregenerados en PDF + Mensaje inicial en Chat
router.post('/beta-kit/crear-jornada', verificarToken, soloAdmins, async (req, res) => {
  const clubId = Number(req.usuario.club_id || 1);
  try {
    await db.promise().query('INSERT IGNORE INTO beta_campana_testeo (id) VALUES (1)');
    const [[estado]] = await db.promise().query('SELECT evento_prueba_id FROM beta_campana_testeo WHERE id = 1');
    if (estado?.evento_prueba_id) {
      const [ev] = await db.promise().query('SELECT id FROM eventos WHERE id = ? LIMIT 1', [estado.evento_prueba_id]);
      if (ev && ev.length > 0) {
        return res.status(400).json({ error: 'Ya existe una Jornada de Prueba Beta activa. Podés limpiarla antes de crear otra.' });
      }
    }

    // Fecha = hoy + 14 días (en formato YYYY-MM-DD)
    const fechaObj = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const fechaStr = fechaObj.toISOString().split('T')[0];

    const [evRes] = await db.promise().query(
      `INSERT INTO eventos (nombre, fecha, hora_inicio, hora_fin, lugar, ciudad, descripcion, estado, cupo_rol, cupo_juegos_mesa, cupo_escape_room, club_id)
       VALUES (?, ?, '15:00:00', '20:00:00', 'Centro Cultural El Molino (Prueba Beta)', 'Santa Rosa', ?, 'Proximo', 6, 4, 2, ?)`,
      [
        '🧪 Jornada de Prueba Beta — App Rol La Pampa',
        fechaStr,
        'Jornada interactiva creada para probar con los Beta Testers las inscripciones, personajes pregenerados en PDF, chat de mesa y QR de asistencia. Se limpiará automáticamente al salir a Producción en Google Play.',
        clubId,
      ]
    );
    const eventoId = evRes.insertId;

    // Buscar un sistema existente (D&D 5e o el primero disponible)
    const [sistemas] = await db.promise().query('SELECT id, nombre FROM sistemas ORDER BY id ASC LIMIT 1');
    const sisId = sistemas?.[0]?.id || null;
    const sisNombre = sistemas?.[0]?.nombre || 'Dungeons & Dragons 5e';

    // Mesa 1: Fantasía Medieval con 4 PJs pregenerados en PDF
    const [m1Res] = await db.promise().query(
      `INSERT INTO partidas
        (evento_id, dungeon_master_id, titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, estado, etiqueta, apta_novatos, para_infancias, clasificacion_edad)
       VALUES (?, ?, ?, ?, ?, ?, ?, 10, 'Tarde', 'abierta', 'Fantasía Medieval', 1, 0, 'todas')`,
      [
        eventoId,
        req.usuario.id,
        '🧪 La Taberna de los Pioneros (Mesa de Prueba #1)',
        'Mesa de prueba abierta para los Beta Testers: anotate, descargá o leé cualquiera de las 4 fichas PDF de personajes pregenerados, elegí tu favorito y dejá un saludo en el Chat de la Mesa.',
        'Ninguno — ¡Elegí uno de los personajes PDF cargados abajo!',
        sisNombre,
        sisId,
      ]
    );
    const mesa1Id = m1Res.insertId;

    // Mesa 2: Sistema personalizado ("Otro") para probar la nueva opción
    const [m2Res] = await db.promise().query(
      `INSERT INTO partidas
        (evento_id, dungeon_master_id, titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, estado, etiqueta, apta_novatos, para_infancias, clasificacion_edad)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 10, 'Tarde', 'abierta', 'Misterio / Investigación', 1, 0, 'todas')`,
      [
        eventoId,
        req.usuario.id,
        '🧪 Ecos del Molino (Mesa de Prueba #2)',
        'Segunda mesa de prueba con sistema personalizado y fichas PDF listas para probar las funciones nuevas de la App.',
        'Traer buena onda para testear la app.',
        'Sistema Indie de Prueba',
      ]
    );
    const mesa2Id = m2Res.insertId;

    // Subir los 4 personajes PDF generados a Mesa 1 (y 2 a Mesa 2)
    for (const pj of PERSONAJES_DEMO) {
      const pdfBuf = generarFichaPersonajePDF(pj);
      await db.promise().query(
        `INSERT INTO personajes_pregenerados (partida_id, nombre, descripcion, nombre_archivo, pdf_data, tamano_bytes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [mesa1Id, pj.nombre, pj.descripcion, pj.nombre_archivo, pdfBuf, pdfBuf.length]
      );
    }
    for (const pj of PERSONAJES_DEMO.slice(0, 2)) {
      const pdfBuf = generarFichaPersonajePDF(pj);
      await db.promise().query(
        `INSERT INTO personajes_pregenerados (partida_id, nombre, descripcion, nombre_archivo, pdf_data, tamano_bytes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [mesa2Id, pj.nombre, pj.descripcion, pj.nombre_archivo, pdfBuf, pdfBuf.length]
      );
    }

    // Mensaje inicial de bienvenida en el Chat de Mesa 1
    await db.promise().query(
      'INSERT INTO partidas_mensajes (partida_id, usuario_id, mensaje) VALUES (?, ?, ?)',
      [
        mesa1Id,
        req.usuario.id,
        '¡Bienvenidos a la mesa de prueba Beta! 🎲 Probá abrir uno de los PDFs de arriba, elegir tu personaje y responder acá para testear el chat y las notificaciones Push.',
      ]
    );

    await db.promise().query(
      'UPDATE beta_campana_testeo SET evento_prueba_id = ?, club_id = ?, autor_id = ? WHERE id = 1',
      [eventoId, clubId, req.usuario.id]
    );

    const io = req.app.get('io');
    if (io) {
      emitirAClub(io, 'actualizacion-eventos');
      emitirAClub(io, 'actualizacion-mesas', { eventoId });
    }

    res.status(201).json({
      ok: true,
      evento_id: eventoId,
      mesas: [mesa1Id, mesa2Id],
      mensaje: '¡Jornada de Prueba Beta creada con 2 mesas, 6 fichas PDF y chat inicial listo!',
    });
  } catch (err) {
    console.error('Error creando jornada de prueba beta:', err);
    res.status(500).json({ error: 'No se pudo crear la Jornada de Prueba Beta.' });
  }
});

// Activar o pausar la rutina automática de 14 días (al activar, dispara Desafío #1 inmediatamente)
router.post('/beta-kit/rutina', verificarToken, soloAdmins, async (req, res) => {
  const activar = Boolean(req.body?.activar);
  const clubId = Number(req.usuario.club_id || 1);

  try {
    await db.promise().query('INSERT IGNORE INTO beta_campana_testeo (id) VALUES (1)');

    if (!activar) {
      await db.promise().query('UPDATE beta_campana_testeo SET activa = 0 WHERE id = 1');
      return res.json({ ok: true, activa: false, mensaje: 'Rutina automática pausada.' });
    }

    await db.promise().query(
      'UPDATE beta_campana_testeo SET activa = 1, iniciada_en = NOW(), ultimo_paso_enviado = 0, club_id = ?, autor_id = ? WHERE id = 1',
      [clubId, req.usuario.id]
    );

    const io = req.app.get('io');
    const resPaso1 = await publicarPasoBeta(1, req.usuario.id, clubId, io);

    res.json({
      ok: true,
      activa: true,
      paso_enviado: 1,
      push_enviados: resPaso1.push_enviados || 0,
      mensaje: `¡Rutina de 14 días activada! Se envió el Desafío #1 al Canal Beta (Push enviados: ${resPaso1.push_enviados || 0}). Los próximos 4 desafíos saldrán automáticamente cada 3 días a las 18:00 hs.`,
    });
  } catch (err) {
    console.error('Error configurando rutina beta:', err);
    res.status(500).json({ error: 'No se pudo actualizar la rutina automática.' });
  }
});

// Enviar manualmente el siguiente desafío ahora (opcional, por si el Admin no quiere esperar 3 días)
router.post('/beta-kit/siguiente-paso', verificarToken, soloAdmins, async (req, res) => {
  try {
    const [[row]] = await db.promise().query('SELECT * FROM beta_campana_testeo WHERE id = 1');
    const siguiente = Number(row?.ultimo_paso_enviado || 0) + 1;
    if (siguiente > PASOS_RUTINA_BETA.length) {
      return res.status(400).json({ error: 'Ya se enviaron los 5 desafíos de la rutina.' });
    }
    const io = req.app.get('io');
    const r = await publicarPasoBeta(siguiente, req.usuario.id, row?.club_id || req.usuario.club_id || 1, io);
    res.json({
      ok: true,
      paso_enviado: siguiente,
      push_enviados: r.push_enviados || 0,
      mensaje: `¡Desafío #${siguiente} enviado al Canal Beta (Push: ${r.push_enviados || 0})!`,
    });
  } catch (err) {
    console.error('Error enviando siguiente paso beta:', err);
    res.status(500).json({ error: 'No se pudo enviar el siguiente desafío.' });
  }
});

// Limpiar completamente la Jornada de Prueba Beta (para no ensuciar estadísticas reales)
router.delete('/beta-kit/limpiar-jornada', verificarToken, soloAdmins, async (req, res) => {
  try {
    const [[row]] = await db.promise().query('SELECT evento_prueba_id FROM beta_campana_testeo WHERE id = 1');
    const eventoId = row?.evento_prueba_id;
    if (!eventoId) {
      return res.json({ ok: true, mensaje: 'No había ninguna Jornada de Prueba activa.' });
    }

    const [partidas] = await db.promise().query('SELECT id FROM partidas WHERE evento_id = ?', [eventoId]);
    const idsPartidas = (partidas || []).map((p) => p.id);

    if (idsPartidas.length > 0) {
      const ph = idsPartidas.map(() => '?').join(',');
      await db.promise().query(`DELETE FROM personajes_pregenerados WHERE partida_id IN (${ph})`, idsPartidas);
      await db.promise().query(`DELETE FROM partidas_mensajes WHERE partida_id IN (${ph})`, idsPartidas);
      await db.promise().query(`DELETE FROM invitados_qr WHERE partida_id IN (${ph})`, idsPartidas);
      await db.promise().query(`DELETE FROM inscripciones WHERE partida_id IN (${ph})`, idsPartidas);
      await db.promise().query(`DELETE FROM reputacion WHERE partida_id IN (${ph})`, idsPartidas);
      await db.promise().query(`DELETE FROM partidas WHERE id IN (${ph})`, idsPartidas);
    }

    await db.promise().query('DELETE FROM eventos WHERE id = ?', [eventoId]);
    await db.promise().query('UPDATE beta_campana_testeo SET evento_prueba_id = NULL, activa = 0 WHERE id = 1');

    const io = req.app.get('io');
    if (io) {
      emitirAClub(io, 'actualizacion-eventos');
      emitirAClub(io, 'actualizacion-mesas');
    }

    res.json({ ok: true, mensaje: 'Jornada de Prueba Beta eliminada limpiamente sin afectar las estadísticas reales.' });
  } catch (err) {
    console.error('Error limpiando jornada beta:', err);
    res.status(500).json({ error: 'No se pudo limpiar la jornada de prueba.' });
  }
});

module.exports = { router, asegurarTablasCanales };
