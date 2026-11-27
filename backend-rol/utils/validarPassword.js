// 🛡️ Validador centralizado de complejidad de contraseñas (compartido entre registro y perfil)
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&._-]{8,}$/;
const MENSAJE_ERROR_PASSWORD = 'La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.';

const esPasswordValida = (password) => {
  return typeof password === 'string' && PASSWORD_REGEX.test(password);
};

module.exports = {
  PASSWORD_REGEX,
  MENSAJE_ERROR_PASSWORD,
  esPasswordValida
};
