// 🔐 Fuente única del secreto JWT para todo el backend.
// Si no está configurado, el servidor NO arranca: nunca se usan secretos por defecto.
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || !JWT_SECRET.trim()) {
  console.error(
    '❌ FATAL: JWT_SECRET no está configurado.\n' +
    '   Defínelo en el archivo .env / variables de entorno del hosting antes de iniciar el servidor.'
  );
  process.exit(1);
}

if (JWT_SECRET.length < 32) {
  console.warn('⚠️ JWT_SECRET es corto (< 32 caracteres). Se recomienda un valor aleatorio largo.');
}

module.exports = { JWT_SECRET };
