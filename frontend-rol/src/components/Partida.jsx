import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Swal from 'sweetalert2'; 
import { fetchProtegido } from '../utils/api'; 
import { io } from 'socket.io-client';
import { obtenerRangoDM } from '../utils/rangoHonor';
import EvaluarMesaModal from './EvaluarMesaModal';
import { obtenerPortadaSistema } from '../utils/portadasSistemas';
import NombreConMarco from './NombreConMarco';
import PersonajesPregenerados from './PersonajesPregenerados';
import ChatMesa from './ChatMesa';

const CONFIG_TEMAS = {
  "Fantasía Medieval": { color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30", hoverBorder: "hover:border-amber-500/30", hoverText: "group-hover:text-amber-400", icon: "🏰" },
  "Fantasía Oscura": { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", hoverBorder: "hover:border-purple-500/30", hoverText: "group-hover:text-purple-400", icon: "🌑" },
  "Fantasía Urbana": { color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/30", hoverBorder: "hover:border-blue-500/30", hoverText: "group-hover:text-blue-400", icon: "🏙️" },
  "Terror / Horror": { color: "text-red-500", bg: "bg-red-500/10", border: "border-red-500/30", hoverBorder: "hover:border-red-500/30", hoverText: "group-hover:text-red-500", icon: "🩸" },
  "Horror Cósmico": { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", hoverBorder: "hover:border-emerald-500/30", hoverText: "group-hover:text-emerald-400", icon: "🐙" },
  "Terror Espacial": { color: "text-rose-500", bg: "bg-rose-500/10", border: "border-rose-500/30", hoverBorder: "hover:border-rose-500/30", hoverText: "group-hover:text-rose-500", icon: "🛰️" },
  "Ciencia Ficción": { color: "text-cyan-400", bg: "bg-cyan-500/10", border: "border-cyan-500/30", hoverBorder: "hover:border-cyan-500/30", hoverText: "group-hover:text-cyan-400", icon: "🚀" },
  "Cyberpunk": { color: "text-fuchsia-500", bg: "bg-fuchsia-500/10", border: "border-fuchsia-500/30", hoverBorder: "hover:border-fuchsia-500/30", hoverText: "group-hover:text-fuchsia-500", icon: "🦾" },
  "Steampunk": { color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30", hoverBorder: "hover:border-orange-500/30", hoverText: "group-hover:text-orange-400", icon: "⚙️" },
  "Post-Apocalíptico": { color: "text-orange-600", bg: "bg-orange-600/10", border: "border-orange-600/30", hoverBorder: "hover:border-orange-600/30", hoverText: "group-hover:text-orange-600", icon: "☢️" },
  "Misterio / Investigación": { color: "text-zinc-300", bg: "bg-zinc-500/10", border: "border-zinc-500/30", hoverBorder: "hover:border-zinc-500/30", hoverText: "group-hover:text-zinc-300", icon: "🔎" },
  "Mundo de Tinieblas": { color: "text-red-600", bg: "bg-red-600/10", border: "border-red-600/30", hoverBorder: "hover:border-red-600/30", hoverText: "group-hover:text-red-600", icon: "🦇" },
  "Superhéroes": { color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", hoverBorder: "hover:border-yellow-500/30", hoverText: "group-hover:text-yellow-400", icon: "🦸" },
  "Western / Weird West": { color: "text-amber-700", bg: "bg-amber-800/10", border: "border-amber-800/30", hoverBorder: "hover:border-amber-800/30", hoverText: "group-hover:text-amber-700", icon: "🤠" },
  "Piratas / Naval": { color: "text-teal-400", bg: "bg-teal-500/10", border: "border-teal-500/30", hoverBorder: "hover:border-teal-500/30", hoverText: "group-hover:text-teal-400", icon: "🏴‍☠️" },
  "Space Opera": { color: "text-indigo-400", bg: "bg-indigo-500/10", border: "border-indigo-500/30", hoverBorder: "hover:border-indigo-500/30", hoverText: "group-hover:text-indigo-400", icon: "🛸" },
  "Histórico": { color: "text-stone-400", bg: "bg-stone-500/10", border: "border-stone-500/30", hoverBorder: "hover:border-stone-500/30", hoverText: "group-hover:text-stone-400", icon: "📜" },
  "Anime / Manga": { color: "text-pink-400", bg: "bg-pink-500/10", border: "border-pink-500/30", hoverBorder: "hover:border-pink-500/30", hoverText: "group-hover:text-pink-400", icon: "🌸" },
  "Espionaje / Acción": { color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30", hoverBorder: "hover:border-zinc-500/30", hoverText: "group-hover:text-zinc-400", icon: "🕶️" },
  "Rol Infantil / Familiar": { color: "text-sky-400", bg: "bg-sky-500/10", border: "border-sky-500/30", hoverBorder: "hover:border-sky-500/30", hoverText: "group-hover:text-sky-400", icon: "🧸" },
  "Comedia": { color: "text-yellow-300", bg: "bg-yellow-500/10", border: "border-yellow-500/30", hoverBorder: "hover:border-yellow-500/30", hoverText: "group-hover:text-yellow-300", icon: "🎭" },
  "Escape Room": { color: "text-lime-400", bg: "bg-lime-500/10", border: "border-lime-500/30", hoverBorder: "hover:border-lime-500/30", hoverText: "group-hover:text-lime-400", icon: "🗝️" },
  "Juegos de Mesa": { color: "text-rose-500", bg: "bg-rose-500/10", border: "border-rose-500/30", hoverBorder: "hover:border-rose-500/30", hoverText: "group-hover:text-rose-500", icon: "🃏" } 
};

function Partida(props) {
  const tema = CONFIG_TEMAS[props.etiqueta] || CONFIG_TEMAS['Fantasía Medieval'];
  const esJuegoMesa = props.etiqueta === 'Juegos de Mesa';

  const portadaSistema = obtenerPortadaSistema({
    sistema: props.sistema || props.sistema_db_nombre,
    etiqueta: props.etiqueta,
    sistema_imagen: props.sistema_imagen || props.imagen
  }); 

  const cantJugadores = props.jugadoresIniciales ?? props.anotados ?? props.jugadores_anotados ?? 0;
  const cantSuplentesIniciales = props.suplentesIniciales ?? 0;
  const yaEstaAnotado = Boolean(props.anotadoInicialmente || props.estoy_anotado || false);
  const yaEstaEnEspera = Boolean(props.enEsperaInicialmente || props.mi_estado === 'espera');

  const [jugadoresAnotados, setJugadoresAnotados] = useState(cantJugadores);
  const [suplentesAnotados, setSuplentesAnotados] = useState(cantSuplentesIniciales);
  const [anotado, setAnotado] = useState(yaEstaAnotado);
  const [enEspera, setEnEspera] = useState(yaEstaEnEspera);
  const [miEstado, setMiEstado] = useState(props.mi_estado || 'confirmada');
  const [listaJugadores, setListaJugadores] = useState([]);
  const [modalAbierto, setModalAbierto] = useState(false);

  // 📱 Sincronizar apertura de modal con el botón Atrás del celular
  useEffect(() => {
    if (props.mesaActivaId && props.mesaActivaId === props.id) {
      setModalAbierto(true);
    } else if (props.mesaActivaId === null && modalAbierto && window.history.state?.partidaId !== props.id) {
      setModalAbierto(false);
    }
  }, [props.mesaActivaId, props.id]);

  const abrirModalMesa = () => {
    setModalAbierto(true);
    if (props.setMesaActivaId) {
      props.setMesaActivaId(props.id);
    }
    if (window.history.state?.partidaId !== props.id) {
      window.history.pushState({ tipo: 'modal-mesa', partidaId: props.id, vista: 'eventos' }, '');
    }
  };

  const cerrarModalMesa = () => {
    if (window.history.state?.tipo === 'modal-mesa' && window.history.state?.partidaId === props.id) {
      window.history.back();
    } else {
      setModalAbierto(false);
      if (props.setMesaActivaId) {
        props.setMesaActivaId(null);
      }
    }
  };
  const [mostrarEvaluar, setMostrarEvaluar] = useState(false);
  const usuarioGuardado = JSON.parse(localStorage.getItem('usuario') || '{}');
  const usuarioIdActual = usuarioGuardado.id;
  const [cargandoJugadores, setCargandoJugadores] = useState(false);
  const [mensajeTelegram, setMensajeTelegram] = useState('');
  const [enviandoMensaje, setEnviandoMensaje] = useState(false);

  const [modoEdicion, setModoEdicion] = useState(false);
  const [sistemas, setSistemas] = useState([]);

  const [datosEdicion, setDatosEdicion] = useState({
    titulo: props.titulo || '',
    descripcion: props.descripcion || props.description || '',
    requisitos: props.requisitos || '',
    sistema: props.sistema || '', 
    sistema_id: props.sistema_id || '', 
    cupo: props.cupo || 4,
    turno: props.turno || 'Tarde',
    etiqueta: props.etiqueta || 'Fantasía Medieval',
    apta_novatos: Boolean(props.apta_novatos),
    para_infancias: Boolean(props.para_infancias),
    clasificacion_edad: props.clasificacion_edad || (props.para_infancias ? 'menores' : 'todas'),
    materiales_pedidos: props.materiales_pedidos || '',
    es_privada: Boolean(props.es_privada), // ✨ ESTADO PARA EDICIÓN
    codigo_privado: props.codigo_privado || '' // ✨ ESTADO PARA EDICIÓN
  });

  const Toast = Swal.mixin({
    toast: true, position: 'top-end', showConfirmButton: false, timer: 3000, timerProgressBar: true, background: '#09090b', color: '#fff',
    customClass: { popup: 'border border-zinc-800 shadow-2xl rounded-2xl' }
  });

  useEffect(() => {
    if (modalAbierto || modoEdicion) {
      document.body.style.overflow = 'hidden';
      if (modalAbierto) cargarListaJugadores();
      
      if (modoEdicion && sistemas.length === 0 && !esJuegoMesa) {
        cargarSistemas();
      }
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => { document.body.style.overflow = 'unset'; };
  }, [modalAbierto, modoEdicion, sistemas.length, props.sistema, datosEdicion.sistema_id, esJuegoMesa]);

  useEffect(() => {
    setJugadoresAnotados(cantJugadores);
    setSuplentesAnotados(cantSuplentesIniciales);
    setAnotado(yaEstaAnotado);
    setEnEspera(yaEstaEnEspera);
  }, [cantJugadores, cantSuplentesIniciales, yaEstaAnotado, yaEstaEnEspera]);

  useEffect(() => {
    if (!modalAbierto) return; 
    
    const socket = io('/', { path: '/api/socket.io' });
    socket.on('actualizacion-mesas', () => {
       cargarListaJugadores();
    });
    socket.on('actualizacion-usuarios', () => {
       cargarListaJugadores();
    });

    return () => socket.disconnect();
  }, [modalAbierto]);

  const cargarListaJugadores = () => {
    setCargandoJugadores(true);
    fetchProtegido(`/api/partidas/${props.id}/jugadores`)
      .then(res => res.json())
      .then(datos => { 
        if (Array.isArray(datos)) {
          setListaJugadores(datos);
          const tits = datos.filter(j => j.estado !== 'espera');
          const supls = datos.filter(j => j.estado === 'espera');
          setJugadoresAnotados(tits.length);
          setSuplentesAnotados(supls.length);
          const reg = datos.find(j => j.id === usuarioIdActual);
          if (reg) {
            setAnotado(reg.estado !== 'espera');
            setEnEspera(reg.estado === 'espera');
            setMiEstado(reg.estado);
          } else {
            setAnotado(false);
            setEnEspera(false);
          }
        }
        setCargandoJugadores(false); 
      })
      .catch(err => { if (err !== 'Sesión expirada') console.error(err); setCargandoJugadores(false); });
  };


  const cargarSistemas = () => {
    fetch('/api/sistemas')
      .then(res => res.json())
      .then(data => {
        const sistemasCargados = Array.isArray(data) ? data : [];
        setSistemas(sistemasCargados);
        
        if (!datosEdicion.sistema_id && props.sistema) {
          const sistemaActual = sistemasCargados.find(s => s.nombre === props.sistema);
          if(sistemaActual) {
            setDatosEdicion(prev => ({ ...prev, sistema_id: sistemaActual.id }));
          }
        }
      })
      .catch(err => console.error(err));
  };

  const agregarSistema = async () => {
    const { value: formValues } = await Swal.fire({
      title: 'Nuevo Sistema',
      html: `
        <div class="text-left space-y-3">
          <div>
            <label class="text-xs text-zinc-400 font-bold block mb-1">Nombre del Sistema *</label>
            <input id="swal-p-sys-nombre" class="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white outline-none focus:border-amber-500 text-sm" placeholder="Ej: D&D 5.5, Call of Cthulhu 7e...">
          </div>
          <div>
            <label class="text-xs text-zinc-400 font-bold block mb-1">URL de Portada / Imagen (Opcional)</label>
            <input id="swal-p-sys-imagen" class="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white outline-none focus:border-amber-500 text-sm" placeholder="https://ejemplo.com/portada.jpg">
          </div>
        </div>
      `,
      focusConfirm: false,
      preConfirm: () => {
        const nombre = document.getElementById('swal-p-sys-nombre')?.value?.trim();
        const imagen = document.getElementById('swal-p-sys-imagen')?.value?.trim();
        if (!nombre) {
          Swal.showValidationMessage('El nombre es obligatorio');
          return false;
        }
        return { nombre, imagen };
      },
      showCancelButton: true,
      background: '#18181b',
      color: '#fff',
      confirmButtonColor: '#f59e0b'
    });
    if (formValues && formValues.nombre) {
      try {
        const res = await fetchProtegido('/api/sistemas', { 
          method: 'POST', 
          body: JSON.stringify({ nombre: formValues.nombre, imagen: formValues.imagen }) 
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al agregar');
        Toast.fire({ title: 'Sistema agregado', icon: 'success' });
        cargarSistemas();
      } catch (e) {
        Swal.fire({ title: 'Error', text: e.message, icon: 'error', background: '#18181b', color: '#fff' });
      }
    }
  };

  const editarSistema = async () => {
    if (!datosEdicion.sistema_id) return;
    const sistemaActual = sistemas.find(s => s.id.toString() === datosEdicion.sistema_id.toString());
    const { value: formValues } = await Swal.fire({
      title: 'Editar Sistema',
      html: `
        <div class="text-left space-y-3">
          <div>
            <label class="text-xs text-zinc-400 font-bold block mb-1">Nombre del Sistema *</label>
            <input id="swal-p-sys-nombre" class="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white outline-none focus:border-amber-500 text-sm" value="${sistemaActual?.nombre || ''}">
          </div>
          <div>
            <label class="text-xs text-zinc-400 font-bold block mb-1">URL de Portada / Imagen (Opcional)</label>
            <input id="swal-p-sys-imagen" class="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white outline-none focus:border-amber-500 text-sm" value="${sistemaActual?.imagen || ''}">
          </div>
        </div>
      `,
      focusConfirm: false,
      preConfirm: () => {
        const nombre = document.getElementById('swal-p-sys-nombre')?.value?.trim();
        const imagen = document.getElementById('swal-p-sys-imagen')?.value?.trim();
        if (!nombre) {
          Swal.showValidationMessage('El nombre es obligatorio');
          return false;
        }
        return { nombre, imagen };
      },
      showCancelButton: true,
      background: '#18181b',
      color: '#fff',
      confirmButtonColor: '#f59e0b'
    });
    if (formValues && formValues.nombre && (formValues.nombre !== sistemaActual.nombre || formValues.imagen !== sistemaActual.imagen)) {
      try {
        const res = await fetchProtegido(`/api/sistemas/${datosEdicion.sistema_id}`, { 
          method: 'PUT', 
          body: JSON.stringify({ nombre: formValues.nombre, imagen: formValues.imagen }) 
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al editar');
        Toast.fire({ title: 'Sistema editado', icon: 'success' });
        cargarSistemas();
      } catch (e) {
        Swal.fire({ title: 'Error', text: e.message, icon: 'error', background: '#18181b', color: '#fff' });
      }
    }
  };

  const eliminarSistema = async () => {
    if (!datosEdicion.sistema_id) return;
    const { isConfirmed } = await Swal.fire({
      title: '¿Borrar sistema?', text: "No podrás deshacerlo.", icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Sí, borrar', background: '#18181b', color: '#fff', confirmButtonColor: '#ef4444'
    });
    if (isConfirmed) {
      try {
        const res = await fetchProtegido(`/api/sistemas/${datosEdicion.sistema_id}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al eliminar');
        Toast.fire({ title: 'Sistema eliminado', icon: 'success' });
        setDatosEdicion(prev => ({ ...prev, sistema_id: '' }));
        cargarSistemas();
      } catch (e) {
        Swal.fire({ title: 'Error', text: e.message, icon: 'error', background: '#18181b', color: '#fff' });
      }
    }
  };

  const soyElMaster = props.esMiMesa;
 
  const soyAdmin = props.esAdmin;

  // ✨ INSCRIPCIÓN CON SOPORTE PARA MESAS PRIVADAS
  const enviarAvisoTelegram = async () => {
    if (!mensajeTelegram.trim()) {
      return Swal.fire({ title: 'Aviso', text: 'Escribe un mensaje antes de enviar.', icon: 'warning', background: '#09090b', color: '#fff' });
    }

    setEnviandoMensaje(true);
    try {
      const res = await fetchProtegido(`/api/partidas/${props.id}/notificar-jugadores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensaje: mensajeTelegram })
      });

      if (res.ok) {
        Swal.fire({
          title: 'Aviso Enviado',
          text: 'Tus jugadores han sido notificados.',
          icon: 'success',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#0ea5e9'
        });
        setMensajeTelegram('');
      } else {
        const text = await res.text();
        Swal.fire({ title: 'Error', text: text || 'No se pudo enviar el aviso.', icon: 'error', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setEnviandoMensaje(false);
    }
  };

  const alternarInscripcion = async (e) => {
    e.stopPropagation(); 
    const metodo = (estoyTitular || estoyEnEspera) ? 'DELETE' : 'POST';
    let payload = null;

    if (metodo === 'DELETE') {
      if (estoyTitular) {
        const { isConfirmed } = await Swal.fire({
          title: '¿Abandonar mesa?',
          text: 'Liberarás tu cupo titular en esta aventura. Si hay suplentes en lista de espera, el primero ascenderá automáticamente.',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Sí, abandonar',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#ef4444',
          cancelButtonColor: '#27272a'
        });
        if (!isConfirmed) return;
      } else if (estoyEnEspera) {
        const { isConfirmed } = await Swal.fire({
          title: '¿Salir de la Lista de Espera?',
          text: `Perderás tu posición de suplente (${posicionEspera ? `#${posicionEspera}` : ''}) en esta mesa.`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'Sí, salir de espera',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#ef4444',
          cancelButtonColor: '#27272a'
        });
        if (!isConfirmed) return;
      }
    } else {
      // POST: Si la mesa está llena, avisar que entrará como suplente
      if (estaLlena) {
        const { isConfirmed } = await Swal.fire({
          title: '⏳ Lista de Espera',
          html: `<p class="text-zinc-300 text-sm mb-2">La mesa está completa (<b>${totalTitulares}/${props.cupo}</b> cupos ocupados).</p>
                 <p class="text-zinc-400 text-xs">¿Deseas anotarte como <b>Suplente #${totalSuplentes + 1}</b>? Si un jugador cancela o se da de baja, el sistema te ascenderá a titular automáticamente y te avisará con una notificación push.</p>`,
          icon: 'info',
          showCancelButton: true,
          confirmButtonText: 'Sí, anotarme en espera',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#f59e0b',
          cancelButtonColor: '#27272a'
        });
        if (!isConfirmed) return;
      }

      // Si intenta unirse y la mesa es privada, pedimos la clave
      if (props.es_privada) {
        const { value: claveIngresada } = await Swal.fire({
          title: 'Mesa Privada',
          text: 'Ingresa la contraseña secreta dictada por el Organizador:',
          input: 'password',
          inputPlaceholder: 'Contraseña...',
          background: '#09090b',
          color: '#fff',
          showCancelButton: true,
          confirmButtonColor: '#a855f7',
          cancelButtonColor: '#3f3f46',
          confirmButtonText: 'Desbloquear y Unirse',
          cancelButtonText: 'Cancelar',
          customClass: { popup: 'border border-purple-500/30 rounded-[2rem]' }
        });

        if (!claveIngresada) return;
        payload = { codigo_privado: claveIngresada };
      }
    }

    try {
      const opcionesFetch = { method: metodo };
      if (payload) {
        opcionesFetch.headers = { 'Content-Type': 'application/json' };
        opcionesFetch.body = JSON.stringify(payload);
      }

      const res = await fetchProtegido(`/api/partidas/${props.id}/inscripciones`, opcionesFetch);
      
      if (res.ok) {
        const respText = await res.text();
        cargarListaJugadores();
        Toast.fire({ icon: 'success', title: respText || (metodo === 'DELETE' ? 'Has salido de la mesa' : '¡Te has unido a la aventura!') });
      } else {
        const mensaje = await res.text();
        Swal.fire({ title: 'Aviso del Gremio', text: mensaje, icon: 'warning', background: '#09090b', color: '#fff', confirmButtonColor: '#f59e0b' });
      }
    } catch (err) { if (err !== 'Sesión expirada') console.error(err); }
  };

  // ✨ NUEVO: CONFIRMAR LUGAR EN MESA DE CONTINUACIÓN
  const confirmarLugar = async (e) => {
    e.stopPropagation();
    try {
      const res = await fetchProtegido(`/api/partidas/${props.id}/inscripciones/confirmar`, { method: 'PUT' });
      if (res.ok) {
        setMiEstado('confirmada');
        cargarListaJugadores();
        Toast.fire({ icon: 'success', title: '¡Cupo confirmado para la continuación!' });
      } else {
        const data = await res.json();
        Swal.fire({ title: 'Aviso', text: data.error, icon: 'warning', background: '#09090b', color: '#fff', confirmButtonColor: '#f59e0b' });
      }
    } catch (err) { if (err !== 'Sesión expirada') console.error(err); }
  };

    // ⏰ Comprobar si la toma de asistencia está habilitada (desde inicio del evento hasta 2 días / 48 hs después del cierre)
    const obtenerVentanaAsistencia = () => {
      const f = props.eventoFecha || props.fecha;
      const hIni = props.eventoHoraInicio || props.hora_inicio || '16:00';
      const hEnd = props.eventoHoraFin || props.hora_fin || '20:00';

      const hInicio = String(hIni).substring(0, 5);
      const hFin = String(hEnd).substring(0, 5);

      if (!f) {
        if (props.eventoEstado === 'Suspendido') {
          return { habilitada: false, estado: 'cerrada', hInicio, hFin };
        }
        return { habilitada: false, estado: 'antes', hInicio, hFin };
      }

      const ahora = Date.now();
      const fechaLimpia = String(f).split('T')[0];
      const msInicio = Date.parse(`${fechaLimpia}T${hInicio}:00-03:00`);
      const msFin = Date.parse(`${fechaLimpia}T${hFin}:00-03:00`);
      const msLimite = msFin + 48 * 60 * 60 * 1000; // +2 días (48 hs)

      if (isNaN(msInicio) || isNaN(msFin)) {
        if (props.eventoEsPasado || props.eventoEstado === 'Finalizado') {
          return { habilitada: false, estado: 'cerrada', hInicio, hFin };
        }
        return { habilitada: false, estado: 'antes', hInicio, hFin };
      }

      if (props.eventoEstado === 'Suspendido') {
        return { habilitada: false, estado: 'cerrada', hInicio, hFin };
      }
      if (ahora < msInicio) {
        return { habilitada: false, estado: 'antes', hInicio, hFin };
      }
      if (ahora > msLimite) {
        return { habilitada: false, estado: 'cerrada', hInicio, hFin };
      }
      return { habilitada: true, estado: 'en_curso', hInicio, hFin, msLimite };
    };

    const imprimirCartelQR = (data) => {
      const ventana = window.open('', '_blank', 'width=700,height=900');
      if (!ventana) {
        return Swal.fire({
          title: 'Ventana bloqueada',
          text: 'Habilitá las ventanas emergentes en tu navegador para imprimir el cartel QR.',
          icon: 'info',
          background: '#09090b',
          color: '#fff',
        });
      }
      const escapar = (str) => String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const tituloSeguro = escapar(data.titulo || props.titulo);
      const dmSeguro = escapar(props.dmNombre || props.dungeon_master_nombre || '');
      const sistemaSeguro = escapar(props.sistema_db_nombre || props.sistema || props.etiqueta || 'Rol');
      const fechaSegura = props.eventoFecha ? escapar(String(props.eventoFecha).split('T')[0]) : '';

      ventana.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>QR Asistencia - ${tituloSeguro}</title>
  <style>
    @page { size: auto; margin: 14mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }
    body { margin: 0; padding: 20px; background: #fff; color: #111827; display: flex; justify-content: center; }
    .card {
      width: 100%; max-width: 520px; border: 3px solid #111827; border-radius: 24px;
      padding: 28px 24px; text-align: center;
    }
    .tag { display: inline-block; font-size: 11px; font-weight: 800; letter-spacing: 0.2em; text-transform: uppercase; color: #047857; border: 1.5px solid #047857; border-radius: 999px; padding: 5px 14px; margin-bottom: 14px; }
    h1 { margin: 0 0 8px; font-size: 26px; font-weight: 900; text-transform: uppercase; line-height: 1.15; }
    .meta { font-size: 13px; color: #374151; font-weight: 700; margin-bottom: 18px; }
    .qr-box { display: inline-block; padding: 14px; border: 2px dashed #111827; border-radius: 18px; background: #fff; margin: 6px 0 18px; }
    .qr-box img { width: 270px; height: 270px; display: block; }
    .instruccion { font-size: 15px; font-weight: 800; color: #111827; margin: 0 0 6px; }
    .sub { font-size: 12px; color: #4b5563; margin: 0; }
    .footer { margin-top: 18px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 11px; font-weight: 700; color: #6b7280; letter-spacing: 0.08em; text-transform: uppercase; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="tag">Rol La Pampa · Asistencia de Mesa</div>
    <h1>${tituloSeguro}</h1>
    <div class="meta">${sistemaSeguro}${dmSeguro ? ` · DM: ${dmSeguro}` : ''}${fechaSegura ? ` · ${fechaSegura}` : ''}</div>
    <div class="qr-box">
      <img src="${data.qr_data_url}" alt="QR Asistencia" />
    </div>
    <p class="instruccion">📱 Escaneá este QR para confirmar tu asistencia</p>
    <p class="sub">Abrilo con la cámara de tu celular (iniciá sesión en rollapampa.org si te lo pide) y quedarás marcado como Presente al instante.</p>
    <div class="footer">Asociación de Rol La Pampa · rollapampa.org</div>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`);
      ventana.document.close();
    };

    const mostrarQRAsistencia = async (e) => {
      if (e) e.stopPropagation();
      try {
        const res = await fetchProtegido(`/api/partidas/${props.id}/qr-asistencia`);
        const data = await res.json();
        if (!res.ok) {
          return Swal.fire({
            title: 'QR no disponible',
            text: data.error || 'No se pudo generar el código QR.',
            icon: 'warning',
            background: '#09090b',
            color: '#fff',
          });
        }
        const result = await Swal.fire({
          title: '📱 QR de Asistencia',
          html: `
            <p class="text-xs text-zinc-300 mb-3">Mostrá o imprimí este código para que tus jugadores escaneen y confirmen su asistencia automáticamente en <b>${props.titulo}</b>.</p>
            <div class="bg-white p-3 rounded-2xl inline-block shadow-xl border-4 border-emerald-500/40">
              <img src="${data.qr_data_url}" alt="QR Asistencia" class="w-56 h-56 mx-auto" />
            </div>
            <p class="text-[11px] text-emerald-400 font-bold mt-3">⏳ Funciona desde el inicio del evento hasta 48 hs después del cierre</p>
          `,
          showDenyButton: true,
          showCancelButton: true,
          confirmButtonText: '🖨️ Imprimir Cartel',
          denyButtonText: '📋 Copiar enlace',
          cancelButtonText: 'Cerrar',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#10b981',
          denyButtonColor: '#6366f1',
          cancelButtonColor: '#27272a',
        });
        if (result.isConfirmed) {
          imprimirCartelQR(data);
        } else if (result.isDenied && navigator.clipboard) {
          await navigator.clipboard.writeText(data.url);
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Enlace de asistencia copiado',
            showConfirmButton: false,
            timer: 2000,
            background: '#09090b',
            color: '#fff',
          });
        }
      } catch (err) {
        if (err !== 'Sesión expirada') console.error(err);
      }
    };

    const cambiarAsistencia = async (e, jugadorId, jugadorNombre, estadoActual) => {
    e.stopPropagation();

    const ventana = obtenerVentanaAsistencia();
    if (!ventana.habilitada) {
      if (ventana.estado === 'antes') {
        Swal.fire({
          title: 'Asistencia No Habilitada',
          html: `<p class="text-xs text-zinc-300">La toma de asistencia se habilita al comenzar el evento (<strong>${ventana.hInicio} hs</strong>) y queda abierta hasta <strong>2 días después</strong> del cierre.</p>`,
          icon: 'info',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#10b981'
        });
        return;
      }
      if (ventana.estado === 'cerrada') {
        Swal.fire({
          title: 'Asistencia Cerrada',
          html: `<p class="text-xs text-zinc-300">Ya venció el plazo de <strong>2 días</strong> tras el cierre del evento. La asistencia de esta mesa quedó cerrada.</p>`,
          icon: 'warning',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#ef4444'
        });
        return;
      }
    }

    const { value: nuevoEstado } = await Swal.fire({
      title: `Asistencia: ${jugadorNombre}`,
      text: 'Registra la presencia del jugador en esta mesa:',
      input: 'radio',
      inputOptions: {
        'presente': '✅ Presente (Asistió a jugar)',
        'ausente': '❌ Ausente sin aviso (-1 Deshonor y falta)',
        'justificado': '⚠️ Ausencia justificada (Avisó con tiempo)',
        'pendiente': '⏳ Sin evaluar / Pendiente'
      },
      inputValue: estadoActual || 'pendiente',
      showCancelButton: true,
      cancelButtonText: 'Cancelar',
      confirmButtonText: 'Guardar',
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#27272a'
    });

    if (nuevoEstado && nuevoEstado !== estadoActual) {
      try {
        const res = await fetchProtegido(`/api/partidas/${props.id}/asistencia`, {
          method: 'PUT',
          body: JSON.stringify({ usuario_id: jugadorId, asistencia: nuevoEstado })
        });
        if (res.ok) {
          Toast.fire({ icon: 'success', title: `Asistencia: ${nuevoEstado}` });
          cargarListaJugadores();
        } else {
          const data = await res.json();
          Swal.fire({ title: 'Aviso', text: data.error || 'Error al guardar.', icon: 'warning', background: '#09090b', color: '#fff' });
        }
      } catch (err) {
        if (err !== 'Sesión expirada') console.error(err);
      }
    }
  };

  const expulsarJugador = async (e, jugadorId, jugadorNombre) => {
    e.stopPropagation();
    const esYo = jugadorId === usuarioIdActual;

    if (esYo) {
      const result = await Swal.fire({
        title: '¿Abandonar la Mesa?',
        text: 'Liberarás tu cupo en esta aventura.',
        icon: 'question',
        showCancelButton: true,
        background: '#09090b', color: '#fff', confirmButtonColor: '#ef4444', cancelButtonColor: '#27272a',
        confirmButtonText: 'Sí, salir', cancelButtonText: 'Cancelar'
      });
      if (!result.isConfirmed) return;

      try {
        const res = await fetchProtegido(`/api/partidas/${props.id}/expulsar/${jugadorId}`, { method: 'DELETE' });
        if (res.ok) {
          Toast.fire({ icon: 'success', title: 'Has abandonado la mesa' });
          cargarListaJugadores();
        } else {
          const data = await res.json();
          Swal.fire({ title: 'Aviso', text: data.error || 'No se pudo salir de la mesa.', icon: 'warning', background: '#09090b', color: '#fff' });
        }
      } catch (err) {
        if (err !== 'Sesión expirada') console.error(err);
      }
      return;
    }

    const result = await Swal.fire({
      title: '¿Expulsar Jugador?',
      html: `
        <p class="text-zinc-300 text-sm mb-4">Estás a punto de quitar a <b class="text-white">${jugadorNombre}</b> de tu mesa. El lugar quedará libre.</p>
        <label class="flex items-center gap-2 justify-center text-xs text-amber-400 font-bold cursor-pointer select-none bg-zinc-950 p-2.5 rounded-xl border border-zinc-800 hover:border-amber-500/40 transition-colors">
          <input type="checkbox" id="check-bloquear-futuras" class="rounded accent-amber-500 w-4 h-4 cursor-pointer" />
          <span>🚫 También restringir de mis futuras mesas</span>
        </label>
      `,
      icon: 'warning',
      showCancelButton: true,
      background: '#09090b', color: '#fff', confirmButtonColor: '#ef4444', cancelButtonColor: '#27272a',
      confirmButtonText: 'Sí, expulsar', cancelButtonText: 'Cancelar',
      preConfirm: () => {
        return {
          bloquear: document.getElementById('check-bloquear-futuras')?.checked || false
        };
      }
    });

    if (result.isConfirmed) {
      try {
        const res = await fetchProtegido(`/api/partidas/${props.id}/expulsar/${jugadorId}`, { method: 'DELETE' });
        if (res.ok) {
          if (result.value?.bloquear) {
            try {
              await fetchProtegido('/api/usuarios/bloqueos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ jugador_id: jugadorId, motivo: `Expulsado de la mesa "${props.titulo || 'Mesa'}"` })
              });
              Toast.fire({ icon: 'success', title: 'Jugador expulsado y restringido de tus mesas' });
            } catch (errBloqueo) {
              Toast.fire({ icon: 'success', title: 'Jugador expulsado' });
            }
          } else {
            Toast.fire({ icon: 'success', title: 'Jugador expulsado' });
          }
          cargarListaJugadores();
        } else {
          const data = await res.json();
          Swal.fire({ title: 'Aviso', text: data.error || 'No se pudo expulsar al jugador.', icon: 'warning', background: '#09090b', color: '#fff' });
        }
      } catch (err) {
        if (err !== 'Sesión expirada') console.error(err);
      }
    }
  };

  const borrarMesa = async (e) => {
    if (e) e.stopPropagation(); 
    const result = await Swal.fire({
      title: '¿Disolver la Mesa?', text: "Se cancelará la aventura y perderás a los aventureros. Es irreversible.", icon: 'warning', showCancelButton: true,
      background: '#09090b', color: '#fff', confirmButtonColor: '#ef4444', cancelButtonColor: '#27272a', confirmButtonText: 'Sí, borrar mesa', cancelButtonText: 'Cancelar'
    });

    if (result.isConfirmed) {
      try {
        const res = await fetchProtegido(`/api/partidas/${props.id}`, { method: 'DELETE' });
        if (res.ok) {
          Swal.fire({ title: 'Mesa Borrada', icon: 'success', background: '#09090b', color: '#fff', confirmButtonColor: '#10b981' });
          setModalAbierto(false); 
        } else {
          Swal.fire({ title: 'Error Mágico', text: 'No se pudo disolver la mesa.', icon: 'error', background: '#09090b', color: '#fff', confirmButtonColor: '#ef4444' });
        }
      } catch (err) { if (err !== 'Sesión expirada') console.error(err); }
    }
  };

  const guardarEdicion = async (e) => {
    e.preventDefault();

    let paqueteFinal;

    if (esJuegoMesa) {
        if (!datosEdicion.sistema.trim()) {
            return Swal.fire({ title: 'Aviso', text: 'Debes indicar el juego de mesa.', icon: 'warning', background: '#09090b', color: '#fff' });
        }
        paqueteFinal = {
            ...datosEdicion,
            sistema_id: null,
            codigo_privado: datosEdicion.es_privada ? datosEdicion.codigo_privado : null
        };
    } else {
        if (!datosEdicion.sistema_id) {
            return Swal.fire({ title: 'Aviso', text: 'Debes seleccionar un sistema', icon: 'warning', background: '#09090b', color: '#fff' });
        }
        if (datosEdicion.sistema_id === 'otro') {
            if (!String(datosEdicion.sistema || '').trim()) {
                return Swal.fire({ title: 'Aviso', text: 'Escribí el nombre del sistema personalizado.', icon: 'warning', background: '#09090b', color: '#fff' });
            }
            paqueteFinal = {
              ...datosEdicion,
              sistema: String(datosEdicion.sistema).trim(),
              sistema_id: null,
              codigo_privado: datosEdicion.es_privada ? datosEdicion.codigo_privado : null
            };
        } else {
            const sistemaObj = sistemas.find(s => s.id.toString() === datosEdicion.sistema_id.toString());
            const nombreSistema = sistemaObj ? sistemaObj.nombre : props.sistema;

            paqueteFinal = {
              ...datosEdicion,
              sistema: nombreSistema,             
              sistema_id: datosEdicion.sistema_id,
              codigo_privado: datosEdicion.es_privada ? datosEdicion.codigo_privado : null
            };
        }
    }

    try {
      const res = await fetchProtegido(`/api/partidas/${props.id}`, {
        method: 'PUT',
        body: JSON.stringify(paqueteFinal)
      });

      if (res.ok) {
        Swal.fire({ title: esJuegoMesa ? '¡Juego Actualizado!' : '¡Aventura Reescríta!', text: 'Los detalles de la mesa han sido actualizados.', icon: 'success', background: '#09090b', color: '#fff', confirmButtonColor: '#f59e0b' });
        setModoEdicion(false); 
      } else {
        const data = await res.json();
        Swal.fire({ title: 'Aviso del Gremio', text: data.error, icon: 'warning', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    }
  };

  const abrirEdicion = (e) => {
    e.stopPropagation();
    setModoEdicion(true);
    setModalAbierto(false); 
  };

  const generarClaveAleatoriaEdicion = () => {
    const caracteres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let clave = '';
    for (let i = 0; i < 6; i++) {
      clave += caracteres.charAt(Math.floor(Math.random() * caracteres.length));
    }
    setDatosEdicion({...datosEdicion, codigo_privado: clave});
  };

  const titulares = listaJugadores.filter(j => j.estado !== 'espera');
  const suplentes = listaJugadores.filter(j => j.estado === 'espera');

  const miRegistro = listaJugadores.find(j => j.id === usuarioIdActual);
  const estoyTitular = miRegistro ? (miRegistro.estado !== 'espera') : anotado;
  const estoyEnEspera = miRegistro ? (miRegistro.estado === 'espera') : enEspera;
  const posicionEspera = estoyEnEspera && suplentes.length > 0 ? (suplentes.findIndex(j => j.id === usuarioIdActual) + 1) : null;

  const totalTitulares = listaJugadores.length > 0 ? titulares.length : jugadoresAnotados;
  const totalSuplentes = listaJugadores.length > 0 ? suplentes.length : suplentesAnotados;

  // Lógica de colores por disponibilidad
  const estaLlena = totalTitulares >= props.cupo;
  const tieneJugadores = totalTitulares > 0 && !estaLlena;
  
  let estiloBordeDisponibilidad = "";
  if (estaLlena) {
    estiloBordeDisponibilidad = "border-red-500/60 hover:border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.15)]"; // Rojo
  } else if (tieneJugadores) {
    estiloBordeDisponibilidad = "border-orange-500/60 hover:border-orange-500 shadow-[0_0_15px_rgba(249,115,22,0.15)]"; // Naranja
  } else {
    estiloBordeDisponibilidad = "border-emerald-500/60 hover:border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.15)]"; // Verde
  }

  return (
    <>
      <div 
        onClick={abrirModalMesa}
        className={`relative p-5 sm:p-8 rounded-[1.5rem] sm:rounded-[2rem] border-2 transition-all duration-500 flex flex-col min-h-[350px] sm:min-h-[450px] h-full cursor-pointer w-full min-w-0 group overflow-hidden bg-zinc-950 shadow-xl hover:shadow-2xl ${
          props.para_infancias
          ? "border-cyan-400 ring-2 ring-cyan-500/50 shadow-[0_0_25px_rgba(6,182,212,0.3)]"
          : soyElMaster 
          ? "border-amber-500/80 shadow-[0_0_20px_rgba(245,158,11,0.25)]" 
          : estiloBordeDisponibilidad
        }`}
      >
        {/* ✨ PORTADA DEL SISTEMA DE FONDO (VISUALMENTE IMPACTANTE) */}
        {portadaSistema && (
          <div className="absolute inset-0 z-0 overflow-hidden rounded-[1.5rem] sm:rounded-[2rem] pointer-events-none">
            <img 
              src={portadaSistema} 
              alt={props.sistema || 'Portada del Sistema'} 
              className="w-full h-full object-cover object-top opacity-55 group-hover:opacity-75 group-hover:scale-105 transition-all duration-700 select-none filter contrast-110 saturate-110"
              loading="lazy"
            />
            {/* Gradiente cinemático: despejado arriba para ver el arte oficial, degradé elegante al centro y oscuro abajo */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-zinc-950/70 to-zinc-950"></div>
          </div>
        )}

        {soyElMaster && <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 blur-[60px] rounded-full pointer-events-none z-0"></div>}

        <div className="flex justify-between items-start mb-6 relative z-10 gap-3">
          <div className="flex-1 min-w-0 space-y-3 pr-2">
            <div className="flex flex-wrap gap-2">
              {/* ✨ ETIQUETA DE MESA PRIVADA (NUEVO) */}
              {Boolean(props.es_privada) && (
                <span className="text-[9px] font-black text-purple-900 bg-purple-400 uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(168,85,247,0.5)] flex items-center gap-1.5 whitespace-nowrap animate-pulse">
                  🔒 Privada
                </span>
              )}

              {/* 🔄 ETIQUETA DE CONTINUACIÓN */}
              {props.continuacion_de_id && (
                <span className="text-[9px] font-black text-blue-900 bg-blue-400 uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(96,165,250,0.5)] flex items-center gap-1.5 whitespace-nowrap">
                  🔄 Continuación
                </span>
              )}

              {(Boolean(props.para_infancias) || props.clasificacion_edad === 'menores') && (
                <span className="text-[9px] font-black text-cyan-950 bg-cyan-400 uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(6,182,212,0.5)] flex items-center gap-1.5 whitespace-nowrap">
                  🧒 Menores &lt;18
                </span>
              )}
              {props.clasificacion_edad === '+18' && (
                <span className="text-[9px] font-black text-purple-950 bg-purple-400 uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(168,85,247,0.5)] flex items-center gap-1.5 whitespace-nowrap">
                  🔞 Solo +18
                </span>
              )}
              {Boolean(props.apta_novatos) && (
                <span className={`text-[9px] font-black ${esJuegoMesa ? 'text-emerald-900 bg-emerald-400' : 'text-emerald-950 bg-emerald-400'} uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(52,211,153,0.5)] flex items-center gap-1.5 whitespace-nowrap`}>
                  🌱 {esJuegoMesa ? 'Enseña a jugar' : 'Novatos'}
                </span>
              )}
              {Boolean(props.usa_aula) && (
                <span className="text-[9px] font-black text-amber-950 bg-amber-500 uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(245,158,11,0.5)] flex items-center gap-1.5 whitespace-nowrap">
                  🚪 Aula Privada
                </span>
              )}
              {props.etiqueta && !esJuegoMesa && (
                <span className={`text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full border flex items-center gap-1.5 truncate max-w-[200px] sm:max-w-none sm:whitespace-nowrap ${tema.color} ${tema.bg} ${tema.border}`}>
                  {tema.icon} {props.etiqueta}
                </span>
              )}
              <span className="text-[9px] font-black text-zinc-300 uppercase tracking-widest bg-zinc-800 px-3 py-1 rounded-full border border-zinc-700 shadow-inner truncate max-w-[200px] sm:max-w-none sm:whitespace-nowrap">
                {esJuegoMesa ? '🃏' : '🎲'} {props.sistema || 'Sistema Desconocido'}
              </span>
              
              {soyElMaster && (
                <span className="text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full border shadow-lg text-amber-500 bg-amber-500/10 border-amber-500/50 whitespace-nowrap">
                  ⭐ Tu Mesa
                </span>
              )}
            </div>

            <h3 className={`text-xl sm:text-2xl font-black text-white italic uppercase tracking-tighter leading-tight line-clamp-2 drop-shadow-[0_2px_10px_rgba(0,0,0,1)] break-words transition-colors ${soyElMaster ? 'group-hover:text-amber-400' : tema.hoverText}`}>
              {props.titulo}
            </h3>
          </div>
          
          <div className="shrink-0 text-right flex flex-col items-end">
            <p className={`text-3xl sm:text-4xl font-mono font-black leading-none drop-shadow-lg ${estaLlena ? 'text-red-500' : tieneJugadores ? 'text-orange-500' : 'text-emerald-500'}`}>
              {totalTitulares}
            </p>
            <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest mt-1 border-t border-zinc-800 pt-1 w-full text-center whitespace-nowrap">
              de {props.cupo}
            </p>
            {totalSuplentes > 0 && (
              <span className="text-[9px] font-black text-amber-400 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded mt-1 whitespace-nowrap">
                +{totalSuplentes} en espera
              </span>
            )}
          </div>
        </div>

        <p className="text-zinc-200 text-xs sm:text-sm leading-relaxed mb-4 sm:mb-6 border-l-2 border-amber-500/60 pl-3 sm:pl-4 py-2 italic line-clamp-3 sm:line-clamp-4 flex-grow relative z-10 break-words whitespace-normal bg-black/45 backdrop-blur-sm rounded-r-xl pr-3 shadow-md">
          "{props.description || props.descripcion}"
        </p>

        <div 
          className="mb-4 sm:mb-6 bg-zinc-950/80 p-2.5 sm:p-3 rounded-2xl border border-zinc-800/80 flex justify-between items-center transition-all group-hover:bg-zinc-950 relative z-10 gap-2 cursor-pointer hover:border-emerald-500/50"
          onClick={(e) => {
            e.stopPropagation();
            if (props.setVista && props.dungeon_master_id) {
              props.setVista(`perfil:${props.dungeon_master_id}`);
            }
          }}
          title="Ver Perfil"
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <div className="shrink-0 w-8 h-8 sm:w-10 sm:h-10 bg-zinc-900 border border-zinc-700 rounded-full flex items-center justify-center text-sm shadow-inner relative">
              {esJuegoMesa ? '👑' : '🛡️'}
              <div className="absolute -bottom-2 -right-2 bg-gradient-to-br from-amber-400 to-amber-600 text-black text-[9px] font-black px-1.5 py-0.5 rounded-full border border-zinc-900 shadow-md">
                Lv{obtenerRangoDM(props.dm_honor || 0).nivel}
              </div>
            </div>
            <div className="min-w-0 flex-1 pr-1 sm:pr-2">
              <p className="text-[8px] sm:text-[9px] font-black text-zinc-500 uppercase tracking-[0.2em] truncate">{esJuegoMesa ? 'Organizador' : 'Director de Juego'}</p>
              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0">
                {(() => {
                  const valorBadge = esJuegoMesa ? props.dm_reputacion_neta : props.dm_honor_votos;
                  return (
                    <p className="text-xs sm:text-sm text-zinc-200 font-bold group-hover:text-emerald-400 transition-colors flex items-center gap-1 min-w-0 max-w-full">
                      <NombreConMarco nombre={props.dmNombre || props.dungeon_master_nombre || 'Desconocido'} esBeta={Boolean(props.dm_es_beta_tester)} tamano="xs" mostrarInsignia={false} />
                      {valorBadge !== undefined && valorBadge !== 0 && (
                        <span
                          title={esJuegoMesa ? 'Reputación como jugador' : 'Honor DM'}
                          className={`shrink-0 ml-1 px-1.5 py-0.5 rounded-md text-[8px] border ${
                            valorBadge > 0
                              ? (esJuegoMesa ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' : 'bg-amber-500/20 text-amber-400 border-amber-500/50')
                              : 'bg-red-500/20 text-red-400 border-red-500/50'
                          }`}
                        >
                          {valorBadge > 0 ? '+' : ''}{valorBadge}{!esJuegoMesa ? ' 🔥' : ''}
                        </span>
                      )}
                    </p>
                  );
                })()}
                {!esJuegoMesa && props.dm_honor !== undefined && (
                  <span title={`Honor: ${props.dm_honor}`} className={`flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest ${obtenerRangoDM(props.dm_honor).colorClase}`}>
                    {obtenerRangoDM(props.dm_honor).icono} {obtenerRangoDM(props.dm_honor).nombre}
                  </span>
                )}
              </div>
            </div>
          </div>
          
          {(soyElMaster || soyAdmin) && !props.eventoEsPasado && (
            <div className="flex gap-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
              <button 
                onClick={abrirEdicion}
                className={`w-8 h-8 bg-zinc-800 ${tema.color} hover:text-black rounded-xl flex items-center justify-center transition-colors border border-transparent ${tema.hoverBorder} hover:bg-zinc-300 shadow-lg`}
                title="Editar Mesa"
              >
                ✏️
              </button>
              <button 
                onClick={borrarMesa}
                className="w-8 h-8 bg-zinc-800 hover:bg-red-500 text-zinc-400 hover:text-white rounded-xl flex items-center justify-center transition-colors border border-transparent hover:border-red-500/50 shadow-lg"
                title="Borrar Mesa"
              >
                🗑️
              </button>
            </div>
          )}
        </div>

        <div className="flex gap-2 sm:gap-3 mt-auto relative z-10">
          {!soyElMaster && !props.eventoEsPasado && (
            <button 
              onClick={alternarInscripcion}
              disabled={cargandoJugadores || (props.inscripcionesCerradas && !estoyTitular && !estoyEnEspera)}
              className={`flex-1 min-w-0 py-3 sm:py-4 rounded-xl sm:rounded-2xl font-black text-[9px] sm:text-[10px] uppercase tracking-[0.2em] transition-all shadow-xl truncate px-2 ${
                estoyTitular
                ? 'bg-red-500/10 text-red-500 border border-red-500/40 hover:bg-red-600 hover:text-white'
                : estoyEnEspera
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 hover:bg-amber-600 hover:text-white'
                : props.inscripcionesCerradas
                  ? 'bg-zinc-950 text-zinc-600 border border-zinc-800 cursor-not-allowed'
                  : estaLlena
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/40 hover:bg-amber-500 hover:text-black active:scale-95'
                    : 'bg-emerald-600 text-white border border-emerald-50 hover:bg-emerald-500 shadow-emerald-900/40 active:scale-95'
              }`}
            >
              {estoyTitular 
                ? 'Abandonar' 
                : estoyEnEspera 
                ? `⏳ Suplente #${posicionEspera || 1} (Salir)` 
                : props.inscripcionesCerradas 
                ? 'Cerrado' 
                : estaLlena 
                ? (props.es_privada ? '🔒 Ser Suplente' : '⏳ Ser Suplente') 
                : (props.es_privada ? '🔒 Alistarse' : 'Alistarse')}
            </button>
          )}
          <div className={`px-4 sm:px-6 shrink-0 flex items-center justify-center bg-zinc-950 text-zinc-500 rounded-xl sm:rounded-2xl border transition-all ${soyElMaster || props.eventoEsPasado ? 'w-full py-3 sm:py-4 text-[10px] sm:text-xs tracking-widest hover:text-white hover:bg-zinc-800 uppercase font-black border-zinc-800 cursor-pointer' : 'border-zinc-800/80 group-hover:border-zinc-700 group-hover:text-zinc-300'}`}>
            {soyElMaster || props.eventoEsPasado ? '👁️ Ver Pergamino' : '👁️'}
          </div>
        </div>
      </div>

      {mostrarEvaluar && (
        <EvaluarMesaModal partida={props} cerrar={() => setMostrarEvaluar(false)} usuarioActualId={usuarioIdActual} />
      )}

      {modoEdicion && typeof document !== 'undefined' && createPortal(
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setModoEdicion(false);
          }}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6 bg-black/95 backdrop-blur-md animate-in fade-in zoom-in-95 duration-200 overflow-y-auto"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className={`bg-zinc-900 border ${CONFIG_TEMAS[datosEdicion.etiqueta]?.border || 'border-amber-500/30'} w-full max-w-2xl my-auto max-h-[90vh] overflow-y-auto rounded-[2.5rem] p-6 sm:p-8 md:p-10 relative shadow-[0_0_80px_rgba(0,0,0,0.5)] modal-scroll focus:outline-none`}
            tabIndex={-1}
          >
            <button onClick={() => setModoEdicion(false)} className="absolute top-6 right-6 w-10 h-10 bg-zinc-950 flex items-center justify-center rounded-full text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors border border-zinc-800">✕</button>
            <h3 className="text-3xl font-black text-white uppercase tracking-tighter mb-8 flex items-center gap-3 italic">
              <span className={`${CONFIG_TEMAS[datosEdicion.etiqueta]?.color || 'text-amber-500'} drop-shadow-md`}>{esJuegoMesa ? '📐' : '📜'}</span> {esJuegoMesa ? 'Modificar Partida' : 'Reescribir Aventura'}
            </h3>
            
            <form onSubmit={guardarEdicion} className="flex flex-col gap-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Título de la Gesta</label>
                <input type="text" value={datosEdicion.titulo} onChange={e => setDatosEdicion({...datosEdicion, titulo: e.target.value})} required className={`w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:${tema.border} outline-none transition-all font-bold shadow-inner`} />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center ml-1">
                  <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">{esJuegoMesa ? 'Notas del Organizador' : 'Sinopsis'}</label>
                  <span className="text-[9px] text-zinc-500 font-medium italic">↕ Puedes agrandar o achicar el campo desde la esquina</span>
                </div>
                <textarea 
                  value={datosEdicion.descripcion} 
                  onChange={e => setDatosEdicion({...datosEdicion, descripcion: e.target.value})} 
                  required 
                  rows="5" 
                  className={`w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:${tema.border} outline-none transition-all resize-y min-h-[140px] max-h-[600px] italic font-medium shadow-inner leading-relaxed`} 
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {!esJuegoMesa && (
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Género</label>
                    <select value={datosEdicion.etiqueta} onChange={e => setDatosEdicion({...datosEdicion, etiqueta: e.target.value})} className={`bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white outline-none font-bold appearance-none cursor-pointer ${CONFIG_TEMAS[datosEdicion.etiqueta]?.color || ''}`}>
                      {Object.keys(CONFIG_TEMAS).filter(op => op !== 'Juegos de Mesa').map(opcion => (
                         <option key={opcion} value={opcion}>{CONFIG_TEMAS[opcion].icon} {opcion}</option>
                      ))}
                    </select>
                  </div>
                )}
                
                <div onClick={() => setDatosEdicion({...datosEdicion, apta_novatos: !datosEdicion.apta_novatos})} className={`cursor-pointer p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-4 select-none ${esJuegoMesa ? 'md:col-span-2 mt-0' : 'mt-6'} ${datosEdicion.apta_novatos ? 'bg-emerald-500/10 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.15)]' : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'}`}>
                  <div>
                    <h4 className={`font-black uppercase tracking-widest text-[11px] ${datosEdicion.apta_novatos ? 'text-emerald-400' : 'text-zinc-500'}`}>🌱 {esJuegoMesa ? 'Enseño a Jugar' : 'Apta Novatos'}</h4>
                  </div>
                  <div className={`w-6 h-6 rounded-md flex items-center justify-center border-2 transition-colors ${datosEdicion.apta_novatos ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-zinc-700'}`}>
                    {datosEdicion.apta_novatos && <span className="font-black text-sm">✓</span>}
                  </div>
                </div>
                
                {/* ✨ CLASIFICACIÓN EDAD EN EDICIÓN */}
                <div className="space-y-2 mt-4">
                  <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest">Clasificación por Edad</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setDatosEdicion({...datosEdicion, clasificacion_edad: 'todas', para_infancias: false})}
                      className={`p-2 rounded-xl border text-[10px] font-black uppercase transition-all ${
                        datosEdicion.clasificacion_edad === 'todas'
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      🟢 ATP
                    </button>
                    <button
                      type="button"
                      onClick={() => setDatosEdicion({...datosEdicion, clasificacion_edad: '+18', para_infancias: false})}
                      className={`p-2 rounded-xl border text-[10px] font-black uppercase transition-all ${
                        datosEdicion.clasificacion_edad === '+18'
                          ? 'bg-purple-500/20 border-purple-500 text-purple-400'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      🔞 +18
                    </button>
                    <button
                      type="button"
                      onClick={() => setDatosEdicion({...datosEdicion, clasificacion_edad: 'menores', para_infancias: true})}
                      className={`p-2 rounded-xl border text-[10px] font-black uppercase transition-all ${
                        datosEdicion.clasificacion_edad === 'menores'
                          ? 'bg-cyan-500/20 border-cyan-500 text-cyan-400'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      🧒 &lt;18
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Requisitos Específicos</label>
                <input type="text" value={datosEdicion.requisitos} onChange={e => setDatosEdicion({...datosEdicion, requisitos: e.target.value})} className={`w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:${tema.border} outline-none font-medium shadow-inner`} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {esJuegoMesa ? (
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Juego a jugar</label>
                    <input 
                      type="text" 
                      value={datosEdicion.sistema} 
                      onChange={e => setDatosEdicion({...datosEdicion, sistema: e.target.value})} 
                      required 
                      className={`bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:${tema.border} outline-none font-bold`} 
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between ml-1">
                      <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Sistema</label>
                      {soyAdmin && (
                        <div className="flex gap-2">
                          <button type="button" onClick={agregarSistema} className="text-[10px] bg-amber-500/20 text-amber-500 px-2 py-0.5 rounded hover:bg-amber-500/40">➕ Nuevo</button>
                          {datosEdicion.sistema_id && <button type="button" onClick={editarSistema} className="text-[10px] bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded hover:bg-zinc-700">✏️ Editar</button>}
                          {datosEdicion.sistema_id && <button type="button" onClick={eliminarSistema} className="text-[10px] bg-red-500/20 text-red-500 px-2 py-0.5 rounded hover:bg-red-500/40">🗑️ Borrar</button>}
                        </div>
                      )}
                    </div>
                    <select 
                      value={datosEdicion.sistema_id} 
                      onChange={e => setDatosEdicion({...datosEdicion, sistema_id: e.target.value})}
                      required
                      className={`bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:${tema.border} outline-none font-bold cursor-pointer`}
                    >
                      <option value="">Seleccionar...</option>
                      {sistemas.map(s => (
                        <option key={s.id} value={s.id} className="bg-zinc-900">{s.nombre}</option>
                      ))}
                      <option value="otro" className="bg-zinc-900">✨ Otro (especificar...)</option>
                    </select>
                    {datosEdicion.sistema_id === 'otro' && (
                      <input
                        type="text"
                        placeholder="Nombre del sistema de rol..."
                        value={datosEdicion.sistema || ''}
                        onChange={e => setDatosEdicion({ ...datosEdicion, sistema: e.target.value })}
                        required
                        maxLength={80}
                        className={`bg-zinc-950 border border-amber-500/40 rounded-2xl py-3 px-4 text-white focus:${tema.border} outline-none font-bold`}
                      />
                    )}
                  </div>
                )}
                
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Cupo Máx.</label>
                  <input type="number" value={datosEdicion.cupo} onChange={e => setDatosEdicion({...datosEdicion, cupo: e.target.value})} min="1" max={esJuegoMesa ? "20" : "10"} required className={`bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:${tema.border} outline-none font-black text-center`} />
                </div>
                
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1">Turno</label>
                  <select value={datosEdicion.turno} onChange={e => setDatosEdicion({...datosEdicion, turno: e.target.value})} className={`bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:${tema.border} outline-none font-bold cursor-pointer`}>
                    <option value="Mañana" className="bg-zinc-900">Mañana</option>
                    <option value="Tarde" className="bg-zinc-900">Tarde</option>
                    <option value="Noche" className="bg-zinc-900">Noche</option>
                    <option value="Madrugada" className="bg-zinc-900">Madrugada</option>
                  </select>
                </div>
              </div>

              {/* ✨ NUEVO: CONFIGURACIÓN DE MESA PRIVADA EN EDICIÓN ✨ */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-zinc-800/50">
                <div 
                  onClick={() => setDatosEdicion({...datosEdicion, es_privada: !datosEdicion.es_privada})}
                  className={`cursor-pointer p-4 rounded-2xl border-2 transition-all flex items-center justify-between select-none h-[60px] ${
                    datosEdicion.es_privada 
                    ? 'bg-purple-500/10 border-purple-500/50 shadow-[0_0_20px_rgba(168,85,247,0.15)]' 
                    : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`text-xl ${datosEdicion.es_privada ? 'opacity-100' : 'opacity-30'}`}>🔒</span>
                    <div>
                      <h4 className={`font-black uppercase tracking-widest text-[11px] ${datosEdicion.es_privada ? 'text-purple-400' : 'text-zinc-500'}`}>Mesa Privada</h4>
                    </div>
                  </div>
                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border-2 transition-colors ${datosEdicion.es_privada ? 'bg-purple-500 border-purple-500 text-black' : 'border-zinc-700'}`}>
                    {datosEdicion.es_privada && <span className="font-black text-xs">✓</span>}
                  </div>
                </div>

                {datosEdicion.es_privada && (
                  <div className="flex gap-2 animate-in fade-in zoom-in duration-300">
                    <input 
                      type="text" 
                      placeholder="Contraseña Secreta" 
                      value={datosEdicion.codigo_privado} 
                      onChange={e => setDatosEdicion({...datosEdicion, codigo_privado: e.target.value})} 
                      className="w-full bg-purple-500/5 border border-purple-500/30 rounded-2xl py-4 px-6 text-white focus:border-purple-500 outline-none font-bold placeholder:text-purple-900/50 shadow-inner h-[60px]"
                    />
                    <button 
                      type="button" 
                      onClick={generarClaveAleatoriaEdicion}
                      className="w-[60px] h-[60px] shrink-0 bg-purple-500/10 border border-purple-500/50 text-purple-400 rounded-2xl flex items-center justify-center hover:bg-purple-500 hover:text-white transition-all shadow-[0_0_15px_rgba(168,85,247,0.2)]"
                      title="Generar Clave Mágica"
                    >
                      ✨
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2 mt-4">
                <label className={`text-[10px] font-black uppercase tracking-[0.2em] ml-1 flex items-center gap-2 ${CONFIG_TEMAS[datosEdicion.etiqueta]?.color || 'text-amber-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${CONFIG_TEMAS[datosEdicion.etiqueta]?.bg || 'bg-amber-500'}`}></span> 
                  Petición Logística
                </label>
                <input 
                  type="text" 
                  value={datosEdicion.materiales_pedidos} 
                  onChange={e => setDatosEdicion({...datosEdicion, materiales_pedidos: e.target.value})} 
                  placeholder={esJuegoMesa ? "Dados extra, tableros, fichas..." : "Manuales, mapas, dados extras..."}
                  className={`w-full bg-zinc-950 border ${CONFIG_TEMAS[datosEdicion.etiqueta]?.border || 'border-amber-500/30'} rounded-2xl py-4 px-5 text-white outline-none italic text-sm shadow-inner`}
                />
              </div>

              <button type="submit" className={`group relative overflow-hidden font-black py-5 rounded-2xl shadow-xl transition-all active:scale-95 text-xs uppercase tracking-[0.2em] mt-4 border ${CONFIG_TEMAS[datosEdicion.etiqueta]?.border || 'border-amber-400'} ${CONFIG_TEMAS[datosEdicion.etiqueta]?.bg || 'bg-amber-500'} ${CONFIG_TEMAS[datosEdicion.etiqueta]?.color || 'text-amber-500'}`}>
                <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                <span className="relative z-10">{esJuegoMesa ? '💾 Confirmar Cambios' : '💾 Consagrar Cambios'}</span>
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {modalAbierto && typeof document !== 'undefined' && createPortal(
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) cerrarModalMesa();
          }}
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/95 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-zinc-900 border border-zinc-800 w-full max-w-3xl my-auto max-h-[90vh] overflow-y-auto rounded-[2rem] sm:rounded-[2.5rem] p-4 sm:p-8 md:p-12 relative shadow-[0_0_100px_rgba(0,0,0,0.8)] modal-scroll focus:outline-none"
            tabIndex={-1}
          >
            {/* ✨ Portada del Sistema en la cabecera del Modal */}
            {portadaSistema && (
              <div className="absolute top-0 left-0 right-0 h-64 overflow-hidden pointer-events-none opacity-35 rounded-t-[2rem] sm:rounded-t-[2.5rem]">
                <img src={portadaSistema} alt="" className="w-full h-full object-cover object-top filter contrast-110" />
                <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-zinc-900/80 to-zinc-900"></div>
              </div>
            )}
            <div className="flex justify-end gap-2 md:gap-3 mb-6 md:mb-0 md:absolute md:top-6 md:right-6 z-20 w-full md:w-auto">
              {(soyElMaster || soyAdmin) && !props.eventoEsPasado && (
                <>
                  <button 
                    onClick={abrirEdicion}
                    className={`bg-zinc-900 text-zinc-400 hover:${tema.color} border border-zinc-800 ${tema.hoverBorder} font-black uppercase tracking-widest text-[9px] px-4 py-2 rounded-xl transition-colors shadow-lg`}
                  >
                    ✏️ Editar
                  </button>
                  <button 
                    onClick={borrarMesa}
                    className="bg-zinc-900 text-zinc-400 hover:text-red-500 border border-zinc-800 hover:border-red-500/50 font-black uppercase tracking-widest text-[9px] px-4 py-2 rounded-xl transition-colors shadow-lg"
                  >
                    🗑️ Borrar
                  </button>
                </>
              )}
              <button 
                onClick={cerrarModalMesa}
                className="w-10 h-10 flex items-center justify-center text-zinc-500 hover:text-white bg-zinc-950 border border-zinc-800 rounded-xl transition-colors hover:bg-zinc-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="relative z-10">
              <div className="flex flex-wrap gap-2 mb-6">
                {/* ✨ ETIQUETA DE MESA PRIVADA EN EL MODAL (NUEVO) */}
                {Boolean(props.es_privada) && (
                  <span className="text-[10px] font-black text-purple-950 uppercase tracking-widest bg-purple-400 px-3 py-1.5 rounded-full shadow-[0_0_15px_rgba(168,85,247,0.4)] flex items-center gap-1.5 animate-pulse">
                    🔒 Mesa Privada
                  </span>
                )}
                
                {/* 🔄 ETIQUETA DE CONTINUACIÓN EN EL MODAL */}
                {props.continuacion_de_id && (
                  <span className="text-[10px] font-black text-blue-950 uppercase tracking-widest bg-blue-400 px-3 py-1.5 rounded-full shadow-[0_0_15px_rgba(96,165,250,0.4)] flex items-center gap-1.5">
                    🔄 Continuación
                  </span>
                )}

                {(Boolean(props.para_infancias) || props.clasificacion_edad === 'menores') && (
                <span className="text-[9px] font-black text-cyan-950 bg-cyan-400 uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(6,182,212,0.5)] flex items-center gap-1.5 whitespace-nowrap">
                  🧒 Menores &lt;18
                </span>
              )}
              {props.clasificacion_edad === '+18' && (
                <span className="text-[9px] font-black text-purple-950 bg-purple-400 uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_0_12px_rgba(168,85,247,0.5)] flex items-center gap-1.5 whitespace-nowrap">
                  🔞 Solo +18
                </span>
              )}
              {Boolean(props.apta_novatos) && (
                  <span className="text-[10px] font-black text-emerald-950 uppercase tracking-widest bg-emerald-400 px-3 py-1.5 rounded-full shadow-[0_0_15px_rgba(52,211,153,0.4)] flex items-center gap-1.5">
                    🌱 {esJuegoMesa ? 'Enseña a jugar' : 'Apta Novatos'}
                  </span>
                )}
                {Boolean(props.usa_aula) && (
                  <span className="text-[10px] font-black text-amber-950 uppercase tracking-widest bg-amber-500 px-3 py-1.5 rounded-full shadow-[0_0_15px_rgba(245,158,11,0.4)] flex items-center gap-1.5">
                    🚪 Aula Privada (Molino)
                  </span>
                )}
                {props.etiqueta && !esJuegoMesa && (
                  <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full border flex items-center gap-1.5 ${tema.color} ${tema.bg} ${tema.border}`}>
                    {tema.icon} {props.etiqueta}
                  </span>
                )}
                <span className="text-[10px] font-black text-zinc-300 uppercase tracking-widest bg-zinc-800 px-3 py-1.5 rounded-full border border-zinc-700">
                  {esJuegoMesa ? '🃏' : '🎲'} {props.sistema || 'Sistema Desconocido'}
                </span>
                {soyElMaster && (
                  <span className="text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full border text-amber-500 bg-amber-500/10 border-amber-500/50 shadow-[0_0_10px_rgba(255,255,255,0.1)]">
                    ✨ Tu Mesa
                  </span>
                )}
              </div>
              
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white mb-8 uppercase italic tracking-tighter leading-none border-b border-zinc-800 pb-8 break-words">
                {props.titulo}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
                <div className="bg-zinc-950/50 p-6 rounded-[2rem] border border-zinc-800/80 shadow-inner flex items-center gap-4 min-w-0">
                  <div className="shrink-0 w-14 h-14 bg-zinc-900 border border-zinc-700 rounded-full flex items-center justify-center text-2xl relative">
                    {esJuegoMesa ? '👑' : '🛡️'}
                    <div className="absolute -bottom-2 -right-2 bg-gradient-to-br from-amber-400 to-amber-600 text-black text-[11px] font-black px-2 py-0.5 rounded-full border-2 border-zinc-900 shadow-md">
                      Lv{obtenerRangoDM(props.dm_honor || 0).nivel}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] mb-1 truncate">{esJuegoMesa ? 'Organizador' : 'Director de Juego'}</p>
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <div className="relative group/dm inline-block">
                          <p 
                            className="text-lg sm:text-xl text-zinc-200 font-black truncate flex items-center gap-2 cursor-pointer hover:text-emerald-400 transition-colors max-w-full" 
                            title={soyAdmin && props.dm_nombre_completo ? `Nombre real: ${props.dm_nombre_completo}` : undefined}
                            onClick={() => { if (props.eventoEsPasado && (anotado || soyElMaster)) { setMostrarEvaluar(true); } else if (props.setVista) { props.setVista(`perfil:${props.dungeon_master_id}`, { partidaId: props.id }); setModalAbierto(false); } }}
                          >
                            <NombreConMarco nombre={props.dmNombre || props.dungeon_master_nombre} esBeta={Boolean(props.dm_es_beta_tester)} tamano="sm" /> {(() => {
                              const valorBadge = esJuegoMesa ? props.dm_reputacion_neta : props.dm_honor_votos;
                              return valorBadge !== undefined && valorBadge !== 0 && (
                                <span
                                  title={esJuegoMesa ? 'Reputación como jugador' : 'Honor DM'}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] border ${
                                    valorBadge > 0
                                      ? (esJuegoMesa ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' : 'bg-amber-500/20 text-amber-400 border-amber-500/50')
                                      : 'bg-red-500/20 text-red-400 border-red-500/50'
                                  }`}
                                >
                                  {valorBadge > 0 ? '+' : ''}{valorBadge}{!esJuegoMesa ? ' 🔥' : ''}
                                </span>
                              );
                            })()}
                          </p>
                          {soyAdmin && props.dm_nombre_completo && (
                            <div className="absolute bottom-full left-0 mb-2 hidden group-hover/dm:flex flex-col items-center z-50 pointer-events-none drop-shadow-2xl">
                              <div className="bg-zinc-950 border border-purple-500/50 text-white text-xs py-2 px-3.5 rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.9)] whitespace-nowrap flex items-center gap-2">
                                <span className="text-zinc-400 font-normal">Nombre real:</span>
                                <span className="text-purple-400 font-black tracking-wide">{props.dm_nombre_completo}</span>
                              </div>
                              <div className="w-2.5 h-2.5 bg-zinc-950 border-r border-b border-purple-500/50 rotate-45 -mt-1.5"></div>
                            </div>
                          )}
                        </div>
                        {!esJuegoMesa && props.dm_honor !== undefined && (
                          <span className={`flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-md bg-black/30 border border-zinc-800 shadow-inner ${obtenerRangoDM(props.dm_honor).colorClase}`}>
                            {obtenerRangoDM(props.dm_honor).icono} Rango {obtenerRangoDM(props.dm_honor).nombre} ({props.dm_honor})
                          </span>
                        )}
                    </div>
                  </div>
                </div>
                
                <div className="bg-zinc-950/50 p-6 rounded-[2rem] border border-zinc-800/80 shadow-inner flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] mb-1">Disponibilidad</p>
                    <p className={`text-xl font-black ${estaLlena ? 'text-red-500' : 'text-emerald-500'}`}>
                      {totalTitulares} de {props.cupo} Titulares
                    </p>
                    {totalSuplentes > 0 && (
                      <p className="text-xs text-amber-400 font-bold mt-1">
                        ⏳ {totalSuplentes} suplente(s) en lista de espera
                      </p>
                    )}
                  </div>
                  <div className={`text-4xl font-mono font-black opacity-20 ${estaLlena ? 'text-red-500' : 'text-emerald-500'}`}>
                     {estaLlena ? 'FULL' : 'OPEN'}
                  </div>
                </div>
              </div>

              <div className="mb-10">
                <h4 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em] mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span> Compañía Aventurera ({titulares.length}/{props.cupo})
                </h4>
                <div className="bg-black/40 rounded-[2rem] p-6 md:p-8 border border-zinc-800/50 shadow-inner">
                  {/* Banner de Estado de la Ventana de Asistencia */}
                  {(() => {
                    const v = obtenerVentanaAsistencia();
                    // Antes del evento: permitir al DM/Admin ver e imprimir el QR con anticipación
                    if (v.estado === 'antes' && (soyElMaster || soyAdmin)) {
                      return (
                        <div className="text-[10px] font-bold text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 px-3 py-2 rounded-xl mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span>🖨️</span>
                            <span>Podés imprimir el cartel QR de tu mesa con anticipación (se activa a las {v.hInicio} hs).</span>
                          </div>
                          <button
                            type="button"
                            onClick={mostrarQRAsistencia}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase tracking-wider text-[10px] shadow-md transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                          >
                            📱 QR / Imprimir
                          </button>
                        </div>
                      );
                    }
                    // Durante el evento y hasta 2 días después del cierre se muestra el aviso + botón QR Asistencia
                    if (v.habilitada && (soyElMaster || soyAdmin)) {
                      return (
                        <div className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 rounded-xl mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span>⚡</span>
                            <span>Asistencia abierta (tenés hasta 2 días tras el cierre del evento para completarla).</span>
                          </div>
                          <button
                            type="button"
                            onClick={mostrarQRAsistencia}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-wider text-[10px] shadow-md transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                          >
                            📱 QR / Imprimir
                          </button>
                        </div>
                      );
                    }
                    if (v.estado === 'cerrada' && (soyElMaster || soyAdmin)) {
                      return (
                        <div className="text-[10px] font-bold text-zinc-500 bg-zinc-950 border border-zinc-800 px-3 py-1.5 rounded-xl mb-4 flex items-center gap-1.5">
                          <span>🔒</span>
                          <span>El plazo de 2 días para tomar asistencia finalizó y quedó cerrado.</span>
                        </div>
                      );
                    }
                    // Antes del evento: no mostrar banner
                    return null;
                  })()}

                  {cargandoJugadores ? (
                    <div className="flex items-center gap-3">
                      <div className="w-4 h-4 border-2 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
                      <p className="text-emerald-500 text-xs font-black uppercase tracking-widest animate-pulse">Consultando Registros...</p>
                    </div>
                  ) : titulares.length > 0 ? (
                    <div className="flex flex-wrap gap-3">
                      {titulares.map((jugador, idx) => {
                        let estilosRol = 'bg-blue-500/10 text-blue-400 border-blue-500/30'; 
                        let iconoRol = '👤';

                        if (jugador.rol === 'superadmin') {
                          estilosRol = 'bg-purple-600/20 text-purple-300 border-purple-500/50 shadow-[0_0_15px_rgba(168,85,247,0.25)]';
                          iconoRol = '⚡';
                        } else if (jugador.rol === 'admin') {
                          estilosRol = 'bg-amber-500/10 text-amber-500 border-amber-500/40 shadow-[0_0_15px_rgba(251,191,36,0.15)]'; 
                          iconoRol = '👑';
                        } else if (jugador.rol === 'dm') {
                          estilosRol = 'bg-purple-500/10 text-purple-400 border-purple-500/40'; 
                          iconoRol = '🛡️';
                        }

                        const esPendiente = jugador.estado === 'pendiente';
                        if (esPendiente) {
                          estilosRol = 'bg-blue-500/10 text-blue-400 border-blue-500/40 opacity-75 border-dashed';
                        }

                        const nombreRealJugador = jugador.nombre_completo && jugador.nombre_completo.trim() !== '' 
                          ? jugador.nombre_completo 
                          : jugador.nombre;

                        return (
                          <div key={idx} className="relative flex items-center gap-1 group/player">
                            <span 
                              onClick={() => {
                                if (jugador.es_invitado_qr) return;
                                if (props.eventoEsPasado && (anotado || soyElMaster)) {
                                  setMostrarEvaluar(true);
                                } else if (props.setVista && jugador.id) {
                                  props.setVista(`perfil:${jugador.id}`, { partidaId: props.id });
                                  setModalAbierto(false);
                                }
                              }}
                              className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border flex items-center gap-2 ${jugador.es_invitado_qr ? 'cursor-default' : 'cursor-pointer hover:scale-105'} transition-transform ${estilosRol}`}
                              title={jugador.es_invitado_qr ? "Invitado presencial por QR (aún sin cuenta registrada)" : esPendiente ? "Aventurero pendiente de confirmar su lugar" : (soyElMaster || soyAdmin ? `Nombre real: ${nombreRealJugador}` : "Ver Perfil")}
                            >
                              <span className="text-base">{jugador.es_invitado_qr ? '🎟️' : iconoRol}</span> 
                              <NombreConMarco nombre={jugador.nombre} esBeta={Boolean(jugador.es_beta_tester)} tamano="xs" />
                              {jugador.es_invitado_qr && (
                                <span className="text-[8px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.5 rounded ml-1">
                                  Invitado QR
                                </span>
                              )}
                              {Boolean(jugador.es_visitante) && (
                                <span
                                  className="text-[8px] bg-amber-500/15 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded ml-1"
                                  title={`Visitante desde ${jugador.club_nombre || 'otra sede'}`}
                                >
                                  🧳 Visitante
                                </span>
                              )}
                              {esPendiente && <span className="text-[8px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded ml-1 animate-pulse">(Pendiente)</span>} 
                              {jugador.reputacion_neta !== undefined && jugador.reputacion_neta !== 0 && !esPendiente && (<span className={`ml-1 px-1.5 py-0.5 rounded-md text-[8px] border ${jugador.reputacion_neta > 0 ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' : 'bg-red-500/20 text-red-400 border-red-500/50'}`}>{jugador.reputacion_neta > 0 ? '+' : ''}{jugador.reputacion_neta}</span>)}
                            </span>

                            {/* ✨ TOOLTIP POPUP FLOTANTE CON NOMBRE Y APELLIDO REAL */}
                            {(soyElMaster || soyAdmin) && (
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/player:flex flex-col items-center z-50 pointer-events-none drop-shadow-2xl">
                                <div className="bg-zinc-950 border border-emerald-500/50 text-white text-xs py-2 px-3.5 rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.9)] whitespace-nowrap flex items-center gap-2">
                                  <span className="text-zinc-400 font-normal">Nombre real:</span>
                                  <span className="text-emerald-400 font-black tracking-wide">{nombreRealJugador}</span>
                                </div>
                                <div className="w-2.5 h-2.5 bg-zinc-950 border-r border-b border-emerald-500/50 rotate-45 -mt-1.5"></div>
                              </div>
                            )}
                            
                            {(() => {
                              const v = obtenerVentanaAsistencia();
                              const esCerrada = !v.habilitada && v.estado === 'cerrada';
                              const esAntes = !v.habilitada && v.estado === 'antes';

                              // Antes del evento: NO se muestra ningún botón ni check de asistencia
                              if (esAntes) {
                                return null;
                              }

                              // Invitado QR ya viene marcado como presente (sin botones de expulsar/editar asistencia manual)
                              if (jugador.es_invitado_qr) {
                                return (
                                  <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                                    ✅ Presente
                                  </span>
                                );
                              }

                              // Después del evento (cerrada): no se puede modificar la asistencia, solo badges estáticos de lectura
                              if (esCerrada) {
                                if (jugador.asistencia === 'presente') {
                                  return (
                                    <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                                      ✅ Presente
                                    </span>
                                  );
                                }
                                if (jugador.asistencia === 'ausente') {
                                  return (
                                    <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 bg-red-500/15 text-red-400 border-red-500/30">
                                      ❌ Ausente
                                    </span>
                                  );
                                }
                                if (jugador.asistencia === 'justificado') {
                                  return (
                                    <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 bg-amber-500/15 text-amber-400 border-amber-500/30">
                                      ⚠️ Justificado
                                    </span>
                                  );
                                }
                                return (
                                  <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 bg-zinc-950 text-zinc-500 border-zinc-800 opacity-80" title="Asistencia cerrada sin completar">
                                    🔒 Sin completar
                                  </span>
                                );
                              }

                              // Durante el evento (en_curso): Solo el DM de la mesa o un Admin pueden marcar / cambiar asistencia
                              if (soyElMaster || soyAdmin) {
                                return (
                                  <button
                                    onClick={(e) => cambiarAsistencia(e, jugador.id, jugador.nombre, jugador.asistencia)}
                                    title="Tomar Asistencia"
                                    className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border transition-all flex items-center gap-1 ${
                                      jugador.asistencia === 'presente'
                                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/25'
                                        : jugador.asistencia === 'ausente'
                                        ? 'bg-red-500/20 text-red-400 border-red-500/40 hover:bg-red-500/30 shadow-[0_0_8px_rgba(239,68,68,0.25)]'
                                        : jugador.asistencia === 'justificado'
                                        ? 'bg-amber-500/15 text-amber-400 border-amber-500/40 hover:bg-amber-500/25'
                                        : 'bg-zinc-900 text-amber-400 border-amber-500/50 hover:border-amber-400 animate-pulse'
                                    }`}
                                  >
                                    {jugador.asistencia === 'presente' && '✅ Presente'}
                                    {jugador.asistencia === 'ausente' && '❌ Ausente (-1)'}
                                    {jugador.asistencia === 'justificado' && '⚠️ Justificado'}
                                    {(!jugador.asistencia || jugador.asistencia === 'pendiente') && '📋 Asistencia'}
                                  </button>
                                );
                              }

                              // Vista para jugadores normales durante el evento
                              if (jugador.asistencia && jugador.asistencia !== 'pendiente') {
                                return (
                                  <span className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 ${
                                    jugador.asistencia === 'presente'
                                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                      : jugador.asistencia === 'ausente'
                                      ? 'bg-red-500/15 text-red-400 border-red-500/30'
                                      : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                  }`}>
                                    {jugador.asistencia === 'presente' && '✅ Presente'}
                                    {jugador.asistencia === 'ausente' && '❌ Ausente'}
                                    {jugador.asistencia === 'justificado' && '⚠️ Justificado'}
                                  </span>
                                );
                              }

                              return null;
                            })()}

                            {(soyElMaster || soyAdmin) && jugador.id !== usuarioIdActual && (
                              <button
                                onClick={(e) => expulsarJugador(e, jugador.id, jugador.nombre)}
                                title="Expulsar de la mesa"
                                className="w-7 h-7 flex items-center justify-center rounded-xl bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500 hover:text-white transition-all md:opacity-0 md:group-hover/player:opacity-100 opacity-100"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-zinc-600 text-xs italic font-bold">La mesa está vacía aguardando héroes...</p>
                  )}

                  {/* ⏳ SECCIÓN DE LISTA DE ESPERA / SUPLENTES */}
                  {suplentes.length > 0 && (
                    <div className="mt-6 pt-6 border-t border-zinc-800/60">
                      <h4 className="text-[10px] font-black text-amber-500/80 uppercase tracking-[0.3em] mb-4 flex items-center gap-2">
                        <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.8)]"></span> 
                        Lista de Espera / Suplentes ({suplentes.length})
                      </h4>
                      <div className="flex flex-wrap gap-3">
                        {suplentes.map((suplente, sIdx) => {
                          const nombreRealSuplente = suplente.nombre_completo && suplente.nombre_completo.trim() !== '' 
                            ? suplente.nombre_completo 
                            : suplente.nombre;
                          const esYo = suplente.id === usuarioIdActual;

                          return (
                            <div key={sIdx} className="relative flex items-center gap-1 group/suplente">
                              <span 
                                onClick={() => {
                                  if (props.setVista && suplente.id) {
                                    props.setVista(`perfil:${suplente.id}`, { partidaId: props.id });
                                    setModalAbierto(false);
                                  }
                                }}
                                className="px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border flex items-center gap-2 bg-amber-500/10 text-amber-300 border-amber-500/30 hover:scale-105 transition-all cursor-pointer"
                                title={soyElMaster || soyAdmin ? `Nombre real: ${nombreRealSuplente}` : "Ver Perfil"}
                              >
                                <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-[9px] font-black">
                                  #{sIdx + 1}
                                </span>
                                <span>{suplente.nombre}</span>
                                {esYo && <span className="text-[8px] bg-amber-500/30 text-amber-200 px-1.5 py-0.5 rounded font-black">(Tú)</span>}
                              </span>

                              {(soyElMaster || soyAdmin) && (
                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/suplente:flex flex-col items-center z-50 pointer-events-none drop-shadow-2xl">
                                  <div className="bg-zinc-950 border border-amber-500/50 text-white text-xs py-2 px-3.5 rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.9)] whitespace-nowrap flex items-center gap-2">
                                    <span className="text-zinc-400 font-normal">Nombre real:</span>
                                    <span className="text-amber-400 font-black tracking-wide">{nombreRealSuplente}</span>
                                  </div>
                                  <div className="w-2.5 h-2.5 bg-zinc-950 border-r border-b border-amber-500/50 rotate-45 -mt-1.5"></div>
                                </div>
                              )}

                              {(soyElMaster || soyAdmin || esYo) && (
                                <button
                                  onClick={(e) => expulsarJugador(e, suplente.id, suplente.nombre)}
                                  title={esYo ? "Salir de la lista de espera" : "Quitar de la lista de espera"}
                                  className="w-7 h-7 flex items-center justify-center rounded-xl bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500 hover:text-white transition-all text-xs"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {!esJuegoMesa && (
                <PersonajesPregenerados
                  partidaId={props.id}
                  puedeGestionar={soyElMaster || soyAdmin}
                  esTitular={Boolean(anotado)}
                  usuarioIdActual={usuarioIdActual}
                  eventoEsPasado={Boolean(props.eventoEsPasado)}
                />
              )}

              {(soyElMaster || soyAdmin || anotado || estoyEnEspera) && (
                <ChatMesa
                  partidaId={props.id}
                  usuarioIdActual={usuarioIdActual}
                  soyElMaster={soyElMaster}
                  soyAdmin={soyAdmin}
                  eventoEsPasado={Boolean(props.eventoEsPasado)}
                />
              )}

              {soyElMaster && !props.eventoEsPasado && (
                <div className="mb-10">
                  <h4 className="text-[10px] font-black text-sky-500 uppercase tracking-[0.3em] mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 bg-sky-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(14,165,233,0.8)]"></span> 
                    Enviar Aviso Push a Jugadores (Solo DM)
                  </h4>
                  <div className="bg-sky-950/10 rounded-[2rem] p-6 border border-sky-500/20 shadow-inner space-y-4">
                    <p className="text-zinc-500 text-xs font-bold leading-relaxed">
                      Escribe un aviso para tus jugadores. Llegará como notificación push y aviso en el portal a todos los inscritos en la mesa.
                    </p>
                    <textarea 
                      value={mensajeTelegram} 
                      onChange={e => setMensajeTelegram(e.target.value)} 
                      placeholder="Ej: Recuerden traer hojas de personaje nivel 3. ¡Nos vemos en el evento!"
                      rows="3" 
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-4 px-5 text-white focus:border-sky-500 outline-none transition-all resize-none font-medium placeholder:text-zinc-700 shadow-inner"
                    />
                    <div className="flex justify-end">
                      <button 
                        type="button"
                        onClick={enviarAvisoTelegram}
                        disabled={enviandoMensaje || cargandoJugadores || listaJugadores.length === 0}
                        className="bg-sky-600 hover:bg-sky-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white font-black py-3 px-6 rounded-xl uppercase text-[10px] tracking-wider transition-all select-none active:scale-95 shadow-lg shadow-sky-900/10 flex items-center gap-2"
                      >
                        {enviandoMensaje ? (
                          <>
                            <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                            Enviando...
                          </>
                        ) : (
                          '📣 Enviar Mensaje'
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="mb-10">
                <h4 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em] mb-4">{esJuegoMesa ? 'Notas del Organizador' : 'El Relato'}</h4>
                <p className="text-zinc-300 text-lg md:text-xl leading-relaxed italic whitespace-pre-line border-l-4 border-zinc-800 pl-6 py-2">
                  {props.description || props.descripcion}
                </p>
              </div>

              {props.requisitos && (
                <div className={`mb-10 p-8 ${tema.bg} border ${tema.border} rounded-[2rem]`}>
                  <h4 className={`text-[10px] font-black uppercase tracking-[0.3em] mb-3 flex items-center gap-2 ${tema.color}`}>
                    <span>⚠️</span> Condiciones del Gremio
                  </h4>
                  <p className="text-zinc-300 text-sm font-medium leading-relaxed">
                    {props.requisitos}
                  </p>
                </div>
              )}

              <div className="flex flex-col md:flex-row gap-4 pt-6 border-t border-zinc-800">
                {!soyElMaster && !props.eventoEsPasado && (
                  <>
                    {anotado && miEstado === 'pendiente' ? (
                      <div className="flex flex-1 gap-2">
                        <button 
                          onClick={confirmarLugar}
                          disabled={cargandoJugadores}
                          className="flex-1 py-5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all shadow-xl flex items-center justify-center gap-3 px-4 bg-blue-600 text-white hover:bg-blue-500 shadow-blue-900/40 border border-blue-50 active:scale-95"
                        >
                          ✅ Confirmar Mi Lugar
                        </button>
                        <button 
                          onClick={alternarInscripcion}
                          disabled={cargandoJugadores}
                          className="flex-1 py-5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all shadow-xl flex items-center justify-center gap-3 px-4 bg-red-500/10 text-red-500 border-red-500/40 hover:bg-red-500 hover:text-white"
                        >
                          ❌ Ceder Lugar
                        </button>
                      </div>
                    ) : (
                      <button 
                        onClick={alternarInscripcion}
                        disabled={cargandoJugadores || (props.inscripcionesCerradas && !estoyTitular && !estoyEnEspera)}
                        className={`flex-1 min-w-0 py-5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all shadow-xl flex items-center justify-center gap-3 truncate px-4 ${
                          estoyTitular 
                          ? 'bg-red-500/10 text-red-500 border-red-500/40 hover:bg-red-500 hover:text-white' 
                          : estoyEnEspera
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 hover:bg-amber-500 hover:text-black'
                            : props.inscripcionesCerradas
                              ? 'bg-zinc-950 text-zinc-600 border border-zinc-800 cursor-not-allowed'
                              : estaLlena
                                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40 hover:bg-amber-500 hover:text-black shadow-[0_0_20px_rgba(245,158,11,0.2)]'
                                : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-900/40 border border-emerald-50 active:scale-95'
                        }`}
                      >
                        {estoyTitular 
                          ? 'Abandonar Expedición' 
                          : estoyEnEspera 
                          ? `⏳ En Lista de Espera (#${posicionEspera || 1}) - Cancelar Espera` 
                          : props.inscripcionesCerradas 
                          ? 'Inscripciones Cerradas' 
                          : estaLlena 
                          ? (props.es_privada ? '🔒 Ser Suplente' : '⏳ Anotarse como Suplente (Lista de Espera)') 
                          : (props.es_privada ? '🔒 Desbloquear y Unirse' : 'Firmar el Contrato (Unirse)')}
                      </button>
                    )}
                  </>
                )}
                <button 
                  onClick={cerrarModalMesa}
                  className={`py-5 px-8 shrink-0 bg-zinc-950 text-zinc-500 font-black rounded-2xl uppercase text-[10px] tracking-widest hover:bg-zinc-800 hover:text-white transition-colors border border-zinc-800 cursor-pointer ${soyElMaster || props.eventoEsPasado ? 'w-full' : ''}`}
                >
                  Regresar
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export default Partida;

