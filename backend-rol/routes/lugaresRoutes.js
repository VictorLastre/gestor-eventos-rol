const express = require('express');
const router = express.Router();
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');

// Helper: determina el club efectivo respetando el aislamiento multi-sede
const obtenerClubPermitido = (req, clubIdSolicitado) => {
  if (req.usuario.rol === 'superadmin') {
    const parsed = parseInt(clubIdSolicitado, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : (req.usuario.club_id || 1);
  }
  return req.usuario.club_id || 1;
};

const validarMapsUrl = (url) => {
  if (!url || typeof url !== 'string' || !url.trim()) return null;
  const limpia = url.trim();
  if (!/^https?:\/\//i.test(limpia)) return null;
  return limpia.slice(0, 400);
};

// 1. LISTAR LUGARES (Público, filtrable por club_id)
router.get('/', async (req, res) => {
  try {
    const clubId = req.query.club_id;
    let sql = `
      SELECT l.id, l.club_id, l.nombre, l.direccion, l.ciudad, l.provincia, l.maps_url, l.notas, l.activo,
             c.nombre AS club_nombre
      FROM lugares l
      LEFT JOIN clubes c ON l.club_id = c.id
      WHERE l.activo = 1
    `;
    const params = [];

    if (clubId && clubId !== 'todos') {
      const parsed = parseInt(clubId, 10);
      if (Number.isInteger(parsed) && parsed > 0) {
        sql += ' AND l.club_id = ?';
        params.push(parsed);
      }
    }

    sql += ' ORDER BY l.nombre ASC';
    const [lugares] = await db.promise().query(sql, params);
    res.json(lugares || []);
  } catch (err) {
    console.error('Error al listar lugares:', err);
    res.status(500).json({ error: 'Error al obtener los lugares registrados.' });
  }
});

// 2. CREAR NUEVO LUGAR (Admin de la sede o Superadmin)
router.post('/', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo los administradores pueden registrar lugares.' });
  }

  const { club_id, nombre, direccion, ciudad, provincia, maps_url, notas } = req.body || {};

  if (!nombre || !nombre.trim() || !ciudad || !ciudad.trim()) {
    return res.status(400).json({ error: 'El nombre del lugar y la ciudad son obligatorios.' });
  }

  const idClub = obtenerClubPermitido(req, club_id);
  const urlMaps = validarMapsUrl(maps_url);

  try {
    const [result] = await db.promise().query(
      `INSERT INTO lugares (club_id, nombre, direccion, ciudad, provincia, maps_url, notas, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        idClub,
        nombre.trim().slice(0, 150),
        direccion ? String(direccion).trim().slice(0, 255) : null,
        ciudad.trim().slice(0, 100),
        provincia ? String(provincia).trim().slice(0, 100) : null,
        urlMaps,
        notas ? String(notas).trim().slice(0, 400) : null
      ]
    );

    const [creado] = await db.promise().query('SELECT * FROM lugares WHERE id = ?', [result.insertId]);
    res.status(201).json({ mensaje: 'Lugar registrado con éxito.', lugar: creado[0] });
  } catch (err) {
    console.error('Error al crear lugar:', err);
    res.status(500).json({ error: 'No se pudo registrar el lugar.' });
  }
});

// 3. EDITAR LUGAR (Admin dueño de la sede o Superadmin)
router.put('/:id', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo los administradores pueden editar lugares.' });
  }

  const lugarId = parseInt(req.params.id, 10);
  if (!Number.isInteger(lugarId)) return res.status(400).json({ error: 'ID inválido.' });

  try {
    const [rows] = await db.promise().query('SELECT * FROM lugares WHERE id = ?', [lugarId]);
    if (!rows || rows.length === 0) return res.status(404).json({ error: 'Lugar no encontrado.' });

    const existente = rows[0];
    if (req.usuario.rol !== 'superadmin' && Number(existente.club_id) !== Number(req.usuario.club_id || 1)) {
      return res.status(403).json({ error: 'No tienes permiso para modificar lugares de otra sede.' });
    }

    const { nombre, direccion, ciudad, provincia, maps_url, notas } = req.body || {};
    if (!nombre || !nombre.trim() || !ciudad || !ciudad.trim()) {
      return res.status(400).json({ error: 'El nombre del lugar y la ciudad son obligatorios.' });
    }

    await db.promise().query(
      `UPDATE lugares
       SET nombre = ?, direccion = ?, ciudad = ?, provincia = ?, maps_url = ?, notas = ?
       WHERE id = ?`,
      [
        nombre.trim().slice(0, 150),
        direccion ? String(direccion).trim().slice(0, 255) : null,
        ciudad.trim().slice(0, 100),
        provincia ? String(provincia).trim().slice(0, 100) : existente.provincia,
        validarMapsUrl(maps_url),
        notas ? String(notas).trim().slice(0, 400) : null,
        lugarId
      ]
    );

    res.json({ mensaje: 'Lugar actualizado correctamente.' });
  } catch (err) {
    console.error('Error al actualizar lugar:', err);
    res.status(500).json({ error: 'No se pudo actualizar el lugar.' });
  }
});

// 4. DAR DE BAJA LUGAR (Soft-delete para preservar eventos históricos)
router.delete('/:id', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo los administradores pueden eliminar lugares.' });
  }

  const lugarId = parseInt(req.params.id, 10);
  if (!Number.isInteger(lugarId)) return res.status(400).json({ error: 'ID inválido.' });

  try {
    const [rows] = await db.promise().query('SELECT id, club_id FROM lugares WHERE id = ?', [lugarId]);
    if (!rows || rows.length === 0) return res.status(404).json({ error: 'Lugar no encontrado.' });

    if (req.usuario.rol !== 'superadmin' && Number(rows[0].club_id) !== Number(req.usuario.club_id || 1)) {
      return res.status(403).json({ error: 'No tienes permiso para eliminar lugares de otra sede.' });
    }

    await db.promise().query('UPDATE lugares SET activo = 0 WHERE id = ?', [lugarId]);
    res.json({ mensaje: 'Lugar dado de baja.' });
  } catch (err) {
    console.error('Error al eliminar lugar:', err);
    res.status(500).json({ error: 'No se pudo eliminar el lugar.' });
  }
});

module.exports = router;
