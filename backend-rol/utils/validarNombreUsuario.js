/**
 * 🛡️ FILTRO DE NOMBRES Y APODOS PARA LA COMUNIDAD (ROL LA PAMPA)
 * Evita insultos, términos ofensivos, discurso de odio, referencias sexuales explícitas,
 * suplantación de staff o URLs en nombres de usuario y nombres reales.
 */

const NORMALIZAR_LEET = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '+': 't',
};

// Palabras prohibidas por coincidencia exacta de token (evita falsos positivos como "computadora" o "escudo")
const PALABRAS_PROHIBIDAS = new Set([
  // Insultos y groserías comunes (AR / ES)
  'puto', 'puta', 'putos', 'putas', 'putito', 'putita', 'putazo', 'reputo',
  'forro', 'forra', 'forros', 'forras', 'forrito',
  'boludo', 'boluda', 'boludos', 'boludas',
  'pelotudo', 'pelotuda', 'pelotudos', 'pelotudas',
  'concha', 'conchudo', 'conchuda', 'conchita', 'reconcha',
  'pija', 'pijas', 'pijudo', 'pijazo', 'chupapija', 'chupapijas', 'comepija',
  'verga', 'vergas', 'vergudo', 'vergazo', 'chupaverga',
  'chota', 'choto', 'chotada', 'chupachota',
  'poronga', 'porongas',
  'coger', 'cogido', 'cogida', 'cogedor', 'cojer', 'cojido', 'cojida',
  'culiado', 'culiada', 'culiao', 'culia', 'culeado', 'culeada', 'reculiado',
  'orto', 'ortiva', 'ortiba', 'rompeortos',
  'pajero', 'pajera', 'pajear', 'paja',
  'trola', 'trolo', 'trolazo', 'trolita',
  'gato', 'gata', // sólo no — 'gato' es apodo RPG válido! (lo excluimos abajo)
  'gil', 'gilazo', 'gilada',
  'sorete', 'soretes', 'garca', 'garcas',
  'mierda', 'mierdas', 'cagada', 'cagon', 'cagona', 'cagate',
  'maricon', 'maricona', 'marica', 'maricas', 'putazo', 'trolazo', 'trava', 'travesti',
  'mogolico', 'mogolica', 'mongolico', 'mongolica', 'retrasado', 'retrasada', 'subnormal',
  'down', 'sidosa', 'sidoso',
  'negro', // excluimos 'negro' suelto por apellidos/apodos (ej. "Caballero Negro"), bloqueamos frases de odio abajo
  'zorra', 'zorras', 'perra', 'perras', 'ramera', 'prostituta',
  'cabron', 'cabrona', 'pendejo', 'pendeja', 'chinga', 'chingar', 'chingada',
  'pinche', 'culero', 'culera', 'mamaguevo', 'mamahuevo', 'vergon',
  'imbecil', 'idiota', 'estupido', 'estupida', 'tarado', 'tarada',
  // Inglés frecuente
  'fuck', 'fucker', 'fucking', 'motherfucker', 'shit', 'bullshit',
  'bitch', 'bitches', 'whore', 'slut', 'cunt', 'dick', 'cock', 'pussy',
  'asshole', 'bastard', 'faggot', 'fag', 'nigger', 'nigga', 'retard', 'retarded',
  'porn', 'porno', 'xxx', 'hentai', 'milf', 'bdsm', 'anal', 'dildo',
  // Odio / extremos
  'nazi', 'nazis', 'hitler', 'adolfhitler', 'neonazi', 'kkk', 'kukluxklan',
  'violador', 'violadora', 'violar', 'pedofilo', 'pedofila', 'pederasta', 'cp',
  'terrorista', 'suicidate', 'matate',
]);

// Quitar falsos positivos de la lista de arriba si se coló alguno común en RPG/apellidos
PALABRAS_PROHIBIDAS.delete('gato');
PALABRAS_PROHIBIDAS.delete('gata');
PALABRAS_PROHIBIDAS.delete('negro');
PALABRAS_PROHIBIDAS.delete('gil');

// Raíces o frases graves que se bloquean incluso pegadas o separadas con espacios/símbolos
const FRASES_Y_RAICES_GRAVES = [
  'hijodeputa',
  'hdp',
  'laconcha',
  'conchatumadre',
  'conchadetumadre',
  'laputamadre',
  'putamadre',
  'chupapija',
  'chupaverga',
  'chupachota',
  'comepija',
  'comeverga',
  'rompeorto',
  'pelotudo',
  'pelotuda',
  'mogolico',
  'mogolica',
  'mongolico',
  'mongolica',
  'pedofilo',
  'pedofila',
  'pederasta',
  'violador',
  'hitler',
  'neonazi',
  'nigger',
  'faggot',
  'motherfucker',
  'negrodemierda',
  'negroputo',
  'judioputo',
  'judiodemierda',
  'bolivianodemierda',
  'paraguayodemierda',
  'porno',
  'xvideos',
  'pornhub',
  'onlyfans',
];

function normalizarBase(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // quitar tildes y diéresis
    .replace(/[013457@$!+]/g, (c) => NORMALIZAR_LEET[c] || c);
}

function colapsarRepetidas(str) {
  return str.replace(/(.)\1{2,}/g, '$1$1').replace(/(.)\1+/g, '$1');
}

function validarNombreUsuario(texto, etiqueta = 'El nombre') {
  const limpio = String(texto || '').trim();
  if (limpio.length < 2) {
    return { valido: false, motivo: `${etiqueta} debe tener al menos 2 caracteres.` };
  }
  if (limpio.length > 50) {
    return { valido: false, motivo: `${etiqueta} no puede superar los 50 caracteres.` };
  }

  // Bloquear enlaces o spam
  if (/(https?:\/\/|www\.|\.com\b|\.net\b|\.org\b|\.ar\b)/i.test(limpio)) {
    return { valido: false, motivo: `${etiqueta} no puede contener enlaces o direcciones web.` };
  }

  const normalizado = normalizarBase(limpio);

  // 1. Revisar cada palabra separada (con y sin colapsar letras repetidas como "puuuuto")
  const tokens = normalizado.split(/[^a-z]+/).filter(Boolean);
  for (const tok of tokens) {
    if (PALABRAS_PROHIBIDAS.has(tok) || PALABRAS_PROHIBIDAS.has(colapsarRepetidas(tok))) {
      return {
        valido: false,
        motivo: `${etiqueta} contiene términos no permitidos por las normas de la comunidad. Por favor elegí otro.`,
      };
    }
  }

  // 2. Revisar versión compacta (sin espacios ni símbolos) para detectar evasiones como "h.i.t.l.e.r" o "l a c o n c h a"
  const compacto = normalizado.replace(/[^a-z]/g, '');
  const compactoColapsado = colapsarRepetidas(compacto);
  for (const raiz of FRASES_Y_RAICES_GRAVES) {
    if (compacto.includes(raiz) || compactoColapsado.includes(raiz)) {
      return {
        valido: false,
        motivo: `${etiqueta} contiene términos no permitidos por las normas de la comunidad. Por favor elegí otro.`,
      };
    }
  }

  return { valido: true };
}

module.exports = { validarNombreUsuario };
