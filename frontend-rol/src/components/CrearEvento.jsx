import { useState, useEffect, useCallback } from 'react';
import Swal from 'sweetalert2'; 
import { fetchProtegido } from '../utils/api'; 

function CrearEvento({ alCrearEvento, clubActivo, clubes = [] }) {
  const usuarioGuardado = JSON.parse(localStorage.getItem('usuario')) || {};
  const esSuperAdmin = usuarioGuardado?.rol === 'superadmin';
  const [clubIdSeleccionado, setClubIdSeleccionado] = useState(() => {
    if (esSuperAdmin && clubActivo?.id && clubActivo.id !== 'todos') return clubActivo.id;
    return usuarioGuardado.club_id || 1;
  });

  const clubActualObj = clubes.find(c => Number(c.id) === Number(clubIdSeleccionado)) || clubActivo || {};

  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState('');
  
  const [horaInicio, setHoraInicio] = useState('16:00');
  const [horaFin, setHoraFin] = useState('20:00');

  // 📍 ESTADOS PARA LUGARES GUARDADOS Y UBICACIÓN
  const [lugaresGuardados, setLugaresGuardados] = useState([]);
  const [lugarId, setLugarId] = useState('');
  const [lugar, setLugar] = useState('');
  const [ciudad, setCiudad] = useState(clubActualObj?.ciudad || '');

  // ✨ NUEVOS ESTADOS PARA CUPOS LOGÍSTICOS
  const [cupoRol, setCupoRol] = useState('');
  const [cupoJuegos, setCupoJuegos] = useState('');
  const [cupoEscape, setCupoEscape] = useState('');
  const [aulasDisponibles, setAulasDisponibles] = useState('2');

  const cargarLugares = useCallback(async (idClub) => {
    try {
      const res = await fetch(`/api/lugares?club_id=${idClub}`);
      if (!res.ok) return;
      const lista = await res.json();
      const arr = Array.isArray(lista) ? lista : [];
      setLugaresGuardados(arr);
      if (arr.length > 0) {
        setLugarId(String(arr[0].id));
        setLugar(arr[0].nombre);
        setCiudad(arr[0].ciudad || '');
      } else {
        setLugarId('');
        setLugar('');
        const clubInfo = clubes.find(c => Number(c.id) === Number(idClub));
        setCiudad(clubInfo?.ciudad || '');
      }
    } catch (e) {
      console.error('Error cargando lugares:', e);
    }
  }, [clubes]);

  useEffect(() => {
    cargarLugares(clubIdSeleccionado);
  }, [clubIdSeleccionado, cargarLugares]);

  const manejarSeleccionLugar = (val) => {
    setLugarId(val);
    if (!val) {
      setLugar('');
      setCiudad(clubActualObj?.ciudad || '');
      return;
    }
    const encontrado = lugaresGuardados.find(l => String(l.id) === String(val));
    if (encontrado) {
      setLugar(encontrado.nombre);
      setCiudad(encontrado.ciudad || clubActualObj?.ciudad || '');
    }
  };

  const abrirModalNuevoLugar = async () => {
    const { value: formValues } = await Swal.fire({
      title: '📍 Registrar Nuevo Lugar',
      html: `
        <div class="flex flex-col gap-3 text-left">
          <input id="swal-lugar-nombre" class="swal2-input !m-0 !w-full !bg-zinc-900 !text-white !border-zinc-700 !rounded-xl !text-sm" placeholder="Nombre del lugar (ej: Biblioteca Popular)" />
          <input id="swal-lugar-dir" class="swal2-input !m-0 !w-full !bg-zinc-900 !text-white !border-zinc-700 !rounded-xl !text-sm" placeholder="Dirección (opcional, ej: Av. San Martín 123)" />
          <input id="swal-lugar-ciudad" class="swal2-input !m-0 !w-full !bg-zinc-900 !text-white !border-zinc-700 !rounded-xl !text-sm" placeholder="Ciudad" value="${clubActualObj?.ciudad || ''}" />
          <input id="swal-lugar-maps" class="swal2-input !m-0 !w-full !bg-zinc-900 !text-white !border-zinc-700 !rounded-xl !text-sm" placeholder="Enlace Google Maps (opcional, https://...)" />
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Guardar Lugar',
      cancelButtonText: 'Cancelar',
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#10b981',
      preConfirm: () => {
        const nombreLugar = document.getElementById('swal-lugar-nombre').value.trim();
        const ciudadLugar = document.getElementById('swal-lugar-ciudad').value.trim();
        if (!nombreLugar || !ciudadLugar) {
          Swal.showValidationMessage('El nombre y la ciudad son obligatorios.');
          return false;
        }
        return {
          club_id: esSuperAdmin ? parseInt(clubIdSeleccionado, 10) : (usuarioGuardado.club_id || 1),
          nombre: nombreLugar,
          direccion: document.getElementById('swal-lugar-dir').value.trim(),
          ciudad: ciudadLugar,
          provincia: clubActualObj?.provincia || '',
          maps_url: document.getElementById('swal-lugar-maps').value.trim()
        };
      }
    });

    if (formValues) {
      try {
        const res = await fetchProtegido('/api/lugares', {
          method: 'POST',
          body: JSON.stringify(formValues)
        });
        const data = await res.json();
        if (res.ok && data.lugar) {
          await cargarLugares(clubIdSeleccionado);
          setLugarId(String(data.lugar.id));
          setLugar(data.lugar.nombre);
          setCiudad(data.lugar.ciudad);
          Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: '📍 Lugar guardado', showConfirmButton: false, timer: 2000, background: '#09090b', color: '#fff' });
        } else {
          Swal.fire({ title: 'Error', text: data.error || 'No se pudo guardar.', icon: 'error', background: '#09090b', color: '#fff' });
        }
      } catch (err) {
        if (err !== 'Sesión expirada') console.error(err);
      }
    }
  };

  const manejarCreacion = async (e) => {
    e.preventDefault();
    
    const nuevoEvento = { 
      nombre, 
      descripcion, 
      fecha, 
      hora_inicio: horaInicio, 
      hora_fin: horaFin,
      lugar,
      ciudad,
      lugar_id: lugarId ? parseInt(lugarId, 10) : null,
      club_id: esSuperAdmin ? parseInt(clubIdSeleccionado, 10) : (usuarioGuardado.club_id || 1),
      cupo_rol: cupoRol ? parseInt(cupoRol, 10) : null,
      cupo_juegos_mesa: cupoJuegos ? parseInt(cupoJuegos, 10) : null,
      cupo_escape_room: cupoEscape ? parseInt(cupoEscape, 10) : null
    };

    try {
      // ✨ CORRECCIÓN: Ruta relativa para evitar bloqueos de CORS
      const respuesta = await fetchProtegido('/api/eventos', {
        method: 'POST',
        body: JSON.stringify(nuevoEvento)
      });

      const data = await respuesta.json();

      if (respuesta.ok) {
        Swal.fire({
          title: '¡Evento Convocado!',
          text: data.mensaje || 'La nueva jornada ha sido registrada en el gremio.',
          icon: 'success',
          background: '#18181b',
          color: '#fff',
          confirmButtonColor: '#9333ea', 
          confirmButtonText: 'Excelente'
        });

        // Limpiar el formulario
        setNombre(''); setDescripcion(''); setFecha(''); 
        setHoraInicio('16:00'); setHoraFin('20:00');
        setCupoRol(''); setCupoJuegos(''); setCupoEscape('');
        cargarLugares(clubIdSeleccionado);
        
        alCrearEvento(); 

      } else {
        Swal.fire({
          title: 'Aviso del Sistema',
          text: data.error || 'Error al crear evento',
          icon: 'warning',
          background: '#18181b',
          color: '#fff',
          confirmButtonColor: '#f59e0b' 
        });
      }
    } catch (error) {
      if (error === 'Sesión expirada') return;
      console.error("Error:", error);
      Swal.fire({
        title: 'Error Mágico',
        text: 'Hubo un fallo de comunicación con el servidor.',
        icon: 'error',
        background: '#18181b',
        color: '#fff',
        confirmButtonColor: '#ef4444' 
      });
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-4xl mx-auto">
      
      {/* 👑 CABECERA DEL PANEL */}
      <div className="flex items-center gap-4 mb-8">
        <div className="w-12 h-12 bg-purple-500/10 text-purple-400 flex items-center justify-center rounded-2xl border border-purple-500/30 text-2xl shadow-[0_0_15px_rgba(147,51,234,0.2)]">
          👑
        </div>
        <div>
          <h3 className="text-2xl font-black text-white uppercase tracking-tighter leading-none">
            Convocar Nuevo Evento
          </h3>
          <p className="text-[10px] text-purple-400 font-black uppercase tracking-[0.3em] mt-1">
            Mesa de Comando del Gremio
          </p>
        </div>
      </div>

      {/* 🏰 FORMULARIO ESTILO GRIMDARK */}
      <div className="group relative">
        {/* Resplandor de fondo que reacciona al hover del grupo */}
        <div className="absolute -inset-1 bg-gradient-to-r from-purple-600/20 to-emerald-600/20 rounded-[2.5rem] blur-xl opacity-50 group-hover:opacity-100 transition duration-1000 group-hover:duration-200"></div>
        
        <div className="relative bg-zinc-950/80 backdrop-blur-xl border border-zinc-800 p-6 md:p-10 rounded-[2.5rem] shadow-2xl overflow-hidden">
          
          {/* Adorno visual: Mancha de luz interna */}
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-purple-500/10 blur-[80px] rounded-full pointer-events-none"></div>

          <form onSubmit={manejarCreacion} className="relative z-10 flex flex-col gap-8">
            
            {esSuperAdmin && (
              <div className="space-y-3 bg-purple-950/20 p-5 rounded-2xl border border-purple-500/30">
                <label className="text-[11px] font-black text-purple-400 uppercase tracking-widest flex items-center gap-2">
                  <span>🏛️</span> Sede / Comunidad que convoca la Jornada (Superadmin)
                </label>
                <select
                  value={clubIdSeleccionado}
                  onChange={e => setClubIdSeleccionado(e.target.value)}
                  className="w-full bg-zinc-900 border border-purple-500/30 rounded-xl py-3 px-4 text-white font-bold outline-none focus:border-purple-500 transition-all cursor-pointer text-sm"
                >
                  {clubes.filter(c => c.activo !== 0).map(c => (
                    <option key={c.id} value={c.id}>
                      🏛️ {c.nombre} ({c.ciudad ? `${c.ciudad}, ${c.provincia || 'Argentina'}` : (c.provincia || 'Sede Regional')})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-zinc-400 italic">
                  Como Superadmin puedes publicar eventos en cualquier sede de la Alianza de Comunidades.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/* CAMPO: NOMBRE */}
              <div className="space-y-3">
                <label className="text-[11px] font-black text-zinc-400 uppercase ml-1 tracking-widest flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-pulse"></span>
                  Nombre de la Jornada
                </label>
                <input 
                  type="text" 
                  placeholder="Ej: Crónicas de Invierno" 
                  value={nombre} 
                  onChange={e => setNombre(e.target.value)} 
                  required 
                  className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl py-4 px-6 text-white placeholder:text-zinc-700 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/50 outline-none transition-all font-bold shadow-inner"
                />
              </div>

              {/* CAMPO: FECHA */}
              <div className="space-y-3">
                <label className="text-[11px] font-black text-zinc-400 uppercase ml-1 tracking-widest flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-purple-500 rounded-full"></span>
                  Fecha Prevista
                </label>
                <input 
                  type="date" 
                  value={fecha} 
                  onChange={e => setFecha(e.target.value)} 
                  required 
                  className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl py-4 px-6 text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500/50 outline-none transition-all [color-scheme:dark] font-bold"
                />
              </div>
            </div>

            {/* 📍 SELECTOR DE LUGARES GUARDADOS DE LA SEDE + ALTA RÁPIDA */}
            <div className="space-y-4 bg-emerald-950/15 p-5 rounded-2xl border border-emerald-500/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="text-[11px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                  <span>📍</span> Lugares Frecuentes de la Sede
                </label>
                <button
                  type="button"
                  onClick={abrirModalNuevoLugar}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 font-black text-[10px] uppercase tracking-widest transition-all"
                >
                  + Agregar Nuevo Lugar
                </button>
              </div>

              <select
                value={lugarId}
                onChange={e => manejarSeleccionLugar(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-3 px-4 text-white font-bold outline-none focus:border-emerald-500 transition-all cursor-pointer text-sm"
              >
                {lugaresGuardados.map(l => (
                  <option key={l.id} value={l.id}>
                    📍 {l.nombre}{l.direccion ? ` (${l.direccion})` : ''} — {l.ciudad}
                  </option>
                ))}
                <option value="">✏️ Otro lugar puntual (escribir manualmente)</option>
              </select>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-zinc-400 uppercase ml-1 tracking-widest flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                    Punto de Encuentro (Lugar)
                  </label>
                  <input 
                    type="text" 
                    placeholder="Ej: Centro Cultural / Biblioteca / Club" 
                    value={lugar} 
                    onChange={e => { setLugar(e.target.value); setLugarId(''); }} 
                    required 
                    className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl py-3.5 px-5 text-white placeholder:text-zinc-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 outline-none transition-all font-bold shadow-inner"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-zinc-400 uppercase ml-1 tracking-widest flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                    Ciudad o Localidad
                  </label>
                  <input 
                    type="text" 
                    placeholder="Ej: Santa Rosa" 
                    value={ciudad} 
                    onChange={e => setCiudad(e.target.value)} 
                    required 
                    className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl py-3.5 px-5 text-white placeholder:text-zinc-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 outline-none transition-all font-bold shadow-inner"
                  />
                </div>
              </div>
            </div>
            
            {/* CAMPO: DESCRIPCIÓN */}
            <div className="space-y-3">
              <label className="text-[11px] font-black text-zinc-400 uppercase ml-1 tracking-widest flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-purple-500 rounded-full"></span>
                Manifiesto del Evento
              </label>
              <textarea 
                placeholder="Describe los desafíos que aguardan a los aventureros..." 
                value={descripcion} 
                onChange={e => setDescripcion(e.target.value)} 
                rows="3"
                className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl py-4 px-6 text-white placeholder:text-zinc-700 focus:border-purple-500 focus:ring-1 focus:ring-purple-500/50 outline-none transition-all resize-none italic font-medium"
              />
            </div>
            
            {/* CAMPOS: HORARIOS */}
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-3">
                <label className="text-[11px] font-black text-zinc-400 uppercase ml-1 tracking-widest">
                  Tocar Llamada (Inicio)
                </label>
                <input 
                  type="time" 
                  value={horaInicio} 
                  onChange={e => setHoraInicio(e.target.value)} 
                  required 
                  className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl py-4 px-6 text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500/50 outline-none transition-all [color-scheme:dark] font-bold"
                />
              </div>

              <div className="space-y-3">
                <label className="text-[11px] font-black text-zinc-400 uppercase ml-1 tracking-widest">
                  Fin de la Guardia (Cierre)
                </label>
                <input 
                  type="time" 
                  value={horaFin} 
                  onChange={e => setHoraFin(e.target.value)} 
                  required 
                  className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl py-4 px-6 text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500/50 outline-none transition-all [color-scheme:dark] font-bold"
                />
              </div>
            </div>

            {/* CAMPOS: CUPOS LOGÍSTICOS */}
            <div className="bg-zinc-900/30 p-6 rounded-[2rem] border border-zinc-800/50 shadow-inner">
              <h4 className="text-[11px] font-black text-zinc-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-yellow-500 rounded-full"></span>
                Cupos Logísticos (Vacío = Sin Límite)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-zinc-500 uppercase ml-1 tracking-widest flex items-center gap-1"><span className="text-sm">🛡️</span> Mesas de Rol</label>
                  <input type="number" min="1" placeholder="Ej: 10" value={cupoRol} onChange={e => setCupoRol(e.target.value)} className="w-full bg-zinc-900/80 border border-zinc-800 rounded-xl py-3 px-4 text-white text-sm focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500/50 outline-none transition-all font-bold" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-zinc-500 uppercase ml-1 tracking-widest flex items-center gap-1"><span className="text-sm">👑</span> Juegos de Mesa</label>
                  <input type="number" min="1" placeholder="Ej: 5" value={cupoJuegos} onChange={e => setCupoJuegos(e.target.value)} className="w-full bg-zinc-900/80 border border-zinc-800 rounded-xl py-3 px-4 text-white text-sm focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500/50 outline-none transition-all font-bold" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-zinc-500 uppercase ml-1 tracking-widest flex items-center gap-1"><span className="text-sm">🗝️</span> Escape Rooms</label>
                  <input type="number" min="1" placeholder="Ej: 2" value={cupoEscape} onChange={e => setCupoEscape(e.target.value)} className="w-full bg-zinc-900/80 border border-zinc-800 rounded-xl py-3 px-4 text-white text-sm focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500/50 outline-none transition-all font-bold" />
                </div>
              </div>

              {/* AULAS DISPONIBLES */}
              <div className="bg-zinc-950/60 p-5 md:p-6 rounded-3xl border border-zinc-800 space-y-4 shadow-inner mt-4">
                <h3 className="text-[11px] font-black text-amber-500 uppercase tracking-widest flex items-center gap-2 mb-2">
                  <span>🚪</span> Aulas (Centro El Molino)
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-zinc-500 uppercase ml-1 tracking-widest flex items-center gap-1">Cantidad Máxima</label>
                    <input type="number" min="0" placeholder="Ej: 2" value={aulasDisponibles} onChange={e => setAulasDisponibles(e.target.value)} className="w-full bg-zinc-900/80 border border-zinc-800 rounded-xl py-3 px-4 text-white text-sm focus:border-amber-500 focus:ring-1 focus:ring-amber-500/50 outline-none transition-all font-bold" />
                  </div>
                </div>
              </div>
            </div>

            {/* BOTÓN DE ACCIÓN */}
            <button 
              type="submit" 
              className="group/btn relative mt-4 overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-purple-600 to-indigo-600 transition-all group-hover/btn:scale-105"></div>
              <div className="relative flex items-center justify-center gap-3 bg-transparent py-5 rounded-2xl font-black text-white text-sm uppercase tracking-[0.2em] shadow-xl transition-transform active:scale-95 border border-white/10">
                <span>⚔️</span> Forjar Evento <span>⚔️</span>
              </div>
            </button>
            
          </form>
        </div>
      </div>

    </div>
  );
}

export default CrearEvento;