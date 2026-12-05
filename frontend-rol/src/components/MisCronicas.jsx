import { useState, useEffect } from 'react';
import Swal from 'sweetalert2'; 
import { fetchProtegido } from '../utils/api'; 
import {
  esAppInstalada,
  esDispositivoIOS,
  soportaWebPush,
  suscribirEventoInstalacion,
  dispararInstalacionPWA,
  habilitarPWAParaAdmin,
  urlBase64ToUint8Array,
  detectarNombreDispositivo
} from '../utils/pwa';
import { io } from 'socket.io-client';
import AvatarUsuario from './AvatarUsuario';
import { obtenerRangoDM } from '../utils/rangoHonor';
// ✨ Importamos el componente de la solicitud de DM
import SolicitudDM from './SolicitudDM';
import EvaluarMesaModal from './EvaluarMesaModal';
import VitrinaMedallas from './VitrinaMedallas';

function MisCronicas({ alActualizarUsuario, clubActivo }) { 
  const [cronicas, setCronicas] = useState({ dirigiendo: [], jugando: [] });
  const [cargando, setCargando] = useState(true);
  const [honoresOtorgados, setHonoresOtorgados] = useState([]);
  
  const [usuarioGuardado, setUsuarioGuardado] = useState(JSON.parse(localStorage.getItem('usuario')));
  const [editando, setEditando] = useState(false);
  
  const [peticionEnviada, setPeticionEnviada] = useState(usuarioGuardado?.solicitudDmPendiente || false);
  const esJugadorBase = usuarioGuardado?.rol === 'jugador';
  const esDM = usuarioGuardado?.rol === 'dm' || usuarioGuardado?.rol === 'admin' || usuarioGuardado?.rol === 'superadmin';
  const [bloqueados, setBloqueados] = useState([]);
  const [cargandoBloqueados, setCargandoBloqueados] = useState(false);
  
  // ✨ Estado para mostrar el modal de Solicitud de DM
  const [mostrarSolicitudDM, setMostrarSolicitudDM] = useState(false);
  const [partidaEvaluar, setPartidaEvaluar] = useState(null);
  
  const [perfil, setPerfil] = useState({ 
    nombre: usuarioGuardado?.nombre || '', 
    nombre_completo: usuarioGuardado?.nombre_completo || '', 
    email: usuarioGuardado?.email || '',
    avatar: usuarioGuardado?.avatar || 'guerrero',
    telegram_chat_id: usuarioGuardado?.telegram_chat_id || '',
    biografia: usuarioGuardado?.biografia || '',
    fecha_nacimiento: usuarioGuardado?.fecha_nacimiento || '',
    password: '' // ✨ AGREGADO: Campo para la nueva contraseña
  });

  const [retratosOcupados, setRetratosOcupados] = useState([]);
  const [pushConfigurado, setPushConfigurado] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState('');
  const [pushSuscripto, setPushSuscripto] = useState(false);
  const [procesandoPush, setProcesandoPush] = useState(false);
  const [puedeInstalarPWA, setPuedeInstalarPWA] = useState(false);
  const appYaInstalada = esAppInstalada();
  const esIOS = esDispositivoIOS();

  const esAdminSantaRosa = usuarioGuardado?.rol === 'superadmin' || (usuarioGuardado?.rol === 'admin' && Number(usuarioGuardado?.club_id || 1) === 1);

  useEffect(() => {
    const unsub = suscribirEventoInstalacion(setPuedeInstalarPWA);
    fetchProtegido('/api/push/mi-estado')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data) {
          setPushConfigurado(Boolean(data.configurado));
          setPushPublicKey(data.publicKey || '');
        }
      })
      .catch(() => {});

    if (soportaWebPush()) {
      navigator.serviceWorker.getRegistration('/sw.js')
        .then(reg => (reg ? reg.pushManager.getSubscription() : null))
        .then(sub => setPushSuscripto(Boolean(sub)))
        .catch(() => {});
    }
    return unsub;
  }, []);

  const manejarActivarPushUsuario = async () => {
    if (!soportaWebPush()) {
      return Swal.fire({
        title: 'Navegador no compatible',
        text: esIOS ? 'En iPhone primero tocá Compartir (↑) → "Agregar a pantalla de inicio" y abrí la app desde el ícono.' : 'Tu navegador no soporta Web Push.',
        icon: 'info', background: '#09090b', color: '#fff'
      });
    }
    setProcesandoPush(true);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== 'granted') {
        return Swal.fire({ title: 'Permiso bloqueado', text: 'Habilitá las notificaciones para rollapampa.org en los ajustes de tu navegador.', icon: 'warning', background: '#09090b', color: '#fff' });
      }
      const reg = (await habilitarPWAParaAdmin()) || (await navigator.serviceWorker.ready);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pushPublicKey)
        });
      }
      const res = await fetchProtegido('/api/push/suscribir', {
        method: 'POST',
        body: JSON.stringify({ subscription: sub.toJSON(), dispositivo: `${detectarNombreDispositivo()}${appYaInstalada ? ' (App)' : ''}` })
      });
      if (res.ok) {
        setPushSuscripto(true);
        Swal.fire({ title: '🔔 ¡Notificaciones Activadas!', text: 'Te avisaremos de tus mesas y jornadas incluso con la app cerrada.', icon: 'success', background: '#09090b', color: '#fff', confirmButtonColor: '#10b981' });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setProcesandoPush(false);
    }
  };

  const manejarDesactivarPushUsuario = async () => {
    setProcesandoPush(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await fetchProtegido('/api/push/desuscribir', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setPushSuscripto(false);
    } finally {
      setProcesandoPush(false);
    }
  };

  const manejarProbarPushUsuario = async () => {
    setProcesandoPush(true);
    try {
      const res = await fetchProtegido('/api/push/probar', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        Swal.fire({
          title: '🔔 ¡Prueba enviada!',
          text: data.mensaje || 'Deberías recibir una notificación en tu dispositivo en segundos.',
          icon: 'success',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#10b981'
        });
      } else {
        Swal.fire({ title: 'Aviso', text: data.error || 'No se pudo enviar la prueba.', icon: 'warning', background: '#09090b', color: '#fff' });
      }
    } catch (e) {
      if (e !== 'Sesión expirada') console.error(e);
    } finally {
      setProcesandoPush(false);
    }
  };

  const manejarInstalarApp = async () => {
    const res = await dispararInstalacionPWA();
    if (res?.outcome === 'unavailable') {
      Swal.fire({
        title: 'Instalar Rol La Pampa',
        html: esIOS
          ? 'En Safari tocá <b>Compartir (↑)</b> y luego <b>"Agregar a pantalla de inicio"</b>.'
          : 'Abrí el menú del navegador (<b>⋮</b>) y tocá <b>"Instalar aplicación"</b>.',
        icon: 'info', background: '#09090b', color: '#fff'
      });
    }
  };

  const manejarEliminarCuenta = async () => {
    const { value: passwordConfirm } = await Swal.fire({
      title: '🗑️ Eliminar Cuenta Permanentemente',
      html: '<p class="text-sm text-zinc-300 mb-3">Esta acción es <b class="text-red-400">irreversible</b>. Se borrarán tus datos personales, inscripciones activas y suscripciones.<br/><br/>Ingresá tu contraseña actual para confirmar:</p>',
      input: 'password',
      inputPlaceholder: 'Tu contraseña actual',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar mi cuenta',
      cancelButtonText: 'Cancelar',
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#ef4444',
      customClass: { popup: 'border border-red-500/40 rounded-[2rem]' }
    });

    if (!passwordConfirm) return;

    try {
      const res = await fetchProtegido('/api/usuarios/mi-cuenta', {
        method: 'DELETE',
        body: JSON.stringify({ password: passwordConfirm })
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.removeItem('token');
        localStorage.removeItem('usuario');
        await Swal.fire({ title: 'Cuenta Eliminada', text: data.mensaje, icon: 'success', background: '#09090b', color: '#fff' });
        window.location.href = '/';
      } else {
        Swal.fire({ title: 'No se pudo eliminar', text: data.error || 'Revisá tu contraseña.', icon: 'error', background: '#09090b', color: '#fff' });
      }
    } catch (e) {
      if (e !== 'Sesión expirada') console.error(e);
    }
  };

  useEffect(() => {
    if (!esAdminSantaRosa) return;
    fetchProtegido('/api/usuarios/retratos-ocupados')
      .then(res => (res.ok ? res.json() : []))
      .then(lista => setRetratosOcupados(Array.isArray(lista) ? lista : []))
      .catch(() => {});
  }, [esAdminSantaRosa]);

  const cargarCronicas = async () => {
    try {
      const [resCronicas, resHonor] = await Promise.all([
        fetchProtegido(`/api/usuarios/mis-cronicas${clubActivo?.id ? `?club_id=${clubActivo.id}` : ''}`),
        fetchProtegido('/api/usuarios/honor-otorgado')
      ]);
      const datosCronicas = await resCronicas.json();
      const datosHonor = await resHonor.json();
      
      setCronicas(datosCronicas);
      setHonoresOtorgados(datosHonor);
      setCargando(false);
    } catch (err) {
      if (err === 'Sesión expirada') return;
      console.error("Error cargando crónicas:", err);
    }
  };

  const cargarBloqueos = async () => {
    if (!esDM) return;
    try {
      setCargandoBloqueados(true);
      const res = await fetchProtegido('/api/usuarios/bloqueos');
      if (res.ok) {
        const datos = await res.json();
        setBloqueados(Array.isArray(datos) ? datos : []);
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error("Error cargando bloqueos:", err);
    } finally {
      setCargandoBloqueados(false);
    }
  };

  const desbloquearAventurero = async (jugadorId, jugadorNombre) => {
    const result = await Swal.fire({
      title: '¿Desbloquear Aventurero?',
      text: `¿Permitir que ${jugadorNombre} vuelva a postularse e inscribirse en tus mesas?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, desbloquear',
      cancelButtonText: 'Cancelar',
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#27272a',
      customClass: { popup: 'border border-emerald-500/30 rounded-[2rem]' }
    });

    if (!result.isConfirmed) return;

    try {
      const res = await fetchProtegido(`/api/usuarios/bloqueos/${jugadorId}`, { method: 'DELETE' });
      if (res.ok) {
        setBloqueados(prev => prev.filter(b => b.id !== jugadorId));
        Swal.fire({
          title: 'Aventurero Desbloqueado',
          text: `${jugadorNombre} ahora puede volver a unirse a tus mesas convocadas.`,
          icon: 'success',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#10b981',
          customClass: { popup: 'border border-emerald-500/30 rounded-[2rem]' }
        });
      } else {
        const errData = await res.json();
        Swal.fire({
          title: 'Error',
          text: errData.error || 'No se pudo desbloquear al aventurero.',
          icon: 'error',
          background: '#09090b',
          color: '#fff',
          customClass: { popup: 'border border-red-500/30 rounded-[2rem]' }
        });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    }
  };

  const darHonor = async (dmId, partidaId, dmNombre) => {
    const { value: mensaje, isConfirmed } = await Swal.fire({
      title: `¡Otorgar Honor! 🏆`,
      html: `¿Qué deseas destacar de <b>${dmNombre}</b>? <br><small class="text-zinc-400">El Master recibirá 1 Punto de Honor por esta aventura.</small>`,
      input: 'select',
      inputOptions: {
        '¡Mundo asombroso! La inmersión fue total y épica.': '🌍 ¡Mundo asombroso! La inmersión fue total y épica.',
        'Un director brillante. Las reglas fueron justas y divertidas.': '📜 Un director brillante. Las reglas fueron justas y divertidas.',
        '¡Qué giros en la trama! Me mantuvo al borde del asiento.': '🎭 ¡Qué giros en la trama! Me mantuvo al borde del asiento.',
        'Interpretación magistral de los NPCs. ¡Me creí todo!': '🗣️ Interpretación magistral de los NPCs. ¡Me creí todo!',
        'Excelente ritmo de partida. Ni muy lento, ni muy rápido.': '⏳ Excelente ritmo de partida. Ni muy lento, ni muy rápido.',
        'Combates épicos y desafiantes, sudé cada tirada de dados.': '⚔️ Combates épicos y desafiantes, sudé cada tirada.',
        'Creaste un espacio súper seguro y cómodo para rolear.': '🛡️ Creaste un espacio súper seguro y cómodo para rolear.',
        'Impresionante creatividad con los puzzles y misterios.': '🧩 Impresionante creatividad con los puzzles y misterios.',
        '¡La banda sonora y la ambientación fueron de otro nivel!': '🎶 ¡La banda sonora y la ambientación fueron de otro nivel!',
        'Mucha paciencia y dedicación, genial para jugadores nuevos.': '🎓 Mucha paciencia y dedicación, genial para jugadores.'
      },
      inputPlaceholder: 'Selecciona un elogio',
      showCancelButton: true,
      confirmButtonText: 'Otorgar Honor',
      cancelButtonText: 'Cancelar',
      background: '#09090b', color: '#fff', confirmButtonColor: '#10b981'
    });

    if (isConfirmed) {
      try {
        const res = await fetchProtegido('/api/usuarios/honor', {
          method: 'POST',
          body: JSON.stringify({ dm_id: dmId, partida_id: partidaId, mensaje })
        });
        if (res.ok) {
          Swal.fire({ title: '¡Honor Otorgado!', icon: 'success', background: '#09090b', color: '#fff', confirmButtonColor: '#10b981', timer: 2000, showConfirmButton: false });
          setHonoresOtorgados([...honoresOtorgados, partidaId]);
        } else {
          const data = await res.json();
          Swal.fire({ title: 'Error', text: data.error, icon: 'error', background: '#09090b', color: '#fff' });
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  const actualizarPerfilDesdeDB = () => {
    fetchProtegido('/api/usuarios/yo') 
      .then(res => res.json())
      .then(datosUsuario => {
         // Verificamos si cambió algo importante (rol, telegram, etc)
         const cambioRol = datosUsuario.rol !== usuarioGuardado.rol;
         const cambioTelegram = datosUsuario.telegram_chat_id !== usuarioGuardado.telegram_chat_id;
         
         if(cambioRol || cambioTelegram || !usuarioGuardado.telegram_chat_id) {
            const nuevoUsuario = { 
              ...usuarioGuardado, 
              rol: datosUsuario.rol, 
              telegram_chat_id: datosUsuario.telegram_chat_id,
              solicitudDmPendiente: false 
            };
            localStorage.setItem('usuario', JSON.stringify(nuevoUsuario));
            setUsuarioGuardado(nuevoUsuario);
            
            // ✨ REPARACIÓN CLAVE: Actualizamos también el formulario 'perfil'
            // para que no mande un valor vacío al grabar.
            setPerfil(prev => ({
              ...prev,
              telegram_chat_id: datosUsuario.telegram_chat_id || ''
            }));
            
            setPeticionEnviada(false); 
            if (alActualizarUsuario) alActualizarUsuario(nuevoUsuario);
         }
      })
      .catch(err => console.error("Error verificando usuario:", err));
  };

  useEffect(() => {
    cargarCronicas();
    if (esDM) {
      cargarBloqueos();
    }

    const socket = io('/', { path: '/api/socket.io' });

    socket.on('actualizacion-mesas', () => {
      cargarCronicas();
    });

    socket.on('actualizacion-eventos', () => {
      cargarCronicas();
    });

    socket.on('actualizacion-usuarios', () => {
      actualizarPerfilDesdeDB();
      if (esDM) cargarBloqueos();
    });

    return () => {
      socket.disconnect();
    };
  }, [usuarioGuardado.rol, clubActivo?.id]); 

  const manejarCambioPerfil = (e) => {
    setPerfil({ ...perfil, [e.target.name]: e.target.value });
  };

  const guardarPerfil = async () => {
    try {
      const perfilAGuardar = { ...perfil };
      if (usuarioGuardado?.rol !== 'admin') {
        perfilAGuardar.avatar = usuarioGuardado?.avatar;
      }
      const res = await fetchProtegido('/api/usuarios/perfil', {
        method: 'PUT',
        body: JSON.stringify(perfilAGuardar)
      });
      
      if (res.ok) {
        const nuevoUsuario = { ...usuarioGuardado, ...perfil };
        
        // ✨ SEGURIDAD: Borramos la contraseña antes de guardar en el navegador
        delete nuevoUsuario.password;

        localStorage.setItem('usuario', JSON.stringify(nuevoUsuario));
        setUsuarioGuardado(nuevoUsuario);
        if (alActualizarUsuario) alActualizarUsuario(nuevoUsuario);
        
        // Limpiamos el campo del formulario
        setPerfil(prev => ({ ...prev, password: '' }));
        setEditando(false);
        
        Swal.fire({
          title: '¡Ficha Actualizada!',
          text: 'Tus datos han sido grabados en los registros del gremio.',
          icon: 'success',
          background: '#09090b', 
          color: '#fff',
          confirmButtonColor: '#10b981'
        });
      }
    } catch (error) {
      if (error === 'Sesión expirada') return;
      console.error(error);
    }
  };

  // ✨ Abrimos el modal con los términos y condiciones en lugar de enviar la petición directamente
  const enviarPeticionDM = () => {
    setMostrarSolicitudDM(true);
  };

  // ✨ Procesa la petición a la API tras aceptar los términos y condiciones
  const procesarPeticionDM = async () => {
    try {
      const res = await fetchProtegido('/api/usuarios/solicitar-dm', {
        method: 'POST'
      });
      
      if (res.ok) {
        setPeticionEnviada(true);
        const usuarioActualizado = { ...usuarioGuardado, solicitudDmPendiente: true };
        localStorage.setItem('usuario', JSON.stringify(usuarioActualizado));
        setUsuarioGuardado(usuarioActualizado);
        if (alActualizarUsuario) alActualizarUsuario(usuarioActualizado);
        setMostrarSolicitudDM(false);
      }
    } catch (e) { 
      if (e !== 'Sesión expirada') console.error(e); 
    }
  };

  const formatearFecha = (fechaStr) => {
    if (!fechaStr) return "Fecha Desconocida";
    try {
      const soloFecha = fechaStr.split('T')[0];
      const [anio, mes, dia] = soloFecha.split('-');
      const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
      return `${parseInt(dia)} de ${meses[parseInt(mes) - 1]} de ${anio}`;
    } catch (error) {
      return "Fecha en el limbo";
    }
  };

  if (cargando) return (
    <div className="flex justify-center items-center min-h-[50vh]">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
        <p className="text-emerald-500 font-black animate-pulse uppercase tracking-widest text-xs">Consultando Archivos...</p>
      </div>
    </div>
  );

  const rango = usuarioGuardado?.rol === 'dm' ? obtenerRangoDM(cronicas.dirigiendo.filter(p => p.evento_estado === 'Finalizado').length) : null;

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8 animate-in fade-in duration-700">
      
      {/* 📜 ENCABEZADO DE PERFIL */}
      <section className="bg-zinc-900/50 backdrop-blur-xl border border-zinc-800 p-6 md:p-10 rounded-[2.5rem] shadow-2xl mb-12 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 blur-[100px] rounded-full pointer-events-none"></div>
        
        {editando ? (
          <div className="relative z-10 flex flex-col gap-8 animate-in zoom-in-95 duration-300">
            
            <div className="flex flex-col gap-5 bg-zinc-950/50 p-6 rounded-[2rem] border border-zinc-800/50 mb-6">
              <div className="flex flex-col md:flex-row items-center gap-6">
                <div className="w-24 h-24 rounded-full shadow-2xl overflow-hidden shrink-0 border-2 border-emerald-500/40">
                  <AvatarUsuario
                    nombre={perfil.nombre}
                    avatar={perfil.avatar}
                    tamaño="100%"
                    variante="beam"
                  />
                </div>
                <div>
                  <h4 className="text-white font-bold text-lg">Retrato de tu Ficha</h4>
                  <p className="text-zinc-400 text-sm mt-1">
                    {(usuarioGuardado?.rol === 'admin' || usuarioGuardado?.rol === 'superadmin') 
                      ? 'Como Administrador, puedes personalizar tu avatar oficial de la Asociación, de la Cripta o procedural.'
                      : 'El rostro con el que te reconoce el Gremio. La personalización de imagen de perfil estará disponible próximamente para todos los miembros.'}
                  </p>
                </div>
              </div>

              {/* Selector Interactivo de Avatares (Solo Administradores) */}
              {(usuarioGuardado?.rol === 'admin' || usuarioGuardado?.rol === 'superadmin') ? (
              <div className="pt-4 border-t border-zinc-800/80 space-y-4">
                {/* 1. Retratos Oficiales de la Asociación (Solo Admins de Santa Rosa y disponibles) */}
                {esAdminSantaRosa && (
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5 mb-2.5">
                    👑 Retratos de la Mesa Directiva & PNJ (Solo Admins Santa Rosa)
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {[
                      { key: 'portrait:npc_strerbern', label: 'Víctor "DM"' },
                      { key: 'portrait:npc_mati', label: 'Matías' },
                      { key: 'portrait:npc_diny', label: 'Diana "Diny"' },
                      { key: 'portrait:npc_delo', label: 'Agustina "Delo"' },
                      { key: 'portrait:npc_chiquito', label: 'Guille "Chiquito"' },
                      { key: 'portrait:npc_ayrton', label: 'Ayrton' },
                      { key: 'portrait:npc_angel', label: 'Martín' },
                      { key: 'portrait:npc_keith', label: 'Keith' },
                      { key: 'portrait:npc_javi', label: 'Javier' }
                    ]
                      .filter(item => !retratosOcupados.includes(item.key) || perfil.avatar === item.key)
                      .map(item => {
                      const seleccionado = perfil.avatar === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setPerfil(prev => ({ ...prev, avatar: item.key }))}
                          className={`flex items-center gap-2 p-1.5 pr-3 rounded-full border transition-all text-xs font-bold cursor-pointer ${
                            seleccionado
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300 ring-2 ring-amber-500/30'
                              : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-white'
                          }`}
                        >
                          <AvatarUsuario nombre={item.label} avatar={item.key} tamaño={28} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                )}

                {/* 2. Héroes de la Cripta (Pixel Art) */}
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5 mb-2.5">
                    ⚔️ Héroes de la Cripta (Pixel Art)
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {[
                      { key: 'crawler:guerrero_m', label: 'Caballero' },
                      { key: 'crawler:guerrero_f', label: 'Guerrera' },
                      { key: 'crawler:mago_m', label: 'Mago' },
                      { key: 'crawler:mago_f', label: 'Maga' },
                      { key: 'crawler:picaro_m', label: 'Pícaro' },
                      { key: 'crawler:picaro_f', label: 'Pícara' }
                    ].map(item => {
                      const seleccionado = perfil.avatar === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setPerfil(prev => ({ ...prev, avatar: item.key }))}
                          className={`flex items-center gap-2 p-1.5 pr-3 rounded-full border transition-all text-xs font-bold cursor-pointer ${
                            seleccionado
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 ring-2 ring-emerald-500/30'
                              : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-white'
                          }`}
                        >
                          <AvatarUsuario nombre={item.label} avatar={item.key} tamaño={28} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Retrato Mágico Procedural */}
                <div>
                  <button
                    type="button"
                    onClick={() => setPerfil(prev => ({ ...prev, avatar: '' }))}
                    className={`flex items-center gap-2.5 p-2 px-3.5 rounded-2xl border transition-all text-xs font-bold cursor-pointer ${
                      !perfil.avatar || !perfil.avatar.includes(':')
                        ? 'bg-purple-500/20 border-purple-400 text-purple-300 ring-2 ring-purple-500/30'
                        : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-white'
                    }`}
                  >
                    <AvatarUsuario nombre={perfil.nombre} avatar="" tamaño={26} />
                    <span>🎨 Retrato Mágico Tradicional (Generado por Alias)</span>
                  </button>
                </div>
              </div>
              ) : (
                <div className="pt-4 border-t border-zinc-800/80">
                  <div className="flex items-center gap-3 p-3.5 bg-zinc-900/60 border border-zinc-800 rounded-2xl text-xs text-zinc-400">
                    <span className="text-lg">🔒</span>
                    <div>
                      <span className="font-bold text-zinc-300 block">Imagen de Perfil</span>
                      <span>La personalización de la foto de perfil estará habilitada próximamente para todos los aventureros.</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-2">Nombre en los registros (Alias)</label>
                <input name="nombre" className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-emerald-500 outline-none transition-all font-bold" value={perfil.nombre} onChange={manejarCambioPerfil} />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-2">Mensajería (Email)</label>
                <input name="email" className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-emerald-500 outline-none transition-all font-mono" value={perfil.email} onChange={manejarCambioPerfil} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-2 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span> 
                  Fecha de Nacimiento (Clasificación de Mesas)
                </label>
                <input 
                  type="date"
                  name="fecha_nacimiento" 
                  max={new Date().toISOString().split('T')[0]}
                  min="1920-01-01"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-emerald-500 outline-none transition-all font-mono [color-scheme:dark]" 
                  value={perfil.fecha_nacimiento} 
                  onChange={manejarCambioPerfil} 
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-2 flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></span> 
                Tu Historia (Biografía)
              </label>
              <textarea 
                name="biografia" 
                rows="3"
                placeholder="Cuenta al gremio quién eres, qué juegos diriges o qué tipo de aventuras buscas..." 
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 outline-none transition-all font-bold resize-none" 
                value={perfil.biografia} 
                onChange={manejarCambioPerfil} 
              />
            </div>

            {/* ✨ ZONA DE CONTRASEÑA Y TELEGRAM AGREGADOS AQUÍ */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-2 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span> 
                  Nombre Real (Requerido para Certificados)
                </label>
                <input 
                  name="nombre_completo" 
                  placeholder="Ej: Bilbo Bolsón" 
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-emerald-500 outline-none transition-all font-bold" 
                  value={perfil.nombre_completo} 
                  onChange={manejarCambioPerfil} 
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-2 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></span> 
                  Nueva Contraseña (Opcional)
                </label>
                <input 
                  type="password"
                  name="password" 
                  placeholder="Dejar vacío para no cambiarla" 
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 outline-none transition-all font-bold" 
                  value={perfil.password} 
                  onChange={manejarCambioPerfil} 
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 mt-2">
              <button onClick={guardarPerfil} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black py-4 rounded-2xl uppercase text-xs tracking-widest transition-all shadow-lg shadow-emerald-900/20">Grabar Ficha</button>
              <button onClick={() => setEditando(false)} className="px-8 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 font-black py-4 rounded-2xl uppercase text-xs tracking-widest transition-all">Descartar</button>
            </div>

            {/* 🔒 PRIVACIDAD Y ELIMINACIÓN DE CUENTA */}
            <div className="mt-4 pt-6 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <a href="/privacidad" target="_blank" rel="noreferrer" className="text-xs font-bold text-zinc-400 hover:text-emerald-400 underline underline-offset-4">
                🔒 Leer Política de Privacidad
              </a>
              {usuarioGuardado?.rol !== 'superadmin' && (
                <button
                  type="button"
                  onClick={manejarEliminarCuenta}
                  className="px-4 py-2 rounded-xl bg-red-950/40 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 font-black text-[10px] uppercase tracking-widest transition-all"
                >
                  🗑️ Eliminar mi cuenta
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 relative z-10">
            <div className="flex flex-col md:flex-row items-center md:items-start text-center md:text-left gap-6 md:gap-8 w-full max-w-full overflow-hidden">
                <div className="relative group shrink-0">
                    <div className="absolute inset-0 bg-emerald-500/20 blur-xl rounded-full group-hover:bg-emerald-500/40 transition-all"></div>
                    <div className="w-24 h-24 md:w-32 md:h-32 rounded-full shadow-2xl relative z-10 overflow-hidden border-2 border-emerald-500/40">
                        <AvatarUsuario
                          nombre={perfil.nombre}
                          avatar={perfil.avatar}
                          tamaño="100%"
                          variante="beam"
                        />
                    </div>
                </div>
                <div className="flex flex-col items-center md:items-start max-w-full min-w-0">
                  <p className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tighter uppercase italic w-full truncate" title={perfil.nombre}>{perfil.nombre}</p>
                  
                  {perfil.nombre_completo && (
                    <p className="text-zinc-400 font-bold text-xs sm:text-sm tracking-wide mb-2 flex items-center justify-center md:justify-start gap-2 w-full truncate">
                      📜 <span className="truncate">{perfil.nombre_completo}</span>
                    </p>
                  )}
                  {perfil.biografia && (
                    <p className="text-zinc-300 italic text-sm mt-1 mb-4 border-l-2 border-emerald-500/50 pl-3">
                      "{perfil.biografia}"
                    </p>
                  )}

                  {usuarioGuardado?.rol === 'superadmin' ? (
                    <p className="text-purple-400 font-black text-[10px] uppercase tracking-[0.4em] mb-2 w-full truncate">⚡ Superadmin</p>
                  ) : usuarioGuardado?.rol === 'admin' ? (
                    <p className="text-emerald-500 font-black text-[10px] uppercase tracking-[0.4em] mb-2 w-full truncate">👑 Administrador</p>
                  ) : usuarioGuardado?.rol === 'dm' ? (
                    <div className="flex flex-wrap items-center gap-2 mb-2 w-full">
                      <span className="text-emerald-500 font-black text-[10px] uppercase tracking-[0.4em]">🛡️ Dungeon Master</span>
                      <span className="w-1 h-1 bg-zinc-700 rounded-full hidden sm:block"></span>
                      <span className={`text-[10px] font-black uppercase tracking-widest bg-black/30 px-2 py-1 rounded-md border border-zinc-800 ${rango?.colorClase}`}>
                        {rango?.icono} Rango {rango?.nombre} ({usuarioGuardado.honor_total || 0})
                      </span>
                    </div>
                  ) : (
                    <p className="text-emerald-500 font-black text-[10px] uppercase tracking-[0.4em] mb-2 w-full truncate">⚔️ Aventurero</p>
                  )}
                  <p className="text-zinc-500 font-mono text-xs sm:text-sm w-full truncate">{perfil.email}</p>
                  {usuarioGuardado?.fecha_nacimiento && (
                    <div className="text-zinc-400 font-bold text-xs mt-2 flex items-center flex-wrap gap-2">
                      <span>🎂 {usuarioGuardado.fecha_nacimiento} {usuarioGuardado.edad !== undefined && usuarioGuardado.edad !== null ? `(${usuarioGuardado.edad} años)` : ''}</span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                        (usuarioGuardado.edad || 0) >= 18 
                          ? 'text-purple-400 bg-purple-500/10 border-purple-500/30' 
                          : 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30'
                      }`}>
                        {(usuarioGuardado.edad || 0) >= 18 ? '🔞 (+18)' : '🧒 (Menor)'}
                      </span>
                    </div>
                  )}
                  {pushSuscripto ? (
                    <p className="text-emerald-400 font-bold text-xs mt-2 flex items-center gap-2 select-none">
                      🔔 Notificaciones Push activas
                    </p>
                  ) : (
                    <p className="text-zinc-500 font-bold text-[11px] mt-2 flex items-center gap-2 select-none">
                      🔕 Notificaciones Push desactivadas
                    </p>
                  )}
                </div>
            </div>
            
            <div className="flex flex-col gap-3 min-w-50">
              <button onClick={() => setEditando(true)} className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-6 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-zinc-700 shadow-xl">
                ✏️ Editar Perfil
              </button>
              
              {esJugadorBase && (
                peticionEnviada ? (
                  <div className="bg-purple-500/10 border border-purple-500/30 text-purple-400 px-6 py-4 rounded-2xl text-[9px] font-black uppercase tracking-widest text-center animate-pulse">
                    ⏳ Evaluación en curso...
                  </div>
                ) : (
                  <button onClick={enviarPeticionDM} className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl shadow-purple-900/40 transition-all active:scale-95">
                    🧙‍♂️ Pedir Rango DM
                  </button>
                )
              )}
            </div>
          </div>
        )}
      </section>

      {/* 📲 APP MÓVIL Y NOTIFICACIONES PUSH (Visible para todos los usuarios) */}
      <section className="bg-zinc-900/60 backdrop-blur-xl border border-emerald-500/25 p-5 md:p-6 rounded-[2rem] shadow-xl mb-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center flex-wrap gap-2">
            <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
              📲 App Móvil y Notificaciones Push
            </h3>
            {pushSuscripto ? (
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                ● Activas
              </span>
            ) : (
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
                ○ Inactivas
              </span>
            )}
            {appYaInstalada && (
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                ✅ App instalada
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">
            Instalá Rol La Pampa en tu celular y activá las alertas para enterarte al instante de nuevas jornadas, mesas, ascensos desde lista de espera y avisos de tu Master.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!appYaInstalada && (
            <button
              type="button"
              onClick={manejarInstalarApp}
              className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-indigo-900/30 active:scale-95"
            >
              {puedeInstalarPWA ? '📲 Instalar App' : '📲 Cómo Instalar'}
            </button>
          )}

          {pushConfigurado && (
            pushSuscripto ? (
              <>
                <button
                  type="button"
                  disabled={procesandoPush}
                  onClick={manejarProbarPushUsuario}
                  className="bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                >
                  🧪 Probar
                </button>
                <button
                  type="button"
                  disabled={procesandoPush}
                  onClick={manejarDesactivarPushUsuario}
                  className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50"
                >
                  🔕 Desactivar
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={procesandoPush}
                onClick={manejarActivarPushUsuario}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-emerald-900/30 active:scale-95 disabled:opacity-50"
              >
                {procesandoPush ? 'Activando...' : '🔔 Activar Notificaciones'}
              </button>
            )
          )}
        </div>
      </section>

      {/* 🏅 VITRINA DE MEDALLAS Y LOGROS */}
      <VitrinaMedallas usuarioId={usuarioGuardado?.id} clubId={clubActivo?.id} />

      {/* ⚔️ LISTADO DE CRÓNICAS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-12">
        {/* JUGANDO */}
        <div className="space-y-8">
          <div className="flex items-center gap-4">
            <h3 className="text-2xl font-black text-white uppercase tracking-tighter italic">Jugando</h3>
            <span className="h-px flex-grow bg-emerald-500/20"></span>
            <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-lg text-xs font-black">{cronicas.jugando.length}</span>
          </div>
          
          <div className="grid gap-4">
            {cronicas.jugando.length === 0 ? (
              <p className="text-zinc-600 italic text-sm py-4 border-2 border-dashed border-zinc-900 rounded-3xl text-center">Aún no has participado en ninguna mesa...</p>
            ) : (
              cronicas.jugando.map(p => {
                const esPendiente = p.mi_estado === 'pendiente';
                return (
                  <div key={p.id} className={`group ${esPendiente ? 'bg-blue-900/10 border-blue-900/30' : 'bg-zinc-900/40 border-zinc-800'} border p-6 rounded-3xl hover:border-emerald-500/30 transition-all hover:bg-zinc-900 relative`}>
                    {esPendiente && (
                      <span className="absolute -top-3 -right-2 bg-blue-500 text-black text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_10px_rgba(59,130,246,0.4)] animate-pulse">
                        Pendiente
                      </span>
                    )}
                    <h4 className="font-black text-lg text-white group-hover:text-emerald-400 transition-colors uppercase italic leading-tight">{p.titulo}</h4>
                    <div className="flex justify-between items-center mt-4">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{p.evento_nombre}</span>
                        <span className="w-1 h-1 bg-zinc-700 rounded-full"></span>
                        <span className="text-[10px] font-black text-emerald-500/70 uppercase tracking-widest">{formatearFecha(p.evento_fecha)}</span>
                      </div>
                      
                      {p.etiqueta !== 'Juegos de Mesa' && p.etiqueta !== 'Escape Room' && !esPendiente && (
                          <button onClick={() => setPartidaEvaluar(p)} className="text-[10px] font-bold text-zinc-400 hover:text-emerald-400 bg-zinc-900 hover:bg-zinc-800 px-3 py-1.5 rounded-lg transition-all border border-zinc-700 hover:border-emerald-500/50 flex items-center gap-1.5 shadow-lg">
                            <span className="text-sm">🌟</span> <span className="hidden sm:inline">Evaluar Mesa</span>
                          </button>
                        )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
        
        {/* DIRIGIENDO */}
        <div className="space-y-8">
          <div className="flex items-center gap-4">
            <h3 className="text-2xl font-black text-white uppercase tracking-tighter italic">Dirigiendo</h3>
            <span className="h-px flex-grow bg-amber-500/20"></span>
            <span className="bg-amber-500/10 text-amber-500 px-3 py-1 rounded-lg text-xs font-black">{cronicas.dirigiendo.length}</span>
          </div>
          
          <div className="grid gap-4">
            {cronicas.dirigiendo.length === 0 ? (
              <p className="text-zinc-600 italic text-sm py-4 border-2 border-dashed border-zinc-900 rounded-3xl text-center">No has convocado ninguna aventura aún...</p>
            ) : (
              cronicas.dirigiendo.map(p => (
                <div key={p.id} className="group bg-zinc-900/40 border border-zinc-800 p-6 rounded-3xl hover:border-amber-500/30 transition-all hover:bg-zinc-900">
                  <h4 className="font-black text-lg text-white group-hover:text-amber-400 transition-colors uppercase italic leading-tight">{p.titulo}</h4>
                  <div className="flex items-center gap-2 mt-3">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{p.evento_nombre}</span>
                    <span className="w-1 h-1 bg-zinc-700 rounded-full"></span>
                    <span className="text-[10px] font-black text-amber-500/70 uppercase tracking-widest">{formatearFecha(p.evento_fecha)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 🛡️ PANEL DE AVENTUREROS RESTRINGIDOS DE MIS MESAS (Solo visible si es DM, Admin o Superadmin) */}
      {esDM && (
        <div className="mt-12 bg-zinc-950/60 border border-zinc-800/80 rounded-[2.5rem] p-6 sm:p-8 backdrop-blur-sm relative overflow-hidden shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-zinc-800/60">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-lg text-red-400">
                🛡️
              </div>
              <div>
                <h3 className="text-xl font-black text-white uppercase italic tracking-tight flex items-center gap-2">
                  Aventureros Restringidos de mis Mesas y Talleres
                  <span className="text-xs not-italic bg-red-500/20 text-red-300 border border-red-500/30 px-2.5 py-0.5 rounded-full font-mono">
                    {bloqueados.length}
                  </span>
                </h3>
                <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">
                  Aventureros a quienes has restringido el acceso a tus mesas convocadas o talleres formativos
                </p>
              </div>
            </div>
          </div>

          {cargandoBloqueados ? (
            <div className="py-8 text-center text-zinc-500 text-xs font-bold uppercase tracking-widest animate-pulse">
              Consultando pergaminos de restricción...
            </div>
          ) : bloqueados.length === 0 ? (
            <div className="py-8 text-center px-4 border border-dashed border-zinc-800/60 rounded-2xl bg-zinc-900/20">
              <p className="text-zinc-500 text-xs italic font-bold">
                ✨ No tienes aventureros restringidos. Cualquier aventurero del gremio puede solicitar unirse a tus mesas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {bloqueados.map(jugador => (
                <div 
                  key={jugador.id}
                  className="flex items-center justify-between gap-3 p-3.5 bg-zinc-900/60 hover:bg-zinc-900 border border-zinc-800/80 hover:border-red-500/30 rounded-2xl transition-all group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full border border-zinc-700/60 bg-zinc-950 flex items-center justify-center overflow-hidden shrink-0">
                      <AvatarUsuario nombre={jugador.nombre} avatar={jugador.avatar} tamaño={40} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-white uppercase italic truncate group-hover:text-amber-400 transition-colors">
                        {jugador.nombre}
                      </p>
                      {jugador.nombre_completo && jugador.nombre_completo !== jugador.nombre && (
                        <p className="text-[10px] text-zinc-400 font-bold truncate">
                          {jugador.nombre_completo}
                        </p>
                      )}
                      <span className="text-[9px] text-red-400/80 font-black uppercase tracking-wider block">
                        ⊘ Bloqueado de tus mesas
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => desbloquearAventurero(jugador.id, jugador.nombre)}
                    className="px-3 py-1.5 bg-zinc-800 hover:bg-emerald-600 text-zinc-300 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0 cursor-pointer border border-zinc-700 hover:border-emerald-500 shadow-sm"
                    title="Desbloquear aventurero"
                  >
                    Desbloquear
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ✨ Renderizamos el modal si se solicita el rango de DM */}
      {partidaEvaluar && ( <EvaluarMesaModal partida={partidaEvaluar} cerrar={() => setPartidaEvaluar(null)} usuarioActualId={usuarioGuardado.id} /> )} 
      {mostrarSolicitudDM && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/95 backdrop-blur-md animate-in fade-in duration-300">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto scrollbar-hide rounded-[2.5rem]">
            {/* Botón para cerrar el modal si el usuario lo desea */}
            <button 
              onClick={() => setMostrarSolicitudDM(false)} 
              className="absolute top-4 right-4 z-[210] text-zinc-500 hover:text-white bg-zinc-900 w-10 h-10 rounded-full border border-zinc-800 flex items-center justify-center transition-colors shadow-lg"
            >
              ✕
            </button>
            <SolicitudDM onCompletado={procesarPeticionDM} />
          </div>
        </div>
      )}

    </div>
  );
}

export default MisCronicas;