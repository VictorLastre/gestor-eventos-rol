const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const rateLimit = require('express-rate-limit');

const { JWT_SECRET } = require('../config/jwt');
const { esPasswordValida, MENSAJE_ERROR_PASSWORD } = require('../utils/validarPassword');
const { validarNombreUsuario } = require('../utils/validarNombreUsuario');
const { estaEmailConfigurado, enviarCodigoVerificacion, enviarCodigoRecuperacion } = require('../utils/email');

// 🛡️ Limitador de peticiones para mitigar ataques de fuerza bruta
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 20, // hasta 20 intentos por IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos desde esta conexión. Por favor aguarda unos minutos e intenta de nuevo.' }
});

// ✨ REGISTRO: Actualizado para usar el puente mágico de Promesas
router.post('/registro', authLimiter, async (req, res) => {
  const { nombre, nombre_completo, email, password, fecha_nacimiento, club_id, provincia, ciudad } = req.body;

  // 🛡️ Moderación de apodo y nombre real (evita nombres ofensivos o inadecuados)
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

  // Validación de fecha de nacimiento obligatoria para clasificar edad (+18 o menores)
  if (!fecha_nacimiento) {
    return res.status(400).json({ 
      error: 'La fecha de nacimiento es obligatoria para clasificar tu acceso a las mesas (+18 o menores).' 
    });
  }

  const fechaNac = new Date(fecha_nacimiento);
  if (isNaN(fechaNac.getTime())) {
    return res.status(400).json({ error: 'La fecha de nacimiento no es válida.' });
  }

  const hoy = new Date();
  let edad = hoy.getFullYear() - fechaNac.getFullYear();
  const m = hoy.getMonth() - fechaNac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < fechaNac.getDate())) {
    edad--;
  }

  if (edad < 6 || edad > 110) {
    return res.status(400).json({ error: 'Debes ingresar una fecha de nacimiento válida (edad entre 6 y 110 años).' });
  }

  // Validación de contraseña segura para proteger el gremio
  if (!esPasswordValida(password)) {
    return res.status(400).json({ 
      error: MENSAJE_ERROR_PASSWORD
    });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const usarVerificacion = estaEmailConfigurado();
    const codigo = usarVerificacion ? String(crypto.randomInt(100000, 1000000)) : null;

    const sql = usarVerificacion
      ? `INSERT INTO usuarios (nombre, nombre_completo, email, password, rol, fecha_nacimiento, club_id, provincia, ciudad, email_verificado, codigo_verificacion, codigo_verificacion_expira)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`
      : `INSERT INTO usuarios (nombre, nombre_completo, email, password, rol, fecha_nacimiento, club_id, provincia, ciudad, email_verificado, codigo_verificacion, codigo_verificacion_expira)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, NULL)`;

    const provLimpia = provincia ? String(provincia).trim().slice(0, 100) : null;
    const ciudLimpia = ciudad ? String(ciudad).trim().slice(0, 100) : null;

    const paramsInsert = usarVerificacion
      ? [nombre, nombre_completo, email, hash, 'jugador', fecha_nacimiento, club_id || 1, provLimpia, ciudLimpia, codigo]
      : [nombre, nombre_completo, email, hash, 'jugador', fecha_nacimiento, club_id || 1, provLimpia, ciudLimpia];

    const [insertRes] = await db.promise().query(sql, paramsInsert);

    if (usarVerificacion) {
      const envio = await enviarCodigoVerificacion({ to: email, nombre, codigo });
      if (!envio.ok) {
        // Fallback seguro (ej. si el DNS del dominio aún está propagando en Resend):
        // no dejamos al usuario atrapado sin poder entrar
        console.warn('⚠️ No se pudo enviar el correo de verificación; se auto-verifica la cuenta para evitar bloqueos:', envio.error);
        await db.promise().query(
          'UPDATE usuarios SET email_verificado = 1, codigo_verificacion = NULL, codigo_verificacion_expira = NULL WHERE id = ?',
          [insertRes.insertId]
        );
        return res.status(201).json({
          mensaje: '¡Aventurero registrado en el gremio!',
          requiere_verificacion: false
        });
      }

      return res.status(201).json({
        mensaje: '¡Cuenta creada! Te enviamos un código de 6 dígitos a tu correo para activarla.',
        requiere_verificacion: true,
        email
      });
    }

    res.status(201).json({ mensaje: '¡Aventurero registrado en el gremio!', requiere_verificacion: false });
  } catch (e) { 
    console.error('Error en la forja de identidad:', e);
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'El nombre de héroe o email ya están en uso.' });
    }
    res.status(500).json({ error: 'Error interno en la forja de identidad.' }); 
  }
});

// 📧 VERIFICAR CUENTA CON CÓDIGO DE 6 DÍGITOS
router.post('/verificar-email', authLimiter, async (req, res) => {
  const { email, codigo } = req.body || {};
  if (!email || !codigo) {
    return res.status(400).json({ error: 'Debes ingresar tu correo y el código de 6 dígitos.' });
  }

  try {
    const [rows] = await db.promise().query(
      'SELECT id, email_verificado, codigo_verificacion, (codigo_verificacion_expira IS NOT NULL AND codigo_verificacion_expira < NOW()) AS expirado FROM usuarios WHERE email = ? LIMIT 1',
      [String(email).trim()]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró una cuenta con ese correo.' });
    }

    const u = rows[0];
    if (u.email_verificado === 1) {
      return res.json({ mensaje: 'Tu cuenta ya estaba verificada. Ya puedes iniciar sesión.' });
    }

    if (!u.codigo_verificacion || String(u.codigo_verificacion).trim() !== String(codigo).trim()) {
      return res.status(400).json({ error: 'El código ingresado es incorrecto.' });
    }

    if (Boolean(u.expirado)) {
      return res.status(400).json({ error: 'El código venció. Solicita uno nuevo con el botón "Reenviar código".' });
    }

    await db.promise().query(
      'UPDATE usuarios SET email_verificado = 1, codigo_verificacion = NULL, codigo_verificacion_expira = NULL WHERE id = ?',
      [u.id]
    );

    res.json({ mensaje: '¡Correo verificado con éxito! Ya puedes ingresar a la taberna.' });
  } catch (err) {
    console.error('Error al verificar correo:', err);
    res.status(500).json({ error: 'Error al verificar el código.' });
  }
});

// 🔄 REENVIAR CÓDIGO DE VERIFICACIÓN
router.post('/reenviar-verificacion', authLimiter, async (req, res) => {
  const { email } = req.body || {};
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Correo requerido.' });
  }

  if (!estaEmailConfigurado()) {
    return res.status(503).json({ error: 'El servicio de correos aún no está configurado en el servidor.' });
  }

  try {
    const [rows] = await db.promise().query(
      'SELECT id, nombre, email, email_verificado FROM usuarios WHERE email = ? LIMIT 1',
      [email.trim()]
    );

    if (!rows || rows.length === 0) {
      return res.json({ mensaje: 'Si el correo existe y está pendiente, enviamos un nuevo código.' });
    }

    const u = rows[0];
    if (u.email_verificado === 1) {
      return res.json({ mensaje: 'Esta cuenta ya está verificada. Puedes iniciar sesión directamente.' });
    }

    const nuevoCodigo = String(crypto.randomInt(100000, 1000000));

    await db.promise().query(
      'UPDATE usuarios SET codigo_verificacion = ?, codigo_verificacion_expira = DATE_ADD(NOW(), INTERVAL 30 MINUTE) WHERE id = ?',
      [nuevoCodigo, u.id]
    );

    const envio = await enviarCodigoVerificacion({ to: u.email, nombre: u.nombre, codigo: nuevoCodigo });
    if (!envio.ok) {
      return res.status(502).json({ error: 'No pudimos enviar el correo en este momento. Intenta en unos minutos.' });
    }

    res.json({ mensaje: 'Te enviamos un nuevo código de 6 dígitos a tu correo.' });
  } catch (err) {
    console.error('Error al reenviar verificación:', err);
    res.status(500).json({ error: 'Error al reenviar el código.' });
  }
});

// 🔑 OLVIDÉ MI CONTRASEÑA: Envía un código de 6 dígitos al correo (válido 30 min)
router.post('/olvide-password', authLimiter, async (req, res) => {
  const { email } = req.body || {};
  if (!email || typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: 'Debes ingresar tu correo electrónico.' });
  }

  if (!estaEmailConfigurado()) {
    return res.status(503).json({ error: 'El envío de correos aún no está configurado. Contacta a un Administrador.' });
  }

  const respuestaGenerica = {
    mensaje: 'Si existe una cuenta asociada a ese correo, te enviamos un código de 6 dígitos para restablecer tu contraseña.'
  };

  try {
    const [rows] = await db.promise().query(
      'SELECT id, nombre, email FROM usuarios WHERE email = ? LIMIT 1',
      [email.trim()]
    );

    if (!rows || rows.length === 0) {
      return res.json(respuestaGenerica);
    }

    const u = rows[0];
    const codigo = String(crypto.randomInt(100000, 1000000));

    await db.promise().query(
      'UPDATE usuarios SET reset_password_token = ?, reset_password_expires = DATE_ADD(NOW(), INTERVAL 30 MINUTE) WHERE id = ?',
      [codigo, u.id]
    );

    const envio = await enviarCodigoRecuperacion({ to: u.email, nombre: u.nombre, codigo });
    if (!envio.ok) {
      return res.status(502).json({ error: 'No pudimos enviar el correo en este momento. Intenta en unos minutos.' });
    }

    res.json(respuestaGenerica);
  } catch (err) {
    console.error('Error en /olvide-password:', err);
    res.status(500).json({ error: 'Error al procesar la recuperación de contraseña.' });
  }
});

// 🔐 RESTABLECER CONTRASEÑA CON CÓDIGO DE 6 DÍGITOS
router.post('/reset-password', authLimiter, async (req, res) => {
  const { email, codigo, newPassword } = req.body || {};
  if (!email || !codigo || !newPassword) {
    return res.status(400).json({ error: 'Debes completar correo, código y nueva contraseña.' });
  }

  if (!esPasswordValida(newPassword)) {
    return res.status(400).json({ error: MENSAJE_ERROR_PASSWORD });
  }

  try {
    const [rows] = await db.promise().query(
      'SELECT id, reset_password_token, (reset_password_expires IS NOT NULL AND reset_password_expires < NOW()) AS expirado FROM usuarios WHERE email = ? LIMIT 1',
      [String(email).trim()]
    );

    if (!rows || rows.length === 0) {
      return res.status(400).json({ error: 'El código es inválido o ha expirado.' });
    }

    const u = rows[0];
    if (!u.reset_password_token || String(u.reset_password_token).trim() !== String(codigo).trim()) {
      return res.status(400).json({ error: 'El código ingresado es incorrecto.' });
    }

    if (Boolean(u.expirado)) {
      return res.status(400).json({ error: 'El código venció. Solicita uno nuevo.' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await db.promise().query(
      'UPDATE usuarios SET password = ?, reset_password_token = NULL, reset_password_expires = NULL, email_verificado = 1 WHERE id = ?',
      [hash, u.id]
    );

    res.json({ mensaje: '¡Contraseña restablecida con éxito! Ya podés iniciar sesión.' });
  } catch (err) {
    console.error('Error en /reset-password:', err);
    res.status(500).json({ error: 'Error al restablecer la contraseña.' });
  }
});

// ✨ LOGIN: Actualizado para usar el puente mágico de Promesas
router.post('/login', authLimiter, async (req, res) => {
  const { email, password } = req.body;
  
  try {
    // ✨ EL PUENTE MÁGICO APLICADO AQUÍ: db.promise().query con cálculo de edad
    const sqlLogin = `
      SELECT u.*, 
        IFNULL(u.club_id, 1) as club_id_seguro,
        DATE_FORMAT(u.fecha_nacimiento, '%Y-%m-%d') as fecha_nacimiento_formateada,
        TIMESTAMPDIFF(YEAR, u.fecha_nacimiento, DATE(DATE_SUB(UTC_TIMESTAMP(), INTERVAL 3 HOUR))) as edad_calculada
      FROM usuarios u 
      WHERE u.email = ?
    `;
    const [resultados] = await db.promise().query(sqlLogin, [email]);
    
    // Si no hay resultados, devolvemos error (y detenemos la ejecución)
    if (resultados.length === 0) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }
    
    const usuario = resultados[0];
    const valida = await bcrypt.compare(password, usuario.password);
    
    if (!valida) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }

    // 📧 Verificar si la cuenta requiere confirmación de correo
    if (usuario.email_verificado === 0) {
      return res.status(403).json({
        error: 'Tu correo aún no fue verificado. Ingresa el código de 6 dígitos que enviamos a tu email.',
        requiere_verificacion: true,
        email: usuario.email
      });
    }

    // 👑 Garantizar rol superadmin para cuenta Fundador
    if (usuario.email === 'rockzila2011@gmail.com' || usuario.email === 'admin@sterbern.com' || usuario.nombre === 'Sterbern') {
      usuario.rol = 'superadmin';
    }

    // 📱 Sesión persistente de 30 días para experiencia de App móvil (PWA / Google Play)
    const token = jwt.sign({ id: usuario.id, rol: usuario.rol, nombre: usuario.nombre, club_id: usuario.club_id_seguro || 1 }, JWT_SECRET, { expiresIn: '30d' });
    
    // ✨ LOGIN EXITOSO: Enviamos los datos al Frontend
    res.json({ 
      token, 
      usuario: { 
        id: usuario.id, 
        nombre: usuario.nombre, 
        nombre_completo: usuario.nombre_completo, // Enviamos el nombre real
        rol: usuario.rol, 
        email: usuario.email,
        club_id: usuario.club_id_seguro || 1,
        avatar: usuario.avatar || 'guerrero',
        es_beta_tester: Boolean(usuario.es_beta_tester),
        telegram_chat_id: usuario.telegram_chat_id,
        fecha_nacimiento: usuario.fecha_nacimiento_formateada || null,
        edad: usuario.edad_calculada !== null && usuario.edad_calculada !== undefined ? usuario.edad_calculada : null
      } 
    });
  } catch (error) {
    console.error('Error en el login:', error);
    res.status(500).json({ error: 'Error interno al intentar abrir la bóveda.' });
  }
});

module.exports = router;