require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http'); 
const { Server } = require('socket.io'); 
const path = require('path'); 

const helmet = require('helmet');

const app = express();
// Confía en el proxy inverso (Clever Cloud, Nginx, etc.) para resolución de IP
app.set('trust proxy', 1);

// Protección con Helmet sin interferir con WebSockets ni imágenes externas
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

const server = http.createServer(app);

// ✨ 1. LISTA DE DOMINIOS AUTORIZADOS
const dominiosAutorizados = [
  'http://localhost:5173',
  'https://hotpink-butterfly-694113.hostingersite.com',
  'https://rollapampa.org',
  'https://www.rollapampa.org',
  'https://gestor-eventos-rol.vercel.app'
];

// ✨ 2. CONFIGURACIÓN DEL MEGÁFONO (SOCKET.IO)
const io = new Server(server, {
  path: '/api/socket.io',
  cors: {
    origin: dominiosAutorizados,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'authorization'],
    credentials: true
  }
});

app.set('io', io);

io.on('connection', (socket) => {

  // 🏛️ Gestión de salas por sede (Multi-Tenancy Socket Rooms)
  // 🧭 Salas de la Mega-Dungeon West Marches
  socket.on('dungeon:unirse', (datos) => {
    socket.join('dungeon_exploradores');
  });

  socket.on('dungeon:salir', () => {
    socket.leave('dungeon_exploradores');
  });

  socket.on('unirse-club', (clubId) => {
    try {
      for (const room of socket.rooms) {
        if (room.startsWith('club_') && room !== socket.id) {
          socket.leave(room);
        }
      }
      const targetRoom = clubId === 'todos' ? 'club_todos' : `club_${clubId || 1}`;
      socket.join(targetRoom);
      socket.join('club_general');
    } catch (e) {
      console.warn('Error al unirse a sala de club:', e.message);
    }
  });
  console.log('🔮 Un aventurero se ha conectado a la red telepática:', socket.id);
  socket.on('disconnect', () => {
    console.log('💨 Un aventurero ha dejado la red telepática:', socket.id);
  });
});

// ✨ 3. CONFIGURACIÓN DE CORS PARA EXPRESS
app.use(cors({
  origin: dominiosAutorizados,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'authorization'],
  credentials: true
}));

app.use(express.json({ limit: '8mb' }));

// Ruta de supervivencia del backend
app.get('/api', (req, res) => {
  res.status(200).send('🏰 ¡La fortaleza del Gremio está en pie y los servidores respiran!');
});

// Importamos las rutas modulares
const authRoutes = require('./routes/authRoutes');
const eventosRoutes = require('./routes/eventosRoutes');
const partidasRoutes = require('./routes/partidasRoutes');
const usuariosRoutes = require('./routes/usuariosRoutes');
const sistemasRoutes = require('./routes/sistemasRoutes'); 
const escapeRoutes = require('./routes/escapeRoutes'); 
const buzonRoutes = require('./routes/buzonRoutes');
const reputacionRoutes = require('./routes/reputacionRoutes');
const crawlerRoutes = require('./routes/crawlerRoutes');
const clubesRoutes = require('./routes/clubesRoutes');
const talleresRoutes = require('./routes/talleresRoutes');
const pushRoutes = require('./routes/pushRoutes');
const lugaresRoutes = require('./routes/lugaresRoutes');
const { router: canalesRoutes, asegurarTablasCanales } = require('./routes/canalesRoutes');

// ✨ RUTAS DEL BACKEND ✨
app.use('/api', authRoutes); 
app.use('/api/eventos', eventosRoutes);
app.use('/api/partidas', partidasRoutes);
app.use('/api/usuarios', usuariosRoutes); 
app.use('/api/sistemas', sistemasRoutes);
app.use('/api/escapes', escapeRoutes);
app.use('/api/buzon', buzonRoutes);
app.use('/api/reputacion', reputacionRoutes);
app.use('/api/crawler', crawlerRoutes);
app.use('/api/clubes', clubesRoutes);
app.use('/api/talleres', talleresRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/lugares', lugaresRoutes);
app.use('/api/canales', canalesRoutes);

// ✨ SERVIR EL FRONTEND DE VITE ✨
// Le decimos a Express que busque los archivos visuales en tu carpeta 'public'
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('sw.js')) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (filePath.endsWith('.webmanifest')) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
    } else if (filePath.endsWith('.js')) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    } else if (filePath.endsWith('.html')) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
    } else if (filePath.endsWith('.css')) {
      res.setHeader('Content-Type', 'text/css; charset=utf-8');
    }
  }
}));

// 📱 Google Play (TWA Digital Asset Links) — listo para activar al subir a Play Console
app.get('/.well-known/assetlinks.json', (req, res) => {
  const packageName = process.env.TWA_PACKAGE_NAME;
  const sha256 = process.env.TWA_SHA256_FINGERPRINT;
  if (!packageName || !sha256) {
    return res.json([]);
  }
  const fingerprints = sha256.split(',').map((s) => s.trim()).filter(Boolean);
  res.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: packageName.trim(),
        sha256_cert_fingerprints: fingerprints
      }
    }
  ]);
});

// 🔒 Política de Privacidad pública (requisito obligatorio de Google Play Store)
app.get('/privacidad', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'privacidad.html'));
});

// Catch-all actualizado: Usamos una expresión regular /.*/ en lugar del string '*'
// Esto evita el PathError de las nuevas versiones de Express
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ✨ 4. PUERTO DINÁMICO
const PUERTO = process.env.PORT || 8080;

// ✨ INICIAR CRON DE AVISOS SEMANALES
const asegurarMultiClub = require('./config/asegurarMultiClub');
asegurarMultiClub();

const { asegurarTablasPush } = require('./utils/push');
asegurarTablasPush();
asegurarTablasCanales();

const iniciarCronAvisos = require('./cron/avisosSemanales');
iniciarCronAvisos();

const { iniciarCronRutinaBeta } = require('./cron/rutinaBetaTesters');
iniciarCronRutinaBeta(app);

server.listen(PUERTO, () => {
  console.log(`⚔️ Asociación de Rol La Pampa activa en el puerto ${PUERTO}`);
  console.log(`🔮 Red telepática inicializada.`);
});