const express = require('express');
const crypto = require('crypto');
const QRCode = require('qrcode');
const router = express.Router();
const db = require('../config/db');
const verificarToken = require('../middlewares/auth');
const { JWT_SECRET } = require('../config/jwt');
const { emitirAClub } = require('../utils/socketNotifier');
const { enviarPushClub, enviarPushAUsuarios } = require('../utils/push');
const { verificarRachaDM } = require('../utils/verificarRachaDM');
const { validarNombreUsuario } = require('../utils/validarNombreUsuario');

const PLAZO_ASISTENCIA_MS = 48 * 60 * 60 * 1000; // 2 días (48 hs) tras el fin del evento

function firmarTokenQRAsistencia(partidaId, expMs) {
  const payload = `${partidaId}.${expMs}`;
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`qr-asist:${payload}`).digest('base64url');
  return `${payload}.${sig}`;
}

function verificarTokenQRAsistencia(token) {
  const partes = String(token || '').trim().split('.');
  if (partes.length !== 3) return null;
  const [partidaStr, expStr, sig] = partes;
  const partidaId = parseInt(partidaStr, 10);
  const expMs = parseInt(expStr, 10);
  if (!partidaId || !expMs || isNaN(partidaId) || isNaN(expMs)) return null;
  const esperado = crypto.createHmac('sha256', JWT_SECRET).update(`qr-asist:${partidaStr}.${expStr}`).digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(esperado);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;
  return { partidaId, expMs };
}

// ✨ FUNCIÓN DEL ESCRIBA: REGISTRO EN LA BITÁCORA
const registrarLog = (usuario, accion, descripcion) => {
  const sql = "INSERT INTO logs_actividad (usuario_id, nombre_usuario, accion, descripcion) VALUES (?, ?, ?, ?)";
  db.query(sql, [usuario.id, usuario.nombre, accion, descripcion], (err) => {
    if (err) console.error("❌ Error en bitácora:", err);
  });
};

// ✨ ESTADÍSTICAS: Obtener el Top de Sistemas Más Jugados (Rol)

// Historial de mesas del DM (para seleccionar continuación)
router.get('/historial/mias', verificarToken, (req, res) => {
  const sql = "SELECT p.*, e.nombre as evento_nombre FROM partidas p JOIN eventos e ON p.evento_id = e.id WHERE p.dungeon_master_id = ? AND e.estado != 'Proximo' ORDER BY p.id DESC";
  db.query(sql, [req.usuario.id], (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error al consultar historial.' });
    res.json(resultados);
  });
});

router.get('/estadisticas/sistemas', verificarToken, (req, res) => {
  const eventoId = req.query.eventoId;
  const clubId = req.query.club_id;

  let sql = `
    SELECT 
      s.nombre as sistema, 
      COUNT(p.id) as cantidad 
    FROM partidas p
    JOIN sistemas s ON p.sistema_id = s.id
    JOIN eventos e ON p.evento_id = e.id
    WHERE p.etiqueta != 'Juegos de Mesa'
  `;
  const params = [];
  if (eventoId) {
    sql += " AND p.evento_id = ?";
    params.push(eventoId);
  }
  if (clubId && clubId !== 'todos') {
    sql += " AND IFNULL(e.club_id, 1) = ?";
    params.push(clubId);
  }
  sql += " GROUP BY p.sistema_id, s.nombre ORDER BY cantidad DESC LIMIT 5";
  
  db.query(sql, params, (err, resultados) => {
    if (err) {
      console.error("Error al consultar el Oráculo de Sistemas:", err);
      let sqlFallback = `SELECT p.sistema, COUNT(*) as cantidad FROM partidas p JOIN eventos e ON p.evento_id = e.id WHERE p.etiqueta != 'Juegos de Mesa'`;
      const paramsFB = [];
      if (eventoId) {
        sqlFallback += " AND p.evento_id = ?";
        paramsFB.push(eventoId);
      }
      if (clubId && clubId !== 'todos') {
        sqlFallback += " AND IFNULL(e.club_id, 1) = ?";
        paramsFB.push(clubId);
      }
      sqlFallback += " GROUP BY p.sistema ORDER BY cantidad DESC LIMIT 5";
      return db.query(sqlFallback, paramsFB, (errFB, resFB) => {
        if(errFB) return res.status(500).json({ error: 'Error leyendo los sistemas más jugados.' });
        res.json(resFB);
      });
    }
    res.json(resultados);
  });
});

// ✨ ESTADÍSTICAS: Obtener el Top de Juegos de Mesa
router.get('/estadisticas/juegos-mesa', verificarToken, (req, res) => {
  const eventoId = req.query.eventoId;
  const clubId = req.query.club_id;

  let sql = `
    SELECT p.sistema, COUNT(*) as cantidad 
    FROM partidas p
    JOIN eventos e ON p.evento_id = e.id
    WHERE p.etiqueta = 'Juegos de Mesa'
  `;
  const params = [];
  if (eventoId) {
    sql += " AND p.evento_id = ?";
    params.push(eventoId);
  }
  if (clubId && clubId !== 'todos') {
    sql += " AND IFNULL(e.club_id, 1) = ?";
    params.push(clubId);
  }
  sql += " GROUP BY p.sistema ORDER BY cantidad DESC LIMIT 5";

  db.query(sql, params, (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error leyendo los juegos de mesa.' });
    res.json(resultados);
  });
});

// ✨ CREACIÓN: Forjar una nueva mesa/partida (Flexibilizada para Juegos de Mesa y Protegida contra ubicuidad)
router.post('/', verificarToken, (req, res) => {
  const idUsuario = req.usuario.id;
  const rolUsuario = req.usuario.rol;
  const { titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, etiqueta, apta_novatos, para_infancias, materiales_pedidos, evento_id, continuacion_de_id } = req.body;

  const esOrganizadorValido = rolUsuario === 'dm' || rolUsuario === 'admin' || rolUsuario === 'superadmin';
  const esMesaJuegoValida = (rolUsuario === 'jugador' || rolUsuario === 'aventurero') && etiqueta === 'Juegos de Mesa';

  if (!esOrganizadorValido && !esMesaJuegoValida) {
    return res.status(403).json({ 
      error: 'Solo los Directores de Juego pueden convocar aventuras de Rol. Como Jugador, solo puedes organizar Juegos de Mesa.' 
    });
  }

  const sqlValidarParticipacion = `
    SELECT 
      (SELECT COUNT(*) FROM partidas WHERE evento_id = ? AND dungeon_master_id = ?) as es_creador,
      (SELECT COUNT(*) FROM inscripciones i JOIN partidas p ON i.partida_id = p.id WHERE p.evento_id = ? AND i.usuario_id = ?) as es_jugador,
      (SELECT COUNT(*) FROM escape_inscripciones ei JOIN escape_turnos et ON ei.escape_turno_id = et.id JOIN escape_rooms er ON et.escape_room_id = er.id WHERE er.evento_id = ? AND ei.usuario_id = ?) as es_escape
  `;

  db.query(sqlValidarParticipacion, [evento_id, idUsuario, evento_id, idUsuario, evento_id, idUsuario], async (err, participacion) => {
    if (err) return res.status(500).json({ error: 'Error al consultar tus compromisos en el Gremio.' });

    const { es_creador, es_jugador, es_escape } = participacion[0];

    if (es_creador > 0 || es_jugador > 0 || es_escape > 0) {
      return res.status(400).json({ 
        error: 'No puedes organizar esta mesa porque ya tienes otro compromiso (como jugador, creador o en un Escape Room) en este evento.' 
      });
    }

    // 🛡️ CONTROL DE ROTACIÓN DE DMs: máximo 2 eventos seguidos dirigiendo Rol
    if (etiqueta !== 'Juegos de Mesa') {
      const racha = await verificarRachaDM(idUsuario, evento_id);
      if (racha.bloqueado) {
        return res.status(400).json({ error: racha.mensaje });
      }
    }

    const sqlInsert = `
      INSERT INTO partidas 
      (titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, etiqueta, apta_novatos, para_infancias, materiales_pedidos, evento_id, dungeon_master_id, continuacion_de_id) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    db.query(sqlInsert, [titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, etiqueta, apta_novatos, para_infancias, materiales_pedidos, evento_id, idUsuario, continuacion_de_id || null], (err, resultado) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: 'Error al forjar la mesa en la base de datos.' });
      }

      if (continuacion_de_id) {
        db.query("SELECT usuario_id FROM inscripciones WHERE partida_id = ? AND (estado = 'confirmada' OR estado IS NULL)", [continuacion_de_id], (err, oldPlayers) => {
          if (!err && oldPlayers && oldPlayers.length > 0) {
            const values = oldPlayers.map(p => [p.usuario_id, resultado.insertId, 'pendiente']);
            db.query("INSERT INTO inscripciones (usuario_id, partida_id, estado) VALUES ?", [values], (err) => {
              if (err) console.error("Error al precargar jugadores:", err);
            });
          }
        });
      }

      const tipoMesaLog = etiqueta === 'Juegos de Mesa' ? 'CONVOCAR_JUEGO' : 'CREAR_MESA';
      const descLog = etiqueta === 'Juegos de Mesa' 
        ? `Convocó el juego de mesa "${titulo}" para "${sistema}".`
        : `Abrió la mesa de Rol "${titulo}" usando el sistema "${sistema}".`;
        
      registrarLog(req.usuario, tipoMesaLog, descLog);

      // 🔔 ANUNCIO PUSH A LA SEDE
      db.query("SELECT nombre, IFNULL(club_id, 1) AS club_id FROM eventos WHERE id = ?", [evento_id], (errEv, resEv) => {
        const nombreEvento = resEv && resEv[0]?.nombre || "Jornada";
        const idClub = resEv && resEv[0]?.club_id || 1;
        enviarPushClub(idClub, {
          titulo: etiqueta === 'Juegos de Mesa' ? `🃏 Nuevo Juego de Mesa: ${titulo}` : `🎲 Nueva Mesa de Rol: ${titulo}`,
          cuerpo: `${sistema || etiqueta} • ${nombreEvento} (Turno ${turno}, cupo ${cupo}). ¡Anotate en la app!`,
          url: '/'
        });
      });

      if (etiqueta !== 'Juegos de Mesa') {
        db.query("SELECT COUNT(*) AS total_mesas FROM partidas WHERE dungeon_master_id = ? AND etiqueta != 'Juegos de Mesa'", [idUsuario], (err, countResult) => {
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

      const io = req.app.get('io');
      if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(evento_id) });

      res.status(201).json({ mensaje: `¡${etiqueta === 'Juegos de Mesa' ? 'Juego de mesa' : 'Mesa'} convocado con éxito!` });
    });
  });
});

// ✨ FUNCIÓN PARA PROMOVER AL PRIMER SUPLENTE AUTOMÁTICAMENTE
const promoverPrimerSuplente = async (partidaId, eventoId, titulo, etiqueta, dmId, io) => {
  try {
    const [partidas] = await db.promise().query(
      `SELECT p.cupo, p.dungeon_master_id,
        (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND (estado != 'espera' OR estado IS NULL)) as titulares_actuales
       FROM partidas p WHERE p.id = ?`,
      [partidaId]
    );

    if (partidas.length === 0) return null;
    const { cupo, titulares_actuales, dungeon_master_id } = partidas[0];
    const targetDmId = dmId || dungeon_master_id;

    if (titulares_actuales < cupo) {
      const [suplentes] = await db.promise().query(
        `SELECT i.id, i.usuario_id, u.nombre
         FROM inscripciones i
         JOIN usuarios u ON i.usuario_id = u.id
         WHERE i.partida_id = ? AND i.estado = 'espera'
         ORDER BY i.id ASC
         LIMIT 1`,
        [partidaId]
      );

      if (suplentes.length > 0) {
        const suplente = suplentes[0];
        
        await db.promise().query(
          "UPDATE inscripciones SET estado = 'confirmada' WHERE id = ?",
          [suplente.id]
        );

        registrarLog({ id: suplente.usuario_id, nombre: suplente.nombre }, 'ASCENSO_SUPLENTE', `Ascendió de suplente a titular en "${titulo}".`);

        await db.promise().query(
          "INSERT INTO notificaciones (usuario_id, mensaje) VALUES (?, ?)",
          [suplente.usuario_id, `🎉 ¡Buenas noticias! Se liberó un cupo en la mesa "${titulo}" y has pasado de la lista de espera a TITULAR de la partida. ¡Te esperamos!`]
        );

        // 🔔 Push al jugador promovido
        enviarPushAUsuarios([suplente.usuario_id], {
          titulo: '🎉 ¡Pasaste a TITULAR!',
          cuerpo: `Se liberó un lugar en "${titulo}" (${etiqueta}) y subiste desde la lista de espera. ¡Te esperamos!`,
          url: '/'
        });

        // 🔔 Push al DM
        if (targetDmId) {
          enviarPushAUsuarios([targetDmId], {
            titulo: '🔄 Suplente promovido en tu mesa',
            cuerpo: `${suplente.nombre} ocupó la vacante liberada en "${titulo}".`,
            url: '/'
          });
        }

        if (io) {
          emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(eventoId) });
          emitirAClub(io, 'actualizacion-notificaciones');
        }

        return suplente;
      }
    }
    return null;
  } catch (err) {
    console.error("Error al promover suplente:", err);
    return null;
  }
};

// ✨ INSCRIPCIONES: Unirse a una aventura (Automáticamente soporta Rol y Juegos de Mesa)
router.post('/:id/inscripciones', verificarToken, (req, res) => {
  const idPartida = req.params.id;
  const idUsuario = req.usuario.id;

  const sqlInfoMesa = `
    SELECT 
      p.evento_id, p.cupo, p.titulo, p.etiqueta, p.dungeon_master_id,
      p.clasificacion_edad, p.para_infancias,
      u.telegram_chat_id AS dm_telegram_id, u.nombre AS dm_nombre,
      (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND (estado != 'espera' OR estado IS NULL)) as anotados,
      (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND estado = 'espera') as suplentes_count,
      (SELECT estado FROM inscripciones WHERE partida_id = p.id AND usuario_id = ?) as mi_estado
    FROM partidas p
    JOIN usuarios u ON p.dungeon_master_id = u.id
    WHERE p.id = ?`;

  db.query(sqlInfoMesa, [idUsuario, idPartida], (err, resultados) => {
    if (err) return res.status(500).send('Error de servidor.');
    if (resultados.length === 0) return res.status(404).send('La mesa ya no existe.');
    
    const { evento_id, cupo, anotados, suplentes_count, mi_estado, titulo, etiqueta, dm_telegram_id, dungeon_master_id, clasificacion_edad, para_infancias } = resultados[0];

    if (mi_estado && mi_estado !== 'espera') {
      return res.status(400).send('Ya eres parte de esta expedición.');
    }
    if (mi_estado === 'espera') {
      return res.status(400).send('Ya estás registrado en la lista de espera de esta mesa.');
    }

    const mesaLlena = anotados >= cupo;
    if (mesaLlena && suplentes_count >= 5) {
      return res.status(400).send('❌ La lista de espera de esta mesa ya está completa (máximo 5 suplentes).');
    }

    // ✨ 0. Verificamos la fecha de nacimiento y edad del aventurero
    const sqlUsuarioEdad = `
      SELECT fecha_nacimiento, TIMESTAMPDIFF(YEAR, fecha_nacimiento, CURDATE()) as edad 
      FROM usuarios 
      WHERE id = ?
    `;
    db.query(sqlUsuarioEdad, [idUsuario], (errU, resU) => {
      if (errU || resU.length === 0) return res.status(500).send('Error al verificar tu perfil.');
      
      const { fecha_nacimiento, edad } = resU[0];

      if (!fecha_nacimiento) {
        return res.status(400).send('Requisito obligatorio:\nDebes registrar tu fecha de nacimiento en tu perfil antes de inscribirte a una mesa de rol.');
      }

      const clasifMesa = clasificacion_edad || (para_infancias ? 'menores' : 'todas');

      if (clasifMesa === '+18' && edad < 18) {
        return res.status(400).send(`🔞 Mesa Exclusiva para Mayores de 18 años:\nEsta partida contiene temáticas maduras para adultos. No puedes unirte siendo menor de edad (${edad} años).`);
      }

      if (clasifMesa === 'menores' && edad >= 18) {
        return res.status(400).send(`🧒 Mesa Exclusiva para Menores de 18 años:\nEsta partida está reservada para el espacio de adolescentes e infancias.`);
      }

    // ✨ 1. Verificamos si el DM ha configurado restricciones para este aventurero
    db.query("SELECT * FROM bloqueos_jugadores WHERE dm_id = ? AND jugador_id = ?", [dungeon_master_id, idUsuario], (errB, resBloqueo) => {
      if (!errB && resBloqueo && resBloqueo.length > 0) {
        const notaDM = resBloqueo[0].motivo;
        const mensajeBloqueo = (notaDM && notaDM.trim() !== '')
          ? notaDM
          : 'Cupo no disponible.\nEl Director de Juego ha configurado restricciones de acceso para esta partida. Por favor, postúlate en otra mesa.';
        // IMPORTANTE: Devolvemos 400 (y NO 403) para no cerrar la sesión del jugador
        return res.status(400).send(mensajeBloqueo);
      }

      // ✨ 2. Verificamos si el aventurero tiene sanción por 2 ausencias consecutivas
      const sqlHistorialAusencias = `
        SELECT i.asistencia, e.id as evento_id, e.fecha
        FROM inscripciones i
        JOIN partidas p ON i.partida_id = p.id
        JOIN eventos e ON p.evento_id = e.id
        WHERE i.usuario_id = ? 
          AND e.estado = 'Finalizado' 
          AND i.asistencia IN ('presente', 'ausente')
        ORDER BY e.fecha DESC, p.id DESC
        LIMIT 2
      `;

      db.query(sqlHistorialAusencias, [idUsuario], (errAus, resAus) => {
        if (!errAus && resAus && resAus.length >= 2 && resAus[0].asistencia === 'ausente' && resAus[1].asistencia === 'ausente') {
          return res.status(400).send('Cupo restringido por inasistencia:\nHas acumulado 2 ausencias consecutivas sin aviso previo en jornadas anteriores. De acuerdo al reglamento del Gremio, se suspende tu inscripción para este evento.');
        }

      const sqlValidarParticipacion = `
        SELECT 
          (SELECT COUNT(*) FROM partidas WHERE evento_id = ? AND dungeon_master_id = ?) as es_dm_o_creador,
          (SELECT COUNT(*) FROM inscripciones i JOIN partidas p ON i.partida_id = p.id WHERE p.evento_id = ? AND i.usuario_id = ? AND (i.estado != 'espera' OR i.estado IS NULL)) as es_jugador,
          (SELECT COUNT(*) FROM inscripciones i JOIN partidas p ON i.partida_id = p.id WHERE p.evento_id = ? AND i.usuario_id = ? AND i.estado = 'espera') as es_suplente_otra,
          (SELECT COUNT(*) FROM escape_inscripciones ei JOIN escape_turnos et ON ei.escape_turno_id = et.id JOIN escape_rooms er ON et.escape_room_id = er.id WHERE er.evento_id = ? AND ei.usuario_id = ?) as es_escape
      `;

      db.query(sqlValidarParticipacion, [evento_id, idUsuario, evento_id, idUsuario, evento_id, idUsuario, evento_id, idUsuario], (err, participacion) => {
        if (err) return res.status(500).send('Error al consultar los anales del gremio.');

        const { es_dm_o_creador, es_jugador, es_suplente_otra, es_escape } = participacion[0];

        if (es_dm_o_creador > 0) return res.status(400).send('⚠️ Ya eres Organizador/DM de una mesa en este evento.');
        if (es_jugador > 0) return res.status(400).send('⚠️ Ya estás inscrito como titular en otra mesa de este evento.');
        if (es_escape > 0) return res.status(400).send('⚠️ Ya estás inscrito en un turno de Escape Room de este evento.');
        if (es_suplente_otra > 0) return res.status(400).send('⚠️ Ya te encuentras en lista de espera en otra mesa de este evento.');

      const nuevoEstado = mesaLlena ? 'espera' : 'confirmada';
      db.query("INSERT INTO inscripciones (usuario_id, partida_id, estado) VALUES (?, ?, ?)", [idUsuario, idPartida, nuevoEstado], (err) => {
        if (err) return res.status(400).send('Error al anotarse.');
        
        const io = req.app.get('io');
        if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(evento_id) });

        if (mesaLlena) {
          const posicion = suplentes_count + 1;
          registrarLog(req.usuario, 'ANOTAR_SUPLENTE', `Se anotó como suplente #${posicion} en la mesa "${titulo}".`);

          enviarPushAUsuarios([dungeon_master_id], {
            titulo: '⏳ Nuevo suplente en espera',
            cuerpo: `${req.usuario.nombre} se anotó como Suplente #${posicion} en "${titulo}".`,
            url: '/'
          });

          return res.status(201).send(`¡Te has anotado como Suplente #${posicion}! Si se libera un lugar, el sistema te ascenderá automáticamente.`);
        }

        const tipoMesaLog = etiqueta === 'Juegos de Mesa' ? 'UNIRSE_JUEGO' : 'INSCRIPCION_MESA';
        registrarLog(req.usuario, tipoMesaLog, `Se unió a la mesa de ${etiqueta} "${titulo}".`);

        enviarPushAUsuarios([dungeon_master_id], {
          titulo: '👤 ¡Nuevo aventurero en tu mesa!',
          cuerpo: `${req.usuario.nombre} se inscribió en "${titulo}" (${etiqueta}).`,
          url: '/'
        });
        
        res.status(201).send('¡Te has unido a la partida!');
      });
    });
    });
    });
    });
  });
});

// ✨ DESERCIÓN: Abandonar una mesa o salir de lista de espera
router.delete('/:id/inscripciones', verificarToken, (req, res) => {
  const idPartida = req.params.id;
  const idUsuario = req.usuario.id;

  db.query(`
    SELECT p.evento_id, p.titulo, p.etiqueta, p.dungeon_master_id,
      (SELECT estado FROM inscripciones WHERE partida_id = p.id AND usuario_id = ?) as mi_estado
    FROM partidas p 
    WHERE p.id = ?`, [idUsuario, idPartida], async (err, resultados) => {
    if (err) return res.status(500).send('Error en los registros.');
    if (resultados.length === 0) return res.status(404).send('La mesa no existe.');
    
    const { evento_id, titulo, etiqueta, dungeon_master_id, mi_estado } = resultados[0];
    const eraSuplente = mi_estado === 'espera';

    const sqlDelete = 'DELETE FROM inscripciones WHERE partida_id = ? AND usuario_id = ?';
    db.query(sqlDelete, [idPartida, idUsuario], async (err, resultado) => {
      if (err) return res.status(500).send('Error al abandonar la mesa.');
      if (resultado.affectedRows === 0) return res.status(400).send('No figurabas en los registros.');

      const io = req.app.get('io');

      if (eraSuplente) {
        registrarLog(req.usuario, 'SALIR_ESPERA', `Salió de la lista de espera de "${titulo}".`);
        if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(evento_id) });
        return res.status(200).send('Has salido de la lista de espera.');
      }
      
      // Si el jugador tenía un personaje pregenerado elegido en esta mesa, liberarlo automáticamente
      db.query(
        'UPDATE personajes_pregenerados SET elegido_por_usuario_id = NULL, elegido_en = NULL WHERE partida_id = ? AND elegido_por_usuario_id = ?',
        [idPartida, idUsuario],
        () => {}
      );

      const tipoMesaLog = etiqueta === 'Juegos de Mesa' ? 'ABANDONAR_JUEGO' : 'ABANDONAR_MESA';
      registrarLog(req.usuario, tipoMesaLog, `Se retiró de la mesa de ${etiqueta} "${titulo}".`);

      enviarPushAUsuarios([dungeon_master_id], {
        titulo: '🚪 Baja en tu mesa',
        cuerpo: `${req.usuario.nombre} se retiró de "${titulo}" (${etiqueta}).`,
        url: '/'
      });

      // ✨ MAGIA: Promover automáticamente al primer suplente
      await promoverPrimerSuplente(idPartida, evento_id, titulo, etiqueta, dungeon_master_id, io);

      if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(evento_id) });

      res.status(200).send('Has abandonado la mesa exitosamente.');
    });
  });
});

// ✨ ASISTENCIA: Tomar asistencia a un jugador (Solo DM de la mesa o Admin)
router.put('/:id/asistencia', verificarToken, async (req, res) => {
  const partidaId = req.params.id;
  const { usuario_id, asistencia } = req.body;
  const solicitanteId = req.usuario.id;
  const solicitanteRol = req.usuario.rol;

  if (!['presente', 'ausente', 'justificado', 'pendiente'].includes(asistencia)) {
    return res.status(400).json({ error: 'Estado de asistencia no válido.' });
  }

  try {
    const [partidas] = await db.promise().query(
      `SELECT p.dungeon_master_id, p.evento_id, p.titulo,
              DATE_FORMAT(e.fecha, '%Y-%m-%d') as fecha,
              e.hora_inicio, e.hora_fin, e.estado as evento_estado
       FROM partidas p
       LEFT JOIN eventos e ON p.evento_id = e.id
       WHERE p.id = ?`,
      [partidaId]
    );

    if (partidas.length === 0) {
      return res.status(404).json({ error: 'Mesa no encontrada.' });
    }

    const { dungeon_master_id, evento_id, fecha, hora_inicio, hora_fin, evento_estado } = partidas[0];
    if (dungeon_master_id !== solicitanteId && solicitanteRol !== 'admin' && solicitanteRol !== 'superadmin') {
      return res.status(403).json({ error: 'Solo el Director de Juego de esta mesa o un Administrador pueden tomar asistencia.' });
    }

    // ⏰ REGLA: La asistencia se habilita desde el inicio del evento y permanece abierta hasta 2 días (48 hs) después de su finalización.
    if (fecha && hora_inicio && hora_fin) {
      const ahoraMs = Date.now();
      const hInicio = hora_inicio.substring(0, 5);
      const hFin = hora_fin.substring(0, 5);
      const msInicio = Date.parse(`${fecha}T${hInicio}:00-03:00`);
      const msFin = Date.parse(`${fecha}T${hFin}:00-03:00`);
      const msLimite = msFin + PLAZO_ASISTENCIA_MS;

      if (ahoraMs < msInicio) {
        return res.status(400).json({ 
          error: `La toma de asistencia se habilita a partir del inicio del evento (${hInicio} hs). Aún no ha comenzado.` 
        });
      }

      if (ahoraMs > msLimite) {
        return res.status(400).json({ 
          error: `El plazo de 2 días para registrar la asistencia ha vencido. La asistencia de la mesa ha quedado cerrada.` 
        });
      }
    }

    const [updateResult] = await db.promise().query(
      "UPDATE inscripciones SET asistencia = ? WHERE partida_id = ? AND usuario_id = ?",
      [asistencia, partidaId, usuario_id]
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).json({ error: 'El aventurero no está inscrito en esta mesa.' });
    }

    // Si es ausente sin aviso, aplicar deshonor automático (-1)
    if (asistencia === 'ausente') {
      const sqlDeshonor = `
        INSERT INTO reputacion (evaluador_id, evaluado_id, partida_id, voto, etiqueta)
        VALUES (?, ?, ?, -1, 'Falta sin aviso')
        ON DUPLICATE KEY UPDATE voto = -1, etiqueta = 'Falta sin aviso'
      `;
      await db.promise().query(sqlDeshonor, [dungeon_master_id, usuario_id, partidaId]);
    } else {
      // Si se cambia a presente o justificado, retirar el deshonor por falta si existía
      await db.promise().query(
        "DELETE FROM reputacion WHERE evaluador_id = ? AND evaluado_id = ? AND partida_id = ? AND etiqueta = 'Falta sin aviso'",
        [dungeon_master_id, usuario_id, partidaId]
      );
    }

    const io = req.app.get('io');
    if (io) {
      emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(evento_id) });
      emitirAClub(io, 'actualizacion-usuarios');
    }

    res.json({ mensaje: `Asistencia actualizada a ${asistencia}.` });
  } catch (error) {
    console.error('Error al registrar asistencia:', error);
    res.status(500).json({ error: 'Error del servidor al registrar asistencia.' });
  }
});

// 📱 GENERAR CÓDIGO QR DE ASISTENCIA PARA UNA MESA (Solo DM de la mesa o Admin)
router.get('/:id/qr-asistencia', verificarToken, async (req, res) => {
  const partidaId = parseInt(req.params.id, 10);
  if (!partidaId || isNaN(partidaId)) {
    return res.status(400).json({ error: 'ID de mesa inválido.' });
  }

  try {
    const [partidas] = await db.promise().query(
      `SELECT p.id, p.titulo, p.dungeon_master_id,
              DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha,
              e.hora_inicio, e.hora_fin
       FROM partidas p
       LEFT JOIN eventos e ON p.evento_id = e.id
       WHERE p.id = ?`,
      [partidaId]
    );

    if (!partidas || partidas.length === 0) {
      return res.status(404).json({ error: 'Mesa no encontrada.' });
    }

    const partida = partidas[0];
    const esAdmin = req.usuario.rol === 'admin' || req.usuario.rol === 'superadmin';
    if (partida.dungeon_master_id !== req.usuario.id && !esAdmin) {
      return res.status(403).json({ error: 'Solo el Director de Juego de esta mesa o un Administrador puede generar el QR.' });
    }

    let expMs = Date.now() + PLAZO_ASISTENCIA_MS;
    if (partida.fecha && partida.hora_fin) {
      const hFin = String(partida.hora_fin).substring(0, 5);
      const msFin = Date.parse(`${partida.fecha}T${hFin}:00-03:00`);
      if (!isNaN(msFin)) {
        expMs = msFin + PLAZO_ASISTENCIA_MS;
        if (Date.now() > expMs) {
          return res.status(400).json({ error: 'El plazo de 2 días para registrar asistencia en esta mesa ya venció.' });
        }
      }
    }

    const token = firmarTokenQRAsistencia(partidaId, expMs);
    const origin = req.headers.origin || 'https://rollapampa.org';
    const url = `${origin.replace(/\/$/, '')}/?qr_asistencia=${encodeURIComponent(token)}`;
    const qrDataUrl = await QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: { dark: '#09090b', light: '#ffffff' }
    });

    res.json({
      titulo: partida.titulo,
      url,
      qr_data_url: qrDataUrl,
      expira_en: new Date(expMs).toISOString()
    });
  } catch (err) {
    console.error('Error generando QR de asistencia:', err);
    res.status(500).json({ error: 'No se pudo generar el código QR.' });
  }
});

// 📱 INFO PÚBLICA DEL QR DE ASISTENCIA (Para jugadores sin sesión o invitados presenciales)
router.get('/qr-info', async (req, res) => {
  const token = req.query?.token;
  const verificado = verificarTokenQRAsistencia(token);
  if (!verificado) {
    return res.status(400).json({ error: 'El código QR de asistencia no es válido.' });
  }
  const { partidaId, expMs } = verificado;
  if (Date.now() > expMs) {
    return res.status(400).json({ error: 'Este código QR expiró (venció el plazo de 2 días tras la jornada).' });
  }

  try {
    const [rows] = await db.promise().query(
      `SELECT p.id, p.titulo, p.cupo, p.evento_id, u.nombre AS dm_nombre,
              DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha, e.hora_inicio, e.hora_fin,
              IFNULL(e.club_id, 1) AS club_id,
              (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND (estado != 'espera' OR estado IS NULL)) AS titulares,
              (SELECT COUNT(*) FROM invitados_qr WHERE partida_id = p.id AND usuario_id IS NULL) AS invitados
       FROM partidas p
       JOIN usuarios u ON p.dungeon_master_id = u.id
       LEFT JOIN eventos e ON p.evento_id = e.id
       WHERE p.id = ? LIMIT 1`,
      [partidaId]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'La mesa asociada a este QR no existe.' });
    }

    const p = rows[0];
    if (p.fecha && p.hora_inicio && p.hora_fin) {
      const hInicio = String(p.hora_inicio).substring(0, 5);
      const hFin = String(p.hora_fin).substring(0, 5);
      const msInicio = Date.parse(`${p.fecha}T${hInicio}:00-03:00`);
      const msFin = Date.parse(`${p.fecha}T${hFin}:00-03:00`);
      if (!isNaN(msInicio) && Date.now() < msInicio) {
        return res.status(400).json({ error: `La asistencia por QR se habilita cuando comienza el evento (${hInicio} hs).` });
      }
      if (!isNaN(msFin) && Date.now() > msFin + PLAZO_ASISTENCIA_MS) {
        return res.status(400).json({ error: 'El plazo de 2 días para confirmar asistencia ya venció.' });
      }
    }

    const ocupados = Number(p.titulares || 0) + Number(p.invitados || 0);
    const lugaresLibres = Math.max(0, Number(p.cupo || 0) - ocupados);

    res.json({
      partida_id: p.id,
      titulo: p.titulo,
      dm_nombre: p.dm_nombre,
      cupo: Number(p.cupo || 0),
      ocupados,
      lugares_libres: lugaresLibres,
      hay_cupo: lugaresLibres > 0,
      club_id: p.club_id
    });
  } catch (err) {
    console.error('Error consultando qr-info:', err);
    res.status(500).json({ error: 'No se pudo consultar la mesa del QR.' });
  }
});

// 🎟️ SUMARSE COMO INVITADO POR QR (Sin cuenta aún, cuando quedan lugares libres)
router.post('/asistencia-qr-invitado', async (req, res) => {
  const token = req.body?.token;
  const nombreInvitado = String(req.body?.nombre_invitado || '').trim();

  const verificado = verificarTokenQRAsistencia(token);
  if (!verificado) {
    return res.status(400).json({ error: 'El código QR de asistencia no es válido.' });
  }
  const { partidaId, expMs } = verificado;
  if (Date.now() > expMs) {
    return res.status(400).json({ error: 'Este código QR expiró.' });
  }

  const checkNombre = validarNombreUsuario(nombreInvitado, 'Tu nombre o apodo');
  if (!checkNombre.valido) {
    return res.status(400).json({ error: checkNombre.motivo });
  }

  try {
    const [rows] = await db.promise().query(
      `SELECT p.id, p.titulo, p.cupo, p.evento_id, p.dungeon_master_id,
              DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha, e.hora_inicio, e.hora_fin,
              IFNULL(e.club_id, 1) AS club_id,
              (SELECT COUNT(*) FROM inscripciones WHERE partida_id = p.id AND (estado != 'espera' OR estado IS NULL)) AS titulares,
              (SELECT COUNT(*) FROM invitados_qr WHERE partida_id = p.id AND usuario_id IS NULL) AS invitados
       FROM partidas p
       LEFT JOIN eventos e ON p.evento_id = e.id
       WHERE p.id = ? LIMIT 1`,
      [partidaId]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'La mesa asociada a este QR no existe.' });
    }

    const partida = rows[0];
    if (partida.fecha && partida.hora_inicio && partida.hora_fin) {
      const hInicio = String(partida.hora_inicio).substring(0, 5);
      const hFin = String(partida.hora_fin).substring(0, 5);
      const msInicio = Date.parse(`${partida.fecha}T${hInicio}:00-03:00`);
      const msFin = Date.parse(`${partida.fecha}T${hFin}:00-03:00`);
      if (!isNaN(msInicio) && Date.now() < msInicio) {
        return res.status(400).json({ error: `La asistencia por QR se habilita cuando comienza el evento (${hInicio} hs).` });
      }
      if (!isNaN(msFin) && Date.now() > msFin + PLAZO_ASISTENCIA_MS) {
        return res.status(400).json({ error: 'El plazo de 2 días para confirmar asistencia ya venció.' });
      }
    }

    const ocupados = Number(partida.titulares || 0) + Number(partida.invitados || 0);
    if (ocupados >= Number(partida.cupo || 0)) {
      return res.status(400).json({ error: `La mesa "${partida.titulo}" ya no tiene lugares disponibles.` });
    }

    const tokenReclamo = crypto.randomBytes(24).toString('hex');
    await db.promise().query(
      `INSERT INTO invitados_qr (partida_id, evento_id, club_id, nombre_invitado, token_reclamo)
       VALUES (?, ?, ?, ?, ?)`,
      [partida.id, partida.evento_id, partida.club_id, nombreInvitado, tokenReclamo]
    );

    enviarPushAUsuarios([partida.dungeon_master_id], {
      titulo: '🎟️ Nuevo invitado en tu mesa (QR)',
      cuerpo: `${nombreInvitado} se sumó como invitado por QR en "${partida.titulo}".`,
      url: '/'
    });

    const io = req.app.get('io');
    if (io) {
      emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(partida.evento_id) });
    }

    res.status(201).json({
      ok: true,
      token_reclamo: tokenReclamo,
      titulo_mesa: partida.titulo,
      club_id: partida.club_id,
      mensaje: `¡Te sumaste como invitado a "${partida.titulo}"! Registrate para guardar tu crónica y recibir tu Honor.`
    });
  } catch (err) {
    console.error('Error registrando invitado QR:', err);
    res.status(500).json({ error: 'No se pudo registrar tu lugar como invitado.' });
  }
});

// 🏅 RECLAMAR ASISTENCIA DE INVITADO QR AL REGISTRARSE O INICIAR SESIÓN
router.post('/reclamar-invitado', verificarToken, async (req, res) => {
  const tokenReclamo = String(req.body?.token_reclamo || '').trim();
  if (!tokenReclamo) {
    return res.status(400).json({ error: 'Token de reclamo inválido.' });
  }

  try {
    const [rows] = await db.promise().query(
      `SELECT iq.*, p.titulo, p.evento_id
       FROM invitados_qr iq
       JOIN partidas p ON iq.partida_id = p.id
       WHERE iq.token_reclamo = ? AND iq.usuario_id IS NULL
       LIMIT 1`,
      [tokenReclamo]
    );

    if (!rows || rows.length === 0) {
      return res.json({ ok: false, mensaje: 'Este lugar de invitado ya fue reclamado o no existe.' });
    }

    const inv = rows[0];

    // Vincular invitado con la cuenta real e insertarlo en inscripciones como Presente
    const [yaInscripto] = await db.promise().query(
      'SELECT id FROM inscripciones WHERE partida_id = ? AND usuario_id = ? LIMIT 1',
      [inv.partida_id, req.usuario.id]
    );

    if (!yaInscripto || yaInscripto.length === 0) {
      await db.promise().query(
        "INSERT INTO inscripciones (usuario_id, partida_id, estado, asistencia) VALUES (?, ?, 'confirmada', 'presente')",
        [req.usuario.id, inv.partida_id]
      );
    } else {
      await db.promise().query(
        "UPDATE inscripciones SET estado = 'confirmada', asistencia = 'presente' WHERE partida_id = ? AND usuario_id = ?",
        [inv.partida_id, req.usuario.id]
      );
    }

    await db.promise().query(
      'UPDATE invitados_qr SET usuario_id = ? WHERE id = ?',
      [req.usuario.id, inv.id]
    );

    registrarLog(req.usuario, 'RECLAMAR_INVITADO_QR', `Vinculó su asistencia como invitado QR en "${inv.titulo}".`);

    const io = req.app.get('io');
    if (io) {
      emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(inv.evento_id) });
      emitirAClub(io, 'actualizacion-usuarios');
    }

    res.json({
      ok: true,
      titulo_mesa: inv.titulo,
      mensaje: `¡Tu participación en "${inv.titulo}" quedó vinculada a tu cuenta! Ya podés recibir Honor de tu Master y compañeros.`
    });
  } catch (err) {
    console.error('Error reclamando invitado QR:', err);
    res.status(500).json({ error: 'No se pudo vincular tu asistencia de invitado.' });
  }
});

// 📱 CONFIRMAR ASISTENCIA ESCANEANDO EL QR DE LA MESA (Jugador inscripto o auto-suma si hay cupo libre)
router.post('/confirmar-asistencia-qr', verificarToken, async (req, res) => {
  const token = req.body?.token;
  const verificado = verificarTokenQRAsistencia(token);
  if (!verificado) {
    return res.status(400).json({ error: 'El código QR de asistencia no es válido.' });
  }

  const { partidaId, expMs } = verificado;
  if (Date.now() > expMs) {
    return res.status(400).json({ error: 'Este código QR expiró (venció el plazo de 2 días tras la jornada).' });
  }

  try {
    const [partidas] = await db.promise().query(
      `SELECT p.id, p.titulo, p.cupo, p.evento_id, p.dungeon_master_id,
              DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha,
              e.hora_inicio, e.hora_fin
       FROM partidas p
       LEFT JOIN eventos e ON p.evento_id = e.id
       WHERE p.id = ?`,
      [partidaId]
    );

    if (!partidas || partidas.length === 0) {
      return res.status(404).json({ error: 'La mesa asociada a este QR no existe.' });
    }

    const partida = partidas[0];
    if (partida.fecha && partida.hora_inicio && partida.hora_fin) {
      const hInicio = String(partida.hora_inicio).substring(0, 5);
      const hFin = String(partida.hora_fin).substring(0, 5);
      const msInicio = Date.parse(`${partida.fecha}T${hInicio}:00-03:00`);
      const msFin = Date.parse(`${partida.fecha}T${hFin}:00-03:00`);
      if (!isNaN(msInicio) && Date.now() < msInicio) {
        return res.status(400).json({ error: `La asistencia por QR se habilita cuando comienza el evento (${hInicio} hs).` });
      }
      if (!isNaN(msFin) && Date.now() > msFin + PLAZO_ASISTENCIA_MS) {
        return res.status(400).json({ error: 'El plazo de 2 días para confirmar asistencia ya venció.' });
      }
    }

    const [inscripciones] = await db.promise().query(
      "SELECT id, estado, asistencia FROM inscripciones WHERE partida_id = ? AND usuario_id = ? LIMIT 1",
      [partidaId, req.usuario.id]
    );

    let sumadoAutomaticamente = false;

    if (!inscripciones || inscripciones.length === 0) {
      // ✨ Si NO estaba inscripto pero quedan lugares libres, sumarlo automáticamente como Presente
      if (Number(partida.dungeon_master_id) === Number(req.usuario.id)) {
        return res.status(400).json({ error: 'Sos el Director de Juego de esta mesa.' });
      }

      const [bloqueo] = await db.promise().query(
        'SELECT id FROM bloqueos_jugadores WHERE dm_id = ? AND jugador_id = ? LIMIT 1',
        [partida.dungeon_master_id, req.usuario.id]
      );
      if (bloqueo && bloqueo.length > 0) {
        return res.status(403).json({ error: 'No podés sumarte a esta mesa en este momento.' });
      }

      const [[conteo]] = await db.promise().query(
        `SELECT
           (SELECT COUNT(*) FROM inscripciones WHERE partida_id = ? AND (estado != 'espera' OR estado IS NULL)) AS titulares,
           (SELECT COUNT(*) FROM invitados_qr WHERE partida_id = ? AND usuario_id IS NULL) AS invitados,
           (SELECT COUNT(*) FROM inscripciones i JOIN partidas p2 ON i.partida_id = p2.id WHERE p2.evento_id = ? AND i.usuario_id = ? AND (i.estado != 'espera' OR i.estado IS NULL)) AS ya_en_otra_mesa`,
        [partidaId, partidaId, partida.evento_id, req.usuario.id]
      );

      if (Number(conteo?.ya_en_otra_mesa || 0) > 0) {
        return res.status(400).json({ error: 'Ya estás inscripto como titular en otra mesa de esta jornada.' });
      }

      const ocupados = Number(conteo?.titulares || 0) + Number(conteo?.invitados || 0);
      if (ocupados >= Number(partida.cupo || 0)) {
        return res.status(400).json({ error: `La mesa "${partida.titulo}" ya está completa (sin lugares libres).` });
      }

      await db.promise().query(
        "INSERT INTO inscripciones (usuario_id, partida_id, estado, asistencia) VALUES (?, ?, 'confirmada', 'presente')",
        [req.usuario.id, partidaId]
      );
      sumadoAutomaticamente = true;

      enviarPushAUsuarios([partida.dungeon_master_id], {
        titulo: '👤 Nuevo jugador sumado por QR',
        cuerpo: `${req.usuario.nombre} se sumó a un lugar libre en "${partida.titulo}" y confirmó asistencia.`,
        url: '/'
      });
    } else if (inscripciones[0].estado === 'espera') {
      return res.status(400).json({ error: `Estás en lista de espera en "${partida.titulo}", todavía no sos titular.` });
    } else {
      await db.promise().query(
        "UPDATE inscripciones SET asistencia = 'presente' WHERE partida_id = ? AND usuario_id = ?",
        [partidaId, req.usuario.id]
      );
    }

    await db.promise().query(
      "DELETE FROM reputacion WHERE evaluador_id = ? AND evaluado_id = ? AND partida_id = ? AND etiqueta = 'Falta sin aviso'",
      [partida.dungeon_master_id, req.usuario.id, partidaId]
    );

    registrarLog(req.usuario, 'ASISTENCIA_QR', sumadoAutomaticamente ? `Se sumó a lugar libre y confirmó asistencia por QR en "${partida.titulo}".` : `Confirmó asistencia por QR en "${partida.titulo}".`);

    const io = req.app.get('io');
    if (io) {
      emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(partida.evento_id) });
      emitirAClub(io, 'actualizacion-usuarios');
    }

    res.json({
      ok: true,
      sumado_automaticamente: sumadoAutomaticamente,
      titulo_mesa: partida.titulo,
      mensaje: sumadoAutomaticamente
        ? `¡Te sumaste a un lugar libre en "${partida.titulo}" y tu asistencia quedó confirmada!`
        : `¡Asistencia confirmada en "${partida.titulo}"!`
    });
  } catch (err) {
    console.error('Error confirmando asistencia por QR:', err);
    res.status(500).json({ error: 'No se pudo confirmar tu asistencia por QR.' });
  }
});

// ✨ JUGADORES: Obtener lista de inscritos en una mesa (incluye detección de visitante de otra sede)
router.get('/:id/jugadores', verificarToken, (req, res) => {
  const sql = `
    SELECT u.id, u.nombre, u.nombre_completo, u.email, u.rol,
           IFNULL(u.es_beta_tester, 0) AS es_beta_tester,
           IFNULL(u.club_id, 1) AS club_id,
           c.nombre AS club_nombre,
           (IFNULL(u.club_id, 1) != IFNULL(e.club_id, 1)) AS es_visitante,
           i.estado, i.asistencia
    FROM usuarios u
    JOIN inscripciones i ON u.id = i.usuario_id
    JOIN partidas p ON i.partida_id = p.id
    JOIN eventos e ON p.evento_id = e.id
    LEFT JOIN clubes c ON IFNULL(u.club_id, 1) = c.id
    WHERE i.partida_id = ?
    ORDER BY (i.estado = 'espera') ASC, i.id ASC
  `;
  db.query(sql, [req.params.id], (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error al consultar aventureros.' });
    // Incluir invitados presenciales por QR que aún no reclamaron su cuenta
    db.query(
      'SELECT id, nombre_invitado, creado_en FROM invitados_qr WHERE partida_id = ? AND usuario_id IS NULL ORDER BY id ASC',
      [req.params.id],
      (errInv, invitados) => {
        if (!errInv && Array.isArray(invitados) && invitados.length > 0) {
          const extras = invitados.map((inv) => ({
            id: -inv.id,
            nombre: inv.nombre_invitado,
            nombre_completo: 'Invitado presencial (QR)',
            email: null,
            rol: 'invitado',
            es_beta_tester: 0,
            club_id: 1,
            club_nombre: null,
            es_visitante: 0,
            estado: 'confirmada',
            asistencia: 'presente',
            es_invitado_qr: true
          }));
          return res.json([...resultados, ...extras]);
        }
        res.json(resultados);
      }
    );
  });
});

// ✨ ELIMINACIÓN: Disolver mesa + Notificaciones automáticas (Soporta Rol y Juegos de Mesa)
router.delete('/:id', verificarToken, (req, res) => {
  const partidaId = req.params.id;
  const usuarioId = req.usuario.id;
  const rolUsuario = req.usuario.rol;

  db.query("SELECT dungeon_master_id, titulo, evento_id, etiqueta FROM partidas WHERE id = ?", [partidaId], (err, resultados) => {
    if (err) return res.status(500).send('Error de servidor.');
    if (resultados.length === 0) return res.status(404).send('La mesa no existe.');

    const { dungeon_master_id: dmId, titulo, evento_id, etiqueta } = resultados[0];

    if (dmId !== usuarioId && (rolUsuario !== 'admin' && rolUsuario !== 'superadmin')) {
      return res.status(403).send('No tienes autoridad para disolver esta mesa.');
    }

    db.query(`
      SELECT i.usuario_id, u.telegram_chat_id 
      FROM inscripciones i 
      JOIN usuarios u ON i.usuario_id = u.id 
      WHERE i.partida_id = ?`, [partidaId], (err, inscritos) => {
      if (inscritos && inscritos.length > 0) {
        const mensaje = `El Organizador de "${titulo}" ha disuelto la mesa. Tu inscripción ha sido cancelada.`;
        const values = inscritos.map(j => [j.usuario_id, mensaje]);
        db.query("INSERT INTO notificaciones (usuario_id, mensaje) VALUES ?", [values], (err) => {
          if (err) console.error("Error al crear notificaciones:", err);
        });

        // 🔔 ALERTA PUSH DE CANCELACIÓN A TODOS LOS JUGADORES INSCRIPTOS
        const idsInscritos = inscritos.map(j => j.usuario_id);
        enviarPushAUsuarios(idsInscritos, {
          titulo: '⚠️ Mesa Cancelada',
          cuerpo: `Se disolvió la mesa "${titulo}" (${etiqueta}). Tu inscripción fue cancelada.`,
          url: '/'
        });
      }

      db.query("DELETE FROM partidas WHERE id = ?", [partidaId], (err) => {
        if (err) return res.status(500).send('Error al disolver la mesa.');
        
        const tipoMesaLog = etiqueta === 'Juegos de Mesa' ? 'ELIMINAR_JUEGO' : 'ELIMINAR_MESA';
        registrarLog(req.usuario, tipoMesaLog, `Disolvió la mesa de ${etiqueta} "${titulo}"${dmId !== usuarioId ? ' (Acción de Administrador)' : ''}.`);

        const io = req.app.get('io');
        if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(evento_id) });

        res.send('Mesa disuelta correctamente y aventureros notificados.');
      });
    });
  });
});

// ✨ EDICIÓN: Modificar detalles de la mesa
router.put('/:id', verificarToken, (req, res) => {
  const partidaId = req.params.id;
  const usuarioId = req.usuario.id;
  const rolUsuario = req.usuario.rol;

  db.query("SELECT dungeon_master_id, evento_id, titulo as titulo_viejo, etiqueta as etiqueta_vieja FROM partidas WHERE id = ?", [partidaId], (err, resultados) => {
    if (err || resultados.length === 0) return res.status(404).json({ error: 'Mesa no encontrada.' });

    const { dungeon_master_id: dmId, evento_id, titulo_viejo, etiqueta_vieja } = resultados[0];

    if (dmId !== usuarioId && (rolUsuario !== 'admin' && rolUsuario !== 'superadmin')) {
      return res.status(403).json({ error: 'Sin permisos.' });
    }

    const { titulo, descripcion, requisitos, sistema, sistema_id, cupo, turno, etiqueta, apta_novatos, para_infancias, clasificacion_edad, materiales_pedidos } = req.body;
    const edadClasif = clasificacion_edad || (para_infancias ? 'menores' : 'todas');

    const esOrganizadorValido = rolUsuario === 'dm' || rolUsuario === 'admin' || rolUsuario === 'superadmin';
    const esJugador = rolUsuario === 'jugador' || rolUsuario === 'aventurero';

    if (!esOrganizadorValido && !(esJugador && etiqueta === 'Juegos de Mesa')) {
      return res.status(403).json({ error: 'No posees permisos de DM para esta acción.' });
    }

    const sqlUpdate = `
      UPDATE partidas 
      SET titulo = ?, descripcion = ?, requisitos = ?, sistema = ?, sistema_id = ?, cupo = ?, turno = ?, etiqueta = ?, apta_novatos = ?, para_infancias = ?, clasificacion_edad = ?, materiales_pedidos = ?
      WHERE id = ?
    `;

    db.query(sqlUpdate, [titulo, descripcion, requisitos, sistema, sistema_id || null, cupo, turno, etiqueta, apta_novatos, edadClasif === 'menores' ? 1 : 0, edadClasif, materiales_pedidos, partidaId], (err) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: 'Error al actualizar registros.' });
      }

      registrarLog(req.usuario, 'EDITAR_MESA', `Reescribió los detalles de la mesa de ${etiqueta_vieja} "${titulo_viejo}" (Ahora: "${titulo}").`);

      const io = req.app.get('io');
      if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(evento_id) });

      res.json({ mensaje: '¡Cambios grabados!' });
    });
  });
});

// ✨ NOTIFICAR JUGADORES: Enviar un mensaje de Telegram a todos los inscritos en la mesa
router.post('/:id/notificar-jugadores', verificarToken, (req, res) => {
  const partidaId = req.params.id;
  const usuarioId = req.usuario.id;
  const { mensaje } = req.body;

  if (!mensaje || mensaje.trim() === '') {
    return res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
  }

  db.query("SELECT dungeon_master_id, titulo, etiqueta FROM partidas WHERE id = ?", [partidaId], (err, resultados) => {
    if (err) return res.status(500).json({ error: 'Error del servidor.' });
    if (resultados.length === 0) return res.status(404).json({ error: 'La mesa no existe.' });

    const { dungeon_master_id, titulo, etiqueta } = resultados[0];

    if (dungeon_master_id !== usuarioId && req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin') {
      return res.status(403).json({ error: 'No tienes autorización para enviar mensajes a esta mesa.' });
    }

    const sqlInscritos = `
      SELECT u.id, u.nombre
      FROM inscripciones i 
      JOIN usuarios u ON i.usuario_id = u.id 
      WHERE i.partida_id = ?
    `;

    db.query(sqlInscritos, [partidaId], async (err, jugadores) => {
      if (err) return res.status(500).json({ error: 'Error al consultar jugadores.' });

      if (!jugadores || jugadores.length === 0) {
        return res.status(200).json({ mensaje: 'No hay jugadores inscriptos en esta mesa todavía.' });
      }

      const idsJugadores = jugadores.map(j => j.id);
      const resultado = await enviarPushAUsuarios(idsJugadores, {
        titulo: `🧙‍♂️ Aviso de tu DM en "${titulo}"`,
        cuerpo: mensaje.trim().slice(0, 300),
        url: '/'
      });

      // También guardamos aviso in-app en la campana del Gremio para quienes aún no activaron Push
      const notifValues = idsJugadores.map(uid => [uid, `🧙‍♂️ Aviso de tu DM en "${titulo}": ${mensaje.trim()}`]);
      db.query("INSERT INTO notificaciones (usuario_id, mensaje) VALUES ?", [notifValues], () => {});

      res.json({
        mensaje: resultado.enviados > 0
          ? `Aviso enviado por Push a ${resultado.enviados} dispositivo(s) y guardado en la campana de los ${idsJugadores.length} jugador(es).`
          : `Aviso guardado en la campana de los ${idsJugadores.length} jugador(es) (aún no activaron notificaciones Push en su celular).`
      });
    });
  });
});


// ✨ LOGÍSTICA: Reporte completo para Fundadores (Rol y Juegos de Mesa)
router.get('/reporte-logistico/:eventoId', verificarToken, (req, res) => {
  if ((req.usuario.rol !== 'admin' && req.usuario.rol !== 'superadmin')) return res.status(403).json({ error: 'Acceso reservado a los fundadores.' });

  const sql = `
    SELECT 
      p.titulo as mesa, 
      p.etiqueta,
      p.sistema, 
      p.turno, 
      p.materiales_pedidos,
      u.nombre as dm_o_creador_nombre, 
      u.nombre_completo,
      u.es_dm_nuevo, 
      GROUP_CONCAT(uj.nombre SEPARATOR ', ') as jugadores
    FROM partidas p
    JOIN usuarios u ON p.dungeon_master_id = u.id
    LEFT JOIN inscripciones i ON p.id = i.partida_id
    LEFT JOIN usuarios uj ON i.usuario_id = uj.id
    WHERE p.evento_id = ?
    GROUP BY p.id
    ORDER BY p.turno ASC, p.etiqueta ASC
  `;

  db.query(sql, [req.params.eventoId], (err, resultados) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Error al generar el reporte logístico.' });
    }
    
    // Registrar en bitácora quién y cuándo exportó la logística
    db.query("SELECT nombre FROM eventos WHERE id = ?", [req.params.eventoId], (err2, result2) => {
       const nombreEv = result2 && result2[0] ? result2[0].nombre : 'Desconocido';
       registrarLog(req.usuario, 'REPORTE_LOGISTICA', `Exportó la planilla logística de la jornada "${nombreEv}".`);
    });

    res.json(resultados);
  });
});


// ✨ NUEVO: EXPULSAR JUGADOR (Solo DM o Admin)
router.delete('/:id/expulsar/:usuario_id', verificarToken, (req, res) => {
  const idPartida = req.params.id;
  const usuarioAExpulsar = req.params.usuario_id;
  const idSolicitante = req.usuario.id;
  const rolSolicitante = req.usuario.rol;

  db.query(`SELECT dungeon_master_id, titulo, evento_id FROM partidas WHERE id = ?`, [idPartida], (err, pResult) => {
    if (err) return res.status(500).json({error: 'Error del servidor'});
    if (pResult.length === 0) return res.status(404).json({error: 'Mesa no encontrada'});

    const dmId = pResult[0].dungeon_master_id;
    if (dmId !== idSolicitante && (rolSolicitante !== 'admin' && rolSolicitante !== 'superadmin')) {
      return res.status(403).json({error: 'No tienes permiso para expulsar jugadores de esta mesa.'});
    }

    db.query('DELETE FROM inscripciones WHERE partida_id = ? AND usuario_id = ?', [idPartida, usuarioAExpulsar], async (err, resultado) => {
      if (err) return res.status(500).json({error: 'Error al expulsar al jugador.'});
      if (resultado.affectedRows === 0) return res.status(404).json({error: 'El jugador no estaba en la mesa.'});
      
      const io = req.app.get('io');
      // Promover automáticamente al primer suplente si existía
      await promoverPrimerSuplente(idPartida, pResult[0].evento_id, pResult[0].titulo, pResult[0].etiqueta, null, io);

      if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: pResult[0].evento_id });
      
      res.json({ mensaje: 'Jugador retirado de la mesa.' });
    });
  });
});

module.exports = router;


// Confirmar cupo en una mesa continuada
router.put('/:id/inscripciones/confirmar', verificarToken, (req, res) => {
  const idPartida = req.params.id;
  const idUsuario = req.usuario.id;

  const sqlUpdate = "UPDATE inscripciones SET estado = 'confirmada' WHERE partida_id = ? AND usuario_id = ?";
  db.query(sqlUpdate, [idPartida, idUsuario], (err, resultado) => {
    if (err) return res.status(500).json({ error: 'Error al confirmar cupo.' });
    if (resultado.affectedRows === 0) return res.status(404).json({ error: 'No tienes un cupo pendiente en esta mesa.' });
    
    db.query("SELECT evento_id FROM partidas WHERE id = ?", [idPartida], (err, evRes) => {
      if (!err && evRes.length > 0) {
        const io = req.app.get('io');
        if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: evRes[0].evento_id });
      }
    });

    res.json({ mensaje: '¡Cupo confirmado!' });
  });
});

// =========================================================================
// 🧙‍♂️ PERSONAJES PREGENERADOS (PDF) POR MESA
// =========================================================================

// 1. Listar personajes pregenerados de una mesa (sin el blob binario)
router.get('/:id/personajes', verificarToken, async (req, res) => {
  const partidaId = parseInt(req.params.id, 10);
  if (!partidaId || isNaN(partidaId)) {
    return res.status(400).json({ error: 'ID de mesa inválido.' });
  }
  try {
    const [rows] = await db.promise().query(
      `SELECT pj.id, pj.partida_id, pj.nombre, pj.descripcion, pj.nombre_archivo,
              pj.tamano_bytes, pj.elegido_por_usuario_id, pj.elegido_en, pj.creado_en,
              u.nombre AS elegido_por_nombre
       FROM personajes_pregenerados pj
       LEFT JOIN usuarios u ON pj.elegido_por_usuario_id = u.id
       WHERE pj.partida_id = ?
       ORDER BY pj.id ASC`,
      [partidaId]
    );
    res.json(rows || []);
  } catch (err) {
    console.error('Error listando personajes pregenerados:', err);
    res.status(500).json({ error: 'No se pudieron cargar los personajes pregenerados.' });
  }
});

// 2. Subir un personaje pregenerado en PDF (Solo DM de la mesa o Admin)
router.post('/:id/personajes', verificarToken, async (req, res) => {
  const partidaId = parseInt(req.params.id, 10);
  const { nombre, descripcion, nombre_archivo, pdf_base64 } = req.body || {};

  if (!partidaId || isNaN(partidaId)) {
    return res.status(400).json({ error: 'ID de mesa inválido.' });
  }
  const nombreLimpio = String(nombre || '').trim().slice(0, 120);
  const descLimpia = descripcion ? String(descripcion).trim().slice(0, 255) : null;
  const archivoLimpio = String(nombre_archivo || 'personaje.pdf').replace(/[^a-zA-Z0-9._\- ]/g, '_').slice(0, 200);

  if (!nombreLimpio) {
    return res.status(400).json({ error: 'Ingresá el nombre del personaje.' });
  }
  if (!pdf_base64 || typeof pdf_base64 !== 'string') {
    return res.status(400).json({ error: 'Debés adjuntar un archivo PDF.' });
  }

  try {
    const [partidas] = await db.promise().query(
      'SELECT id, evento_id, dungeon_master_id FROM partidas WHERE id = ? LIMIT 1',
      [partidaId]
    );
    if (!partidas || partidas.length === 0) {
      return res.status(404).json({ error: 'Mesa no encontrada.' });
    }
    const partida = partidas[0];
    const esAdmin = req.usuario.rol === 'admin' || req.usuario.rol === 'superadmin';
    if (Number(partida.dungeon_master_id) !== Number(req.usuario.id) && !esAdmin) {
      return res.status(403).json({ error: 'Solo el Director de Juego de esta mesa o un Administrador puede cargar personajes.' });
    }

    const [[conteo]] = await db.promise().query(
      'SELECT COUNT(*) AS total FROM personajes_pregenerados WHERE partida_id = ?',
      [partidaId]
    );
    if (Number(conteo?.total || 0) >= 12) {
      return res.status(400).json({ error: 'Máximo 12 personajes pregenerados por mesa.' });
    }

    const base64Puro = pdf_base64.includes(',') ? pdf_base64.split(',').pop() : pdf_base64;
    const buffer = Buffer.from(base64Puro, 'base64');

    const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB
    if (!buffer || buffer.length < 10) {
      return res.status(400).json({ error: 'El archivo PDF está vacío o dañado.' });
    }
    if (buffer.length > MAX_PDF_BYTES) {
      return res.status(400).json({ error: 'El PDF supera el límite de 5 MB por personaje.' });
    }
    // Verificar firma mágica %PDF-
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return res.status(400).json({ error: 'El archivo seleccionado no es un PDF válido.' });
    }

    const [insertRes] = await db.promise().query(
      `INSERT INTO personajes_pregenerados (partida_id, nombre, descripcion, nombre_archivo, pdf_data, tamano_bytes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [partidaId, nombreLimpio, descLimpia, archivoLimpio, buffer, buffer.length]
    );

    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(partida.evento_id) });

    res.status(201).json({
      id: insertRes.insertId,
      nombre: nombreLimpio,
      mensaje: `Personaje "${nombreLimpio}" cargado con éxito.`
    });
  } catch (err) {
    console.error('Error subiendo personaje PDF:', err);
    res.status(500).json({ error: 'No se pudo subir el archivo PDF del personaje.' });
  }
});

// 3. Ver / Descargar PDF de un personaje pregenerado
router.get('/personajes/:pjId/pdf', verificarToken, async (req, res) => {
  const pjId = parseInt(req.params.pjId, 10);
  if (!pjId || isNaN(pjId)) return res.status(400).json({ error: 'ID inválido.' });

  try {
    const [rows] = await db.promise().query(
      'SELECT nombre_archivo, pdf_data FROM personajes_pregenerados WHERE id = ? LIMIT 1',
      [pjId]
    );
    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'Personaje no encontrado.' });
    }
    const nombreSeguro = String(rows[0].nombre_archivo || 'personaje.pdf').replace(/[^a-zA-Z0-9._\- ]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${nombreSeguro}"`);
    res.send(rows[0].pdf_data);
  } catch (err) {
    console.error('Error sirviendo PDF de personaje:', err);
    res.status(500).json({ error: 'No se pudo abrir el PDF.' });
  }
});

// 4. Elegir un personaje pregenerado (Jugador titular de la mesa; 1 PJ por jugador)
router.post('/personajes/:pjId/elegir', verificarToken, async (req, res) => {
  const pjId = parseInt(req.params.pjId, 10);
  if (!pjId || isNaN(pjId)) return res.status(400).json({ error: 'ID inválido.' });

  try {
    const [pjs] = await db.promise().query(
      `SELECT pj.id, pj.partida_id, pj.nombre, pj.elegido_por_usuario_id, p.evento_id
       FROM personajes_pregenerados pj
       JOIN partidas p ON pj.partida_id = p.id
       WHERE pj.id = ? LIMIT 1`,
      [pjId]
    );
    if (!pjs || pjs.length === 0) {
      return res.status(404).json({ error: 'Personaje no encontrado.' });
    }
    const pj = pjs[0];

    // Verificar que el jugador esté inscripto como titular en la mesa
    const [insc] = await db.promise().query(
      "SELECT id, estado FROM inscripciones WHERE partida_id = ? AND usuario_id = ? LIMIT 1",
      [pj.partida_id, req.usuario.id]
    );
    if (!insc || insc.length === 0 || insc[0].estado === 'espera') {
      return res.status(403).json({ error: 'Debés estar inscripto como titular en esta mesa para elegir un personaje.' });
    }

    if (pj.elegido_por_usuario_id && Number(pj.elegido_por_usuario_id) !== Number(req.usuario.id)) {
      return res.status(409).json({ error: 'Ese personaje ya fue elegido por otro aventurero.' });
    }

    // Liberar cualquier otro PJ que este mismo jugador hubiera elegido antes en la misma mesa
    await db.promise().query(
      'UPDATE personajes_pregenerados SET elegido_por_usuario_id = NULL, elegido_en = NULL WHERE partida_id = ? AND elegido_por_usuario_id = ?',
      [pj.partida_id, req.usuario.id]
    );

    const [upd] = await db.promise().query(
      'UPDATE personajes_pregenerados SET elegido_por_usuario_id = ?, elegido_en = NOW() WHERE id = ? AND (elegido_por_usuario_id IS NULL OR elegido_por_usuario_id = ?)',
      [req.usuario.id, pjId, req.usuario.id]
    );
    if (upd.affectedRows === 0) {
      return res.status(409).json({ error: 'Otro jugador acaba de elegir este personaje.' });
    }

    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(pj.evento_id) });

    res.json({ ok: true, mensaje: `¡Elegiste a "${pj.nombre}" para esta aventura!` });
  } catch (err) {
    console.error('Error eligiendo personaje:', err);
    res.status(500).json({ error: 'No se pudo reservar el personaje.' });
  }
});

// 5. Liberar un personaje elegido (el propio jugador, el DM o un Admin)
router.post('/personajes/:pjId/liberar', verificarToken, async (req, res) => {
  const pjId = parseInt(req.params.pjId, 10);
  if (!pjId || isNaN(pjId)) return res.status(400).json({ error: 'ID inválido.' });

  try {
    const [pjs] = await db.promise().query(
      `SELECT pj.id, pj.elegido_por_usuario_id, p.dungeon_master_id, p.evento_id
       FROM personajes_pregenerados pj
       JOIN partidas p ON pj.partida_id = p.id
       WHERE pj.id = ? LIMIT 1`,
      [pjId]
    );
    if (!pjs || pjs.length === 0) return res.status(404).json({ error: 'Personaje no encontrado.' });

    const pj = pjs[0];
    const esAdmin = req.usuario.rol === 'admin' || req.usuario.rol === 'superadmin';
    const puedeLiberar =
      Number(pj.elegido_por_usuario_id) === Number(req.usuario.id) ||
      Number(pj.dungeon_master_id) === Number(req.usuario.id) ||
      esAdmin;

    if (!puedeLiberar) {
      return res.status(403).json({ error: 'No tenés permiso para liberar este personaje.' });
    }

    await db.promise().query(
      'UPDATE personajes_pregenerados SET elegido_por_usuario_id = NULL, elegido_en = NULL WHERE id = ?',
      [pjId]
    );

    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(pj.evento_id) });

    res.json({ ok: true, mensaje: 'Personaje liberado.' });
  } catch (err) {
    console.error('Error liberando personaje:', err);
    res.status(500).json({ error: 'No se pudo liberar el personaje.' });
  }
});

// 6. Eliminar un personaje pregenerado (Solo DM o Admin)
router.delete('/personajes/:pjId', verificarToken, async (req, res) => {
  const pjId = parseInt(req.params.pjId, 10);
  if (!pjId || isNaN(pjId)) return res.status(400).json({ error: 'ID inválido.' });

  try {
    const [pjs] = await db.promise().query(
      `SELECT pj.id, p.dungeon_master_id, p.evento_id
       FROM personajes_pregenerados pj
       JOIN partidas p ON pj.partida_id = p.id
       WHERE pj.id = ? LIMIT 1`,
      [pjId]
    );
    if (!pjs || pjs.length === 0) return res.status(404).json({ error: 'Personaje no encontrado.' });

    const pj = pjs[0];
    const esAdmin = req.usuario.rol === 'admin' || req.usuario.rol === 'superadmin';
    if (Number(pj.dungeon_master_id) !== Number(req.usuario.id) && !esAdmin) {
      return res.status(403).json({ error: 'Solo el Director de Juego o un Administrador puede eliminar personajes.' });
    }

    await db.promise().query('DELETE FROM personajes_pregenerados WHERE id = ?', [pjId]);

    const io = req.app.get('io');
    if (io) emitirAClub(io, 'actualizacion-mesas', { eventoId: parseInt(pj.evento_id) });

    res.json({ ok: true });
  } catch (err) {
    console.error('Error eliminando personaje:', err);
    res.status(500).json({ error: 'No se pudo eliminar el personaje.' });
  }
});

// =========================================================================
// 💬 CHAT / TABERNA BIDIRECCIONAL DE LA MESA (DM <-> Jugadores inscriptos)
// =========================================================================

async function verificarAccesoChatMesa(partidaId, usuarioReq) {
  const [partidas] = await db.promise().query(
    'SELECT id, titulo, dungeon_master_id, evento_id FROM partidas WHERE id = ? LIMIT 1',
    [partidaId]
  );
  if (!partidas || partidas.length === 0) return { existe: false, permitido: false };
  const partida = partidas[0];
  const esAdmin = usuarioReq.rol === 'admin' || usuarioReq.rol === 'superadmin';
  const esDM = Number(partida.dungeon_master_id) === Number(usuarioReq.id);
  if (esAdmin || esDM) return { existe: true, permitido: true, esDM, esAdmin, partida };

  const [insc] = await db.promise().query(
    'SELECT id FROM inscripciones WHERE partida_id = ? AND usuario_id = ? LIMIT 1',
    [partidaId, usuarioReq.id]
  );
  return {
    existe: true,
    permitido: Boolean(insc && insc.length > 0),
    esDM: false,
    esAdmin: false,
    partida
  };
}

// 1. Obtener mensajes de la mesa
router.get('/:id/mensajes', verificarToken, async (req, res) => {
  const partidaId = parseInt(req.params.id, 10);
  if (!partidaId || isNaN(partidaId)) return res.status(400).json({ error: 'ID de mesa inválido.' });

  try {
    const acceso = await verificarAccesoChatMesa(partidaId, req.usuario);
    if (!acceso.existe) return res.status(404).json({ error: 'Mesa no encontrada.' });
    if (!acceso.permitido) {
      return res.status(403).json({ error: 'Solo el Master y los jugadores inscriptos pueden ver el chat de esta mesa.' });
    }

    const [mensajes] = await db.promise().query(
      `SELECT m.id, m.partida_id, m.usuario_id, m.mensaje, m.creado_en,
              u.nombre AS autor_nombre, u.avatar AS autor_avatar, u.rol AS autor_rol,
              IFNULL(u.es_beta_tester, 0) AS autor_es_beta_tester,
              (m.usuario_id = p.dungeon_master_id) AS es_del_dm
       FROM partidas_mensajes m
       JOIN usuarios u ON m.usuario_id = u.id
       JOIN partidas p ON m.partida_id = p.id
       WHERE m.partida_id = ?
       ORDER BY m.creado_en ASC, m.id ASC
       LIMIT 100`,
      [partidaId]
    );

    res.json(mensajes || []);
  } catch (err) {
    console.error('Error cargando mensajes de mesa:', err);
    res.status(500).json({ error: 'No se pudieron cargar los mensajes de la mesa.' });
  }
});

// 2. Enviar mensaje en la mesa (DM -> Push a jugadores | Jugador -> Push al DM)
router.post('/:id/mensajes', verificarToken, async (req, res) => {
  const partidaId = parseInt(req.params.id, 10);
  const texto = String(req.body?.mensaje || '').trim();
  if (!partidaId || isNaN(partidaId)) return res.status(400).json({ error: 'ID de mesa inválido.' });
  if (!texto) return res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
  if (texto.length > 600) return res.status(400).json({ error: 'El mensaje no puede superar los 600 caracteres.' });

  try {
    const acceso = await verificarAccesoChatMesa(partidaId, req.usuario);
    if (!acceso.existe) return res.status(404).json({ error: 'Mesa no encontrada.' });
    if (!acceso.permitido) {
      return res.status(403).json({ error: 'Debés estar inscripto en esta mesa para escribir mensajes.' });
    }

    const [insertRes] = await db.promise().query(
      'INSERT INTO partidas_mensajes (partida_id, usuario_id, mensaje) VALUES (?, ?, ?)',
      [partidaId, req.usuario.id, texto]
    );

    const io = req.app.get('io');
    if (io) {
      io.emit('actualizacion-chat-mesa', { partidaId });
    }

    const { partida, esDM } = acceso;
    const preview = texto.length > 160 ? `${texto.slice(0, 157)}...` : texto;

    if (esDM) {
      // DM escribe -> Push a todos los inscriptos de la mesa (excepto el propio DM)
      const [jugadores] = await db.promise().query(
        'SELECT usuario_id FROM inscripciones WHERE partida_id = ? AND usuario_id != ?',
        [partidaId, req.usuario.id]
      );
      const ids = (jugadores || []).map((j) => j.usuario_id);
      if (ids.length > 0) {
        enviarPushAUsuarios(ids, {
          titulo: `💬 Mensaje de tu DM en "${partida.titulo}"`,
          cuerpo: `${req.usuario.nombre}: ${preview}`,
          url: '/'
        });
      }
    } else {
      // Jugador (o Admin) escribe -> Push al DM de la mesa
      if (Number(partida.dungeon_master_id) !== Number(req.usuario.id)) {
        enviarPushAUsuarios([partida.dungeon_master_id], {
          titulo: `💬 Mensaje en tu mesa "${partida.titulo}"`,
          cuerpo: `${req.usuario.nombre}: ${preview}`,
          url: '/'
        });
      }
    }

    res.status(201).json({ ok: true, id: insertRes.insertId });
  } catch (err) {
    console.error('Error enviando mensaje en mesa:', err);
    res.status(500).json({ error: 'No se pudo enviar el mensaje.' });
  }
});

// 3. Eliminar mensaje (autor, DM de la mesa o Admin)
router.delete('/mensajes/:msgId', verificarToken, async (req, res) => {
  const msgId = parseInt(req.params.msgId, 10);
  if (!msgId || isNaN(msgId)) return res.status(400).json({ error: 'ID inválido.' });

  try {
    const [rows] = await db.promise().query(
      `SELECT m.id, m.partida_id, m.usuario_id, p.dungeon_master_id
       FROM partidas_mensajes m
       JOIN partidas p ON m.partida_id = p.id
       WHERE m.id = ? LIMIT 1`,
      [msgId]
    );
    if (!rows || rows.length === 0) return res.status(404).json({ error: 'Mensaje no encontrado.' });

    const m = rows[0];
    const esAdmin = req.usuario.rol === 'admin' || req.usuario.rol === 'superadmin';
    const puedeBorrar =
      Number(m.usuario_id) === Number(req.usuario.id) ||
      Number(m.dungeon_master_id) === Number(req.usuario.id) ||
      esAdmin;

    if (!puedeBorrar) {
      return res.status(403).json({ error: 'No tenés permiso para borrar este mensaje.' });
    }

    await db.promise().query('DELETE FROM partidas_mensajes WHERE id = ?', [msgId]);
    const io = req.app.get('io');
    if (io) io.emit('actualizacion-chat-mesa', { partidaId: m.partida_id });

    res.json({ ok: true });
  } catch (err) {
    console.error('Error eliminando mensaje de mesa:', err);
    res.status(500).json({ error: 'No se pudo borrar el mensaje.' });
  }
});
