import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Swal from 'sweetalert2';
import { fetchProtegido } from '../utils/api';
import { esAppInstalada } from '../utils/pwa';
import LogoSVG from '../assets/Logo.svg'; 
import { io } from 'socket.io-client';

// ✨ IMPORTAMOS EL NUEVO COMPONENTE DE AVATARES
import AvatarUsuario from '../components/AvatarUsuario'; 
import NombreConMarco from '../components/NombreConMarco';

function Navbar({ usuario, alCerrarSesion, setVista, clubActivo, setClubActivo, clubes = [] }) {
  const [notificaciones, setNotificaciones] = useState([]);
  const [mostrarCampana, setMostrarCampana] = useState(false);
  const [noLeidosBuzon, setNoLeidosBuzon] = useState(0);
  const [pendientesCanalBeta, setPendientesCanalBeta] = useState(0);
  const dropdownRef = useRef(null);
  const [mostrarSelectorClubes, setMostrarSelectorClubes] = useState(false); 

  const esAdmin = usuario?.rol === 'admin' || usuario?.rol === 'superadmin';
  const esSuperAdmin = usuario?.rol === 'superadmin';

  const cargarNotificaciones = () => {
    if (usuario) {
      fetchProtegido('/api/usuarios/notificaciones')
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) setNotificaciones(data);
        })
        .catch(err => {
          if (err !== 'Sesión expirada') console.error('Error con los cuervos:', err);
        });
    }
  };

  const cargarBuzon = () => {
    if (esAdmin) {
      const clubParam = clubActivo?.id ? `?club_id=${clubActivo.id}` : '';
      fetchProtegido(`/api/buzon${clubParam}`)
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) {
            setNoLeidosBuzon(data.filter(m => !m.leido).length);
          }
        })
        .catch(err => {
          if (err !== 'Sesión expirada') console.error('Error con el buzón:', err);
        });
    }
  };

  const cargarPendientesCanalBeta = () => {
    if (usuario && (usuario.es_beta_tester || esAdmin)) {
      fetchProtegido('/api/canales/beta-testers/pendientes')
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (data && typeof data.pendientes === 'number') {
            setPendientesCanalBeta(data.pendientes);
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    cargarNotificaciones();
    cargarBuzon();
    cargarPendientesCanalBeta();

    const socket = io('/', { path: '/api/socket.io' });

    socket.on('actualizacion-usuarios', () => {
      cargarNotificaciones();
    });
    
    socket.on('actualizacion-mesas', () => {
      cargarNotificaciones();
    });

    socket.on('nuevo-mensaje-buzon', () => {
      cargarBuzon();
    });
    
    socket.on('actualizacion-buzon', () => {
      cargarBuzon();
    });

    socket.on('actualizacion-canales', () => {
      cargarPendientesCanalBeta();
    });

    return () => {
      socket.disconnect();
    };
  }, [usuario, clubActivo?.id]); 

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setMostrarCampana(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [dropdownRef]);

  const marcarComoLeida = async (id, e) => {
    e.stopPropagation();
    try {
      const res = await fetchProtegido(`/api/usuarios/notificaciones/${id}/leida`, {
        method: 'PUT'
      });
      if (res.ok) {
        setNotificaciones(notificaciones.filter(n => n.id !== id));
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    }
  };

  const confirmarCierreSesion = () => {
    Swal.fire({
      title: '¿Abandonar la Taberna?',
      text: "Tus aventuras te estarán esperando cuando regreses del mundo real.",
      icon: 'question',
      showCancelButton: true,
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#ef4444', 
      cancelButtonColor: '#27272a', 
      confirmButtonText: '🚪 Salir del portal',
      cancelButtonText: 'Quedarme a beber',
      customClass: {
        popup: 'border border-zinc-800 rounded-[2rem]'
      }
    }).then((result) => {
      if (result.isConfirmed) alCerrarSesion();
    });
  };

  const fundadores = ['mati', 'martín', 'martin', 'delo', 'keith', 'guille', 'diny', 'sterbern'];
  const esFundador = usuario?.nombre ? fundadores.includes(usuario.nombre.toLowerCase()) : false;

  const formatearFechaMini = (fechaString) => {
    const fecha = new Date(fechaString);
    return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <nav className="bg-zinc-950/90 border-b border-zinc-800/80 px-3 sm:px-4 md:px-6 py-2.5 md:py-4 mb-5 md:mb-8 sticky top-0 z-[100] backdrop-blur-xl shadow-2xl transition-all">
      {/* ✨ RESTRUCTURACIÓN RESPONSIVA MAGISTRAL ✨ */}
      <div className="max-w-7xl mx-auto flex flex-col gap-2.5 md:gap-4">
        {/* ROW 1: Logo & Actions */}
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
        
        {/* LOGO (Orden 1 en todas las pantallas) */}
        <div className="flex items-center gap-2 sm:gap-3 group cursor-pointer min-w-0 shrink" onClick={() => setVista('eventos')}>
          <div className="relative w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 flex items-center justify-center shrink-0 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-6">
              <div className="absolute inset-0 bg-emerald-500/20 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <img src={LogoSVG} alt="Logo" className="w-7 h-7 sm:w-8 sm:h-8 md:w-10 md:h-10 object-contain drop-shadow-[0_0_8px_rgba(16,185,129,0.3)] relative z-10" />
          </div>
          <div className="flex flex-col leading-none min-w-0">
            <span className="text-xs sm:text-lg md:text-xl font-black text-white uppercase tracking-tighter italic truncate">Asociación de Rol</span>
            <span className="text-[8px] md:text-[10px] font-black text-emerald-500 uppercase tracking-[0.2em] sm:tracking-[0.3em] truncate">{clubActivo?.id === 'todos' ? 'Multiverso' : (clubActivo?.ciudad || 'La Pampa')}</span>
          </div>
        </div>

        {/* 🏛️ INDICADOR O SELECTOR DE COMUNIDAD */}
        <div className="flex items-center sm:mx-2 min-w-0 shrink-0">
          {(() => {
            const miSedeId = Number(usuario?.club_id || 1);
            const visitandoOtraSede = !esSuperAdmin && clubActivo?.id && clubActivo.id !== 'todos' && Number(clubActivo.id) !== miSedeId;
            return (
              <button
                onClick={() => setMostrarSelectorClubes(true)}
                className={`flex items-center gap-1 sm:gap-2.5 p-1.5 sm:py-1.5 sm:px-3.5 rounded-xl sm:rounded-2xl transition-all shadow-md group cursor-pointer min-w-0 border ${
                  esSuperAdmin
                    ? 'bg-purple-950/40 hover:bg-purple-900/50 border-purple-500/40 hover:border-purple-400'
                    : visitandoOtraSede
                      ? 'bg-amber-950/40 hover:bg-amber-900/50 border-amber-500/40 hover:border-amber-400'
                      : 'bg-zinc-900/80 hover:bg-zinc-800/80 border-emerald-500/30 hover:border-emerald-400'
                }`}
                title={esSuperAdmin ? 'Cambiar de Sede o Territorio (Superadmin)' : 'Explorar o participar en jornadas de otra Sede (Modo Viajero)'}
              >
                <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl border flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform ${
                  esSuperAdmin
                    ? 'bg-purple-500/20 border-purple-500/40'
                    : visitandoOtraSede
                      ? 'bg-amber-500/20 border-amber-500/40'
                      : 'bg-emerald-500/10 border-emerald-500/30'
                }`}>
                  <span className="text-xs sm:text-sm">{clubActivo?.id === 'todos' ? '🌐' : visitandoOtraSede ? '🧳' : '🏛️'}</span>
                </div>
                <div className="hidden sm:flex flex-col text-left overflow-hidden min-w-0 sm:max-w-[160px] md:max-w-[220px]">
                  <div className="flex items-center gap-1">
                    <span className={`text-[7px] sm:text-[8px] font-black uppercase tracking-widest leading-none truncate ${
                      esSuperAdmin ? 'text-purple-300' : visitandoOtraSede ? 'text-amber-300' : 'text-emerald-400'
                    }`}>
                      {clubActivo?.id === 'todos' ? '🌐 Multiverso' : visitandoOtraSede ? 'Visitando' : 'Mi Sede'}
                    </span>
                    {esSuperAdmin && <span className="text-[8px] text-amber-400 font-black leading-none" title="Superadmin">⚡</span>}
                  </div>
                  <span className="text-[10px] sm:text-xs font-black text-white truncate leading-tight">
                    {clubActivo ? clubActivo.nombre : 'Comunidad'}
                  </span>
                </div>
                <span className={`text-[8px] sm:text-[9px] shrink-0 ${esSuperAdmin ? 'text-purple-400' : visitandoOtraSede ? 'text-amber-400' : 'text-emerald-400'}`}>▼</span>
              </button>
            );
          })()}
        </div>
        
        {/* ACCIONES DE USUARIO: Campana, Perfil, Salir (Orden 2 en móvil, Orden 3 en escritorio) */}
        <div className="flex items-center gap-1.5 sm:gap-3 md:gap-4 shrink-0">
          
          <div className="relative" ref={dropdownRef}>
            <button 
              onClick={() => setMostrarCampana(!mostrarCampana)}
              className={`w-9 h-9 sm:w-10 sm:h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center text-base sm:text-lg md:text-xl transition-all border shadow-lg relative outline-none shrink-0 ${
                notificaciones.length > 0 
                ? 'bg-zinc-900 border-red-500/30 text-white hover:border-red-500/60 hover:bg-zinc-800' 
                : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-white hover:border-zinc-700'
              }`}
            >
              🔔
              {notificaciones.length > 0 && (
                <span className="absolute -top-1 -right-1 md:-top-1.5 md:-right-1.5 w-4 h-4 md:w-5 md:h-5 bg-red-500 border-2 border-zinc-950 text-white text-[9px] md:text-[10px] font-black flex items-center justify-center rounded-full shadow-[0_0_15px_rgba(239,68,68,0.8)] animate-pulse">
                  {notificaciones.length}
                </span>
              )}
            </button>

            {mostrarCampana && (
              <div className="fixed sm:absolute top-[4rem] sm:top-[3.5rem] left-4 right-4 sm:left-auto sm:right-0 xl:-left-32 sm:w-80 bg-zinc-900/95 backdrop-blur-xl border border-zinc-700 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden z-[200] animate-in slide-in-from-top-2 fade-in duration-200">
                <div className="bg-zinc-950/80 p-4 md:p-5 border-b border-zinc-800 flex justify-between items-center backdrop-blur-md">
                  <h3 className="text-[10px] md:text-xs font-black text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></span>
                    Cuervos Mensajeros
                  </h3>
                  <button onClick={() => setMostrarCampana(false)} className="text-zinc-500 hover:text-white w-6 h-6 flex items-center justify-center rounded-full hover:bg-zinc-800 transition-colors">✕</button>
                </div>
                
                <div className="max-h-72 md:max-h-80 overflow-y-auto scrollbar-hide">
                  {notificaciones.length === 0 ? (
                    <div className="p-8 md:p-10 flex flex-col items-center justify-center text-center gap-3">
                      <span className="text-2xl md:text-3xl opacity-20 grayscale">🕊️</span>
                      <p className="text-zinc-500 text-[10px] md:text-xs italic font-bold">El cielo está despejado.<br/>No hay mensajes del gremio.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-800/50">
                      {notificaciones.map(notif => (
                        <div key={notif.id} className="p-4 md:p-5 hover:bg-zinc-800/40 transition-colors group relative cursor-default">
                          <p className="text-zinc-300 text-xs md:text-sm font-bold pr-8 leading-relaxed">
                            {notif.mensaje}
                          </p>
                          <p className="text-[8px] md:text-[9px] text-zinc-500 uppercase tracking-[0.2em] mt-2 md:mt-3 font-black flex items-center gap-1">
                            <span className="text-emerald-500">🕐</span> {formatearFechaMini(notif.fecha)}
                          </p>
                          <button 
                            onClick={(e) => marcarComoLeida(notif.id, e)}
                            className="absolute top-1/2 -translate-y-1/2 right-3 md:right-4 w-7 h-7 md:w-8 md:h-8 bg-zinc-950 text-zinc-500 border border-zinc-800 rounded-lg md:rounded-xl flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-emerald-500 hover:border-emerald-500 hover:text-white transition-all text-xs shadow-lg"
                            title="Quemar pergamino (Marcar leído)"
                          >
                            ✓
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className={`flex items-center gap-2 md:gap-3 bg-zinc-950 p-1 md:p-1.5 sm:pr-5 md:pr-6 rounded-full border shadow-inner transition-all shrink-0 ${esFundador ? 'border-amber-500/30 shadow-amber-900/10' : 'border-zinc-800'}`}>
            <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center overflow-hidden transition-all duration-700 relative shrink-0
              ${esFundador 
                ? 'border-2 border-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.6)]' 
                : 'border-2 border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
              }`}
            >
              {esFundador && <div className="absolute inset-0 bg-amber-500/20 animate-pulse z-0"></div>}
              <div className="relative z-10 flex items-center justify-center w-full h-full">
                <AvatarUsuario nombre={usuario?.nombre} avatar={usuario?.avatar} tamaño={40} variante="beam" />
              </div>
            </div>
            
            <div className="text-right hidden sm:flex flex-col justify-center">
              <p className={`text-xs md:text-sm font-black leading-none mb-1 tracking-tight uppercase italic ${esFundador ? 'text-amber-400 drop-shadow-[0_0_5px_rgba(251,191,36,0.5)]' : 'text-zinc-200'}`}>
                <NombreConMarco nombre={usuario?.nombre} esBeta={Boolean(usuario?.es_beta_tester)} tamano="xs" />
              </p>
              <div className="flex gap-2 justify-end items-center">
                <p className={`text-[8px] md:text-[9px] font-black uppercase tracking-[0.2em] ${esFundador ? 'text-amber-600' : 'text-zinc-500'}`}>
                  {usuario?.rol === 'superadmin' ? '⚡ Superadmin' : usuario?.rol === 'admin' ? '👑 Admin' : usuario?.rol === 'dm' ? '🛡️ DM' : '⚔️ Aventurero'}
                </p>
              </div>
            </div>
          </div>
          
          <button 
            onClick={confirmarCierreSesion}
            className="group bg-zinc-900 hover:bg-red-500 border border-zinc-800 hover:border-red-500 w-9 h-9 sm:w-10 sm:h-10 md:w-12 md:h-12 flex items-center justify-center rounded-xl md:rounded-2xl transition-all shadow-lg outline-none shrink-0"
            title="Abandonar la Taberna"
          >
            <span className="text-base sm:text-lg md:text-xl grayscale group-hover:grayscale-0 transition-all">🚪</span>
          </button>
        </div>

        </div>



        {/* NAVEGACIÓN PRINCIPAL (En móvil se acomoda en grilla/wrap sin cortarse a la derecha) */}
        <div className="w-full flex justify-center">
          <div className="flex flex-wrap justify-center gap-1 sm:gap-2 bg-zinc-900/50 p-1 md:p-1.5 rounded-xl md:rounded-2xl border border-zinc-800/50 w-full sm:w-auto">
            <button 
              onClick={() => setVista('eventos')}
              className="text-[10px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-zinc-400 hover:text-white transition-all py-2 md:py-3 px-2.5 sm:px-4 md:px-6 rounded-lg md:rounded-xl hover:bg-zinc-800 focus:outline-none flex items-center gap-1 md:gap-2 whitespace-nowrap"
            >
              <span className="text-sm md:text-lg">📅</span> Tablón
            </button>
            <button 
              onClick={() => setVista('mis-cronicas')}
              className="text-[10px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-zinc-400 hover:text-white transition-all py-2 md:py-3 px-2.5 sm:px-4 md:px-6 rounded-lg md:rounded-xl hover:bg-zinc-800 focus:outline-none flex items-center gap-1 md:gap-2 whitespace-nowrap"
            >
              <span className="text-sm md:text-lg">📖</span> Mi Diario
            </button>
              <button 
                onClick={() => setVista('salon-fama')}
                className="text-[10px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-amber-400 hover:text-white transition-all py-2 md:py-3 px-2.5 sm:px-4 md:px-6 rounded-lg md:rounded-xl hover:bg-zinc-800 focus:outline-none flex items-center gap-1 md:gap-2 whitespace-nowrap"
              >
                <span className="text-sm md:text-lg">🏆</span> Salón de la Fama
              </button>
            {(Boolean(usuario?.es_beta_tester) || esAdmin) && (
              <button
                onClick={() => setVista('canal-beta')}
                className="relative text-[10px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-cyan-300 hover:text-white transition-all py-2 md:py-3 px-2.5 sm:px-4 md:px-6 rounded-lg md:rounded-xl bg-cyan-500/10 border border-cyan-400/30 hover:bg-cyan-600 focus:outline-none flex items-center gap-1 md:gap-2 whitespace-nowrap"
              >
                <span className="text-sm md:text-lg">📡</span> Canal Beta
                {pendientesCanalBeta > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-cyan-400 text-zinc-950 text-[10px] flex items-center justify-center rounded-full shadow-[0_0_10px_rgba(34,211,238,0.85)] border-2 border-zinc-950 animate-pulse font-black">
                    {pendientesCanalBeta}
                  </span>
                )}
              </button>
            )}
            {(esSuperAdmin || (esAdmin && (!clubActivo?.id || Number(clubActivo.id) === Number(usuario?.club_id || 1)))) && (
              <>
                {!esAppInstalada() && (!clubActivo || clubActivo.id === 1) && (
                  <button 
                    onClick={() => setVista('cripta')}
                    className="text-[10px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-emerald-400 hover:text-white transition-all py-2 md:py-3 px-2.5 sm:px-4 md:px-6 rounded-lg md:rounded-xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-600 focus:outline-none flex items-center gap-1 md:gap-2 whitespace-nowrap"
                  >
                    <span className="text-sm md:text-lg">💀</span> Cripta (Beta)
                  </button>
                )}
                <button 
                  onClick={() => setVista('admin')}
                  className="text-[10px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-purple-400 hover:text-white transition-all py-2 md:py-3 px-2.5 sm:px-4 md:px-6 rounded-lg md:rounded-xl bg-purple-500/10 border border-purple-500/20 hover:bg-purple-600 focus:outline-none flex items-center gap-1 md:gap-2 whitespace-nowrap"
                >
                  <span className="text-sm md:text-lg">👑</span> Mando
                </button>
                <button 
                  onClick={() => setVista('buzon')}
                  className="relative text-[10px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-indigo-400 hover:text-white transition-all py-2 md:py-3 px-2.5 sm:px-4 md:px-6 rounded-lg md:rounded-xl bg-indigo-500/10 border border-indigo-500/20 hover:bg-indigo-600 focus:outline-none flex items-center gap-1 md:gap-2 whitespace-nowrap"
                >
                  <span className="text-sm md:text-lg">📬</span> Buzón
                  {noLeidosBuzon > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white text-[10px] flex items-center justify-center rounded-full shadow-[0_0_10px_rgba(239,68,68,0.8)] border-2 border-zinc-950 animate-pulse font-bold">
                      {noLeidosBuzon}
                    </span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

      </div>

      {/* 🏛️ MODAL SELECTOR DE COMUNIDADES (EXCLUSIVO SUPERADMIN) */}
      {mostrarSelectorClubes && esSuperAdmin && typeof document !== 'undefined' && createPortal(
        <div 
          onClick={(e) => { if (e.target === e.currentTarget) setMostrarSelectorClubes(false); }}
          className="fixed inset-0 z-[999] flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto"
        >
          <div className="bg-zinc-900 border border-purple-500/30 w-full max-w-xl rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-7 shadow-2xl relative max-h-[85vh] flex flex-col my-auto overflow-hidden">
            {/* Cabecera */}
            <div className="flex items-center justify-between pb-4 border-b border-zinc-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-xl">
                  🏛️
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white uppercase italic tracking-tight">
                    Alianza de Comunidades
                  </h3>
                  <p className="text-[9px] sm:text-[10px] text-zinc-400 uppercase tracking-widest font-bold">
                    Selecciona tu sede de juego o viaja a otra región
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setMostrarSelectorClubes(false)}
                className="w-8 h-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Lista de Comunidades con scroll */}
            <div className="overflow-y-auto py-4 space-y-3 pr-1 scrollbar-hide flex-1">
              
              {/* Opción Superadmin: Multiverso / Todas las Comunidades */}
              {esSuperAdmin && (
                <div 
                  onClick={() => {
                    setClubActivo({ id: 'todos', nombre: 'Todas las Comunidades', slug: 'todos', ciudad: 'Multiverso', provincia: 'Argentina' });
                    setMostrarSelectorClubes(false);
                    Swal.fire({
                      toast: true,
                      position: 'top-end',
                      icon: 'info',
                      title: '🌐 Modo Multiverso activado',
                      showConfirmButton: false,
                      timer: 2000,
                      background: '#09090b',
                      color: '#fff'
                    });
                  }}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                    clubActivo?.id === 'todos'
                      ? 'bg-purple-950/40 border-purple-500 shadow-[0_0_20px_rgba(168,85,247,0.25)]'
                      : 'bg-zinc-950/60 border-purple-500/20 hover:border-purple-500/60 hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🌐</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs sm:text-sm font-black text-white uppercase italic">Todas las Comunidades</h4>
                        <span className="text-[8px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/40 px-2 py-0.5 rounded-full">
                          ⚡ SUPERADMIN
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        Ver todas las jornadas y eventos de todas las sedes del país sin filtros.
                      </p>
                    </div>
                  </div>
                  {clubActivo?.id === 'todos' && (
                    <span className="text-purple-400 text-xs font-black shrink-0 ml-2">✓ Activo</span>
                  )}
                </div>
              )}

              {/* Lista de Clubes Registrados */}
              {clubes.filter(c => c.activo !== 0).map(c => {
                const esActivo = clubActivo?.id === c.id;
                const esMiSedeBase = Number(usuario?.club_id || 1) === Number(c.id);
                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      setClubActivo(c);
                      setMostrarSelectorClubes(false);
                      Swal.fire({
                        toast: true,
                        position: 'top-end',
                        icon: 'success',
                        title: esMiSedeBase || esSuperAdmin ? `🏛️ Sede activa: ${c.nombre}` : `🧳 Modo Viajero: ${c.nombre}`,
                        showConfirmButton: false,
                        timer: 2000,
                        background: '#09090b',
                        color: '#fff'
                      });
                    }}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-center justify-between group ${
                      esActivo
                        ? 'bg-emerald-950/30 border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                        : 'bg-zinc-950/60 border-zinc-800 hover:border-emerald-500/50 hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 text-lg group-hover:scale-105 transition-transform overflow-hidden">
                        {c.logo ? (
                          <img src={c.logo} alt={c.nombre} className="w-full h-full object-cover" />
                        ) : (
                          '🏛️'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className={`text-xs sm:text-sm font-black uppercase italic truncate ${esActivo ? 'text-emerald-400' : 'text-white group-hover:text-emerald-400 transition-colors'}`}>
                            {c.nombre}
                          </h4>
                          {esMiSedeBase && (
                            <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              🏠 Mi Sede
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-zinc-400 font-bold flex items-center gap-1 mt-0.5">
                          <span>📍</span> {c.ciudad ? `${c.ciudad}, ${c.provincia || 'Argentina'}` : (c.provincia || 'Sede Regional')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      {/* Botón copiar link directo */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const url = `${window.location.origin}/?club=${c.slug || c.id}`;
                          navigator.clipboard.writeText(url);
                          Swal.fire({
                            toast: true,
                            position: 'top-end',
                            icon: 'success',
                            title: '📋 Enlace copiado al portapapeles',
                            text: url,
                            showConfirmButton: false,
                            timer: 2000,
                            background: '#09090b',
                            color: '#fff'
                          });
                        }}
                        className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 transition-all text-xs"
                        title="Copiar enlace directo a esta comunidad"
                      >
                        🔗
                      </button>

                      {esActivo ? (
                        <span className="text-emerald-400 text-xs font-black px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                          ✓ Sede actual
                        </span>
                      ) : (
                        <span className="text-zinc-500 group-hover:text-white text-xs font-black transition-colors">
                          Entrar →
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {clubes.length === 0 && (
                <div className="text-center py-8 text-zinc-500 text-xs font-bold uppercase tracking-widest">
                  Cargando sedes disponibles...
                </div>
              )}
            </div>

            {/* Pie del modal */}
            {esSuperAdmin && (
              <div className="pt-4 border-t border-zinc-800 flex justify-between items-center shrink-0">
                <span className="text-[9px] text-purple-400 font-black uppercase tracking-widest">
                  ⚡ Panel de Administración
                </span>
                <button
                  onClick={() => {
                    setMostrarSelectorClubes(false);
                    setVista('admin');
                  }}
                  className="text-[10px] font-black uppercase tracking-widest text-white bg-purple-600 hover:bg-purple-500 px-4 py-2 rounded-xl transition-all shadow-md cursor-pointer"
                >
                  🏛️ Gestionar Clubes
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

    </nav>
  );
}

export default Navbar;
