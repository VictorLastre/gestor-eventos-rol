const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('../config/db');
const { enviarMensajeTelegram } = require('../utils/telegram');
const { verificarTokenVinculo } = require('../utils/telegramLink');

const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
if (!WEBHOOK_SECRET) {
  console.warn('⚠️ TELEGRAM_WEBHOOK_SECRET no configurado: el webhook de Telegram no valida el origen de las peticiones.');
}

// 🛡️ Verifica que la petición provenga realmente de Telegram (header secret_token de setWebhook)
const verificarOrigenTelegram = (req, res, next) => {
  if (!WEBHOOK_SECRET) return next(); // Modo compatibilidad hasta configurar el secreto

  const recibido = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] || ''));
  const esperado = Buffer.from(WEBHOOK_SECRET);
  if (recibido.length !== esperado.length || !crypto.timingSafeEqual(recibido, esperado)) {
    return res.status(403).send('Forbidden');
  }
  next();
};

// Webhook que Telegram llamará cuando reciba un mensaje
router.post('/webhook', verificarOrigenTelegram, async (req, res) => {
  // Telegram requiere un 200 OK rápido para no reintentar
  res.status(200).send('OK');

  try {
    const { message } = req.body || {};
    if (!message || typeof message.text !== 'string' || !message.text.startsWith('/start')) return;

    const chatId = message.chat?.id;
    const parametro = message.text.split(' ')[1];
    if (!chatId || !parametro) return;

    // ✨ Solo aceptamos tokens firmados por el servidor (evita vincular cuentas ajenas con "/start <id>")
    const userId = verificarTokenVinculo(parametro);
    if (!userId) {
      await enviarMensajeTelegram(
        chatId,
        '⚠️ <b>Enlace inválido o desactualizado.</b>\n\nIngresa a tu perfil en rollapampa.org y usa el botón <b>"Activar Notificaciones"</b> para generar un enlace nuevo.'
      );
      return;
    }

    db.query('UPDATE usuarios SET telegram_chat_id = ? WHERE id = ?', [chatId, userId], async (err, resultado) => {
      if (err) {
        console.error('Error al actualizar el ID de Telegram:', err);
        return;
      }
      if (resultado.affectedRows > 0) {
        await enviarMensajeTelegram(
          chatId,
          `✅ <b>¡Vinculación Exitosa!</b>\n\nTu cuenta de la Asociación de Rol La Pampa ha sido enlazada correctamente.\n\nA partir de ahora recibirás aquí los avisos de tus mesas y los mensajes de tu Master. ¡Que rueden los dados!`
        );
        const io = req.app.get('io');
        if (io) io.emit('actualizacion-usuarios');
      }
    });
  } catch (error) {
    console.error('Error procesando el webhook de Telegram:', error);
  }
});

module.exports = router;
