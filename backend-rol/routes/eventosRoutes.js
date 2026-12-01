const express = require('express');
const router = express.Router();
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');
const { emitirAClub } = require('../utils/socketNotifier');

// ✨ FUNCIÓN DEL ESCRIBA: REGISTRO EN LA BITÁCORA
const registrarLog = (usuario, accion, descripcion) => {
  const sql = "INSERT INTO logs_actividad (usuario_id, nombre_usuario, accion, descripcion) VALUES (?, ?, ?, ?)";
  db.query(sql, [usuario.id, usuario.nombre, accion, descripcion], (err) => {
    if (err) console.error("âŒ Error en bitácora:", err);
  });
};

// 1. Obtener todos los eventos (Con actualización de estados y formateo de fecha SEGURO)
router.get('/', (req, res) => {
  // Ajuste para Argentina (UTC-3) para la lógica de comparación de estados
  const tzOffset = -3 * 60 * 60 * 1000; 
  const ahoraArg = new Date(Date.now() + tzOffset).toISOString().slice(0, 19).replace('T', ' ');

  const sqlUpdate = `
    UPDATE eventos 
    SET estado = CASE 
      WHEN CAST(CONCAT(DATE(fecha), ' ', hora_fin) AS DATETIME) <= ? THEN 'Finalizado'
      WHEN CAST(CONCAT(DATE(fecha), ' ', hora_inicio) AS DATETIME) <= ? THEN 'En Curso'
      ELSE 'Proximo'
    END
    WHERE estado IN ('Proximo', 'En Curso')
  `;

  db.query(sqlUpdate, [ahoraArg, ahoraArg], (err) => {
    if (err) console.error("Error actualizando el reloj del gremio:", err);
    
    // ✨ FILTRADO POR CLUB Y METADATOS DE COMUNIDAD + LUGAR
    let sqlSelect = `
      SELECT 
        e.id, IFNULL(e.club_id, 1) as club_id, e.nombre, e.descripcion, 
        DATE_FORMAT(e.fecha, '%Y-%m-%d') as fecha, 
        e.hora_inicio, e.hora_fin, e.estado, e.lugar, e.ciudad, e.lugar_id,
        e.cupo_rol, e.cupo_juegos_mesa, e.cupo_escape_room,
        c.nombre as club_nombre, c.slug as club_slug, c.ciudad as club_ciudad, c.provincia as club_provincia,
        l.direccion as lugar_direccion, l.maps_url as lugar_maps_url, l.notas as lugar_notas,
        (SELECT COUNT(*) FROM partidas WHERE evento_id = e.id AND etiqueta != 'Juegos de Mesa') as mesas_rol_actuales,
        (SELECT COUNT(*) FROM partidas WHERE evento_id = e.id AND etiqueta = 'Juegos de Mesa') as mesas_juegos_actuales,
        (SELECT COUNT(*) FROM escape_rooms WHERE evento_id = e.id) as salas_escape_actuales
      FROM eventos e
      LEFT JOIN clubes c ON e.club_id = c.id
      LEFT JOIN lugares l ON e.lugar_id = l.id
    `;

    const params = [];
    if (req.query.club_id && req.query.club_id !== 'todos') {
      sqlSelect += " WHERE e.club_id = ?";
      params.push(req.query.club_id);
    }
    sqlSelect += " ORDER BY e.fecha DESC";

    db.query(sqlSelect, params, (err, resultados) => {
      if (err) return res.status(500).json({ error: 'Error leyendo los eventos' });
      res.json(resultados);
    });
  });
});

const { enviarMensajeAlCanal } = require('../utils/telegram');
const { verificarRachaDM } = require('../utils/verificarRachaDM');

// 2. Crear un nuevo evento (Solo Admins)
router.post('/', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Solo Admins.' });
  
  let { 
    club_id, 
    nombre, 
    descripcion, 
    fecha, 
    hora_inicio = '16:00', 
    hora_fin = '20:00',
    lugar = '',
    ciudad = '',
    lugar_id = null,
    cupo_rol = null,
    cupo_juegos_mesa = null,
    cupo_escape_room = null
  } = req.body;
  
  // 🛡️ Aislamiento multi-sede: un admin local solo puede crear eventos en su propia sede
  const idClub = req.usuario.rol === 'superadmin'
    ? (parseInt(club_id, 10) || req.usuario.club_id || 1)
    : (req.usuario.club_id || 1);

  const lugarIdNum = lugar_id ? parseInt(lugar_id, 10) : null;

  // Limpiamos la fecha por si viene con barras / la pasamos a guiones -
  const fechaLimpia = fecha.replace(/\//g, '-');

  const sqlInsert = 'INSERT INTO eventos (club_id, nombre, descripcion, fecha, hora_inicio, hora_fin, estado, lugar, ciudad, lugar_id, cupo_rol, cupo_juegos_mesa, cupo_escape_room) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
  
  db.query(sqlInsert, [idClub, nombre, descripcion, fechaLimpia, hora_inicio, hora_fin, 'Proximo', lugar, ciudad, Number.isInteger(lugarIdNum) ? lugarIdNum : null, cupo_rol || null, cupo_juegos_mesa || null, cupo_escape_room || null], (err) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Error al convocar el evento.' });
    }
    
    // ✨ REGISTRO EN BITÁCORA
    registrarLog(req.usuario, 'CREAR_EVENTO', `Ha convocado una nueva jornada: "${nombre}" para el ${fechaLimpia}.`);

    // ✨ WEBSOCKETS: Avisar a todos que hay un nuevo evento
    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-eventos', { club_id: typeof idClub !== 'undefined' ? idClub : (req.body.club_id || 1) }, typeof idClub !== 'undefined' ? idClub : (req.body.club_id || null));
    
    // ✨ ANUNCIO EN TELEGRAM (Canal) - Mensaje 1 (Detalles del evento, Inmediato)
    const hInicio = hora_inicio ? hora_inicio.substring(0, 5) : '15:00';
    const hFin = hora_fin ? hora_fin.substring(0, 5) : '20:30';

    const mensajeEvento = `📅 <b>¡Nueva Jornada Convocada!</b>\n\n` +
      `⚔️ <b>${nombre}</b>\n` +
      `📝 <i>"${descripcion}"</i>\n\n` +
      `🗓️ <b>Fecha:</b> ${fechaLimpia}\n` +
      `⏱ <b>Horario:</b> ${hInicio} a ${hFin}\n` +
      `📍 <b>Lugar:</b> ${lugar}, ${ciudad}\n\n` +
      `🔮 ¡Regístrate en el portal y asegura tu lugar!`;
      
    enviarMensajeAlCanal(mensajeEvento);

    // ✨ ANUNCIO EN TELEGRAM (Canal) - Mensaje 2 (Convocatoria DMs, a los 5 minutos)
    const mensajeConvocatoria = `⚔️ <b>Convocatoria de Narradores</b> ⚔️\n\n` +
      `Buscamos narradores y cronistas de cualquier sistema:\n` +
      `🎲 Pampa Primigenia, Call of Cthulhu, Vampiro, Alien etc.\n` +
      `🎭 Mesas para principiantes o avanzadas.\n` +
      `⌛ Cada master decide a qué hora realiza su mesa. Siéntete libre de ponerte en contacto con tu grupo y llegar dentro del horario que disponemos.\n\n` +
      `¡Gracias por hacer parte de esta hermosa comunidad!.\n\n` +
      `👉 Puedes registrar tu aventura o crónica en:\n` +
      `https://rollapampa.org/\n` +
      `🔴 Puedes crear tu mesa hasta 24 horas antes del evento. Y puedes sumarte como aventurero hasta 1 hora antes del evento.\n\n` +
      `Nos vemos en la mesa. ✨`;

    // 5 minutos = 300,000 milisegundos
    setTimeout(() => {
      enviarMensajeAlCanal(mensajeConvocatoria);
    }, 300000);

    res.status(201).json({ mensaje: '¡Evento convocado con éxito!' });
  });
});

// 3. Obtener partidas de un evento específico (✨ CON SISTEMA DE NIVEL PARA DMs Y SEGURIDAD DE MESAS PRIVADAS)
router.get('/:id/partidas', verificarToken, (req, res) => {
  const sql = `
    SELECT 
      p.id, p.evento_id, p.dungeon_master_id, p.titulo, p.descripcion, p.requisitos, 
      p.sistema, p.sistema_id, s.nombre AS sistema_db_nombre, s.imagen AS sistema_imagen,
      p.cupo, p.turno, p.estado, p.etiqueta, p.apta_novatos, p.para_infancias, p.clasificacion_edad, p.materiales_pedidos, p.continuacion_de_id,
      IF(p.codigo_privado IS NOT NULL AND p.codigo_privado != '', 1, 0) AS es_privada,
      IF(p.dungeon_master_id = ?, p.codigo_privado, NULL) AS codigo_privado,
      u.nombre AS dmNombre, u.nombre_completo AS dm_nombre_completo, 
      (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND (estado != 'espera' OR estado IS NULL)) AS jugadoresIniciales,
      (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND estado = 'espera') AS suplentesIniciales,
      (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND usuario_id = ? AND (estado != 'espera' OR estado IS NULL)) AS anotadoInicialmente,
      (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND usuario_id = ? AND estado = 'espera') AS enEsperaInicialmente,
      (SELECT estado FROM inscripciones WHERE partida_id = p.id AND usuario_id = ?) AS mi_estado,
      (1 + (
        SELECT COUNT(*) 
        FROM partidas ph 
        JOIN eventos eh ON ph.evento_id = eh.id 
        WHERE ph.dungeon_master_id = p.dungeon_master_id AND eh.estado = 'Finalizado'
      )) AS dm_nivel,
      (SELECT COUNT(p2.id) FROM partidas p2 JOIN eventos e2 ON p2.evento_id = e2.id WHERE p2.dungeon_master_id = p.dungeon_master_id AND e2.estado = 'Finalizado') AS dm_honor,
      IFNULL((SELECT SUM(r.voto) FROM reputacion r JOIN partidas p2 ON r.partida_id = p2.id WHERE r.evaluado_id = p.dungeon_master_id AND p2.dungeon_master_id = p.dungeon_master_id), 0) AS dm_honor_votos,
      IFNULL((SELECT SUM(r.voto) FROM reputacion r JOIN partidas p2 ON r.partida_id = p2.id WHERE r.evaluado_id = p.dungeon_master_id AND p2.dungeon_master_id != p.dungeon_master_id), 0) AS dm_reputacion_neta
    FROM partidas p 
    JOIN usuarios u ON p.dungeon_master_id = u.id
    LEFT JOIN sistemas s ON p.sistema_id = s.id 
    WHERE p.evento_id = ? 
  `;
  db.query(sql, [req.usuario.id, req.usuario.id, req.usuario.id, req.usuario.id, req.params.id], (err, resultados) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Error al consultar las mesas.' });
    }
    
    // Hacemos que si hay un sistema_id, mande el nombre de la BD, si no, que mande el string libre
    const formateados = resultados.map(r => ({
      ...r,
      sistema: r.sistema_db_nombre || r.sistema,
      sistema_imagen: r.sistema_imagen || null
    }));

    res.json(formateados);
  });
});

// 4. Crear una mesa en un evento (✨ ACTUALIZADO PARA JUEGOS DE MESA Y SEGURIDAD MÁXIMA)
router.post('/:id/partidas', verificarToken, (req, res) => {
  const eventoId = req.params.id;
  const usuarioId = req.usuario.id;
  const rolUsuario = req.usuario.rol;
  
  // Extraemos también el codigo_privado y clasificacion_edad del cuerpo de la petición
  const { titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, etiqueta, apta_novatos, para_infancias, clasificacion_edad, materiales_pedidos, codigo_privado, continuacion_de_id } = req.body;
  const edadClasif = clasificacion_edad || (para_infancias ? 'menores' : 'todas');

  // ✨ VALIDACIÓN DEL TIPO DE MESA Y ROL ✨
  const esOrganizadorValido = rolUsuario === 'dm' || rolUsuario === 'admin' || rolUsuario === 'superadmin';
  const esMesaJuegoValida = (rolUsuario === 'jugador' || rolUsuario === 'aventurero') && etiqueta === 'Juegos de Mesa';

  if (!esOrganizadorValido && !esMesaJuegoValida) {
    return res.status(403).json({ 
      error: 'Solo los Directores de Juego pueden convocar aventuras de Rol. Como Jugador, solo puedes organizar Juegos de Mesa.' 
    });
  }

  const sqlCheck = `
    SELECT 
      DATE_FORMAT(e.fecha, '%Y-%m-%d') as evento_fecha,
      e.hora_inicio,
      e.nombre as nombre_evento,
      e.cupo_rol,
      e.cupo_juegos_mesa,
      (SELECT COUNT(*) FROM partidas WHERE evento_id = ? AND etiqueta != 'Juegos de Mesa') as total_mesas_rol,
      (SELECT COUNT(*) FROM partidas WHERE evento_id = ? AND etiqueta = 'Juegos de Mesa') as total_mesas_juegos,
      (SELECT COUNT(*) FROM partidas WHERE evento_id = ? AND dungeon_master_id = ?) as es_creador,
      (SELECT COUNT(*) FROM inscripciones i JOIN partidas p ON i.partida_id = p.id WHERE p.evento_id = ? AND i.usuario_id = ?) as es_jugador,
      (SELECT COUNT(*) FROM escape_inscripciones ei JOIN escape_turnos et ON ei.escape_turno_id = et.id JOIN escape_rooms er ON et.escape_room_id = er.id WHERE er.evento_id = ? AND ei.usuario_id = ?) as es_escape
    FROM eventos e WHERE e.id = ?
  `;
  
  db.query(sqlCheck, [eventoId, eventoId, eventoId, usuarioId, eventoId, usuarioId, eventoId, usuarioId, eventoId], async (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error al consultar los registros del gremio.' });
    if (resultados.length === 0) return res.status(404).json({ error: 'El evento no existe.' });
    
    const { evento_fecha, hora_inicio, nombre_evento, es_creador, es_jugador, es_escape, cupo_rol, cupo_juegos_mesa, total_mesas_rol, total_mesas_juegos } = resultados[0];

    const ahoraMs = Date.now();
    // Parseamos la fecha del evento junto a su hora de inicio (Asumiendo zona horaria de Argentina UTC-3)
    const eventoDateStr = `${evento_fecha}T${hora_inicio || '00:00:00'}-03:00`;
    const msEvento = Date.parse(eventoDateStr);
    const horasRestantes = (msEvento - ahoraMs) / (1000 * 60 * 60);

    // Chequeamos si faltan menos de 24 horas
    if (horasRestantes < 24) {
      return res.status(400).json({ error: 'La convocatoria ha cerrado. Solo se pueden publicar mesas hasta 24 horas antes del inicio del evento.' });
    }

    // Bloqueamos si ya tiene otra mesa, si está inscrito en otra, o si está en un escape
    if (es_creador > 0 || es_jugador > 0 || es_escape > 0) {
      return res.status(400).json({ 
        error: 'No puedes organizar esta mesa porque ya tienes otro compromiso (como jugador, creador o en un Escape Room) en este evento.' 
      });
    }

    // 🛡️ CONTROL DE ROTACIÓN DE DMs: máximo 2 eventos seguidos dirigiendo Rol
    if (etiqueta !== 'Juegos de Mesa') {
      const racha = await verificarRachaDM(usuarioId, eventoId);
      if (racha.bloqueado) {
        return res.status(400).json({ error: racha.mensaje });
      }
    }

    // ✨ VALIDACIÓN DE CUPOS DEL EVENTO ✨
    if (etiqueta === 'Juegos de Mesa' && cupo_juegos_mesa !== null && total_mesas_juegos >= cupo_juegos_mesa) {
      return res.status(400).json({ error: 'El cupo de Juegos de Mesa para este evento está lleno.' });
    }

    if (etiqueta !== 'Juegos de Mesa' && cupo_rol !== null && total_mesas_rol >= cupo_rol) {
      return res.status(400).json({ error: 'El cupo de Mesas de Rol para este evento está lleno.' });
    }

    // Añadimos el codigo_privado y clasificacion_edad a la inserción
    const sqlInsert = `
        INSERT INTO partidas 
        (evento_id, dungeon_master_id, titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, estado, etiqueta, apta_novatos, para_infancias, clasificacion_edad, materiales_pedidos, codigo_privado, continuacion_de_id) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'abierta', ?, ?, ?, ?, ?, ?, ?)
    `;
    
    db.query(sqlInsert, [eventoId, usuarioId, titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, etiqueta, apta_novatos, edadClasif === 'menores' ? 1 : 0, edadClasif, materiales_pedidos, codigo_privado || null, continuacion_de_id || null], (err, resultadoPartida) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: 'Error al crear la mesa.' });
      }
      
      if (continuacion_de_id) {
        db.query("SELECT usuario_id FROM inscripciones WHERE partida_id = ? AND (estado = 'confirmada' OR estado IS NULL)", [continuacion_de_id], (err, oldPlayers) => {
          if (!err && oldPlayers && oldPlayers.length > 0) {
            const values = oldPlayers.map(p => [p.usuario_id, resultadoPartida.insertId, 'pendiente']);
            db.query("INSERT INTO inscripciones (usuario_id, partida_id, estado) VALUES ?", [values], (err) => {
              if (err) console.error("Error al precargar jugadores:", err);
            });
          }
        });
      }
      
      // ✨ REGISTRO EN BITÁCORA
      const tipoMesaLog = etiqueta === 'Juegos de Mesa' ? 'CONVOCAR_JUEGO' : 'CREAR_MESA';
      const descLog = etiqueta === 'Juegos de Mesa' 
        ? `Convocó el juego de mesa "${titulo}" para la jornada "${nombre_evento}".`
        : `Abrió la mesa de Rol "${titulo}" para la jornada "${nombre_evento}".`;

      registrarLog(req.usuario, tipoMesaLog, descLog);

      // ✨ MAGIA DE NOTIFICACIÓN (Solo para DMs creando su PRIMERA mesa de Rol)
      if (etiqueta !== 'Juegos de Mesa') {
        db.query("SELECT COUNT(*) AS total_mesas FROM partidas WHERE dungeon_master_id = ? AND etiqueta != 'Juegos de Mesa'", [usuarioId], (err, countResult) => {
          if (err) console.error("Error al contar las mesas del DM:", err);
          
          if (countResult && countResult[0].total_mesas === 1) {
            db.query("SELECT id FROM usuarios WHERE rol = 'admin' OR rol = 'superadmin'", (err, admins) => {
              if (err || admins.length === 0) return; 
              
              const mensajeNotif = `¡El Escriba announces que el DM ${req.usuario.nombre} ha convocado su primera mesa de ROL ("${titulo}")! Recuerda forjar su Certificado del Gremio en el Censo.`;
              const notificacionesValues = admins.map(admin => [admin.id, mensajeNotif]);
              
              db.query("INSERT INTO notificaciones (usuario_id, mensaje) VALUES ?", [notificacionesValues], (err) => {
                  if(err) console.error("Error al enviar los cuervos a los admins:", err);
              });
            });
          }
        });
      }

      // ✨ ANUNCIO EN TELEGRAM (Canal)
      const { enviarMensajeAlCanal } = require('../utils/telegram');
const { verificarRachaDM } = require('../utils/verificarRachaDM');
      
      // Función auxiliar para obtener el nombre del sistema
      const obtenerNombreSistema = () => {
        return new Promise((resolve) => {
          if (sistema) return resolve(sistema);
          if (sistema_id) {
            db.query("SELECT nombre FROM sistemas WHERE id = ?", [sistema_id], (err, res) => {
              if (!err && res.length > 0) return resolve(res[0].nombre);
              resolve("Desconocido");
            });
          } else {
            resolve("Desconocido");
          }
        });
      };

      obtenerNombreSistema().then(sistemaNombre => {
        const mensajeTelegram = etiqueta === 'Juegos de Mesa'
          ? `🃏 <b>¡Nuevo Juego de Mesa Convocado!</b>\n\n` +
            `📦 <b>${titulo}</b>\n` +
            `🎲 <b>Juego:</b> ${sistemaNombre}\n` +
            `📝 <i>"${descripcion}"</i>\n\n` +
            `👤 <b>Organiza:</b> ${req.usuario.nombre}\n` +
            `🔮 <b>Jornada:</b> ${nombre_evento}\n` +
            `⏱ <b>Turno:</b> ${turno} | 👥 <b>Cupo:</b> ${cupo} jugadores\n` +
            `🌱 <b>¿Enseña reglas?:</b> ${apta_novatos ? 'Sí, apto para novatos' : 'No'}\n\n` +
            `⚔️ ¡Anótate en el portal para jugar!`
          : `🎲 <b>¡Nueva Mesa de Rol Forjada!</b>\n\n` +
            `⚔️ <b>${titulo}</b>\n` +
            `📜 <b>Sistema:</b> ${sistemaNombre}\n` +
            `📝 <i>"${descripcion}"</i>\n\n` +
            `🧙‍♂️ <b>Master:</b> ${req.usuario.nombre}\n` +
            `🔮 <b>Jornada:</b> ${nombre_evento}\n` +
            `⏱ <b>Turno:</b> ${turno} | 👥 <b>Cupo:</b> ${cupo} aventureros\n` +
            `🌱 <b>Apta novatos:</b> ${apta_novatos ? 'Sí' : 'No'}\n\n` +
            `🛡️ ¡Prepara tus dados y regístrate!`;

        enviarMensajeAlCanal(mensajeTelegram);
      });

      const io = req.app.get('io');
      if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(eventoId) });
      
      res.status(201).json({ mensaje: `¡${etiqueta === 'Juegos de Mesa' ? 'Juego de mesa' : 'Mesa'} convocado con éxito!` });
    });
  });
});

// 5. Modificar un Evento (Solo Admins)
router.put('/:id', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Solo los líderes del gremio pueden alterar la historia.' });

  const eventoId = req.params.id;
  let { nombre, descripcion, fecha, hora_inicio, hora_fin, estado, lugar, ciudad, cupo_rol, cupo_juegos_mesa, cupo_escape_room } = req.body;

  const fechaLimpia = fecha.replace(/\//g, '-');

  const sqlUpdate = `
    UPDATE eventos 
    SET nombre = ?, descripcion = ?, fecha = ?, hora_inicio = ?, hora_fin = ?, estado = ?, lugar = ?, ciudad = ?, cupo_rol = ?, cupo_juegos_mesa = ?, cupo_escape_room = ?
    WHERE id = ?
  `;

  db.query(sqlUpdate, [nombre, descripcion, fechaLimpia, hora_inicio, hora_fin, estado, lugar, ciudad, cupo_rol || null, cupo_juegos_mesa || null, cupo_escape_room || null, eventoId], (err) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Error al modificar los registros del evento.' });
    }
    
    registrarLog(req.usuario, 'MODIFICAR_EVENTO', `Alteró los registros de la jornada: "${nombre}".`);

    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-eventos');
    
    res.status(200).json({ mensaje: '¡La jornada ha sido reescrita con éxito!' });
  });
});

// 6. Eliminar un evento (Solo Admins)
router.delete('/:id', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Sin autorización.' });
  
  db.query("SELECT nombre FROM eventos WHERE id = ?", [req.params.id], (err, result) => {
      const nombreEvento = result[0]?.nombre || 'Desconocido';

      db.query("DELETE FROM eventos WHERE id = ?", [req.params.id], (err) => {
        if (err) return res.status(500).send('Error');
        
        registrarLog(req.usuario, 'ELIMINAR_EVENTO', `Canceló y borró la jornada: "${nombreEvento}".`);

        const io = req.app.get('io');
        if (io) emitirAClub(io, 'actualizacion-eventos');
        
        res.send('Evento borrado');
      });
  });
});

// 7. Enviar convocatoria de DMs a Telegram (Solo Admins)
router.post('/:id/convocatoria', verificarToken, (req, res) => {
  if (req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') return res.status(403).json({ error: 'Sin autorización.' });
  
  db.query("SELECT * FROM eventos WHERE id = ?", [req.params.id], (err, result) => {
    if (err || result.length === 0) return res.status(404).json({ error: 'Evento no encontrado.' });
    
    const evento = result[0];
    
    // Formatear la fecha correctamente usando UTC para evitar desfases de zona horaria
    const fechaObj = new Date(evento.fecha);
    const dia = fechaObj.getUTCDate().toString().padStart(2, '0');
    
    const meses = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const mes = meses[fechaObj.getUTCMonth()];
    
    const diasSemana = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    const diaSemana = diasSemana[fechaObj.getUTCDay()];
    
    const horaInicio = evento.hora_inicio ? evento.hora_inicio.substring(0, 5) : '15:00';
    const horaFin = evento.hora_fin ? evento.hora_fin.substring(0, 5) : '20:30';
    
    const { enviarMensajeAlCanal } = require('../utils/telegram');
const { verificarRachaDM } = require('../utils/verificarRachaDM');
    
    const mensajeTelegram = `⚔️ <b>Convocatoria de Narradores</b> ⚔️ – ${evento.nombre}\n\n` +
      `📍 ${evento.lugar}, ${evento.ciudad}\n` +
      `📅 ${diaSemana}, ${dia} de ${mes}\n` +
      `⏱ De ${horaInicio} a ${horaFin} hs\n\n` +
      `Buscamos narradores y cronistas de cualquier sistema:\n` +
      `🎲 Pampa Primigenia, Call of Cthulhu, Vampiro, Alien etc.\n` +
      `🎭 Mesas para principiantes o avanzadas.\n` +
      `⌛ Cada master decide a qué hora realiza su mesa. Siéntete libre de ponerte en contacto con tu grupo y llegar dentro del horario que disponemos.\n\n` +
      `¡Gracias por hacer parte de esta hermosa comunidad!.\n\n` +
      `👉 Puedes registrar tu aventura o crónica en:\n` +
      `https://rollapampa.org/\n` +
      `🔴 Puedes crear tu mesa hasta 24 horas antes del evento. Y puedes sumarte como aventurero hasta 1 hora antes del evento.\n\n` +
      `Nos vemos en la mesa. ✨`;

    enviarMensajeAlCanal(mensajeTelegram);
    
    registrarLog(req.usuario, 'CONVOCATORIA_DMS', `Envió llamado a DMs por Telegram para: "${evento.nombre}".`);
    
    res.json({ mensaje: 'Convocatoria enviada al canal de Telegram.' });
  });
});


// GET info necesaria para crear una mesa (Aulas y DM Nuevo)
router.get('/:id/info-crear-mesa', verificarToken, (req, res) => {
    const eventoId = req.params.id;
    const usuarioId = req.usuario.id;

    const sql = `
      SELECT 
        e.aulas_disponibles,
        (SELECT COUNT(*) FROM partidas WHERE evento_id = ? AND usa_aula = 1) as aulas_usadas,
        (SELECT es_dm_nuevo FROM usuarios WHERE id = ?) as es_dm_nuevo
      FROM eventos e WHERE e.id = ?
    `;
    
    db.query(sql, [eventoId, usuarioId, eventoId], async (err, resultados) => {
      if (err) return res.status(500).json({ error: 'Error.' });
      if (resultados.length === 0) return res.status(404).json({ error: 'Evento no existe.' });
      const racha = await verificarRachaDM(usuarioId, eventoId);
      res.json({
        ...resultados[0],
        bloqueado_por_racha: racha.bloqueado,
        mensaje_racha: racha.mensaje || null
      });
    });
});

module.exports = router;
