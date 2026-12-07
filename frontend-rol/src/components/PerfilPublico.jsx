import Swal from 'sweetalert2';
import { io } from 'socket.io-client';
import { useState, useEffect } from 'react';
import AvatarUsuario from './AvatarUsuario';
import NombreConMarco from './NombreConMarco';
import { fetchProtegido } from '../utils/api';
import { obtenerRangoDM } from '../utils/rangoHonor';
import VitrinaMedallas from './VitrinaMedallas';

function PerfilPublico({ usuarioId, volver, clubActivo }) {
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargarPerfil = () => {
    fetchProtegido(`/api/usuarios/${usuarioId}/perfil_publico${clubActivo?.id ? `?club_id=${clubActivo.id}` : ''}`)
      .then(res => {
        if (!res.ok) throw new Error('Aventurero no encontrado');
        return res.json();
      })
      .then(data => {
        setPerfil(data);
        setCargando(false);
      })
      .catch(err => {
        setError(err.message);
        setCargando(false);
      });
  };

  useEffect(() => {
    cargarPerfil();

    const socket = io('/', { path: '/api/socket.io' });
    socket.on('actualizacion-usuarios', cargarPerfil);
    socket.on('actualizacion-mesas', cargarPerfil);

    return () => socket.disconnect();
  }, [usuarioId, clubActivo?.id]);

  if (cargando) return (
    <div className="flex justify-center items-center min-h-[50vh]">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
        <p className="text-emerald-500 font-black animate-pulse uppercase tracking-widest text-xs">Buscando en los registros...</p>
      </div>
    </div>
  );

  if (error || !perfil) return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center gap-4">
      <span className="text-6xl grayscale opacity-20">👻</span>
      <p className="text-zinc-500 font-bold uppercase tracking-widest">{error || 'El aventurero se ha desvanecido'}</p>
      <button onClick={() => { if (window.history.length > 1) { window.history.back(); } else if (volver) { volver(); } }} className="mt-4 px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-white font-black rounded-xl uppercase tracking-widest text-xs transition-colors cursor-pointer">Volver a la taberna</button>
    </div>
  );

  const rango = (perfil.rol === 'dm' || (perfil.rol === 'admin' || perfil.rol === 'superadmin')) ? obtenerRangoDM(perfil.dirigiendo ? perfil.dirigiendo.filter(p => p.evento_estado === 'Finalizado').length : 0) : null;
  const fundadores = ['mati', 'martín', 'martin', 'delo', 'keith', 'guille', 'diny', 'sterbern', 'victor', 'víctor'];

  const parseJwt = (token) => { try { return JSON.parse(atob(token.split('.')[1])); } catch (e) { return null; } };
  const token = localStorage.getItem('token');
  const usuarioActual = token ? parseJwt(token) : null;
  const soyDM = usuarioActual && (usuarioActual.rol === 'dm' || (usuarioActual.rol === 'admin' || usuarioActual.rol === 'superadmin'));
  const esMiPropioPerfil = usuarioActual && usuarioActual.id === parseInt(usuarioId);

  const toggleBloqueo = async () => {
    try {
      if (perfil.esta_bloqueado) {
        const result = await Swal.fire({
          title: '¿Desbloquear Aventurero?',
          text: 'Podrá volver a postularse e inscribirse en tus mesas convocadas.',
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'Sí, desbloquear',
          cancelButtonText: 'Cancelar',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#10b981',
          cancelButtonColor: '#27272a'
        });
        if (!result.isConfirmed) return;

        const res = await fetchProtegido(`/api/usuarios/bloqueos/${perfil.id}`, { method: 'DELETE' });
        if (res.ok) {
          setPerfil({...perfil, esta_bloqueado: false});
          Swal.fire({
            title: 'Desbloqueado',
            text: 'El aventurero ahora puede postularse a tus mesas.',
            icon: 'success',
            background: '#09090b',
            color: '#fff',
            confirmButtonColor: '#10b981'
          });
        } else {
          const errData = await res.json();
          Swal.fire({
            title: 'Error',
            text: errData.error || 'No se pudo desbloquear al aventurero.',
            icon: 'error',
            background: '#09090b',
            color: '#fff',
            confirmButtonColor: '#ef4444'
          });
        }
      } else {
        const { value: nota, isConfirmed } = await Swal.fire({
          title: 'Restringir a este Aventurero',
          html: `<p class="text-zinc-400 text-sm mb-3">No podrá unirse a ninguna de tus mesas convocadas.</p>
                 <p class="text-xs text-amber-400 font-bold mb-1">Nota o motivo para el jugador (opcional):</p>`,
          input: 'textarea',
          inputPlaceholder: 'Escribe aquí la nota o motivo que verá al intentar unirse. Si lo dejas vacío, verá el mensaje genérico de cupo no disponible...',
          showCancelButton: true,
          confirmButtonText: 'Confirmar Restricción',
          cancelButtonText: 'Cancelar',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#ef4444',
          cancelButtonColor: '#27272a'
        });

        if (!isConfirmed) return;

        const res = await fetchProtegido(`/api/usuarios/bloqueos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jugador_id: perfil.id, motivo: nota })
        });
        if (res.ok) {
          setPerfil({...perfil, esta_bloqueado: true});
          Swal.fire({
            title: 'Aventurero Restringido',
            text: 'Ha sido agregado a tu lista de no deseados.',
            icon: 'success',
            background: '#09090b',
            color: '#fff',
            confirmButtonColor: '#ef4444'
          });
        } else {
          const errData = await res.json();
          Swal.fire({
            title: 'Aviso',
            text: errData.error || 'No se pudo restringir al aventurero.',
            icon: 'warning',
            background: '#09090b',
            color: '#fff',
            confirmButtonColor: '#f59e0b'
          });
        }
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    }
  };
  const esFundador = perfil.nombre ? (fundadores.includes(perfil.nombre.toLowerCase().trim()) || (perfil.email && perfil.email.toLowerCase().includes('rockzila2011@gmail.com'))) : false;

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8 animate-in fade-in zoom-in-95 duration-500">
      
      <button 
        onClick={() => {
          if (window.history.length > 1) {
            window.history.back();
          } else if (volver) {
            volver();
          }
        }}
        className="mb-6 flex items-center gap-2 text-zinc-500 hover:text-emerald-400 font-black uppercase tracking-widest text-xs transition-colors cursor-pointer"
      >
        <span>←</span> Volver
      </button>

      {/* 📜 ENCABEZADO DE PERFIL */}
      <section className="bg-zinc-900/50 backdrop-blur-xl border border-zinc-800 p-6 md:p-10 rounded-[2.5rem] shadow-2xl mb-8 relative overflow-hidden">
        <div className={`absolute top-0 right-0 w-64 h-64 ${esFundador ? 'bg-amber-500/10' : 'bg-emerald-500/10'} blur-[100px] rounded-full pointer-events-none`}></div>

        {soyDM && !esMiPropioPerfil && (
          <button 
            onClick={toggleBloqueo}
            className={`absolute top-4 right-4 md:top-6 md:right-8 z-20 shrink-0 px-4 py-2 text-[9px] md:text-[10px] font-black uppercase tracking-widest rounded-xl transition-all border ${
              perfil.esta_bloqueado 
                ? 'bg-red-500/10 text-red-500 border-red-500/30 hover:bg-red-500/20' 
                : 'bg-zinc-800/80 text-zinc-400 border-zinc-700/50 hover:bg-zinc-700 hover:text-white backdrop-blur-sm shadow-xl'
            }`}
          >
            {perfil.esta_bloqueado ? '✕ Desbloquear Aventurero' : '⊘ Bloquear Aventurero'}
          </button>
        )}
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 relative z-10">
          <div className="flex flex-col md:flex-row items-center md:items-start text-center md:text-left gap-6 md:gap-8 w-full max-w-full overflow-hidden">
              <div className="relative group shrink-0">
                  <div className={`absolute inset-0 ${esFundador ? 'bg-amber-500/20' : 'bg-emerald-500/20'} blur-xl rounded-full transition-all`}></div>
                  <div className={`w-24 h-24 md:w-32 md:h-32 rounded-full shadow-2xl relative z-10 overflow-hidden border-4 ${esFundador ? 'border-amber-500 shadow-[0_0_20px_rgba(251,191,36,0.3)]' : 'border-zinc-800'}`}>
                      <AvatarUsuario
                        nombre={perfil.nombre}
                        avatar={perfil.avatar}
                        tamaño="100%"
                        variante="beam"
                      />
                  </div>
              </div>
              <div className="flex flex-col items-center md:items-start max-w-full min-w-0">
                <p className={`text-2xl sm:text-3xl md:text-5xl font-black tracking-tighter uppercase italic max-w-full ${esFundador ? 'text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.5)]' : 'text-white'}`} title={perfil.nombre}>
                  <NombreConMarco nombre={perfil.nombre} esBeta={Boolean(perfil.es_beta_tester)} tamano="lg" />
                </p>
                
                {perfil.rol === 'superadmin' ? (
                  <span className="flex flex-wrap items-center gap-2 text-purple-300 font-black tracking-[0.2em] text-xs mt-2">
                    <span className="text-sm">⚡</span> SUPERADMIN
                    {rango && <><span className="text-zinc-600 font-normal ml-1">•</span> <span className={`ml-1 flex items-center gap-1.5 px-2 py-0.5 rounded border border-purple-500/40 bg-purple-950/40 ${rango.colorClase}`}>NVL. {rango.nivel} - {rango.nombre.toUpperCase()}</span></>}
                  </span>
                ) : perfil.rol === 'admin' ? (
                  <span className="flex flex-wrap items-center gap-2 text-emerald-400 font-black tracking-[0.2em] text-xs mt-2">
                    <span className="text-sm">👑</span> ADMINISTRADOR
                    {rango && <><span className="text-zinc-600 font-normal ml-1">•</span> <span className={`ml-1 flex items-center gap-1.5 px-2 py-0.5 rounded border border-zinc-800 bg-black/40 ${rango.colorClase}`}>NVL. {rango.nivel} - {rango.nombre.toUpperCase()}</span></>}
                  </span>
                ) : perfil.rol === 'dm' ? (
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-2 w-full mt-2">
                    <span className="text-emerald-500 font-black text-[10px] md:text-xs uppercase tracking-[0.4em]">🛡️ Dungeon Master</span>
                    {rango && (
                      <>
                        <span className="text-zinc-600 font-normal hidden md:inline">•</span>
                        <span className={`flex items-center gap-1.5 px-2 py-0.5 rounded border border-zinc-800 bg-black/40 ${rango.colorClase}`}>NVL. {rango.nivel} - {rango.nombre.toUpperCase()}</span>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="text-zinc-500 font-black text-[10px] md:text-xs uppercase tracking-[0.4em] mb-2 w-full truncate mt-2">⚔️ Aventurero</p>
                )}

                {/* ✨ REPUTACIÓN Y ETIQUETAS */}
                <div className="mt-3 flex flex-wrap items-center gap-4">
                    {(perfil.rol === 'dm' || (perfil.rol === 'admin' || perfil.rol === 'superadmin')) ? (
                      <div className="flex gap-4 border-r border-zinc-800 pr-4">
                        <div className="flex flex-col items-center justify-center">
                          <span className={`text-2xl font-black ${perfil.honor_total >= 0 ? 'text-amber-500' : 'text-red-500'}`}>
                            {perfil.honor_total > 0 ? '+' : ''}{perfil.honor_total || 0} {perfil.honor_total >= 0 ? '🔥' : '💀'}
                          </span>
                          <span className="text-[8px] uppercase tracking-widest text-zinc-500 font-black">Honor DM</span>
                        </div>
                        <div className="flex flex-col items-center justify-center">
                          <span className={`text-2xl font-black ${perfil.reputacion_neta > 0 ? 'text-emerald-500' : perfil.reputacion_neta < 0 ? 'text-red-500' : 'text-zinc-500'}`}>
                            {perfil.reputacion_neta > 0 ? '+' : ''}{perfil.reputacion_neta || 0}
                          </span>
                          <span className="text-[8px] uppercase tracking-widest text-zinc-500 font-black">Reputación</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center border-r border-zinc-800 pr-4">
                        <span className={`text-2xl font-black ${perfil.reputacion_neta > 0 ? 'text-emerald-500' : perfil.reputacion_neta < 0 ? 'text-red-500' : 'text-zinc-500'}`}>
                          {perfil.reputacion_neta > 0 ? '+' : ''}{perfil.reputacion_neta || 0}
                        </span>
                        <span className="text-[8px] uppercase tracking-widest text-zinc-500 font-black">Reputación</span>
                      </div>
                    )}
  
                    {perfil.topTags && perfil.topTags.length > 0 && (
                      <div className="flex gap-2">
                      {perfil.topTags.map((tag, idx) => (
                          <span key={idx} className={`bg-zinc-900/80 border text-[9px] md:text-[10px] text-zinc-300 font-bold uppercase tracking-widest px-3 py-1 rounded-full shadow-inner flex items-center gap-1 ${tag.es_dm ? 'border-amber-500/50' : 'border-emerald-500/50'}`}>
                            {tag.etiqueta} <span className="opacity-50">({tag.cantidad})</span>
                          </span>
                        ))}
                    </div>
                  )}
                </div>

                {perfil.biografia && (
                  <div className="mt-4 bg-zinc-950/50 p-4 rounded-2xl border-l-2 border-emerald-500 w-full text-left">
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-500 mb-2">Su Historia</p>
                    <p className="text-zinc-300 italic text-sm md:text-base leading-relaxed">"{perfil.biografia}"</p>
                  </div>
                )}
              </div>
          </div>
          


        </div>
      </section>

      {/* 🏅 VITRINA DE MEDALLAS Y LOGROS */}
      <VitrinaMedallas usuarioId={perfil.id} datosIniciales={perfil.logros} clubId={clubActivo?.id} />

      {/* HISTORIAL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
        
        {/* LIDERANDO MESAS (Solo DMs y Admins) */}
        {(perfil.rol === 'dm' || (perfil.rol === 'admin' || perfil.rol === 'superadmin')) && (
          <div className="bg-zinc-900/40 border border-zinc-800/80 p-6 md:p-8 rounded-[2rem]">
            <h3 className="text-amber-500 font-black uppercase tracking-widest text-sm md:text-base mb-6 flex items-center gap-3">
              🛡️ Expediciones Lideradas ({perfil.dirigiendo.length})
            </h3>
            {perfil.dirigiendo.length === 0 ? (
              <p className="text-zinc-500 text-xs italic font-bold text-center py-8">Este Dungeon Master aún no ha liderado ninguna aventura registrada.</p>
            ) : (
              <div className="space-y-4 max-h-[500px] overflow-y-auto scrollbar-hide pr-2">
                {perfil.dirigiendo.map(p => (
                  <div key={p.id} className="bg-zinc-950/80 p-4 rounded-2xl border border-zinc-800 flex flex-col justify-between items-start gap-2 group hover:border-amber-500/50 transition-colors">
                    <div className="w-full">
                      <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500 mb-1">{p.evento_nombre}</p>
                      <p className="text-white font-bold leading-tight line-clamp-2">{p.titulo}</p>
                    </div>
                    <span className="text-[10px] px-2 py-1 bg-zinc-900 rounded font-black text-amber-500/80 border border-zinc-800/80 group-hover:bg-amber-900/20 group-hover:text-amber-400 group-hover:border-amber-500/30 transition-colors">
                      {p.etiqueta || 'Mesa Rol'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* JUGANDO MESAS */}
        <div className={`bg-zinc-900/40 border border-zinc-800/80 p-6 md:p-8 rounded-[2rem] ${perfil.rol === 'aventurero' ? 'lg:col-span-2 max-w-2xl mx-auto w-full' : ''}`}>
          <h3 className="text-emerald-500 font-black uppercase tracking-widest text-sm md:text-base mb-6 flex items-center gap-3">
            ⚔️ Aventuras Jugadas ({perfil.jugando.length})
          </h3>
          {perfil.jugando.length === 0 ? (
            <p className="text-zinc-500 text-xs italic font-bold text-center py-8">Aún no se ha unido a ninguna aventura.</p>
          ) : (
            <div className={`space-y-4 max-h-[500px] overflow-y-auto scrollbar-hide pr-2 ${perfil.rol === 'aventurero' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4 space-y-0' : ''}`}>
              {perfil.jugando.map(p => (
                <div key={p.id} className="bg-zinc-950/80 p-4 rounded-2xl border border-zinc-800 flex flex-col justify-between items-start gap-2 hover:border-emerald-500/50 transition-colors group">
                  <div className="w-full">
                    <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500 mb-1">{p.evento_nombre}</p>
                    <p className="text-white font-bold leading-tight line-clamp-2">{p.titulo}</p>
                  </div>
                  <span className="text-[10px] px-2 py-1 bg-zinc-900 rounded font-black text-emerald-500/80 border border-zinc-800/80 group-hover:bg-emerald-900/20 group-hover:text-emerald-400 group-hover:border-emerald-500/30 transition-colors">
                    {p.etiqueta || 'Mesa Rol'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default PerfilPublico;
