/**
 * 📄 Generador minimalista de fichas PDF válidas (%PDF-1.4) sin dependencias externas.
 * Usado por el Kit de Testeo Beta para crear personajes pregenerados legibles en cualquier visor PDF.
 */

function limpiarAsciiPdf(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function generarFichaPersonajePDF({ nombre, subtitulo, stats = [], rasgos = [], equipo = '' }) {
  const comandos = [
    'BT',
    '/F2 11 Tf',
    '50 770 Td',
    '(ASOCIACION DE ROL LA PAMPA - PERSONAJE PREGENERADO) Tj',
    '0 -28 Td',
    '/F2 22 Tf',
    `(${limpiarAsciiPdf(nombre)}) Tj`,
    '0 -20 Td',
    '/F1 12 Tf',
    `(${limpiarAsciiPdf(subtitulo)}) Tj`,
    '0 -28 Td',
    '/F2 13 Tf',
    '(ATRIBUTOS Y COMBATE) Tj',
    '0 -18 Td',
    '/F1 11 Tf',
  ];

  for (const linea of stats) {
    comandos.push(`(${limpiarAsciiPdf(linea)}) Tj`);
    comandos.push('0 -16 Td');
  }

  comandos.push('0 -12 Td');
  comandos.push('/F2 13 Tf');
  comandos.push('(HABILIDADES Y RASGOS) Tj');
  comandos.push('0 -18 Td');
  comandos.push('/F1 11 Tf');

  for (const r of rasgos) {
    comandos.push(`(- ${limpiarAsciiPdf(r)}) Tj`);
    comandos.push('0 -16 Td');
  }

  if (equipo) {
    comandos.push('0 -12 Td');
    comandos.push('/F2 13 Tf');
    comandos.push('(EQUIPO INICIAL) Tj');
    comandos.push('0 -18 Td');
    comandos.push('/F1 11 Tf');
    comandos.push(`(${limpiarAsciiPdf(equipo)}) Tj`);
  }

  comandos.push('0 -40 Td');
  comandos.push('/F1 9 Tf');
  comandos.push('(Ficha generada para la Jornada de Prueba Beta - rollapampa.org) Tj');
  comandos.push('ET');

  const streamContent = comandos.join('\n') + '\n';
  const streamLength = Buffer.byteLength(streamContent, 'ascii');

  const objetos = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objetos) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }

  const xrefPos = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objetos.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objetos.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'ascii');
}

const PERSONAJES_DEMO = [
  {
    nombre: 'Thorin Escudo de Roble',
    descripcion: 'Guerrero Enano Nvl 3 · Tanque de primera linea',
    nombre_archivo: 'Thorin_Guerrero_Enano.pdf',
    subtitulo: 'Guerrero Enano de las Montanas - Nivel 3',
    stats: ['FUE 17 (+3) | DES 12 (+1) | CON 16 (+3)', 'INT 10 (+0) | SAB 12 (+1) | CAR 9 (-1)', 'CA: 18 (Cota de mallas + Escudo) | PG: 31 | Vel: 25 pies'],
    rasgos: ['Tomar Aliento (1d10+3 PG por descanso corto)', 'Oleada de Accion (1 accion adicional por descanso)', 'Resistencia Enana (ventaja contra veneno)', 'Estilo de Combate: Defensa (+1 CA)'],
    equipo: 'Hacha de batalla, escudo grabado, 2 jabalinas, antorchas y raciones.'
  },
  {
    nombre: 'Lyra Vientonoche',
    descripcion: 'Maga Elfa Nvl 3 · Control arcano y hechizos',
    nombre_archivo: 'Lyra_Maga_Elfa.pdf',
    subtitulo: 'Maga Alta Elfa (Evocacion) - Nivel 3',
    stats: ['FUE 8 (-1) | DES 15 (+2) | CON 13 (+1)', 'INT 17 (+3) | SAB 12 (+1) | CAR 11 (+0)', 'CA: 12 (15 con Armadura de Mago) | PG: 19 | Vel: 30 pies'],
    rasgos: ['Trucos: Rayo de Escarcha, Mano de Mago, Luz', 'Hechizos Nvl 1: Proyectil Magico, Escudo, Armadura de Mago', 'Hechizos Nvl 2: Paso Brumoso, Rayo Abrasador', 'Recuperacion Arcana (recupera espacios en descanso corto)'],
    equipo: 'Baston arcano, libro de conjuros, bolsa de componentes y pergaminos.'
  },
  {
    nombre: 'Pip Dedosligeros',
    descripcion: 'Picaro Mediano Nvl 3 · Sigilo y ataque furtivo',
    nombre_archivo: 'Pip_Picaro_Mediano.pdf',
    subtitulo: 'Picaro Mediano Piesligeros - Nivel 3',
    stats: ['FUE 10 (+0) | DES 18 (+4) | CON 12 (+1)', 'INT 13 (+1) | SAB 11 (+0) | CAR 14 (+2)', 'CA: 15 (Cuero tachonado) | PG: 24 | Vel: 25 pies'],
    rasgos: ['Ataque Furtivo (+2d6 de dano con ventaja o aliado cerca)', 'Accion Astuta (Correr, Destrabarse o Esconderse como adicional)', 'Afortunado (repite 1 natural en d20)', 'Pericia en Sigilo y Juego de Manos'],
    equipo: 'Dos dagas, arco corto con 20 flechas, herramientas de ladron y capa oscura.'
  },
  {
    nombre: 'Sera Luzdelalba',
    descripcion: 'Cleriga Humana Nvl 3 · Curacion y soporte',
    nombre_archivo: 'Sera_Cleriga_Humana.pdf',
    subtitulo: 'Cleriga Humana (Dominio de la Vida) - Nivel 3',
    stats: ['FUE 14 (+2) | DES 10 (+0) | CON 14 (+2)', 'INT 11 (+0) | SAB 17 (+3) | CAR 13 (+1)', 'CA: 17 (Cota de escamas + Escudo) | PG: 26 | Vel: 30 pies'],
    rasgos: ['Discipulo de la Vida (tus curaciones restauran +2 + nivel)', 'Canalizar Divinidad: Preservar Vida / Expulsar No Muertos', 'Hechizos: Curar Heridas, Palabra de Curacion, Bendicion, Arma Espiritual'],
    equipo: 'Maza consagrada, escudo con simbolo solar, kit de sanador y agua bendita.'
  }
];

module.exports = { generarFichaPersonajePDF, PERSONAJES_DEMO };
