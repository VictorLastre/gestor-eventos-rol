const cron = require('node-cron');
const db = require('../config/db');
const { enviarPushAUsuarios } = require('../utils/push');

const PASOS_RUTINA_BETA = [
  {
    paso: 1,
    diaMinimo: 0,
    titulo: '🚀 Desafío Beta #1: ¡Arrancamos la recta final a Google Play!',
    mensaje:
      '¡Buenas Pioneros! 🎲📱 Ya activamos la ronda final de 14 días para pasar Rol La Pampa a Producción en Google Play.\n\nMisión de hoy (30 segundos):\n1. Tocá "✅ Confirmar Lectura" acá abajo.\n2. Entrá al Tablón → "Jornada de Prueba Beta" y anotate en una de las mesas de prueba.\n\n¡Gracias por el aguante!',
  },
  {
    paso: 2,
    diaMinimo: 3,
    titulo: '🧙‍♂️ Desafío Beta #2: Probá los Personajes Pregenerados (PDF)',
    mensaje:
      '¡Día 4 de prueba! Hoy estrenamos las fichas de personajes pregenerados en PDF 📄\n\nMisión de hoy:\n1. Tocá "✅ Confirmar Lectura" acá.\n2. Entrá a la mesa de prueba en el Tablón, abrí uno de los PDFs de personajes con "Leer PDF" y tocá "⚔️ Elegir PJ" para reservar tu favorito.',
  },
  {
    paso: 3,
    diaMinimo: 6,
    titulo: '💬 Desafío Beta #3: Probá el Chat de la Mesa + Actualizá la App',
    mensaje:
      '¡Mitad de recorrido! 🎉\n\nMisión de hoy:\n1. Si Google Play te muestra una actualización disponible de Rol La Pampa, dale a "Actualizar".\n2. Entrá a la mesa de prueba y escribí un saludo cortito en "💬 Mensajes de la Mesa" para probar el chat en tiempo real.\n3. Confirmá lectura acá abajo.',
  },
  {
    paso: 4,
    diaMinimo: 9,
    titulo: '⭐ Desafío Beta #4: Comentario privado en Google Play',
    mensaje:
      '¡Falta muy poco! 🙌\n\nMisión de hoy:\n1. Buscá "Rol La Pampa" en Google Play y dejá un comentario cortito en la sección "Comentarios privados para el desarrollador" (ej. qué te gustó del chat, los PDFs o la grilla de mesas).\n2. Confirmá lectura acá abajo y chusmeá tu marco BETA en el Salón de la Fama.',
  },
  {
    paso: 5,
    diaMinimo: 12,
    titulo: '🏁 Desafío Beta #5: ¡Último empujón de los 14 días!',
    mensaje:
      '¡Llegamos al cierre de la prueba cerrada! 🏆\n\nTocá "✅ Confirmar Lectura" acá abajo y pegale una recorrida rápida a Mi Diario y al Tablón así cerramos los 14 días con actividad al 100%.\n\n¡Mil gracias por ayudarnos a llegar a Google Play!',
  },
];

async function publicarPasoBeta(pasoNumero, autorId = null, clubId = 1, io = null) {
  const def = PASOS_RUTINA_BETA.find((p) => p.paso === pasoNumero);
  if (!def) return { ok: false, error: 'Paso no encontrado' };

  const [insertRes] = await db.promise().query(
    `INSERT INTO canales_mensajes (canal, titulo, mensaje, autor_id, club_id)
     VALUES ('beta_testers', ?, ?, ?, ?)`,
    [def.titulo, def.mensaje, autorId, clubId || 1]
  );

  const terminar = pasoNumero >= PASOS_RUTINA_BETA.length;
  await db.promise().query(
    `UPDATE beta_campana_testeo
     SET ultimo_paso_enviado = ?, activa = ?
     WHERE id = 1`,
    [pasoNumero, terminar ? 0 : 1]
  );

  if (io) {
    io.emit('actualizacion-canales', { canal: 'beta_testers' });
  }

  const [testers] = await db.promise().query(
    'SELECT id FROM usuarios WHERE IFNULL(es_beta_tester, 0) = 1'
  );
  const ids = (testers || []).map((t) => t.id);
  let pushEnviados = 0;
  if (ids.length > 0) {
    const r = await enviarPushAUsuarios(ids, {
      titulo: `📡 ${def.titulo}`,
      cuerpo: 'Entrá a Canal Beta en Rol La Pampa para completar la misión de hoy y confirmar lectura.',
      url: '/',
    });
    pushEnviados = r?.enviados || 0;
  }

  return { ok: true, id: insertRes.insertId, paso: pasoNumero, push_enviados: pushEnviados };
}

function iniciarCronRutinaBeta(app) {
  // Todos los días a las 18:00 hs (Argentina) revisa si corresponde enviar el próximo desafío de la rutina
  cron.schedule(
    '0 18 * * *',
    async () => {
      try {
        const [rows] = await db.promise().query(
          'SELECT * FROM beta_campana_testeo WHERE id = 1 AND activa = 1 LIMIT 1'
        );
        if (!rows || rows.length === 0) return;

        const campana = rows[0];
        if (!campana.iniciada_en) return;

        const diasTranscurridos = Math.floor(
          (Date.now() - new Date(campana.iniciada_en).getTime()) / (24 * 60 * 60 * 1000)
        );

        const siguiente = PASOS_RUTINA_BETA.find(
          (p) => p.paso > Number(campana.ultimo_paso_enviado || 0) && diasTranscurridos >= p.diaMinimo
        );

        if (siguiente) {
          const io = app ? app.get('io') : null;
          const r = await publicarPasoBeta(siguiente.paso, campana.autor_id, campana.club_id, io);
          console.log(`🤖 Rutina Beta 14d: enviado Paso #${siguiente.paso} (push=${r.push_enviados})`);
        }
      } catch (err) {
        console.error('⚠️ Error en cron rutinaBetaTesters:', err.message);
      }
    },
    { timezone: 'America/Argentina/Buenos_Aires' }
  );
}

module.exports = { PASOS_RUTINA_BETA, publicarPasoBeta, iniciarCronRutinaBeta };
