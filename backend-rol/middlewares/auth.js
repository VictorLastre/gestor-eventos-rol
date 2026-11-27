const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');

// Acepta tanto "Bearer <token>" como el token crudo (compatibilidad con el frontend actual)
const extraerToken = (req) => {
  const header = req.headers['authorization'];
  if (!header || typeof header !== 'string') return null;
  return header.startsWith('Bearer ') ? header.slice(7).trim() : header.trim();
};

// ⚠️ Este middleware SIEMPRE exige token. Las rutas públicas simplemente no lo montan.
const verificarToken = (req, res, next) => {
  const token = extraerToken(req);
  if (!token) return res.status(401).json({ error: '¡Alto ahí! Necesitas estar logueado.' });

  jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }, (err, decoded) => {
    if (err) return res.status(401).json({ error: 'Tu Pase VIP es inválido o ha caducado.' });
    req.usuario = decoded;
    // Flag de conveniencia para roles con privilegios
    req.usuario.esAdmin = decoded.rol === 'admin' || decoded.rol === 'superadmin';
    req.usuario.esSuperAdmin = decoded.rol === 'superadmin';
    next();
  });
};

// Middleware exclusivo para Superadministrador (Fundador / Alto Mando Supremo)
const verificarSuperAdmin = (req, res, next) => {
  verificarToken(req, res, () => {
    if (req.usuario && req.usuario.rol === 'superadmin') {
      return next();
    }
    return res.status(403).json({ error: 'Acceso reservado exclusivamente para el Superadministrador del Gremio.' });
  });
};

verificarToken.verificarToken = verificarToken;
verificarToken.verificarSuperAdmin = verificarSuperAdmin;
verificarToken.extraerToken = extraerToken;

module.exports = verificarToken;
