const express = require('express');
const router = express.Router();
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');
const bcrypt = require('bcrypt');
const { calcularLogrosUsuario } = require('../utils/calcularLogros'); 
const { esPasswordValida, MENSAJE_ERROR_PASSWORD } = require('../utils/validarPassword');
const { enviarPushAdmins, enviarPushAUsuarios } = require('../utils/push');

// ✨ FUNCIÓN DEL ESCRIBA: REGISTRO EN LA BITÁCORA
const registrarLog = (usuario, accion, descripcion) => {
  const sql = "INSERT INTO logs_actividad (usuario_id, nombre_usuario, accion, descripcion) VALUES (?, ?, ?, ?)";
  db.query(sql, [usuario.id, usuario.nombre, accion, descripcion], (err) => {
    if (err) console.error("❌ Error en bitácora:", err);
  });
};

// 1. MIS CRÓNICAS
router.get('/mis-cronicas', verificarToken, (req, res) => {
  const idUsuario = req.usuario.id;
  const clubId = req.query.club_id;

  let sqlDirigiendo = `
    SELECT p.*, e.nombre as evento_nombre, DATE_FORMAT(e.fecha, '%Y-%m-%d') as evento_fecha, e.estado as evento_estado 
    FROM partidas p 
    JOIN eventos e ON p.evento_id = e.id 
    WHERE p.dungeon_master_id = ?
  `;
  const paramsDirigiendo = [idUsuario];
  if (clubId && clubId !== 'todos') {
    sqlDirigiendo += " AND IFNULL(e.club_id, 1) = ?";
    paramsDirigiendo.push(clubId);
  }
  sqlDirigiendo += " ORDER BY e.fecha DESC";
  
  let sqlJugando = `
    SELECT p.*, e.nombre as evento_nombre, DATE_FORMAT(e.fecha, '%Y-%m-%d') as evento_fecha, e.estado as evento_estado, u.nombre as dm_nombre, i.estado as mi_estado
    FROM inscripciones i 
    JOIN partidas p ON i.partida_id = p.id 
    JOIN eventos e ON p.evento_id = e.id 
    JOIN usuarios u ON p.dungeon_master_id = u.id
    WHERE i.usuario_id = ?
  `;
  const paramsJugando = [idUsuario];
  if (clubId && clubId !== 'todos') {
    sqlJugando += " AND IFNULL(e.club_id, 1) = ?";
    paramsJugando.push(clubId);
  }
  sqlJugando += " ORDER BY e.fecha DESC";
  
  db.query(sqlDirigiendo, paramsDirigiendo, (err, dirigiendo) => {
    if (err) return res.status(500).json({ error: 'Error en crónicas de DM.' });
    
    db.query(sqlJugando, paramsJugando, (err, jugando) => {
      if (err) return res.status(500).json({ error: 'Error en crónicas de jugador.' });
      
      res.json({ 
        dirigiendo: dirigiendo || [], 
        jugando: jugando || [] 
      });
    });
  });
});

// 🛡️ Aislamiento multi-sede: un admin local solo puede consultar su propia sede
const resolverClubAdmin = (req) => {
  if (req.usuario.rol === 'superadmin') return req.query.club_id;
  return String(req.usuario.club_id || 1);
};

router.get('/solicitudes-dm', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Acceso denegado.' });
  const clubId = resolverClubAdmin(req);
  let sql = "SELECT id, nombre, email, IFNULL(club_id, 1) as club_id FROM usuarios WHERE solicita_dm = 1 AND rol = 'jugador'";
  const params = [];
  if (clubId && clubId !== 'todos') {
    sql += " AND IFNULL(club_id, 1) = ?";
    params.push(clubId);
  }
  db.query(sql, params, (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error.' });
    res.json(resultados || []);
  });
});

// ✨ SENADO 1: OBTENER VOTACIONES ACTIVAS
router.get('/votaciones/activas', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Acceso denegado.' });
  const clubId = resolverClubAdmin(req);

  let sql = `
    SELECT v.id, v.candidato_id, v.estado, c.nombre as candidato_nombre, p.nombre as proponente_nombre,
    (SELECT COUNT(*) FROM votos_admin WHERE votacion_id = v.id AND voto = 'a favor') as votos_favor,
    (SELECT COUNT(*) FROM votos_admin WHERE votacion_id = v.id AND voto = 'en contra') as votos_contra,
    (SELECT COUNT(*) FROM usuarios WHERE (rol = 'admin' OR rol = 'superadmin')`;
  
  if (clubId && clubId !== 'todos') {
    sql += ` AND IFNULL(club_id, 1) = ${db.escape(clubId)}`;
  }

  sql += `) as total_admins,
    (SELECT COUNT(*) FROM votos_admin WHERE votacion_id = v.id AND admin_id = ?) as ya_vote
    FROM votaciones_admin v
    JOIN usuarios c ON v.candidato_id = c.id
    JOIN usuarios p ON v.proponente_id = p.id
    WHERE v.estado = 'pendiente'
  `;
  const params = [req.usuario.id];
  if (clubId && clubId !== 'todos') {
    sql += " AND IFNULL(c.club_id, 1) = ?";
    params.push(clubId);
  }

  db.query(sql, params, (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error al consultar el Senado.' });
    res.json(resultados);
  });
});

router.get('/estadisticas', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Acceso denegado.' });
  const clubId = resolverClubAdmin(req);
  let sql = `
    SELECT e.id, e.nombre, COUNT(DISTINCT p.id) AS total_mesas, COUNT(i.id) AS total_jugadores
    FROM eventos e LEFT JOIN partidas p ON e.id = p.evento_id LEFT JOIN inscripciones i ON p.id = i.partida_id
  `;
  const params = [];
  if (clubId && clubId !== 'todos') {
    sql += " WHERE IFNULL(e.club_id, 1) = ?";
    params.push(clubId);
  }
  sql += " GROUP BY e.id ORDER BY e.fecha DESC";
  db.query(sql, params, (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error.' });
    res.json(resultados);
  });
});

// 📊 INFORME INSTITUCIONAL AVANZADO PARA EL ORÁCULO DE DATOS (KPIs, evolución, asistencia y demografía)
router.get('/estadisticas-informe', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Acceso denegado.' });
  }

  const clubId = resolverClubAdmin(req);
  const filtrarClub = clubId && clubId !== 'todos';
  const clubParam = filtrarClub ? [parseInt(clubId, 10)] : [];

  try {
    // 1. Métricas detalladas por jornada
    const sqlEventos = `
      SELECT
        e.id,
        e.nombre,
        DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha,
        e.lugar,
        e.ciudad,
        e.estado,
        COUNT(DISTINCT p.id) AS total_mesas,
        COUNT(DISTINCT CASE WHEN p.etiqueta != 'Juegos de Mesa' THEN p.id END) AS mesas_rol,
        COUNT(DISTINCT CASE WHEN p.etiqueta = 'Juegos de Mesa' THEN p.id END) AS mesas_juegos,
        COUNT(DISTINCT p.dungeon_master_id) AS dms_activos,
        IFNULL((SELECT SUM(p2.cupo) FROM partidas p2 WHERE p2.evento_id = e.id), 0) AS cupo_total,
        COUNT(DISTINCT CASE WHEN i.estado != 'espera' OR i.estado IS NULL THEN i.id END) AS inscriptos_titulares,
        COUNT(DISTINCT CASE WHEN i.estado = 'espera' THEN i.id END) AS inscriptos_espera,
        COUNT(DISTINCT CASE WHEN i.asistencia = 'presente' THEN i.id END) AS asistentes_presentes,
        COUNT(DISTINCT CASE WHEN i.asistencia = 'ausente' THEN i.id END) AS ausentes,
        COUNT(DISTINCT i.usuario_id) AS jugadores_unicos
      FROM eventos e
      LEFT JOIN partidas p ON e.id = p.evento_id
      LEFT JOIN inscripciones i ON p.id = i.partida_id
      ${filtrarClub ? 'WHERE IFNULL(e.club_id, 1) = ?' : ''}
      GROUP BY e.id
      ORDER BY e.fecha DESC
    `;
    const [eventosRaw] = await db.promise().query(sqlEventos, clubParam);

    const eventos = (eventosRaw || []).map((ev) => {
      const cupo = Number(ev.cupo_total) || 0;
      const titulares = Number(ev.inscriptos_titulares) || 0;
      const presentes = Number(ev.asistentes_presentes) || 0;
      const ausentes = Number(ev.ausentes) || 0;
      const tomados = presentes + ausentes;
      return {
        ...ev,
        total_mesas: Number(ev.total_mesas) || 0,
        mesas_rol: Number(ev.mesas_rol) || 0,
        mesas_juegos: Number(ev.mesas_juegos) || 0,
        dms_activos: Number(ev.dms_activos) || 0,
        cupo_total: cupo,
        inscriptos_titulares: titulares,
        inscriptos_espera: Number(ev.inscriptos_espera) || 0,
        asistentes_presentes: presentes,
        ausentes,
        jugadores_unicos: Number(ev.jugadores_unicos) || 0,
        ocupacion_pct: cupo > 0 ? Math.min(100, Math.round((titulares / cupo) * 100)) : 0,
        asistencia_pct: tomados > 0 ? Math.round((presentes / tomados) * 100) : null
      };
    });

    // 2. Personas únicas alcanzadas (jugadores + DMs en las jornadas de la sede)
    const sqlPersonasUnicas = `
      SELECT COUNT(DISTINCT uid) AS total FROM (
        SELECT i.usuario_id AS uid
        FROM inscripciones i
        JOIN partidas p ON i.partida_id = p.id
        JOIN eventos e ON p.evento_id = e.id
        ${filtrarClub ? 'WHERE IFNULL(e.club_id, 1) = ?' : ''}
        UNION
        SELECT p.dungeon_master_id AS uid
        FROM partidas p
        JOIN eventos e ON p.evento_id = e.id
        ${filtrarClub ? 'WHERE IFNULL(e.club_id, 1) = ?' : ''}
      ) t
    `;
    const [[personasRow]] = await db.promise().query(
      sqlPersonasUnicas,
      filtrarClub ? [parseInt(clubId, 10), parseInt(clubId, 10)] : []
    );

    // 3. Demografía de comunidad registrada (total, DMs, menores/mayores)
    const sqlComunidad = `
      SELECT
        COUNT(*) AS usuarios_registrados,
        SUM(CASE WHEN rol IN ('dm', 'admin', 'superadmin') THEN 1 ELSE 0 END) AS total_dms,
        SUM(CASE WHEN fecha_nacimiento IS NOT NULL AND TIMESTAMPDIFF(YEAR, fecha_nacimiento, CURDATE()) < 18 THEN 1 ELSE 0 END) AS menores_18,
        SUM(CASE WHEN fecha_nacimiento IS NOT NULL AND TIMESTAMPDIFF(YEAR, fecha_nacimiento, CURDATE()) >= 18 THEN 1 ELSE 0 END) AS mayores_18
      FROM usuarios
      ${filtrarClub ? 'WHERE IFNULL(club_id, 1) = ?' : ''}
    `;
    const [[comunidadRow]] = await db.promise().query(sqlComunidad, clubParam);

    // 4. Actividad de Talleres (si existe la tabla)
    let talleresTotal = 0;
    let inscriptosTalleres = 0;
    try {
      const sqlTalleres = `
        SELECT
          COUNT(DISTINCT t.id) AS total_talleres,
          COUNT(ti.id) AS total_inscriptos
        FROM talleres t
        LEFT JOIN talleres_inscripciones ti ON t.id = ti.taller_id
        ${filtrarClub ? 'WHERE IFNULL(t.club_id, 1) = ?' : ''}
      `;
      const [[talleresRow]] = await db.promise().query(sqlTalleres, clubParam);
      talleresTotal = Number(talleresRow?.total_talleres) || 0;
      inscriptosTalleres = Number(talleresRow?.total_inscriptos) || 0;
    } catch {
      // Tabla talleres opcional
    }

    const totalJornadas = eventos.length;
    const totalMesas = eventos.reduce((acc, e) => acc + e.total_mesas, 0);
    const totalInscripciones = eventos.reduce((acc, e) => acc + e.inscriptos_titulares, 0);
    const totalCupo = eventos.reduce((acc, e) => acc + e.cupo_total, 0);
    const totalPresentes = eventos.reduce((acc, e) => acc + e.asistentes_presentes, 0);
    const totalAusentes = eventos.reduce((acc, e) => acc + e.ausentes, 0);

    res.json({
      resumen: {
        total_jornadas: totalJornadas,
        total_mesas: totalMesas,
        total_inscripciones: totalInscripciones,
        personas_unicas: Number(personasRow?.total) || 0,
        usuarios_registrados: Number(comunidadRow?.usuarios_registrados) || 0,
        total_dms: Number(comunidadRow?.total_dms) || 0,
        menores_18: Number(comunidadRow?.menores_18) || 0,
        mayores_18: Number(comunidadRow?.mayores_18) || 0,
        promedio_mesas_jornada: totalJornadas > 0 ? Number((totalMesas / totalJornadas).toFixed(1)) : 0,
        promedio_inscriptos_jornada: totalJornadas > 0 ? Number((totalInscripciones / totalJornadas).toFixed(1)) : 0,
        ocupacion_promedio_pct: totalCupo > 0 ? Math.min(100, Math.round((totalInscripciones / totalCupo) * 100)) : 0,
        tasa_asistencia_pct: (totalPresentes + totalAusentes) > 0
          ? Math.round((totalPresentes / (totalPresentes + totalAusentes)) * 100)
          : null,
        talleres_total: talleresTotal,
        inscriptos_talleres: inscriptosTalleres
      },
      eventos
    });
  } catch (err) {
    console.error('Error generando informe estadístico:', err);
    res.status(500).json({ error: 'Error al generar el informe del Oráculo.' });
  }
});

// ✨ ACTUALIZAR FECHA DE NACIMIENTO DIRECTA
router.put('/fecha-nacimiento', verificarToken, (req, res) => {
  const { fecha_nacimiento } = req.body;
  const idUsuario = req.usuario.id;

  if (!fecha_nacimiento) {
    return res.status(400).json({ error: 'La fecha de nacimiento es requerida.' });
  }

  const fechaNac = new Date(fecha_nacimiento);
  if (isNaN(fechaNac.getTime())) {
    return res.status(400).json({ error: 'La fecha ingresada no es válida.' });
  }

  const hoy = new Date();
  let edad = hoy.getFullYear() - fechaNac.getFullYear();
  const m = hoy.getMonth() - fechaNac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < fechaNac.getDate())) {
    edad--;
  }

  if (edad < 6 || edad > 110) {
    return res.status(400).json({ error: 'Debes ingresar una fecha válida (edad entre 6 y 110 años).' });
  }

  const sql = "UPDATE usuarios SET fecha_nacimiento = ? WHERE id = ?";
  db.query(sql, [fecha_nacimiento, idUsuario], (err) => {
    if (err) {
      console.error("Error al registrar fecha de nacimiento:", err);
      return res.status(500).json({ error: 'Error al registrar tu fecha de nacimiento.' });
    }

    registrarLog(req.usuario, 'ACTUALIZAR_EDAD', `Registró fecha de nacimiento: ${fecha_nacimiento} (${edad} años).`);

    const io = req.app.get('io');
    if (io) io.emit('actualizacion-usuarios');

    res.json({ 
      mensaje: 'Fecha de nacimiento registrada correctamente.', 
      fecha_nacimiento, 
      edad 
    });
  });
});

// 👑 RETRATOS OFICIALES EN USO (Exclusivos para Admins de Santa Rosa / Club #1)
router.get('/retratos-ocupados', verificarToken, async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      "SELECT avatar FROM usuarios WHERE avatar LIKE 'portrait:%' AND id != ?",
      [req.usuario.id]
    );
    res.json((rows || []).map(r => r.avatar));
  } catch (err) {
    console.error('Error al consultar retratos ocupados:', err);
    res.status(500).json({ error: 'Error al consultar retratos.' });
  }
});

const { validarNombreUsuario } = require('../utils/validarNombreUsuario');

// ✨ ACTUALIZAR PERFIL (Con registro en bitácora)
router.put('/perfil', verificarToken, async (req, res) => {
  const { nombre, nombre_completo, email, password, avatar, telegram_chat_id, biografia, fecha_nacimiento } = req.body;
  const idUsuario = req.usuario.id;

  // 🛡️ Moderación de apodo y nombre real también al editar perfil
  const checkAlias = validarNombreUsuario(nombre, 'El nombre de héroe');
  if (!checkAlias.valido) {
    return res.status(400).json({ error: checkAlias.motivo });
  }
  if (nombre_completo && String(nombre_completo).trim() !== '') {
    const checkReal = validarNombreUsuario(nombre_completo, 'El nombre y apellido');
    if (!checkReal.valido) {
      return res.status(400).json({ error: checkReal.motivo });
    }
  }

  try {
    // 🛡️ REGLA: Los usuarios que no son administradores no pueden cambiar su imagen de perfil
    let avatarFinal = avatar;
    if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
      const [uActual] = await db.promise().query('SELECT avatar FROM usuarios WHERE id = ?', [idUsuario]);
      avatarFinal = uActual.length > 0 ? uActual[0].avatar : 'guerrero';
    } else if (typeof avatarFinal === 'string' && avatarFinal.startsWith('portrait:')) {
      // 👑 Retratos oficiales de la Mesa Directiva: solo Admins de Santa Rosa (club_id = 1) o Superadmin
      const esAdminSantaRosa = req.usuario.rol === 'superadmin' || (req.usuario.rol === 'admin' && Number(req.usuario.club_id || 1) === 1);
      if (!esAdminSantaRosa) {
        return res.status(403).json({ error: 'Los retratos oficiales de la Mesa Directiva son exclusivos para los administradores de Santa Rosa.' });
      }

      // 🔒 Exclusividad 1 a 1: si otro usuario ya lo tiene en uso, no se puede asignar
      const [ocupado] = await db.promise().query(
        'SELECT id FROM usuarios WHERE avatar = ? AND id != ? LIMIT 1',
        [avatarFinal, idUsuario]
      );
      if (ocupado && ocupado.length > 0) {
        return res.status(409).json({ error: 'Ese retrato oficial ya está siendo utilizado por otro administrador.' });
      }
    }

    let sql;
    let params;
    let cambioPass = false;

    if (password && password.trim() !== "") {
      if (!esPasswordValida(password)) {
        return res.status(400).json({ error: MENSAJE_ERROR_PASSWORD });
      }
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash(password, salt);
      if (fecha_nacimiento) {
        sql = "UPDATE usuarios SET nombre = ?, nombre_completo = ?, email = ?, password = ?, avatar = ?, telegram_chat_id = ?, biografia = ?, fecha_nacimiento = ? WHERE id = ?";
        params = [nombre, nombre_completo, email, hash, avatarFinal, telegram_chat_id || null, biografia || null, fecha_nacimiento, idUsuario];
      } else {
        sql = "UPDATE usuarios SET nombre = ?, nombre_completo = ?, email = ?, password = ?, avatar = ?, telegram_chat_id = ?, biografia = ? WHERE id = ?";
        params = [nombre, nombre_completo, email, hash, avatarFinal, telegram_chat_id || null, biografia || null, idUsuario];
      }
      cambioPass = true;
    } else {
      if (fecha_nacimiento) {
        sql = "UPDATE usuarios SET nombre = ?, nombre_completo = ?, email = ?, avatar = ?, telegram_chat_id = ?, biografia = ?, fecha_nacimiento = ? WHERE id = ?";
        params = [nombre, nombre_completo, email, avatarFinal, telegram_chat_id || null, biografia || null, fecha_nacimiento, idUsuario];
      } else {
        sql = "UPDATE usuarios SET nombre = ?, nombre_completo = ?, email = ?, avatar = ?, telegram_chat_id = ?, biografia = ? WHERE id = ?";
        params = [nombre, nombre_completo, email, avatarFinal, telegram_chat_id || null, biografia || null, idUsuario];
      }
    }

    db.query(sql, params, (err) => {
      if (err) return res.status(500).json({ error: 'Error al actualizar tu ficha.' });
      
      registrarLog(req.usuario, 'ACTUALIZAR_PERFIL', `Actualizó sus datos de aventurero${cambioPass ? ' (incluyendo contraseña)' : ''}.`);
      
      res.json({ mensaje: '¡Perfil actualizado con éxito!' });
    });
  } catch (error) {
    res.status(500).json({ error: 'Error interno en la magia del servidor.' });
  }
});

// 🗑️ ELIMINAR MI PROPIA CUENTA (Requisito obligatorio de Google Play Store)
router.delete('/mi-cuenta', verificarToken, async (req, res) => {
  const idUsuario = req.usuario.id;
  const { password } = req.body || {};

  if (req.usuario.rol === 'superadmin') {
    return res.status(403).json({ error: 'La cuenta de Superadministrador no puede eliminarse desde esta pantalla.' });
  }

  if (!password || typeof password !== 'string') {
    return res.status(400).json({ error: 'Debes confirmar tu contraseña actual para eliminar tu cuenta.' });
  }

  try {
    const [rows] = await db.promise().query('SELECT id, nombre, email, password FROM usuarios WHERE id = ? LIMIT 1', [idUsuario]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const valida = await bcrypt.compare(password, rows[0].password);
    if (!valida) {
      return res.status(401).json({ error: 'Contraseña incorrecta.' });
    }

    await db.promise().query('DELETE FROM push_suscripciones WHERE usuario_id = ?', [idUsuario]).catch(() => {});
    await db.promise().query('DELETE FROM notificaciones WHERE usuario_id = ?', [idUsuario]).catch(() => {});
    await db.promise().query('DELETE FROM inscripciones WHERE usuario_id = ?', [idUsuario]).catch(() => {});
    await db.promise().query('DELETE FROM talleres_inscripciones WHERE usuario_id = ?', [idUsuario]).catch(() => {});
    await db.promise().query('DELETE FROM bloqueos_jugadores WHERE dm_id = ? OR jugador_id = ?', [idUsuario, idUsuario]).catch(() => {});

    try {
      await db.promise().query('DELETE FROM usuarios WHERE id = ?', [idUsuario]);
    } catch {
      const hashInvalido = await bcrypt.hash(`eliminado_${idUsuario}_${Date.now()}`, 10);
      await db.promise().query(
        `UPDATE usuarios
         SET nombre = ?, nombre_completo = 'Cuenta Eliminada', email = ?, password = ?,
             biografia = NULL, telegram_chat_id = NULL, fecha_nacimiento = NULL,
             provincia = NULL, ciudad = NULL, avatar = 'guerrero', rol = 'jugador',
             email_verificado = 0, reset_password_token = NULL, codigo_verificacion = NULL
         WHERE id = ?`,
        [`usuario_eliminado_${idUsuario}`, `eliminado_${idUsuario}_${Date.now()}@eliminado.local`, hashInvalido, idUsuario]
      );
    }

    registrarLog({ id: 0, nombre: 'SISTEMA' }, 'ELIMINAR_CUENTA', `El usuario #${idUsuario} (${rows[0].nombre}) eliminó su propia cuenta.`);
    const io = req.app.get('io');
    if (io) io.emit('actualizacion-usuarios');

    res.json({ mensaje: 'Tu cuenta y datos personales han sido eliminados permanentemente.' });
  } catch (err) {
    console.error('Error al eliminar cuenta propia:', err);
    res.status(500).json({ error: 'No se pudo completar la eliminación de la cuenta.' });
  }
});

router.post('/solicitar-dm', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'jugador') {
    return res.status(400).json({ error: 'Ya tienes rango o no puedes solicitarlo.' });
  }

  db.query("UPDATE usuarios SET solicita_dm = 1 WHERE id = ?", [req.usuario.id], (err) => {
    if (err) return res.status(500).json({ error: 'Error al enviar la petición.' });
    
    registrarLog(req.usuario, 'PEDIDO_DM', 'Ha solicitado formalmente el rango de Dungeon Master.');

    const io = req.app.get('io');
    if (io) io.emit('actualizacion-solicitudes');

    // 🔔 Aviso Push al Canal de Admins
    enviarPushAdmins({
      titulo: '🎲 Nueva Petición de Dungeon Master',
      cuerpo: `${req.usuario.nombre} ha solicitado formalmente el rango de DM.`,
      url: '/',
      registrarHistorial: true
    });

    res.status(200).send('¡Tu solicitud ha sido enviada!');
  });
});

// Aceptamos tanto PUT como POST para evitar problemas de caché en el frontend
router.put('/:id/promover', verificarToken, promoverHandler);
router.post('/:id/promover', verificarToken, promoverHandler);

function promoverHandler(req, res) {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Denegado.' });
  
  db.query("UPDATE usuarios SET rol = 'dm', solicita_dm = 0, es_dm_nuevo = 1 WHERE id = ?", [req.params.id], (err) => {
    if (err) return res.status(500).send('Error al forjar el ascenso.');
    
    db.query("SELECT nombre FROM usuarios WHERE id = ?", [req.params.id], (err, result) => {
        const nombrePromovido = result[0]?.nombre || 'Desconocido';
        registrarLog(req.usuario, 'PROMOVER_DM', `Promovió a ${nombrePromovido} al rango de Dungeon Master.`);
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('actualizacion-usuarios');
      io.emit('actualizacion-solicitudes');
    }
    // 🔔 Notificación Push de ascenso a DM
    enviarPushAUsuarios([req.params.id], {
      titulo: '🎲 ¡Ascendiste a Dungeon Master!',
      cuerpo: 'El Alto Mando aprobó tu solicitud. Ya podés crear tus propias mesas de Rol en las jornadas.',
      url: '/'
    });

    res.send('¡Ascenso completado!');
  });
}


// ✨ CERTIFICADO DE DM: Marcar certificado como entregado y pasar a veterano (Solo Admin)
router.put('/:id/certificado-entregado', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Acceso denegado. Solo administradores pueden gestionar certificados.' });
  }

  const idDM = req.params.id;

  db.query("UPDATE usuarios SET es_dm_nuevo = 0 WHERE id = ?", [idDM], (err, resultado) => {
    if (err) {
      console.error('Error al actualizar estado del certificado DM:', err);
      return res.status(500).json({ error: 'Error del servidor al registrar la entrega del certificado.' });
    }

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Dungeon Master no encontrado.' });
    }

    db.query("SELECT nombre FROM usuarios WHERE id = ?", [idDM], (errInfo, dmInfo) => {
      const nombreDM = dmInfo && dmInfo[0] ? dmInfo[0].nombre : 'DM';
      registrarLog(req.usuario, 'ENTREGA_CERTIFICADO', `Entregó el Certificado oficial de DM a ${nombreDM}.`);
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('actualizacion-usuarios');
    }

    res.json({ mensaje: 'Certificado marcado como entregado con éxito.' });
  });
});

router.put('/:id/rechazar-dm', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Denegado.' });
  
  db.query("UPDATE usuarios SET solicita_dm = 0 WHERE id = ?", [req.params.id], (err) => {
    if (err) return res.status(500).send('Error al rechazar la petición.');
    
    db.query("SELECT nombre FROM usuarios WHERE id = ?", [req.params.id], (err, result) => {
        const nombreRechazado = result[0]?.nombre || 'Desconocido';
        registrarLog(req.usuario, 'RECHAZAR_DM', `Denegó la solicitud de DM de ${nombreRechazado}.`);
    });

    const io = req.app.get('io');
    if (io) io.emit('actualizacion-solicitudes');
    res.status(200).send('Petición denegada.');
  });
});

// ✨ CAMBIO DE ROL DIRECTO (CON CONTROL ESTRICTO DE JERARQUÍA)
// - Nadie puede asignar 'superadmin' por esta vía.
// - Un admin solo puede alternar entre 'jugador' y 'dm' sobre jugadores/DMs.
// - Solo el superadmin puede asignar 'admin' o modificar a otro admin.
// - La cuenta superadmin no puede ser modificada por esta vía.
router.put('/:id/rol', verificarToken, (req, res) => {
  const solicitanteRol = req.usuario.rol;
  if (solicitanteRol !== 'admin' && solicitanteRol !== 'superadmin') return res.status(403).json({ error: 'Sin autoridad.' });

  const { rol } = req.body;
  const usuarioId = parseInt(req.params.id, 10);
  if (isNaN(usuarioId)) return res.status(400).json({ error: 'Identificador inválido.' });

  const rolesPermitidos = solicitanteRol === 'superadmin' ? ['jugador', 'dm', 'admin'] : ['jugador', 'dm'];
  if (!rolesPermitidos.includes(rol)) {
    return res.status(403).json({ error: 'No tienes autoridad para asignar ese rango.' });
  }

  if (usuarioId === Number(req.usuario.id)) {
    return res.status(403).json({ error: 'No puedes modificar tu propio rango.' });
  }

  db.query("SELECT id, nombre, rol FROM usuarios WHERE id = ?", [usuarioId], (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error al consultar los registros del gremio.' });
    if (!resultados || resultados.length === 0) return res.status(404).json({ error: 'El aventurero no fue hallado.' });

    const objetivo = resultados[0];

    if (objetivo.rol === 'superadmin') {
      return res.status(403).json({ error: 'El rango del Superadministrador no puede modificarse.' });
    }
    if (objetivo.rol === 'admin' && solicitanteRol !== 'superadmin') {
      return res.status(403).json({ error: 'Solo el Superadministrador puede modificar el rango de un Administrador.' });
    }

    const sqlUpdate = rol === 'dm'
      ? 'UPDATE usuarios SET rol = ?, solicita_dm = 0, es_dm_nuevo = 1 WHERE id = ?'
      : 'UPDATE usuarios SET rol = ?, solicita_dm = 0, es_dm_nuevo = 0 WHERE id = ?';

    db.query(sqlUpdate, [rol, usuarioId], (errUpdate) => {
      if (errUpdate) return res.status(500).json({ error: 'Error al modificar el rango.' });

      registrarLog(req.usuario, 'CAMBIO_ROL_MANUAL', `Cambió el rango de ${objetivo.nombre} de ${objetivo.rol.toUpperCase()} a ${rol.toUpperCase()}.`);

      const io = req.app.get('io');
      if (io) io.emit('actualizacion-usuarios');
      res.status(200).json({ mensaje: 'Rango modificado.' });
    });
  });
});

// ✨ SENADO: PROPONER ADMIN
router.post('/:id/proponer-admin', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Solo admins.' });
  
  const candidatoId = req.params.id;

  db.query("SELECT nombre FROM usuarios WHERE id = ?", [candidatoId], (err, userRes) => {
    const nombreCandidato = userRes[0]?.nombre;

    db.query("INSERT INTO votaciones_admin (candidato_id, proponente_id) VALUES (?, ?)", [candidatoId, req.usuario.id], (err, result) => {
      if (err) return res.status(500).json({ error: 'Error.' });
      
      const votacionId = result.insertId;
      db.query("INSERT INTO votos_admin (votacion_id, admin_id, voto) VALUES (?, ?, 'a favor')", [votacionId, req.usuario.id], (err) => {
        
        registrarLog(req.usuario, 'PROPUESTA_SENADO', `Abrió una votación para ascender a ${nombreCandidato} a Administrador.`);

        const io = req.app.get('io');
        if (io) io.emit('actualizacion-senado');
        res.json({ mensaje: '¡Senado convocado!' });
      });
    });
  });
});

// ✨ SENADO: VOTAR
router.post('/votaciones/:id/votar', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Solo admins.' });

  const votacionId = req.params.id;
  const { voto } = req.body; 

  db.query("INSERT INTO votos_admin (votacion_id, admin_id, voto) VALUES (?, ?, ?)", [votacionId, req.usuario.id, voto], (err) => {
    if (err) return res.status(500).json({ error: 'Error al votar.' });

    db.query("SELECT c.nombre FROM votaciones_admin v JOIN usuarios c ON v.candidato_id = c.id WHERE v.id = ?", [votacionId], (err, resV) => {
        registrarLog(req.usuario, 'VOTO_SENADO', `Votó "${voto}" en la propuesta de ${resV[0]?.nombre}.`);
    });

    const sqlCheck = `
      SELECT v.candidato_id, c.nombre as candidato_nombre,
      (SELECT COUNT(*) FROM votos_admin WHERE votacion_id = ? AND voto = 'a favor') as votos_favor,
      (SELECT COUNT(*) FROM votos_admin WHERE votacion_id = ? AND voto = 'en contra') as votos_contra,
      (SELECT COUNT(*) FROM usuarios WHERE rol = 'admin' OR rol = 'superadmin') as total_admins
      FROM votaciones_admin v JOIN usuarios c ON v.candidato_id = c.id WHERE v.id = ?
    `;

    db.query(sqlCheck, [votacionId, votacionId, votacionId], (err, results) => {
      if (err || results.length === 0) return res.json({ mensaje: 'Voto registrado.' });

      const { candidato_id, candidato_nombre, votos_favor, votos_contra, total_admins } = results[0];
      const mayoria = Math.floor(total_admins / 2) + 1;
      const io = req.app.get('io');

      if (votos_favor >= mayoria) {
        db.query("UPDATE usuarios SET rol = 'admin', solicita_dm = 0, es_dm_nuevo = 0 WHERE id = ?", [candidato_id]);
        db.query("UPDATE votaciones_admin SET estado = 'aprobada' WHERE id = ?", [votacionId]);
        registrarLog({id: 0, nombre: 'SENADO'}, 'CIERRE_VOTACION', `La propuesta para ${candidato_nombre} fue APROBADA.`);
        if (io) { io.emit('actualizacion-senado'); io.emit('actualizacion-usuarios'); }
      } else if (votos_contra >= mayoria) {
        db.query("UPDATE votaciones_admin SET estado = 'rechazada' WHERE id = ?", [votacionId]);
        registrarLog({id: 0, nombre: 'SENADO'}, 'CIERRE_VOTACION', `La propuesta para ${candidato_nombre} fue RECHAZADA.`);
        if (io) io.emit('actualizacion-senado');
      }
      res.json({ mensaje: 'Voto registrado.' });
    });
  });
});

// ✨ HARD RESET DE CONTRASEÑA (CON CONTROL ESTRICTO DE JERARQUÍA)
router.put('/:id/hard-reset', verificarToken, (req, res) => {
  const solicitanteRol = req.usuario.rol;
  const solicitanteId = req.usuario.id;
  const targetId = req.params.id;

  if (solicitanteRol !== 'admin' && solicitanteRol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo los líderes del gremio tienen este poder.' });
  }

  // 1. Buscamos primero al usuario objetivo para evaluar su rol y existencia
  db.query("SELECT id, nombre, rol FROM usuarios WHERE id = ?", [targetId], async (err, resultados) => {
    if (err) {
      console.error("Error al buscar usuario para hard-reset:", err);
      return res.status(500).json({ error: 'Error al consultar los registros del gremio.' });
    }

    if (!resultados || resultados.length === 0) {
      return res.status(404).json({ error: 'El aventurero no fue hallado en los registros del gremio.' });
    }

    const targetUser = resultados[0];
    const targetRol = targetUser.rol;

    // 🛡️ CONTROL DE JERARQUÍA ESTRICTO:
    // - Si el usuario objetivo es 'superadmin', SOLO un 'superadmin' puede restablecerlo.
    if (targetRol === 'superadmin' && solicitanteRol !== 'superadmin') {
      return res.status(403).json({ 
        error: 'Permiso denegado. Solo el Superadministrador puede restablecer la contraseña de una cuenta de Alto Mando Supremo.' 
      });
    }

    // - Si el usuario objetivo es 'admin', SOLO un 'superadmin' puede restablecerlo (un admin no puede resetear a otro admin).
    if (targetRol === 'admin' && solicitanteRol !== 'superadmin' && Number(solicitanteId) !== Number(targetUser.id)) {
      return res.status(403).json({ 
        error: 'Permiso denegado. Solo el Superadministrador puede restablecer la contraseña de otro Administrador.' 
      });
    }

    const defaultPassword = 'Aventurero2026!'; // Contraseña temporal por defecto

    try {
      const hash = await bcrypt.hash(defaultPassword, 10);
      
      db.query(
        "UPDATE usuarios SET password = ?, reset_password_token = NULL, reset_password_expires = NULL WHERE id = ?",
        [hash, targetUser.id],
        (errUpdate) => {
          if (errUpdate) {
            console.error("Error al forzar contraseña:", errUpdate);
            return res.status(500).json({ error: 'Error al forzar la contraseña en la base de datos.' });
          }

          registrarLog(
            req.usuario,
            'HARD_RESET_PASS',
            `Hizo un hard reset a la contraseña de ${targetUser.nombre} (Rol: ${targetRol}, ID: ${targetUser.id}).`
          );

          res.status(200).json({ 
            mensaje: 'Contraseña forjada con éxito', 
            temporal: defaultPassword 
          });
        }
      );
    } catch (error) {
      console.error("Error en hash de hard-reset:", error);
      res.status(500).json({ error: 'Error interno en la magia del servidor.' });
    }
  });
});

// NOTIFICACIONES Y CENSO
router.get('/notificaciones', verificarToken, (req, res) => {
    const sql = "SELECT id, mensaje, fecha FROM notificaciones WHERE usuario_id = ? AND leida = FALSE ORDER BY fecha DESC";
    db.query(sql, [req.usuario.id], (err, resultados) => {
      if (err) return res.status(500).json({ error: 'Error.' });
      res.json(resultados);
    });
  });
  
  router.put('/notificaciones/:id/leida', verificarToken, (req, res) => {
    const sql = "UPDATE notificaciones SET leida = TRUE WHERE id = ? AND usuario_id = ?";
    db.query(sql, [req.params.id, req.usuario.id], (err) => {
      if (err) return res.status(500).json({ error: 'Error.' });
      res.json({ mensaje: 'Leída.' });
    });
  });
  
  router.get('/', verificarToken, (req, res) => {
    if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Denegado.' });
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(2000, parseInt(req.query.limit, 10) || 10));
    const offset = Math.max(0, (page - 1) * limit);
    const clubId = resolverClubAdmin(req);

    let whereClausula = "";
    const paramsCount = [];
    const paramsSelect = [];

    if (clubId && clubId !== 'todos') {
      whereClausula = " WHERE (IFNULL(club_id, 1) = ? OR rol = 'superadmin' OR LOWER(nombre) = 'sterbern' OR LOWER(email) = 'rockzila2011@gmail.com')";
      paramsCount.push(clubId);
      paramsSelect.push(clubId);
    }
    paramsSelect.push(limit, offset);

    db.query(`SELECT COUNT(*) AS total FROM usuarios ${whereClausula}`, paramsCount, (err, countResult) => {
      if (err) {
        console.error('Error al contar usuarios:', err);
        return res.status(500).json({ error: 'Error al obtener usuarios.' });
      }
      const sql = `SELECT id, nombre, nombre_completo, email, rol, IFNULL(club_id, 1) as club_id, avatar, biografia, solicita_dm, es_dm_nuevo, IFNULL(es_beta_tester, 0) as es_beta_tester, telegram_chat_id, DATE_FORMAT(fecha_nacimiento, '%Y-%m-%d') as fecha_nacimiento, TIMESTAMPDIFF(YEAR, fecha_nacimiento, CURDATE()) as edad, IFNULL((SELECT SUM(r.voto) FROM reputacion r JOIN partidas p ON r.partida_id = p.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id = usuarios.id), 0) as honor_total, IFNULL((SELECT SUM(r.voto) FROM reputacion r JOIN partidas p ON r.partida_id = p.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id != usuarios.id), 0) as reputacion_neta FROM usuarios ${whereClausula} ORDER BY nombre ASC LIMIT ? OFFSET ?`;
      db.query(sql, paramsSelect, (err, resultados) => {
        if (err) {
          console.error('Error al listar usuarios:', err);
          return res.status(500).json({ error: 'Error al obtener usuarios.' });
        }
        res.json({ datos: resultados, paginacion: { paginaActual: page, totalPaginas: Math.ceil(countResult[0].total / limit) } });
      });
    });
  });
  
  router.get('/yo', verificarToken, (req, res) => {
    db.query("SELECT id, nombre, nombre_completo, email, rol, IFNULL(club_id, 1) as club_id, avatar, biografia, solicita_dm, es_dm_nuevo, IFNULL(es_beta_tester, 0) as es_beta_tester, telegram_chat_id, DATE_FORMAT(fecha_nacimiento, '%Y-%m-%d') as fecha_nacimiento, TIMESTAMPDIFF(YEAR, fecha_nacimiento, DATE(DATE_SUB(UTC_TIMESTAMP(), INTERVAL 3 HOUR))) as edad, IFNULL((SELECT SUM(r.voto) FROM reputacion r JOIN partidas p ON r.partida_id = p.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id = usuarios.id), 0) as honor_total, IFNULL((SELECT SUM(r.voto) FROM reputacion r JOIN partidas p ON r.partida_id = p.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id != usuarios.id), 0) as reputacion_neta FROM usuarios WHERE id = ?", [req.usuario.id], (err, resultados) => {
      if (err || resultados.length === 0) return res.status(404).json({ error: 'No encontrado.' });
      res.json(resultados[0]);
    });
  });

  // 📱 REGISTRAR PIONERO BETA APP (automático al abrir la app instalada en Google Play / TWA)
  router.post('/marcar-beta-tester', verificarToken, (req, res) => {
    db.query('UPDATE usuarios SET es_beta_tester = 1 WHERE id = ?', [req.usuario.id], (err) => {
      if (err) {
        console.error('Error marcando beta tester:', err);
        return res.status(500).json({ error: 'No se pudo registrar el estado Beta Tester.' });
      }
      res.json({ ok: true, es_beta_tester: true });
    });
  });

  // 📱 TOGGLE MANUAL BETA TESTER (Solo Admins / Superadmin)
  router.put('/:id/beta-tester', verificarToken, (req, res) => {
    if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
      return res.status(403).json({ error: 'Solo administradores pueden modificar el estado Beta Tester.' });
    }
    const activo = req.body?.activo ? 1 : 0;
    db.query('UPDATE usuarios SET es_beta_tester = ? WHERE id = ?', [activo, req.params.id], (err) => {
      if (err) return res.status(500).json({ error: 'No se pudo actualizar.' });
      res.json({ ok: true, es_beta_tester: Boolean(activo) });
    });
  });


  // ✨ MEDALLAS Y LOGROS DEL AVENTURERO (100% RETROACTIVO)
  router.get('/:id/logros', verificarToken, async (req, res) => {
    const idUsuario = req.params.id === 'yo' ? req.usuario.id : parseInt(req.params.id, 10);
    const clubId = req.query.club_id;
    if (!idUsuario || isNaN(idUsuario)) {
      return res.status(400).json({ error: 'ID de aventurero no válido.' });
    }

    try {
      const dataLogros = await calcularLogrosUsuario(idUsuario, db, clubId);
      if (!dataLogros) {
        return res.status(404).json({ error: 'Aventurero no encontrado.' });
      }
      res.json(dataLogros);
    } catch (err) {
      console.error('Error al obtener logros:', err);
      res.status(500).json({ error: 'Error del servidor al calcular logros.' });
    }
  });

  // ✨ PERFIL PÚBLICO DE CUALQUIER USUARIO
  router.get('/:id/perfil_publico', verificarToken, (req, res) => {
    const idObj = req.params.id;
    const clubId = req.query.club_id;

    let honorSql = `(SELECT IFNULL(SUM(r.voto), 0) FROM reputacion r JOIN partidas p ON r.partida_id = p.id JOIN eventos e ON p.evento_id = e.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id = usuarios.id`;
    let repSql = `(SELECT IFNULL(SUM(r.voto), 0) FROM reputacion r JOIN partidas p ON r.partida_id = p.id JOIN eventos e ON p.evento_id = e.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id != usuarios.id`;
    if (clubId && clubId !== 'todos') {
      honorSql += ` AND IFNULL(e.club_id, 1) = ${db.escape(clubId)}`;
      repSql += ` AND IFNULL(e.club_id, 1) = ${db.escape(clubId)}`;
    }
    honorSql += `) as honor_total`;
    repSql += `) as reputacion_neta`;

    const sqlPerfil = `
      SELECT id, nombre, rol, avatar, biografia, IFNULL(club_id, 1) as club_id, IFNULL(es_beta_tester, 0) as es_beta_tester,
      ${honorSql},
      ${repSql}
      FROM usuarios WHERE id = ?`;

    db.query(sqlPerfil, [idObj], (err, resPerfil) => {
      if (err || resPerfil.length === 0) return res.status(404).json({ error: 'Aventurero no encontrado.' });
      
      const usuarioPublico = resPerfil[0];
      
      // Obtener mesas que dirigió
      let sqlDirigiendo = `
        SELECT p.id, p.titulo, p.etiqueta, e.nombre as evento_nombre, DATE_FORMAT(e.fecha, '%Y-%m-%d') as evento_fecha, e.estado as evento_estado 
        FROM partidas p JOIN eventos e ON p.evento_id = e.id WHERE p.dungeon_master_id = ?
      `;
      const paramsDirigiendo = [idObj];
      if (clubId && clubId !== 'todos') {
        sqlDirigiendo += " AND IFNULL(e.club_id, 1) = ?";
        paramsDirigiendo.push(clubId);
      }
      sqlDirigiendo += " ORDER BY e.fecha DESC";

      // Obtener mesas que jugó
      let sqlJugando = `
        SELECT p.id, p.titulo, p.etiqueta, e.nombre as evento_nombre, DATE_FORMAT(e.fecha, '%Y-%m-%d') as evento_fecha, e.estado as evento_estado 
        FROM inscripciones i JOIN partidas p ON i.partida_id = p.id JOIN eventos e ON p.evento_id = e.id WHERE i.usuario_id = ?
      `;
      const paramsJugando = [idObj];
      if (clubId && clubId !== 'todos') {
        sqlJugando += " AND IFNULL(e.club_id, 1) = ?";
        paramsJugando.push(clubId);
      }
      sqlJugando += " ORDER BY e.fecha DESC";
      
      db.query(sqlDirigiendo, paramsDirigiendo, (err2, dirigiendo) => {
        if (err2) return res.status(500).json({ error: 'Error cargando crónicas.' });
        
        db.query(sqlJugando, paramsJugando, (err3, jugando) => {
          if (err3) return res.status(500).json({ error: 'Error cargando crónicas.' });
          
          let sqlTags = `SELECT r.etiqueta, COUNT(*) as cantidad, (p.dungeon_master_id = r.evaluado_id) as es_dm FROM reputacion r JOIN partidas p ON r.partida_id = p.id JOIN eventos e ON p.evento_id = e.id WHERE r.evaluado_id = ?`;
          const paramsTags = [idObj];
          if (clubId && clubId !== 'todos') {
            sqlTags += " AND IFNULL(e.club_id, 1) = ?";
            paramsTags.push(clubId);
          }
          sqlTags += " GROUP BY r.etiqueta, es_dm ORDER BY cantidad DESC LIMIT 3";

          db.query(sqlTags, paramsTags, async (err4, topTags) => {
            let dataLogros = null;
            try {
              dataLogros = await calcularLogrosUsuario(idObj, db, clubId);
            } catch (errLogros) {
              console.error('Error calculando logros para perfil público:', errLogros);
            }

            res.json({
              ...usuarioPublico,
              dirigiendo: dirigiendo || [],
              jugando: jugando || [],
              topTags: err4 ? [] : topTags,
              logros: dataLogros
            });
          });
        });
      });
    });
  });

  // ✨ HONOR: Dar honor a un DM por una partida
  router.post('/honor', verificarToken, (req, res) => {
    const { dm_id, partida_id, mensaje } = req.body;
    const jugador_id = req.usuario.id;

    if (!dm_id || !partida_id) return res.status(400).json({ error: 'Datos incompletos.' });
    if (dm_id === jugador_id) return res.status(400).json({ error: 'No puedes darte honor a ti mismo.' });

    // Validar que el jugador efectivamente jugó esa partida
    db.query("SELECT * FROM inscripciones WHERE usuario_id = ? AND partida_id = ?", [jugador_id, partida_id], (err, insc) => {
      if (err) return res.status(500).json({ error: 'Error al verificar inscripción.' });
      if (insc.length === 0) return res.status(403).json({ error: 'No participaste en esta aventura.' });

      const sql = "INSERT INTO honor_dm (dm_id, jugador_id, partida_id, mensaje) VALUES (?, ?, ?, ?)";
      db.query(sql, [dm_id, jugador_id, partida_id, mensaje || ''], (err2) => {
        if (err2) {
          if (err2.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Ya otorgaste honor a este DM en esta partida.' });
          console.error(err2);
          return res.status(500).json({ error: 'Error al otorgar honor.' });
        }
        
        db.query("SELECT nombre FROM usuarios WHERE id = ?", [dm_id], (err3, dmInfo) => {
          const nombreDM = dmInfo[0] ? dmInfo[0].nombre : 'un Dungeon Master';
          registrarLog(req.usuario, 'OTORGAR_HONOR', `Le otorgó honor a ${nombreDM}.`);
        });

        res.json({ mensaje: '¡Honor otorgado con éxito!' });
      });
    });
  });

  // ✨ HONOR: Obtener la lista de partidas a las que el usuario ya dio honor
  router.get('/honor-otorgado', verificarToken, (req, res) => {
    db.query("SELECT partida_id FROM honor_dm WHERE jugador_id = ?", [req.usuario.id], (err, resultados) => {
      if (err) return res.status(500).json({ error: 'Error.' });
      // Devolver un array simple con los IDs de las partidas
      res.json(resultados.map(r => r.partida_id));
    });
  });


// GET RANKING (SALON DE LA FAMA)
router.get('/ranking/salon-fama', verificarToken, (req, res) => {
    const clubId = req.query.club_id;

    let honorSql = `(SELECT IFNULL(SUM(r.voto), 0) FROM reputacion r JOIN partidas p ON r.partida_id = p.id JOIN eventos e ON p.evento_id = e.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id = usuarios.id`;
    let repSql = `(SELECT IFNULL(SUM(r.voto), 0) FROM reputacion r JOIN partidas p ON r.partida_id = p.id JOIN eventos e ON p.evento_id = e.id WHERE r.evaluado_id = usuarios.id AND p.dungeon_master_id != usuarios.id`;
    if (clubId && clubId !== 'todos') {
      honorSql += ` AND IFNULL(e.club_id, 1) = ${db.escape(clubId)}`;
      repSql += ` AND IFNULL(e.club_id, 1) = ${db.escape(clubId)}`;
    }
    honorSql += `) as honor_total`;
    repSql += `) as reputacion_neta`;

    let sql = `
      SELECT 
        id, 
        nombre, 
        nombre_completo,
        rol, 
        avatar, 
        IFNULL(es_beta_tester, 0) as es_beta_tester,
        IFNULL(club_id, 1) as club_id,
        ${honorSql}, 
        ${repSql}
      FROM usuarios
    `;
    const params = [];
    if (clubId && clubId !== 'todos') {
      sql += " WHERE (IFNULL(club_id, 1) = ? OR rol = 'superadmin' OR LOWER(nombre) = 'sterbern' OR LOWER(email) = 'rockzila2011@gmail.com')";
      params.push(clubId);
    }
    
    db.query(sql, params, (err, resultados) => {
        if (err) return res.status(500).json({ error: 'Error al consultar el ranking.' });
        
        // Separar y ordenar
        const masters = resultados
            .filter(u => u.rol === 'dm' || u.rol === 'admin' || u.rol === 'superadmin')
            .sort((a, b) => b.honor_total - a.honor_total);
            
        const jugadores = resultados
            .sort((a, b) => b.reputacion_neta - a.reputacion_neta);

        res.json({ masters, jugadores });
    });
});


// Helper para validar si un usuario puede gestionar bloqueos (DM, Admin, Superadmin o Instructor de Taller)
const puedeGestionarBloqueos = (usuario, callback) => {
  if (usuario.rol === 'dm' || usuario.rol === 'admin' || usuario.rol === 'superadmin') {
    return callback(true);
  }
  db.query('SELECT id FROM talleres_cursos WHERE instructor_id = ? LIMIT 1', [usuario.id], (err, r) => {
    if (!err && r && r.length > 0) return callback(true);
    return callback(false);
  });
};

// ✨ NUEVO: VER LISTA DE BLOQUEADOS (DM, Admin, Superadmin o Instructor)
router.get('/bloqueos', verificarToken, (req, res) => {
  puedeGestionarBloqueos(req.usuario, (autorizado) => {
    if (!autorizado) {
      return res.status(403).json({ error: 'Solo los Directores de Juego e Instructores pueden consultar su lista de restricciones.' });
    }
    const dmId = req.usuario.id;

    const sql = `
      SELECT u.id, u.nombre, COALESCE(u.nombre_completo, u.nombre) AS nombre_completo, u.avatar, u.email 
      FROM bloqueos_jugadores b
      JOIN usuarios u ON b.jugador_id = u.id
      WHERE b.dm_id = ?
      ORDER BY u.nombre ASC
    `;

    db.query(sql, [dmId], (err, resultados) => {
      if (err) return res.status(500).json({ error: 'Error al cargar bloqueos.' });
      res.json(resultados);
    });
  });
});

// ✨ NUEVO: BLOQUEAR JUGADOR (DM, Admin, Superadmin o Instructor)
router.post('/bloqueos', verificarToken, (req, res) => {
  puedeGestionarBloqueos(req.usuario, (autorizado) => {
    if (!autorizado) {
      return res.status(403).json({ error: 'Solo los Directores de Juego e Instructores pueden configurar restricciones.' });
    }

    const dmId = req.usuario.id;
    const { jugador_id, motivo } = req.body;
    
    if (dmId === parseInt(jugador_id)) return res.status(400).json({ error: 'No puedes bloquearte a ti mismo.' });

    const textoMotivo = (motivo && typeof motivo === 'string' && motivo.trim() !== '') ? motivo.trim() : null;

    const sqlConMotivo = 'INSERT INTO bloqueos_jugadores (dm_id, jugador_id, motivo) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE motivo = VALUES(motivo)';
    db.query(sqlConMotivo, [dmId, jugador_id, textoMotivo], (err) => {
      if (err) {
        // Fallback por si la columna motivo aún no fue creada en MySQL
        db.query('INSERT IGNORE INTO bloqueos_jugadores (dm_id, jugador_id) VALUES (?, ?)', [dmId, jugador_id], (err2) => {
          if (err2) return res.status(500).json({ error: 'Error al agregar a la lista de no deseados.' });
          res.json({ mensaje: 'Jugador añadido a tu lista de no deseados.' });
        });
        return;
      }
      res.json({ mensaje: 'Jugador añadido a tu lista de no deseados.' });
    });
  });
});

// ✨ NUEVO: DESBLOQUEAR JUGADOR (DM, Admin, Superadmin o Instructor)
router.delete('/bloqueos/:jugador_id', verificarToken, (req, res) => {
  puedeGestionarBloqueos(req.usuario, (autorizado) => {
    if (!autorizado) {
      return res.status(403).json({ error: 'Acceso no autorizado.' });
    }

    const dmId = req.usuario.id;
    const jugadorId = req.params.jugador_id;

    db.query('DELETE FROM bloqueos_jugadores WHERE dm_id = ? AND jugador_id = ?', [dmId, jugadorId], (err, resultado) => {
      if (err) return res.status(500).json({ error: 'Error al quitar de la lista de no deseados.' });
      res.json({ mensaje: 'Jugador removido de la lista.' });
    });
  });
});


// =========================================================================
// ⚠️ GESTIÓN DE SANCIONES, ASISTENCIAS E INDULTOS (Solo Administradores)
// =========================================================================

// 1. Listar aventureros con métricas de asistencia y estado de sanción
router.get('/sanciones/listado', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Acceso denegado. Solo el Alto Mando puede gestionar sanciones.' });
  }

  const clubId = req.query.club_id;

  try {
    let sqlUsuarios = `
      SELECT 
        u.id, 
        u.nombre, 
        u.nombre_completo, 
        u.email, 
        u.rol, 
        u.avatar, 
        u.telegram_chat_id,
        IFNULL(u.club_id, 1) as club_id,
        COUNT(CASE WHEN i.asistencia = 'ausente' THEN 1 END) as total_ausencias,
        COUNT(CASE WHEN i.asistencia = 'presente' THEN 1 END) as total_presentes,
        COUNT(CASE WHEN i.asistencia = 'justificado' THEN 1 END) as total_justificadas,
        COUNT(i.id) as total_inscripciones
      FROM usuarios u
      LEFT JOIN inscripciones i ON u.id = i.usuario_id
      LEFT JOIN partidas p ON i.partida_id = p.id
      LEFT JOIN eventos e ON p.evento_id = e.id
    `;
    const paramsUsuarios = [];
    if (clubId && clubId !== 'todos') {
      sqlUsuarios += " WHERE IFNULL(u.club_id, 1) = ?";
      paramsUsuarios.push(clubId);
    }
    sqlUsuarios += " GROUP BY u.id";
    const [usuarios] = await db.promise().query(sqlUsuarios, paramsUsuarios);

    let sqlHistorial = `
      SELECT i.usuario_id, i.asistencia, e.id as evento_id, e.fecha, e.nombre as evento_nombre
      FROM inscripciones i
      JOIN partidas p ON i.partida_id = p.id
      JOIN eventos e ON p.evento_id = e.id
      WHERE e.estado = 'Finalizado' AND i.asistencia IN ('presente', 'ausente')
    `;
    const paramsHistorial = [];
    if (clubId && clubId !== 'todos') {
      sqlHistorial += " AND IFNULL(e.club_id, 1) = ?";
      paramsHistorial.push(clubId);
    }
    sqlHistorial += " ORDER BY e.fecha DESC, p.id DESC";
    const [historial] = await db.promise().query(sqlHistorial, paramsHistorial);

    const historialPorUsuario = {};
    for (const h of historial) {
      if (!historialPorUsuario[h.usuario_id]) {
        historialPorUsuario[h.usuario_id] = [];
      }
      historialPorUsuario[h.usuario_id].push(h);
    }

    const resultado = usuarios.map(u => {
      const asistenciasRecientes = historialPorUsuario[u.id] || [];
      let ausenciasConsecutivas = 0;
      for (const reg of asistenciasRecientes) {
        if (reg.asistencia === 'ausente') {
          ausenciasConsecutivas++;
        } else {
          break;
        }
      }

      const estaSancionado = ausenciasConsecutivas >= 2;

      return {
        id: u.id,
        nombre: u.nombre,
        nombre_completo: u.nombre_completo,
        email: u.email,
        rol: u.rol,
        avatar: u.avatar,
        telegram_chat_id: u.telegram_chat_id,
        total_ausencias: Number(u.total_ausencias) || 0,
        total_presentes: Number(u.total_presentes) || 0,
        total_justificadas: Number(u.total_justificadas) || 0,
        total_inscripciones: Number(u.total_inscripciones) || 0,
        ausencias_consecutivas: ausenciasConsecutivas,
        esta_sancionado: estaSancionado
      };
    });

    resultado.sort((a, b) => {
      if (a.esta_sancionado !== b.esta_sancionado) return b.esta_sancionado ? -1 : 1;
      if (a.ausencias_consecutivas !== b.ausencias_consecutivas) return b.ausencias_consecutivas - a.ausencias_consecutivas;
      if (a.total_ausencias !== b.total_ausencias) return b.total_ausencias - a.total_ausencias;
      return a.nombre.localeCompare(b.nombre);
    });

    res.json(resultado);
  } catch (error) {
    console.error('Error al listar sanciones:', error);
    res.status(500).json({ error: 'Error del servidor al obtener listado de sanciones.' });
  }
});

// 2. Historial de asistencia detallado de un usuario
router.get('/:id/historial-asistencia', verificarToken, async (req, res) => {
  const usuarioId = parseInt(req.params.id, 10);
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin' && req.usuario.id !== usuarioId) {
    return res.status(403).json({ error: 'Acceso denegado.' });
  }

  try {
    const [usuarios] = await db.promise().query(
      "SELECT id, nombre, nombre_completo, email, rol, avatar, telegram_chat_id FROM usuarios WHERE id = ?",
      [usuarioId]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({ error: 'Aventurero no encontrado.' });
    }

    const sqlHistorial = `
      SELECT 
        i.id as inscripcion_id,
        i.usuario_id,
        i.partida_id,
        i.asistencia,
        i.estado as estado_inscripcion,
        p.titulo as partida_titulo,
        p.sistema as partida_sistema,
        dm.id as dm_id,
        dm.nombre as dm_nombre,
        e.id as evento_id,
        e.nombre as evento_nombre,
        e.estado as evento_estado,
        DATE_FORMAT(e.fecha, '%Y-%m-%d') as evento_fecha,
        r.id as reputacion_id,
        r.voto as deshonor_voto,
        r.etiqueta as deshonor_etiqueta
      FROM inscripciones i
      JOIN partidas p ON i.partida_id = p.id
      JOIN eventos e ON p.evento_id = e.id
      LEFT JOIN usuarios dm ON p.dungeon_master_id = dm.id
      LEFT JOIN reputacion r ON (r.evaluado_id = i.usuario_id AND r.partida_id = p.id AND r.etiqueta = 'Falta sin aviso')
      WHERE i.usuario_id = ?
      ORDER BY e.fecha DESC, p.id DESC
    `;

    const [historial] = await db.promise().query(sqlHistorial, [usuarioId]);

    res.json({
      usuario: usuarios[0],
      historial: historial || []
    });
  } catch (error) {
    console.error('Error al obtener historial de asistencia:', error);
    res.status(500).json({ error: 'Error del servidor al obtener historial de asistencia.' });
  }
});

// 3. Justificar / Indultar una inasistencia específica
router.put('/sanciones/justificar', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo los administradores pueden otorgar indultos o justificar faltas.' });
  }

  const { inscripcion_id, usuario_id, partida_id, motivo } = req.body;

  try {
    let sqlBusqueda = `
      SELECT i.id, i.usuario_id, i.partida_id, i.asistencia, 
             u.nombre as usuario_nombre, u.telegram_chat_id, 
             p.titulo as partida_titulo, e.nombre as evento_nombre
      FROM inscripciones i
      JOIN usuarios u ON i.usuario_id = u.id
      JOIN partidas p ON i.partida_id = p.id
      JOIN eventos e ON p.evento_id = e.id
    `;
    let params = [];

    if (inscripcion_id) {
      sqlBusqueda += " WHERE i.id = ?";
      params = [inscripcion_id];
    } else if (usuario_id && partida_id) {
      sqlBusqueda += " WHERE i.usuario_id = ? AND i.partida_id = ?";
      params = [usuario_id, partida_id];
    } else {
      return res.status(400).json({ error: 'Se requiere inscripcion_id o usuario_id y partida_id.' });
    }

    const [inscripciones] = await db.promise().query(sqlBusqueda, params);
    if (inscripciones.length === 0) {
      return res.status(404).json({ error: 'Inscripción no encontrada.' });
    }

    const inscripcion = inscripciones[0];

    // Actualizar estado de asistencia a 'justificado'
    await db.promise().query(
      "UPDATE inscripciones SET asistencia = 'justificado' WHERE id = ?",
      [inscripcion.id]
    );

    // Retirar deshonor automático por falta sin aviso
    await db.promise().query(
      "DELETE FROM reputacion WHERE evaluado_id = ? AND partida_id = ? AND etiqueta = 'Falta sin aviso'",
      [inscripcion.usuario_id, inscripcion.partida_id]
    );

    // Registrar en la Bitácora
    const motivoTexto = (motivo && motivo.trim()) ? motivo.trim() : 'Justificación administrativa del Consejo';
    registrarLog(
      req.usuario,
      'JUSTIFICAR_FALTA',
      `Indulto concedido a ${inscripcion.usuario_nombre} en la mesa "${inscripcion.partida_titulo}" (${inscripcion.evento_nombre}). Motivo: ${motivoTexto}`
    );

    // Notificación in-app
    const mensajeNotif = `⚖️ El Alto Mando del Gremio ha justificado tu inasistencia en la mesa "${inscripcion.partida_titulo}". Se ha retirado la penalización de deshonor y tu derecho a inscripción ha sido restituido.${motivo ? ` Motivo: "${motivo}".` : ''}`;
    await db.promise().query(
      "INSERT INTO notificaciones (usuario_id, mensaje) VALUES (?, ?)",
      [inscripcion.usuario_id, mensajeNotif]
    );

    // 🔔 Notificación Push de indulto
    enviarPushAUsuarios([inscripcion.usuario_id], {
      titulo: '⚖️ Indulto Concedido por el Gremio',
      cuerpo: `Tu inasistencia en "${inscripcion.partida_titulo}" fue justificada. Se retiró el deshonor y ya podés volver a anotarte.`,
      url: '/'
    });

    // Emisión de Sockets
    const io = req.app.get('io');
    if (io) {
      io.emit('actualizacion-sanciones');
      io.emit('actualizacion-usuarios');
      io.emit('actualizacion-notificaciones');
      io.emit('actualizacion-mesas');
    }

    res.json({ 
      mensaje: `Inasistencia en "${inscripcion.partida_titulo}" justificada con éxito para ${inscripcion.usuario_nombre}. Se ha retirado el deshonor.` 
    });
  } catch (error) {
    console.error('Error al justificar inasistencia:', error);
    res.status(500).json({ error: 'Error del servidor al justificar inasistencia.' });
  }
});

// 4. Indulto Total (perdonar todas las ausencias pendientes de un aventurero)
router.put('/sanciones/indulto-total', verificarToken, async (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
    return res.status(403).json({ error: 'Solo los administradores pueden otorgar un indulto total.' });
  }

  const { usuario_id, motivo } = req.body;
  if (!usuario_id) return res.status(400).json({ error: 'usuario_id es requerido.' });

  try {
    const [usuarios] = await db.promise().query(
      "SELECT id, nombre, telegram_chat_id FROM usuarios WHERE id = ?",
      [usuario_id]
    );

    if (usuarios.length === 0) {
      return res.status(404).json({ error: 'Aventurero no encontrado.' });
    }

    const usuario = usuarios[0];
    const motivoTexto = (motivo && motivo.trim()) ? motivo.trim() : 'Indulto general otorgado por el Alto Mando';

    // Cambiar todas las inasistencias 'ausente' a 'justificado'
    const [resUpdate] = await db.promise().query(
      "UPDATE inscripciones SET asistencia = 'justificado' WHERE usuario_id = ? AND asistencia = 'ausente'",
      [usuario_id]
    );

    // Eliminar todas las sanciones de deshonor por falta
    await db.promise().query(
      "DELETE FROM reputacion WHERE evaluado_id = ? AND etiqueta = 'Falta sin aviso'",
      [usuario_id]
    );

    // Bitácora
    registrarLog(
      req.usuario,
      'INDULTO_TOTAL',
      `Indulto total concedido a ${usuario.nombre} (${resUpdate.affectedRows} faltas justificadas). Motivo: ${motivoTexto}`
    );

    // Notificación in-app
    const msgNotif = `⚖️ ¡El Alto Mando del Gremio ha concedido un Indulto Total a tu favor! Todas tus inasistencias previas han sido justificadas, tu honor ha sido limpiado y quedas plenamente habilitado para unirte a nuevas aventuras.${motivo ? ` Motivo: "${motivo}".` : ''}`;
    await db.promise().query(
      "INSERT INTO notificaciones (usuario_id, mensaje) VALUES (?, ?)",
      [usuario_id, msgNotif]
    );

    // 🔔 Notificación Push de Indulto Total
    enviarPushAUsuarios([usuario_id], {
      titulo: '⚖️ ¡Indulto Total Concedido!',
      cuerpo: `El Alto Mando justificó tus inasistencias previas (${motivoTexto}). Quedás habilitado para próximas jornadas.`,
      url: '/'
    });

    // Sockets
    const io = req.app.get('io');
    if (io) {
      io.emit('actualizacion-sanciones');
      io.emit('actualizacion-usuarios');
      io.emit('actualizacion-notificaciones');
      io.emit('actualizacion-mesas');
    }

    res.json({
      mensaje: `Indulto total concedido a ${usuario.nombre}. Se justificaron ${resUpdate.affectedRows} inasistencias.`
    });
  } catch (error) {
    console.error('Error al aplicar indulto total:', error);
    res.status(500).json({ error: 'Error del servidor al aplicar indulto total.' });
  }
});

module.exports = router;
