const cron = require('node-cron');
const db = require('../config/db');
const { enviarPushClub } = require('../utils/push');

const iniciarCronAvisos = () => {
  // Se ejecuta todos los días a las 14:00 hs (hora del servidor)
  cron.schedule('0 14 * * *', () => {
    console.log("⏰ [Cron] Ejecutando revisión de eventos para avisos semanales...");

    const sql = `
      SELECT id, IFNULL(club_id, 1) AS club_id, nombre, fecha, hora_inicio, hora_fin, lugar, ciudad, estado 
      FROM eventos 
      WHERE estado IN ('Proximo', 'En Curso')
    `;

    db.query(sql, (err, eventos) => {
      if (err) {
        console.error("❌ Error en cron buscando eventos:", err);
        return;
      }

      eventos.forEach(evento => {
        const fechaObj = new Date(evento.fecha);
        const tzOffset = -3 * 60 * 60 * 1000;

        const hoyArgDate = new Date(Date.now() + tzOffset);
        hoyArgDate.setUTCHours(0, 0, 0, 0);

        const eventoArgDate = new Date(fechaObj.getTime());
        const diffTime = eventoArgDate - hoyArgDate;
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

        // Si faltan exactamente 7, 14, 21 o 28 días
        if (diffDays > 0 && diffDays % 7 === 0) {
          enviarConvocatoria(evento, diffDays);
        }
      });
    });
  });
};

const enviarConvocatoria = (evento, diasFaltantes) => {
  const horaInicio = evento.hora_inicio ? evento.hora_inicio.substring(0, 5) : '16:00';
  const horaFin = evento.hora_fin ? evento.hora_fin.substring(0, 5) : '20:00';

  enviarPushClub(evento.club_id, {
    titulo: `⚔️ Faltan ${diasFaltantes} días para ${evento.nombre}`,
    cuerpo: `📍 ${evento.lugar || 'Sede'}${evento.ciudad ? `, ${evento.ciudad}` : ''} (${horaInicio} a ${horaFin} hs). ¡Publicá tu mesa o anotate para jugar!`,
    url: '/'
  });
  console.log(`📢 Aviso semanal Push enviado para el evento: ${evento.nombre} (faltan ${diasFaltantes} días)`);
};

module.exports = iniciarCronAvisos;
