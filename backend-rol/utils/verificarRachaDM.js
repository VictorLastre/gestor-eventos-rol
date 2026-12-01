const db = require('../config/db');

const MENSAJE_RACHA_DM =
  'A dónde tan narrativo, viejo omnipresente. ¡Bancamos un montón tu servicio, aprovecha a disfrutar del evento y descansar! Démosle el espacio a los masters que no han tenido lugar, nos vemos el evento que viene';

/**
 * Verifica si un DM ya dirigió mesas de Rol en los 2 eventos inmediatamente anteriores
 * (no suspendidos) de la misma sede.
 * @returns {Promise<{ bloqueado: boolean, mensaje?: string }>}
 */
const verificarRachaDM = async (usuarioId, eventoId) => {
  try {
    const [evActualRows] = await db.promise().query(
      'SELECT id, IFNULL(club_id, 1) AS club_id, fecha FROM eventos WHERE id = ? LIMIT 1',
      [eventoId]
    );
    if (!evActualRows || evActualRows.length === 0) {
      return { bloqueado: false };
    }

    const { club_id: clubId, fecha } = evActualRows[0];

    // Buscamos los 2 eventos inmediatamente anteriores de la misma sede (excluyendo suspendidos)
    const [anteriores] = await db.promise().query(
      `SELECT id
       FROM eventos
       WHERE IFNULL(club_id, 1) = ?
         AND id != ?
         AND fecha <= ?
         AND estado != 'Suspendido'
       ORDER BY fecha DESC, id DESC
       LIMIT 2`,
      [clubId, eventoId, fecha]
    );

    if (!anteriores || anteriores.length < 2) {
      return { bloqueado: false };
    }

    const idsAnteriores = anteriores.map((e) => e.id);
    const [dirigidosRows] = await db.promise().query(
      `SELECT COUNT(DISTINCT evento_id) AS total
       FROM partidas
       WHERE dungeon_master_id = ?
         AND etiqueta != 'Juegos de Mesa'
         AND evento_id IN (?, ?)`,
      [usuarioId, idsAnteriores[0], idsAnteriores[1]]
    );

    const dirigidos = Number(dirigidosRows?.[0]?.total) || 0;
    if (dirigidos >= 2) {
      return { bloqueado: true, mensaje: MENSAJE_RACHA_DM };
    }

    return { bloqueado: false };
  } catch (err) {
    console.error('Error verificando racha consecutiva de DM:', err);
    return { bloqueado: false };
  }
};

module.exports = { verificarRachaDM, MENSAJE_RACHA_DM };
