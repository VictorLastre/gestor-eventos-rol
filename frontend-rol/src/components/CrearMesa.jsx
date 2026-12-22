import { useState, useEffect } from 'react';
import Swal from 'sweetalert2'; 
import { fetchProtegido } from '../utils/api'; 

// ✨ CONFIGURACIÓN DE ESTILOS POR ETIQUETA
const CONFIG_ETIQUETAS = {
  "Fantasía Medieval": { color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30", icon: "🏰" },
  "Fantasía Oscura": { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", icon: "🌑" },
  "Fantasía Urbana": { color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/30", icon: "🏙️" },
  "Terror / Horror": { color: "text-red-500", bg: "bg-red-500/10", border: "border-red-500/30", icon: "🩸" },
  "Horror Cósmico": { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", icon: "🐙" },
  "Ciencia Ficción": { color: "text-cyan-400", bg: "bg-cyan-500/10", border: "border-cyan-500/30", icon: "🚀" },
  "Cyberpunk": { color: "text-fuchsia-500", bg: "bg-fuchsia-500/10", border: "border-fuchsia-500/30", icon: "🦾" },
  "Post-Apocalíptico": { color: "text-orange-500", bg: "bg-orange-500/10", border: "border-orange-500/30", icon: "☢️" },
  "Misterio / Investigación": { color: "text-zinc-300", bg: "bg-zinc-500/10", border: "border-zinc-500/30", icon: "🔎" },
  "Anime / Manga": { color: "text-pink-400", bg: "bg-pink-500/10", border: "border-pink-500/30", icon: "🌸" },
  "Escape Room": { color: "text-lime-400", bg: "bg-lime-500/10", border: "border-lime-500/30", icon: "🗝️" }
};

function CrearMesa({ idEvento, alCrearMesa }) {
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [requisitos, setRequisitos] = useState('');
  
  const [sistemas, setSistemas] = useState([]);
  const [sistemaId, setSistemaId] = useState('');
  const [sistemaPersonalizado, setSistemaPersonalizado] = useState('');
  
  const [cupo, setCupo] = useState(4);
  const [turno, setTurno] = useState('Tarde');
  const [etiqueta, setEtiqueta] = useState('Fantasía Medieval');
  const [aptaNovatos, setAptaNovatos] = useState(false);
  const [paraInfancias, setParaInfancias] = useState(false);
  const [clasificacionEdad, setClasificacionEdad] = useState('todas'); // 'todas', '+18', 'menores'
  const [materialesPedidos, setMaterialesPedidos] = useState('');

  // ✨ NUEVOS ESTADOS PARA MESA PRIVADA
  const [esPrivada, setEsPrivada] = useState(false);
  const [codigoPrivado, setCodigoPrivado] = useState('');
  
  // ✨ NUEVOS ESTADOS PARA CONTINUACIÓN DE MESA
  const [esContinuacion, setEsContinuacion] = useState(false);
  const [continuacionDeId, setContinuacionDeId] = useState('');
  const [partidasAnteriores, setPartidasAnteriores] = useState([]);

  const [infoAula, setInfoAula] = useState({
    aulas_disponibles: 0,
    aulas_usadas: 0,
    es_dm_nuevo: 0
  });
  const [usaAula, setUsaAula] = useState(false);

  useEffect(() => {
    fetchProtegido(`/api/eventos/${idEvento}/info-crear-mesa`)
      .then(res => res.json())
      .then(data => {
        setInfoAula(data);
        if (data.es_dm_nuevo) {
          setUsaAula(true); // Default a true si es nuevo
        }
      })
      .catch(err => console.error("Error al obtener info del evento:", err));
  }, [idEvento]);


  const usuarioGuardado = JSON.parse(localStorage.getItem('usuario'));
  const esAdmin = usuarioGuardado && (usuarioGuardado.rol === 'admin' || usuarioGuardado.rol === 'superadmin');

  const cargarSistemas = () => {
    fetch('/api/sistemas')
      .then(res => res.json())
      .then(data => {
        setSistemas(Array.isArray(data) ? data : []);
      })
      .catch(err => console.error("Error al cargar sistemas:", err));
  };

  useEffect(() => {
    cargarSistemas();
      
    fetchProtegido('/api/partidas/historial/mias')
      .then(res => res.json())
      .then(data => setPartidasAnteriores(Array.isArray(data) ? data : []))
      .catch(err => console.error("Error al cargar historial:", err));
  }, []);

  const agregarSistema = async () => {
    const { value: nombre } = await Swal.fire({
      title: 'Nuevo Sistema',
      input: 'text',
      inputPlaceholder: 'Nombre del sistema...',
      showCancelButton: true,
      background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b'
    });
    if (nombre) {
      try {
        const res = await fetchProtegido('/api/sistemas', { method: 'POST', body: JSON.stringify({ nombre }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al agregar');
        Swal.fire({ title: '¡Éxito!', text: 'Sistema agregado.', icon: 'success', background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b' });
        cargarSistemas();
      } catch (e) {
        Swal.fire({ title: 'Error', text: e.message, icon: 'error', background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b' });
      }
    }
  };

  const editarSistema = async () => {
    if (!sistemaId) return;
    const sistemaActual = sistemas.find(s => s.id.toString() === sistemaId.toString());
    const { value: nombre } = await Swal.fire({
      title: 'Editar Sistema',
      input: 'text',
      inputValue: sistemaActual?.nombre,
      showCancelButton: true,
      background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b'
    });
    if (nombre && nombre !== sistemaActual.nombre) {
      try {
        const res = await fetchProtegido(`/api/sistemas/${sistemaId}`, { method: 'PUT', body: JSON.stringify({ nombre }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al editar');
        Swal.fire({ title: '¡Éxito!', text: 'Sistema editado.', icon: 'success', background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b' });
        cargarSistemas();
      } catch (e) {
        Swal.fire({ title: 'Error', text: e.message, icon: 'error', background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b' });
      }
    }
  };

  const eliminarSistema = async () => {
    if (!sistemaId) return;
    const { isConfirmed } = await Swal.fire({
      title: '¿Borrar sistema?',
      text: "No podrás deshacerlo, y fallará si ya hay mesas usándolo.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, borrar',
      background: '#18181b', color: '#fff', confirmButtonColor: '#ef4444'
    });
    if (isConfirmed) {
      try {
        const res = await fetchProtegido(`/api/sistemas/${sistemaId}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al eliminar');
        Swal.fire({ title: '¡Borrado!', text: 'Sistema eliminado.', icon: 'success', background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b' });
        setSistemaId('');
        cargarSistemas();
      } catch (e) {
        Swal.fire({ title: 'Error', text: e.message, icon: 'error', background: '#18181b', color: '#fff', confirmButtonColor: '#f59e0b' });
      }
    }
  };

  // ✨ FUNCIÓN PARA GENERAR CLAVE ALEATORIA
  const generarClaveAleatoria = () => {
    const caracteres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let clave = '';
    for (let i = 0; i < 6; i++) {
      clave += caracteres.charAt(Math.floor(Math.random() * caracteres.length));
    }
    setCodigoPrivado(clave);
  };

  const manejarCreacion = async (e) => {
    e.preventDefault();
    
    if (!sistemaId) {
        return Swal.fire({
            title: 'Falta información',
            text: 'Debes seleccionar un sistema de juego de la lista.',
            icon: 'warning',
            background: '#18181b',
            color: '#fff',
            confirmButtonColor: '#f59e0b'
        });
    }

    if (sistemaId === 'otro' && !sistemaPersonalizado.trim()) {
        return Swal.fire({
            title: 'Especificá el sistema',
            text: 'Elegiste "Otro": escribí el nombre del sistema de rol que vas a dirigir.',
            icon: 'warning',
            background: '#18181b',
            color: '#fff',
            confirmButtonColor: '#f59e0b'
        });
    }

    // ✨ VALIDACIÓN DE LA CONTRASEÑA
    if (esPrivada && !codigoPrivado.trim()) {
        return Swal.fire({
            title: 'Mesa Bloqueada',
            text: 'Has marcado la mesa como privada, debes escribir una contraseña para dársela a tus jugadores.',
            icon: 'warning',
            background: '#18181b',
            color: '#fff',
            confirmButtonColor: '#f59e0b'
        });
    }

    if (esContinuacion && !continuacionDeId) {
        return Swal.fire({
            title: 'Continuación Incompleta',
            text: 'Has marcado que esta mesa es una continuación, debes elegir de qué mesa anterior continúa.',
            icon: 'warning',
            background: '#18181b',
            color: '#fff',
            confirmButtonColor: '#f59e0b'
        });
    }

    const nuevaMesa = { 
      titulo, 
      descripcion, 
      requisitos, 
      sistema_id: sistemaId === 'otro' ? null : sistemaId, 
      sistema: sistemaId === 'otro' ? sistemaPersonalizado.trim() : undefined,
      cupo, 
      turno, 
      etiqueta, 
      apta_novatos: aptaNovatos,
      para_infancias: clasificacionEdad === 'menores',
      clasificacion_edad: clasificacionEdad,
      materiales_pedidos: materialesPedidos,
      codigo_privado: esPrivada ? codigoPrivado : null,
      continuacion_de_id: esContinuacion ? continuacionDeId : null
    };

    try {
      // ✨ CORRECCIÓN: Ruta relativa para forjar la mesa
      const respuesta = await fetchProtegido(`/api/eventos/${idEvento}/partidas`, {
        method: 'POST',
        body: JSON.stringify(nuevaMesa)
      });

      const data = await respuesta.json();

      if (respuesta.ok) {
        // ✨ Recordatorio de puntualidad según reglamento antes de la confirmación de éxito
        await Swal.fire({
          title: '⏰ Recordatorio de Puntualidad',
          text: 'Como Dungeon Master de la Asociación de Rol La Pampa, recuerda presentarte al menos 15 minutos antes del inicio de tu turno para preparar tu espacio, recibir a los aventureros y organizar tus materiales.',
          icon: 'info',
          background: '#18181b',
          color: '#fff',
          confirmButtonColor: '#a855f7',
          confirmButtonText: 'Entendido, seré puntual'
        });

        Swal.fire({
          title: '¡Mesa Forjada!',
          text: data.mensaje || 'Tu aventura ha sido publicada en el tablón.',
          icon: 'success',
          background: '#18181b', 
          color: '#fff',
          confirmButtonColor: '#f59e0b', 
          confirmButtonText: '¡A preparar los dados!'
        });

        setTitulo(''); setDescripcion(''); setRequisitos(''); 
        setSistemaId(''); setSistemaPersonalizado(''); setCupo(4); setEtiqueta('Fantasía Medieval'); 
        setAptaNovatos(false); setMaterialesPedidos('');
        setEsPrivada(false); setCodigoPrivado(''); // Limpiamos la clave
        setEsContinuacion(false); setContinuacionDeId(''); // Limpiamos la continuación
        alCrearMesa(); 

      } else {
        Swal.fire({
          title: 'Aviso del Gremio',
          text: data.error || 'Error al crear la mesa.',
          icon: 'warning',
          background: '#18181b',
          color: '#fff',
          confirmButtonColor: '#f59e0b'
        });
      }
    } catch (error) {
      if (error === 'Sesión expirada') return;
      console.error("Error:", error);
      Swal.fire({ title: 'Error Mágico', text: 'Los pergaminos no pudieron llegar al servidor.', icon: 'error', background: '#18181b', color: '#fff', confirmButtonColor: '#ef4444' });
    }
  };

  // Obtener estilo actual basado en la etiqueta seleccionada
  const estiloActual = CONFIG_ETIQUETAS[etiqueta] || CONFIG_ETIQUETAS["Fantasía Medieval"];

  return (
    <div className="animate-in fade-in slide-in-from-right-4 duration-500 max-w-4xl mx-auto">
      
      <div className="flex items-center gap-4 mb-8">
        <div className={`w-12 h-12 ${estiloActual.bg} ${estiloActual.color} flex items-center justify-center rounded-2xl border ${estiloActual.border} text-2xl shadow-lg transition-all duration-500`}>
          {estiloActual.icon}
        </div>
        <div>
          <h3 className="text-2xl font-black text-white uppercase tracking-tighter leading-none">
            Forjar Nueva Mesa
          </h3>
          <p className={`text-[10px] ${estiloActual.color} font-black uppercase tracking-[0.3em] mt-1 transition-colors duration-500`}>
            {etiqueta}
          </p>
        </div>
      </div>

      <div className="relative group">
        <div className={`absolute -inset-1 ${estiloActual.bg} rounded-[2.5rem] blur-2xl opacity-20 group-hover:opacity-40 transition duration-1000`}></div>

        <div className="relative bg-zinc-900/90 border border-zinc-800 p-6 md:p-10 rounded-[2.5rem] shadow-2xl overflow-hidden">
          {infoAula?.bloqueado_por_racha ? (
            <div className="relative z-10 py-10 px-4 sm:px-8 text-center flex flex-col items-center gap-5 animate-in fade-in duration-500">
              <div className="w-20 h-20 rounded-3xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-4xl shadow-[0_0_25px_rgba(245,158,11,0.2)]">
                🧙‍♂️☕
              </div>
              <h4 className="text-xl sm:text-2xl font-black text-amber-400 uppercase tracking-tight">
                ¡Turno de descanso, Master!
              </h4>
              <p className="text-sm sm:text-base text-zinc-200 max-w-xl leading-relaxed font-medium">
                {infoAula.mensaje_racha || 'A dónde tan narrativo, viejo omnipresente. ¡Bancamos un montón tu servicio, aprovecha a disfrutar del evento y descansar! Démosle el espacio a los masters que no han tenido lugar, nos vemos el evento que viene'}
              </p>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500 bg-zinc-950 border border-zinc-800 px-4 py-2 rounded-full">
                Rotación de Narradores • Máximo 2 eventos seguidos
              </span>
            </div>
          ) : (
          <form onSubmit={manejarCreacion} className="relative z-10 flex flex-col gap-6">
            
            <div className="space-y-2">
              <label className="text-[11px] font-black text-zinc-500 uppercase ml-1 tracking-widest">Nombre de la Gesta</label>
              <input 
                type="text" 
                placeholder="Ej: El Despertar del Dragón" 
                value={titulo} 
                onChange={e => setTitulo(e.target.value)} 
                required 
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 outline-none transition-all font-bold placeholder:text-zinc-800"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center ml-1">
                <label className="text-[11px] font-black text-zinc-500 uppercase tracking-widest">Resumen de la Aventura</label>
                <span className="text-[10px] text-zinc-500 font-medium italic">↕ Puedes agrandar o achicar el campo desde la esquina</span>
              </div>
              <textarea 
                placeholder="Escribe la sinopsis que atraerá a los valientes..." 
                value={descripcion} 
                onChange={e => setDescripcion(e.target.value)} 
                required 
                rows="5" 
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30 outline-none transition-all resize-y min-h-[140px] max-h-[600px] italic font-medium placeholder:text-zinc-800 shadow-inner leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-[11px] font-black text-zinc-500 uppercase ml-1 tracking-widest">Ambientación / Etiqueta</label>
                <select 
                  value={etiqueta} 
                  onChange={e => setEtiqueta(e.target.value)}
                  className={`w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:ring-1 outline-none font-bold [color-scheme:dark] transition-all ${estiloActual.color}`}
                >
                  {Object.keys(CONFIG_ETIQUETAS).map(opcion => (
                    <option key={opcion} value={opcion}>{CONFIG_ETIQUETAS[opcion].icon} {opcion}</option>
                  ))}
                </select>
              </div>

              <div 
                onClick={() => setAptaNovatos(!aptaNovatos)}
                className={`cursor-pointer p-4 rounded-2xl border-2 transition-all flex items-center justify-between select-none mt-auto h-[60px] ${
                  aptaNovatos 
                  ? 'bg-emerald-500/10 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.1)]' 
                  : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={`text-xl ${aptaNovatos ? 'opacity-100' : 'opacity-30'}`}>🌱</span>
                  <div>
                    <h4 className={`font-black uppercase tracking-widest text-[11px] ${aptaNovatos ? 'text-emerald-400' : 'text-zinc-500'}`}>Apta Novatos</h4>
                  </div>
                </div>
                <div className={`w-5 h-5 rounded-md flex items-center justify-center border-2 transition-colors ${aptaNovatos ? 'bg-emerald-500 border-emerald-500 text-black' : 'border-zinc-700'}`}>
                  {aptaNovatos && <span className="font-black text-xs">✓</span>}
                </div>
              </div>

              {/* ✨ CLASIFICACIÓN DE EDAD (+18 / Menores / Todas) */}
              <div className="space-y-2 col-span-1 md:col-span-2 mt-2">
                <label className="text-[11px] font-black text-zinc-400 uppercase ml-1 tracking-widest flex items-center gap-2">
                  <span>🎯</span> Clasificación por Edad de la Mesa
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div
                    onClick={() => { setClasificacionEdad('todas'); setParaInfancias(false); }}
                    className={`cursor-pointer p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between gap-1 select-none ${
                      clasificacionEdad === 'todas'
                        ? 'bg-emerald-500/15 border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                        : 'bg-zinc-950 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">🟢</span>
                      <span className={`text-[10px] font-black uppercase ${clasificacionEdad === 'todas' ? 'text-emerald-400' : 'text-zinc-500'}`}>ATP</span>
                    </div>
                    <h5 className="font-bold text-xs text-white">Todas las Edades</h5>
                    <p className="text-[10px] text-zinc-500 leading-tight">Sin restricción de edad</p>
                  </div>

                  <div
                    onClick={() => { setClasificacionEdad('+18'); setParaInfancias(false); }}
                    className={`cursor-pointer p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between gap-1 select-none ${
                      clasificacionEdad === '+18'
                        ? 'bg-purple-500/15 border-purple-500 shadow-[0_0_15px_rgba(168,85,247,0.25)]'
                        : 'bg-zinc-950 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">🔞</span>
                      <span className={`text-[10px] font-black uppercase ${clasificacionEdad === '+18' ? 'text-purple-400' : 'text-zinc-500'}`}>+18 Años</span>
                    </div>
                    <h5 className="font-bold text-xs text-white">Solo Mayores (+18)</h5>
                    <p className="text-[10px] text-zinc-500 leading-tight">Temática madura / Adultos</p>
                  </div>

                  <div
                    onClick={() => { setClasificacionEdad('menores'); setParaInfancias(true); }}
                    className={`cursor-pointer p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between gap-1 select-none ${
                      clasificacionEdad === 'menores'
                        ? 'bg-cyan-500/15 border-cyan-500 shadow-[0_0_15px_rgba(6,182,212,0.25)]'
                        : 'bg-zinc-950 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">🧒</span>
                      <span className={`text-[10px] font-black uppercase ${clasificacionEdad === 'menores' ? 'text-cyan-400' : 'text-zinc-500'}`}>&lt; 18 Años</span>
                    </div>
                    <h5 className="font-bold text-xs text-white">Solo Menores (&lt;18)</h5>
                    <p className="text-[10px] text-zinc-500 leading-tight">Adolescentes e Infancias</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-[11px] font-black text-zinc-500 uppercase tracking-widest">Sistema</label>
                  {esAdmin && (
                    <div className="flex gap-2">
                      <button type="button" onClick={agregarSistema} className="text-[10px] bg-amber-500/20 text-amber-500 px-2 py-0.5 rounded hover:bg-amber-500/40">➕ Nuevo</button>
                      {sistemaId && <button type="button" onClick={editarSistema} className="text-[10px] bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded hover:bg-zinc-700">✏️ Editar</button>}
                      {sistemaId && <button type="button" onClick={eliminarSistema} className="text-[10px] bg-red-500/20 text-red-500 px-2 py-0.5 rounded hover:bg-red-500/40">🗑️ Borrar</button>}
                    </div>
                  )}
                </div>
                <select 
                  value={sistemaId} 
                  onChange={e => setSistemaId(e.target.value)}
                  required
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 outline-none font-bold [color-scheme:dark]"
                >
                  <option value="">Seleccionar...</option>
                  {sistemas.map(s => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                  <option value="otro">✨ Otro (especificar...)</option>
                </select>
                {sistemaId === 'otro' && (
                  <input
                    type="text"
                    placeholder="Ej: Mausritter, Mothership, Sistema propio..."
                    value={sistemaPersonalizado}
                    onChange={e => setSistemaPersonalizado(e.target.value)}
                    required
                    maxLength={80}
                    className="w-full mt-2 bg-zinc-950 border border-amber-500/40 rounded-2xl py-3 px-4 text-white focus:border-amber-400 outline-none font-bold placeholder:text-zinc-600"
                  />
                )}
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black text-zinc-500 uppercase ml-1 tracking-widest">Cupo Máx.</label>
                <input 
                  type="number" 
                  value={cupo} 
                  onChange={e => setCupo(e.target.value)} 
                  min="1" max="10" required 
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 outline-none font-bold text-center" 
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black text-zinc-500 uppercase ml-1 tracking-widest">Turno</label>
                <select 
                  value={turno} 
                  onChange={e => setTurno(e.target.value)} 
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 outline-none font-bold [color-scheme:dark]"
                >
                  <option value="Mañana">Mañana</option>
                  <option value="Tarde">Tarde</option>
                  <option value="Noche">Noche</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-[11px] font-black text-zinc-500 uppercase ml-1 tracking-widest">Requisitos de PJ</label>
                <input 
                  type="text" 
                  placeholder="Ej: Nivel 3, traer ficha lista" 
                  value={requisitos} 
                  onChange={e => setRequisitos(e.target.value)} 
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-white focus:border-amber-500 outline-none font-bold placeholder:text-zinc-800 h-[60px]"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black text-amber-500 uppercase ml-1 tracking-widest flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></span>
                  Logística (Pedido al Gremio)
                </label>
                <input 
                  type="text" 
                  placeholder="¿Necesitas dados, mapas...?" 
                  value={materialesPedidos} 
                  onChange={e => setMaterialesPedidos(e.target.value)} 
                  className="w-full bg-amber-500/5 border border-amber-500/20 rounded-2xl py-3 px-4 md:py-4 md:px-6 text-amber-200 focus:border-amber-500 outline-none italic text-sm placeholder:text-amber-900/50 shadow-inner h-[60px]"
                />
              </div>
            </div>

            {/* ✨ NUEVO: CONFIGURACIÓN DE MESA PRIVADA Y CONTINUACIÓN ✨ */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-zinc-800/50">
              {/* PRIVADA */}
              <div className="space-y-4">
                <div 
                  onClick={() => setEsPrivada(!esPrivada)}
                  className={`cursor-pointer p-4 rounded-2xl border-2 transition-all flex items-center justify-between select-none h-[60px] ${
                    esPrivada 
                    ? 'bg-purple-500/10 border-purple-500/50 shadow-[0_0_20px_rgba(168,85,247,0.15)]' 
                    : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`text-xl ${esPrivada ? 'opacity-100' : 'opacity-30'}`}>🔒</span>
                    <div>
                      <h4 className={`font-black uppercase tracking-widest text-[11px] ${esPrivada ? 'text-purple-400' : 'text-zinc-500'}`}>Mesa Privada</h4>
                    </div>
                  </div>
                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border-2 transition-colors ${esPrivada ? 'bg-purple-500 border-purple-500 text-black' : 'border-zinc-700'}`}>
                    {esPrivada && <span className="font-black text-xs">✓</span>}
                  </div>
                </div>

                {esPrivada && (
                  <div className="flex gap-2 animate-in fade-in zoom-in duration-300">
                    <input 
                      type="text" 
                      placeholder="Contraseña Secreta" 
                      value={codigoPrivado} 
                      onChange={e => setCodigoPrivado(e.target.value)} 
                      className="w-full bg-purple-500/5 border border-purple-500/30 rounded-2xl py-4 px-6 text-white focus:border-purple-500 outline-none font-bold placeholder:text-purple-900/50 shadow-inner h-[60px]"
                    />
                    <button 
                      type="button" 
                      onClick={generarClaveAleatoria}
                      className="w-[60px] h-[60px] shrink-0 bg-purple-500/10 border border-purple-500/50 text-purple-400 rounded-2xl flex items-center justify-center hover:bg-purple-500 hover:text-white transition-all shadow-[0_0_15px_rgba(168,85,247,0.2)]"
                      title="Generar Clave Mágica"
                    >
                      ✨
                    </button>
                  </div>
                )}
              </div>

              {/* CONTINUACIÓN */}
              <div className="space-y-4">
                <div 
                  onClick={() => setEsContinuacion(!esContinuacion)}
                  className={`cursor-pointer p-4 rounded-2xl border-2 transition-all flex items-center justify-between select-none h-[60px] ${
                    esContinuacion 
                    ? 'bg-blue-500/10 border-blue-500/50 shadow-[0_0_20px_rgba(59,130,246,0.15)]' 
                    : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`text-xl ${esContinuacion ? 'opacity-100' : 'opacity-30'}`}>🔄</span>
                    <div>
                      <h4 className={`font-black uppercase tracking-widest text-[11px] ${esContinuacion ? 'text-blue-400' : 'text-zinc-500'}`}>Continuación</h4>
                    </div>
                  </div>
                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border-2 transition-colors ${esContinuacion ? 'bg-blue-500 border-blue-500 text-black' : 'border-zinc-700'}`}>
                    {esContinuacion && <span className="font-black text-xs">✓</span>}
                  </div>
                </div>

                {esContinuacion && (
                  <div className="animate-in fade-in zoom-in duration-300">
                    <select 
                      value={continuacionDeId} 
                      onChange={e => {
                        const id = e.target.value;
                        setContinuacionDeId(id);
                        if (id) {
                          const mesa = partidasAnteriores.find(p => p.id.toString() === id);
                          if (mesa) {
                            setTitulo(mesa.titulo);
                            setDescripcion(mesa.descripcion);
                            if (mesa.requisitos) setRequisitos(mesa.requisitos);
                            if (mesa.sistema_id) setSistemaId(mesa.sistema_id.toString());
                            setCupo(mesa.cupo || 4);
                            if (mesa.etiqueta) setEtiqueta(mesa.etiqueta);
                            setAptaNovatos(Boolean(mesa.apta_novatos));
                            setParaInfancias(Boolean(mesa.para_infancias));
                            setParaInfancias(Boolean(mesa.para_infancias));
                            if (mesa.materiales_pedidos) setMaterialesPedidos(mesa.materiales_pedidos);
                          }
                        }
                      }}
                      className="w-full bg-blue-500/5 border border-blue-500/30 rounded-2xl py-4 px-6 text-white focus:border-blue-500 outline-none font-bold [color-scheme:dark] shadow-inner h-[60px] text-sm"
                    >
                      <option value="" className="bg-zinc-900 text-zinc-300">Selecciona la mesa anterior...</option>
                      {partidasAnteriores.map(p => (
                        <option key={p.id} value={p.id} className="bg-zinc-900 text-zinc-300">
                          {p.titulo} ({p.evento_nombre})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            <button 
              type="submit" 
              className="mt-4 relative group/btn overflow-hidden rounded-2xl shadow-xl transition-all active:scale-95"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-amber-600 to-orange-600 transition-transform group-hover/btn:scale-105 duration-500"></div>
              <div className="relative flex items-center justify-center gap-3 py-5 font-black text-black text-sm uppercase tracking-[0.3em] border border-white/20">
                <span>⚔️</span> Forjar Mesa de Rol
              </div>
            </button>
            
          </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default CrearMesa;