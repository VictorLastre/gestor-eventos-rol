const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');
const { emitirAClub } = require('../utils/socketNotifier');
const { enviarPushAdmins } = require('../utils/push');

const MAX_LONGITUD_MENSAJE = 2000;
const MAX_LONGITUD_TIPO = 50;

// 🛡️ Limitador de peticiones para evitar spam o inundación del buzón público
const buzonLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 5, // máximo 5 mensajes por IP cada 15 minutos
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Has enviado demasiados mensajes recientemente. Por favor aguarda unos minutos antes de volver a escribir.' }
});

// POST /api/buzon - Enviar un mensaje (público, con rate limit y validación de longitud)
router.post('/', buzonLimiter, (req, res) => {
  const { tipo, mensaje, club_id } = req.body || {};

  if (typeof tipo !== 'string' || typeof mensaje !== 'string') {
    return res.status(400).json({ error: 'Faltan campos obligatorios.' });
  }

  const tipoLimpio = tipo.trim();
  const mensajeLimpio = mensaje.trim();

  if (!tipoLimpio || !mensajeLimpio) {
    return res.status(400).json({ error: 'Faltan campos obligatorios.' });
  }

  if (mensajeLimpio.length > MAX_LONGITUD_MENSAJE) {
    return res.status(400).json({ error: `El mensaje no puede superar los ${MAX_LONGITUD_MENSAJE} caracteres.` });
  }

  const tipoFinal = tipoLimpio.slice(0, MAX_LONGITUD_TIPO);
  const clubParsed = (club_id && club_id !== 'todos') ? parseInt(club_id, 10) : 1;
  const idClub = Number.isInteger(clubParsed) && clubParsed > 0 ? clubParsed : 1;

  const query = "INSERT INTO buzon_sugerencias (tipo, mensaje, club_id) VALUES (?, ?, ?)";
  db.query(query, [tipoFinal, mensajeLimpio, idClub], (err, result) => {
    if (err) {
      console.error('Error al guardar en el buzón:', err);
      return res.status(500).json({ error: 'Error del servidor al guardar el mensaje.' });
    }

    // Opcional: Notificar a los admins conectados (Socket.io)
    const io = req.app.get('io');
    if (io) emitirAClub(io, 'nuevo-mensaje-buzon', { club_id: idClub }, idClub);

    // 🔔 Aviso Push al Canal de Admins
    enviarPushAdmins({
      titulo: `📬 Nuevo mensaje en el Buzón (${tipoFinal})`,
      cuerpo: mensajeLimpio.slice(0, 160),
      url: '/',
      registrarHistorial: true
    });

    res.status(201).json({ success: true, message: 'Mensaje depositado en el buzón.' });
  });
});

// GET /api/buzon - Obtener todos los mensajes (solo admin, filtrado por sede)
router.get('/', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Acceso denegado.' });
  }

  const clubId = req.query.club_id;
  const esSuperAdmin = req.usuario.rol === 'superadmin';

  let sql = "SELECT * FROM buzon_sugerencias";
  let params = [];

  if (!esSuperAdmin) {
    // 🛡️ Aislamiento multi-sede: un admin local solo ve el buzón de su propia sede
    sql += " WHERE IFNULL(club_id, 1) = ?";
    params.push(req.usuario.club_id || 1);
  } else if (clubId && clubId !== 'todos') {
    sql += " WHERE IFNULL(club_id, 1) = ?";
    params.push(parseInt(clubId, 10));
  }

  sql += " ORDER BY fecha DESC";

  db.query(sql, params, (err, resultados) => {
    if (err) {
      console.error('Error al obtener el buzón:', err);
      return res.status(500).json({ error: 'Error al obtener el buzón.' });
    }
    res.json(resultados);
  });
});

// PUT /api/buzon/:id/leer - Marcar como leído o no leído (solo admin)
router.put('/:id/leer', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Acceso denegado.' });
  }

  const { leido } = req.body;

  db.query("UPDATE buzon_sugerencias SET leido = ? WHERE id = ?", [leido, req.params.id], (err, result) => {
    if (err) return res.status(500).json({ error: 'Error al actualizar el estado.' });

    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-buzon');

    res.json({ success: true });
  });
});

// DELETE /api/buzon/:id - Eliminar un mensaje (solo admin)
router.delete('/:id', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Acceso denegado.' });
  }

  db.query("DELETE FROM buzon_sugerencias WHERE id = ?", [req.params.id], (err, result) => {
    if (err) return res.status(500).json({ error: 'Error al eliminar el mensaje.' });

    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-buzon');

    res.json({ success: true });
  });
});

module.exports = router;
