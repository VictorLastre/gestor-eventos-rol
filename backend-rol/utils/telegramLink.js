// 🔗 Tokens firmados para vincular cuentas con el bot de Telegram.
// Formato del parámetro /start:  <userId>_<firma>   (solo [A-Za-z0-9_-], máx. 64 chars, requisito de Telegram)
const crypto = require('crypto');
const { JWT_SECRET } = require('../config/jwt');

const SECRETO = process.env.TELEGRAM_LINK_SECRET || JWT_SECRET;

const firmar = (userId) =>
  crypto.createHmac('sha256', SECRETO)
    .update(`telegram-link:${userId}`)
    .digest('base64url')
    .slice(0, 32);

const generarTokenVinculo = (userId) => `${userId}_${firmar(userId)}`;

// Devuelve el userId si la firma es válida; null en caso contrario
const verificarTokenVinculo = (token) => {
  if (typeof token !== 'string') return null;
  const match = token.match(/^(\d{1,10})_([A-Za-z0-9_-]{32})$/);
  if (!match) return null;

  const userId = parseInt(match[1], 10);
  const esperada = Buffer.from(firmar(userId));
  const recibida = Buffer.from(match[2]);
  if (esperada.length !== recibida.length) return null;

  return crypto.timingSafeEqual(esperada, recibida) ? userId : null;
};

module.exports = { generarTokenVinculo, verificarTokenVinculo };
