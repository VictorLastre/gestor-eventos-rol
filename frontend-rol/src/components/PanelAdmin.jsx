import { useState } from 'react';
import CrearEvento from './CrearEvento'; 
import GestionUsuarios from './GestionUsuarios'; 
import GestionSanciones from './GestionSanciones';
import Estadisticas from './Estadisticas';
import GestionClubes from './GestionClubes';
import GestionTalleres from './GestionTalleres';
import CanalNotificacionesAdmin from './CanalNotificacionesAdmin';

function PanelAdmin({ setVista, clubActivo, clubes }) {
  const [pestanaAdmin, setPestanaAdmin] = useState('eventos');
  const usuarioGuardado = JSON.parse(localStorage.getItem('usuario')) || {};
  const esSuperAdmin = usuarioGuardado?.rol === 'superadmin';

  const pestanasDisponibles = esSuperAdmin 
    ? ['eventos', 'talleres', 'usuarios', 'sanciones', 'notificaciones', 'clubes', 'stats']
    : ['eventos', 'talleres', 'usuarios', 'sanciones', 'notificaciones', 'stats'];

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-6 md:p-12 pb-24 sm:pb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
      
      {/* 👑 ENCABEZADO DE LA MESA DE COMANDO */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-6 mb-6 md:mb-10">
        <div className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 bg-purple-500/10 text-purple-400 flex items-center justify-center rounded-2xl border border-purple-500/30 text-2xl sm:text-3xl shadow-[0_0_20px_rgba(168,85,247,0.2)]">
          👑
        </div>
        <div className="min-w-0 flex-1"> {/* min-w-0 previene que textos largos rompan el flex */}
          <h2 className="text-2xl sm:text-4xl md:text-5xl font-black text-white uppercase tracking-tighter leading-tight italic break-words">
            Mesa de Comando
          </h2>
          <p className="text-[9px] sm:text-[10px] text-purple-500/70 font-black uppercase tracking-[0.25em] sm:tracking-[0.4em] mt-1.5">
            Acceso Restringido - Alto Mando
          </p>
        </div>
      </div>

      {/* 🏰 PANEL DE NAVEGACIÓN Y CONTENEDOR */}
      <section className="bg-zinc-900 rounded-[2rem] md:rounded-[3rem] border border-purple-500/20 shadow-2xl overflow-hidden flex flex-col">
        
        {/* Navegación amigable: grilla 2 columnas en móvil y wrap completo en PC (sin scroll oculto ni flechas) */}
        <nav className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center bg-zinc-950/80 p-2.5 sm:p-3 gap-2 border-b border-zinc-800 w-full">
          {pestanasDisponibles.map((tab, idx) => {
            const esUltimoImpar = pestanasDisponibles.length % 2 === 1 && idx === pestanasDisponibles.length - 1;
            const meta = {
              eventos: { icono: '⚔️', label: 'Jornadas', full: 'Gestor de Jornadas' },
              talleres: { icono: '🎓', label: 'Talleres', full: 'Academia de Talleres y Cursos' },
              usuarios: { icono: '🛡️', label: 'Alistamiento', full: 'Alistamiento y Censo' },
              sanciones: { icono: '⚠️', label: 'Sanciones', full: 'Asistencias y Sanciones' },
              notificaciones: { icono: '🔔', label: 'Canal Push', full: 'Canal Push y App (Beta Admin)' },
              clubes: { icono: '🏛️', label: 'Clubes', full: 'Alianza de Comunidades y Clubes' },
              stats: { icono: '📊', label: 'Oráculo', full: 'Oráculo de Datos e Informes' }
            }[tab];

            return (
              <button 
                key={tab} 
                onClick={() => setPestanaAdmin(tab)} 
                className={`${esUltimoImpar ? 'col-span-2 sm:col-span-1' : ''} sm:flex-1 sm:min-w-fit py-3 px-3 sm:px-3.5 rounded-xl sm:rounded-2xl font-black text-[10px] sm:text-[11px] uppercase tracking-[0.1em] sm:tracking-[0.12em] transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  pestanaAdmin === tab 
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40 ring-1 ring-purple-400/50' 
                  : 'bg-zinc-900/60 sm:bg-transparent text-zinc-400 hover:text-white hover:bg-zinc-800/70 border border-zinc-800/60 sm:border-transparent'
                }`}
                title={meta.full}
              >
                <span className="text-sm leading-none">{meta.icono}</span>
                <span className="truncate">{meta.label}</span>
              </button>
            );
          })}
        </nav>
        
        {/* overflow-x-hidden añadido por seguridad para evitar el scroll horizontal interno */}
        <div className="p-4 sm:p-6 md:p-12 w-full overflow-x-hidden">
          {pestanaAdmin === 'eventos' && <CrearEvento alCrearEvento={() => {}} clubActivo={clubActivo} clubes={clubes} />}
          {pestanaAdmin === 'talleres' && <GestionTalleres clubActivo={clubActivo} clubes={clubes} />}
          {pestanaAdmin === 'usuarios' && <GestionUsuarios setVista={setVista} clubActivo={clubActivo} />}
          {pestanaAdmin === 'sanciones' && <GestionSanciones setVista={setVista} clubActivo={clubActivo} />}
          {pestanaAdmin === 'notificaciones' && <CanalNotificacionesAdmin />}
          {pestanaAdmin === 'clubes' && <GestionClubes />}
          {pestanaAdmin === 'stats' && <Estadisticas clubActivo={clubActivo} />}
        </div>
      </section>

    </div>
  );
}

export default PanelAdmin;