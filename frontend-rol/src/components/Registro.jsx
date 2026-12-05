import { useState } from 'react';
import Swal from 'sweetalert2'; 
import LogoSVG from '../assets/Logo.svg';
import { PROVINCIAS_ARGENTINAS, LISTA_PROVINCIAS } from '../utils/provinciasArgentinas';

function Registro({ irALogin, clubActivo, clubes = [] }) {
  const [nombre, setNombre] = useState('');
  const [nombreCompleto, setNombreCompleto] = useState(''); // ✨ NUEVO ESTADO
  const [email, setEmail] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);

  // 📧 Estado para el paso de verificación de correo (código de 6 dígitos)
  const [pasoVerificacion, setPasoVerificacion] = useState(false);
  const [emailPendiente, setEmailPendiente] = useState('');
  const [codigoVerificacion, setCodigoVerificacion] = useState('');
  const [verificando, setVerificando] = useState(false);
  const [reenviando, setReenviando] = useState(false);

  // 🏛️ Selector progresivo: TODAS las Provincias de Argentina → Localidades de la provincia (→ Sede Base)
  const clubesActivos = (clubes || []).filter(c => c.activo !== 0);
  const provinciasDisponibles = [...new Set([
    ...LISTA_PROVINCIAS,
    ...clubesActivos.map(c => c.provincia).filter(Boolean)
  ])].sort();

  const [provinciaSeleccionada, setProvinciaSeleccionada] = useState('');
  const [ciudadSeleccionada, setCiudadSeleccionada] = useState('');
  const [ciudadManual, setCiudadManual] = useState('');
  const [clubId, setClubId] = useState(clubesActivos[0]?.id || 1);

  const ciudadesDeProvincia = provinciaSeleccionada
    ? [...new Set([
        ...(PROVINCIAS_ARGENTINAS[provinciaSeleccionada] || []),
        ...clubesActivos
          .filter(c => (c.provincia || '').toLowerCase() === provinciaSeleccionada.toLowerCase())
          .map(c => c.ciudad)
          .filter(Boolean)
      ])].sort()
    : [];

  const ciudadFinal = ciudadSeleccionada === '__otra__' ? ciudadManual.trim() : ciudadSeleccionada;

  const clubesEnCiudad = provinciaSeleccionada && ciudadFinal
    ? clubesActivos.filter(
        c => (c.provincia || '').toLowerCase() === provinciaSeleccionada.toLowerCase() &&
             (c.ciudad || '').toLowerCase() === ciudadFinal.toLowerCase()
      )
    : [];

  const clubesEnProvincia = provinciaSeleccionada
    ? clubesActivos.filter(c => (c.provincia || '').toLowerCase() === provinciaSeleccionada.toLowerCase())
    : [];

  const manejarCambioProvincia = (nuevaProv) => {
    setProvinciaSeleccionada(nuevaProv);
    setCiudadSeleccionada('');
    setCiudadManual('');
    const sedesProv = clubesActivos.filter(c => (c.provincia || '').toLowerCase() === nuevaProv.toLowerCase());
    setClubId(sedesProv.length > 0 ? sedesProv[0].id : (clubesActivos[0]?.id || 1));
  };

  const manejarCambioCiudad = (nuevaCiudad) => {
    setCiudadSeleccionada(nuevaCiudad);
    if (nuevaCiudad !== '__otra__') setCiudadManual('');
    const sedesCiudad = clubesActivos.filter(
      c => (c.provincia || '').toLowerCase() === provinciaSeleccionada.toLowerCase() &&
           (c.ciudad || '').toLowerCase() === nuevaCiudad.toLowerCase()
    );
    if (sedesCiudad.length > 0) {
      setClubId(sedesCiudad[0].id);
    } else if (clubesEnProvincia.length > 0) {
      setClubId(clubesEnProvincia[0].id);
    } else {
      setClubId(clubesActivos[0]?.id || 1);
    }
  };

  const manejarVerificarCodigo = async (e) => {
    e.preventDefault();
    if (!codigoVerificacion.trim()) return;
    setVerificando(true);
    try {
      const res = await fetch('/api/verificar-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailPendiente, codigo: codigoVerificacion.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        Swal.fire({
          title: '✅ ¡Cuenta Verificada!',
          text: data.mensaje || 'Ya podés iniciar sesión en el gremio.',
          icon: 'success',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#10b981',
          willClose: () => { if (irALogin) irALogin(); }
        });
      } else {
        Swal.fire({ title: 'Código inválido', text: data.error || 'Revisá el código e intentá de nuevo.', icon: 'warning', background: '#09090b', color: '#fff' });
      }
    } catch {
      Swal.fire({ title: 'Error de conexión', text: 'No se pudo verificar el código.', icon: 'error', background: '#09090b', color: '#fff' });
    } finally {
      setVerificando(false);
    }
  };

  const manejarReenviarCodigo = async () => {
    setReenviando(true);
    try {
      const res = await fetch('/api/reenviar-verificacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailPendiente })
      });
      const data = await res.json();
      Swal.fire({
        title: res.ok ? '📧 Código reenviado' : 'Aviso',
        text: data.mensaje || data.error,
        icon: res.ok ? 'info' : 'warning',
        background: '#09090b',
        color: '#fff'
      });
    } catch {
      Swal.fire({ title: 'Error', text: 'No pudimos reenviar el código.', icon: 'error', background: '#09090b', color: '#fff' });
    } finally {
      setReenviando(false);
    }
  };

  const calcularEdad = (fecha) => {
    if (!fecha) return null;
    const hoy = new Date();
    const nac = new Date(fecha);
    let e = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) {
      e--;
    }
    return isNaN(e) ? null : e;
  };

  const edadCalculada = calcularEdad(fechaNacimiento); 

  const manejarRegistro = async (e) => {
    e.preventDefault();
    
    // ✨ VALIDACIÓN DE FECHA DE NACIMIENTO
    if (!fechaNacimiento) {
      Swal.fire({
        title: 'Fecha de Nacimiento Requerida',
        text: 'Debes ingresar tu fecha de nacimiento obligatoria para clasificar el acceso a mesas (+18 o menores).',
        icon: 'warning',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#f59e0b'
      });
      return;
    }

    if (edadCalculada === null || edadCalculada < 6 || edadCalculada > 110) {
      Swal.fire({
        title: 'Fecha No Válida',
        text: 'Por favor ingresa una fecha de nacimiento válida (edad entre 6 y 110 años).',
        icon: 'warning',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#f59e0b'
      });
      return;
    }

    if (!provinciaSeleccionada || !ciudadFinal) {
      Swal.fire({
        title: 'Ubicación Requerida',
        text: 'Por favor seleccioná tu provincia y localidad.',
        icon: 'warning',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#f59e0b'
      });
      return;
    }

    // ✨ VALIDACIÓN DE CONTRASEÑA EN EL FRONTEND
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&._-]{8,}$/;
    if (!passwordRegex.test(password)) {
      Swal.fire({
        title: '¡Magia de Protección Débil!',
        text: 'Tu contraseña debe tener al menos 8 runas (caracteres), incluyendo una mayúscula, una minúscula y un número.',
        icon: 'warning',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#f59e0b',
        customClass: {
          popup: 'border border-amber-500/30 rounded-[2rem]'
        }
      });
      return; // Detenemos el envío al servidor
    }

    Swal.fire({
      title: 'Tu nombre está siendo registrado...',
      text: 'Los escribas te están registrando en el Gremio.',
      background: '#09090b',
      color: '#fff',
      allowOutsideClick: false,
      customClass: {
        popup: 'border border-zinc-800 rounded-[2rem]'
      },
      didOpen: () => {
        Swal.showLoading();
      }
    });

    try {
      // ✨ RUTA RELATIVA: Ahora los escribas envían el registro de forma local
      const res = await fetch('/api/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // ✨ INCLUIMOS nombre_completo Y fecha_nacimiento EN EL ENVÍO
        body: JSON.stringify({
          nombre,
          nombre_completo: nombreCompleto,
          email,
          password,
          fecha_nacimiento: fechaNacimiento,
          provincia: provinciaSeleccionada,
          ciudad: ciudadFinal,
          club_id: clubId || 1
        })
      });
      
      const datos = await res.json();
      Swal.close();

      if (res.ok) {
        if (datos.requiere_verificacion) {
          setEmailPendiente(datos.email || email);
          setPasoVerificacion(true);
          Swal.fire({
            title: '📧 ¡Revisá tu Correo!',
            text: datos.mensaje || 'Te enviamos un código de 6 dígitos para activar tu cuenta.',
            icon: 'info',
            background: '#09090b',
            color: '#fff',
            confirmButtonColor: '#10b981'
          });
        } else {
          Swal.fire({
            title: '¡Aventurero Aceptado!',
            text: 'Tu ficha ha sido creada. Prepárate para entrar a la taberna.',
            icon: 'success',
            background: '#09090b',
            color: '#fff',
            confirmButtonColor: '#10b981', 
            timer: 2000, 
            timerProgressBar: true,
            customClass: {
              popup: 'border border-emerald-500/30 rounded-[2rem] shadow-[0_0_30px_rgba(16,185,129,0.1)]'
            },
            willClose: () => {
              if(irALogin) irALogin();
            }
          });
        }
        
        setNombre(''); setNombreCompleto(''); setEmail(''); setPassword('');
        
      } else {
        Swal.fire({
          title: 'Rechazo del Gremio',
          text: datos.error || 'Error en el registro',
          icon: 'warning',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#f59e0b',
          customClass: {
            popup: 'border border-amber-500/30 rounded-[2rem]'
          }
        });
      }
    } catch (error) {
      Swal.close();
      Swal.fire({
        title: 'Error de Magia Oscura',
        text: 'No pudimos conectar con los servidores centrales.',
        icon: 'error',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#ef4444',
        customClass: {
          popup: 'border border-red-500/30 rounded-[2rem]'
        }
      });
    }
  };

  return (
    <div className="w-full flex flex-col items-center justify-center py-2 animate-in fade-in zoom-in-95 duration-700">
      
      {/* 🛡️ ESCUDO DEL GREMIO (Añadido para consistencia con Login) */}
      <div className="mb-6 md:mb-8 flex flex-col items-center group text-center">
        <div className="relative w-20 h-20 md:w-24 md:h-24 mb-4">
            <div className="absolute inset-0 bg-emerald-500/20 blur-2xl rounded-full group-hover:bg-emerald-500/40 transition-all duration-500"></div>
            <img 
                src={LogoSVG} 
                alt="Logo Gremio" 
                className="w-full h-full object-contain relative z-10 drop-shadow-[0_0_10px_rgba(16,185,129,0.5)] transition-transform group-hover:scale-110 duration-500" 
            />
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tighter italic">
            Asociación de Rol <span className="text-emerald-500">{clubActivo?.id === 'todos' ? 'Argentina' : (clubActivo?.nombre?.replace(/Asociación de Rol\s*/i, '') || 'La Pampa')}</span>
        </h1>
        <p className="text-zinc-500 text-[9px] md:text-[10px] font-black tracking-[0.4em] uppercase mt-2">
            Portal de Crónicas y Aventuras
        </p>
      </div>

      <div className="w-full max-w-md bg-zinc-900/50 backdrop-blur-xl border border-zinc-800 p-6 sm:p-8 md:p-10 rounded-[2rem] md:rounded-[2.5rem] shadow-2xl relative overflow-hidden">
        
        {/* Efectos de luz interna */}
        <div className="absolute -top-20 -left-20 w-40 h-40 bg-emerald-500/5 blur-[80px] rounded-full pointer-events-none"></div>
        <div className="absolute -bottom-20 -right-20 w-40 h-40 bg-emerald-500/5 blur-[80px] rounded-full pointer-events-none"></div>

        <h2 className="text-xs md:text-sm font-black text-zinc-400 mb-8 md:mb-10 text-center uppercase tracking-[0.2em] md:tracking-[0.3em] border-b border-zinc-800 pb-4">
            {pasoVerificacion ? '📧 Verificar Correo Electrónico' : 'Forjar Nueva Identidad'}
        </h2>

        {pasoVerificacion ? (
          <form onSubmit={manejarVerificarCodigo} className="space-y-6 relative z-10 text-center">
            <p className="text-xs md:text-sm text-zinc-300 leading-relaxed">
              Enviamos un código de 6 dígitos a <b className="text-emerald-400 break-all">{emailPendiente}</b>. Ingresalo abajo para activar tu cuenta.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="000000"
              value={codigoVerificacion}
              onChange={(e) => setCodigoVerificacion(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
              className="w-full bg-zinc-950 border border-emerald-500/40 rounded-2xl py-4 px-5 text-center text-2xl font-mono font-black tracking-[0.4em] text-emerald-400 placeholder-zinc-700 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={verificando || codigoVerificacion.length !== 6}
              className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-xs uppercase tracking-[0.2em] transition-all"
            >
              {verificando ? 'Verificando...' : '✅ Activar Mi Cuenta'}
            </button>
            <div className="flex flex-col gap-3 pt-4 border-t border-zinc-800/60">
              <button
                type="button"
                disabled={reenviando}
                onClick={manejarReenviarCodigo}
                className="text-[11px] font-bold text-amber-400 hover:text-amber-300 uppercase tracking-widest disabled:opacity-40"
              >
                {reenviando ? 'Reenviando...' : '🔄 No llegó el correo — Reenviar código'}
              </button>
              <button
                type="button"
                onClick={irALogin}
                className="text-[10px] text-zinc-500 hover:text-emerald-400 font-bold uppercase tracking-widest"
              >
                Volver al inicio de sesión
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={manejarRegistro} className="space-y-6 md:space-y-8 relative z-10">
          
          {/* NICKNAME / NOMBRE DE HÉROE */}
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-emerald-500/70 uppercase tracking-widest ml-1 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
              Apodo del Héroe (Nickname)
            </label>
            <input 
              type="text" 
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl md:rounded-2xl py-3.5 md:py-4 px-4 md:px-5 text-white placeholder-zinc-700 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner font-bold text-sm md:text-base"
              placeholder="Ej: Sterbern"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          </div>

          {/* ✨ NOMBRE COMPLETO (NUEVO CAMPO) */}
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-emerald-500/70 uppercase tracking-widest ml-1 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              Nombre Real Completo
            </label>
            <input 
              type="text" 
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl md:rounded-2xl py-3.5 md:py-4 px-4 md:px-5 text-white placeholder-zinc-700 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner italic text-sm md:text-base"
              placeholder="Ej: Víctor Lastre"
              value={nombreCompleto}
              onChange={(e) => setNombreCompleto(e.target.value)}
              required
            />
          </div>

          {/* ✨ FECHA DE NACIMIENTO (REQUISITO OBLIGATORIO) */}
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-emerald-500/70 uppercase tracking-widest ml-1 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                Fecha de Nacimiento
              </span>
              {edadCalculada !== null && (
                <span className={`text-[11px] font-black px-2 py-0.5 rounded-md border ${
                  edadCalculada >= 18 
                    ? 'text-purple-400 bg-purple-500/10 border-purple-500/30' 
                    : 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30'
                }`}>
                  {edadCalculada} años {edadCalculada >= 18 ? '🔞 (+18)' : '🧒 (Menor)'}
                </span>
              )}
            </label>
            <input 
              type="date" 
              max={new Date().toISOString().split('T')[0]}
              min="1920-01-01"
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl md:rounded-2xl py-3.5 md:py-4 px-4 md:px-5 text-white placeholder-zinc-700 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner font-mono text-sm md:text-base [color-scheme:dark]"
              value={fechaNacimiento}
              onChange={(e) => setFechaNacimiento(e.target.value)}
              required
            />
          </div>

          {/* 🏛️ SELECTOR PROGRESIVO: PROVINCIA → LOCALIDAD/CIUDAD (→ SEDE) */}
          {clubesActivos.length > 0 && (
            <div className="space-y-3 bg-zinc-950/60 border border-emerald-500/20 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[10px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                  <span>🏛️</span> Tu Ubicación / Sede Base
                </label>
                <span className="text-[9px] text-zinc-500 font-bold">Podrás visitar otras sedes</span>
              </div>

              {/* 1. PROVINCIA */}
              <div className="space-y-1.5">
                <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Provincia</span>
                <select
                  value={provinciaSeleccionada}
                  onChange={(e) => manejarCambioProvincia(e.target.value)}
                  required
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-3 px-4 text-white font-bold text-xs md:text-sm outline-none focus:border-emerald-500 transition-all cursor-pointer"
                >
                  <option value="">-- Seleccioná tu provincia --</option>
                  {provinciasDisponibles.map(prov => (
                    <option key={prov} value={prov}>{prov}</option>
                  ))}
                </select>
              </div>

              {/* 2. LOCALIDAD / CIUDAD (todas las de la provincia seleccionada) */}
              {provinciaSeleccionada && (
                <div className="space-y-1.5 animate-in fade-in duration-300">
                  <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Localidad / Ciudad</span>
                  <select
                    value={ciudadSeleccionada}
                    onChange={(e) => manejarCambioCiudad(e.target.value)}
                    required
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-3 px-4 text-white font-bold text-xs md:text-sm outline-none focus:border-emerald-500 transition-all cursor-pointer"
                  >
                    <option value="">-- Seleccioná tu localidad --</option>
                    {ciudadesDeProvincia.map(ciud => (
                      <option key={ciud} value={ciud}>📍 {ciud}</option>
                    ))}
                    <option value="__otra__">✏️ Otra localidad (escribir manualmente)</option>
                  </select>
                </div>
              )}

              {ciudadSeleccionada === '__otra__' && (
                <div className="space-y-1.5 animate-in fade-in duration-300">
                  <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Escribí tu localidad</span>
                  <input
                    type="text"
                    value={ciudadManual}
                    onChange={(e) => setCiudadManual(e.target.value)}
                    placeholder="Ej: Toay, Eduardo Castex..."
                    required
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-3 px-4 text-white font-bold text-xs md:text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {/* 3. SEDE ASOCIADA */}
              {ciudadFinal && clubesEnCiudad.length > 1 && (
                <div className="space-y-1.5 animate-in fade-in duration-300">
                  <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">Sede / Comunidad</span>
                  <select
                    value={clubId || ''}
                    onChange={(e) => setClubId(Number(e.target.value))}
                    required
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-3 px-4 text-white font-bold text-xs md:text-sm outline-none focus:border-emerald-500 transition-all cursor-pointer"
                  >
                    {clubesEnCiudad.map(c => (
                      <option key={c.id} value={c.id}>🏛️ {c.nombre}</option>
                    ))}
                  </select>
                </div>
              )}

              {ciudadFinal && clubesEnCiudad.length === 1 && (
                <div className="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3.5 py-2.5 font-bold flex items-center gap-2 animate-in fade-in duration-300">
                  <span>🏛️</span>
                  <span className="truncate">Sede local: {clubesEnCiudad[0].nombre}</span>
                </div>
              )}

              {ciudadFinal && clubesEnCiudad.length === 0 && clubesActivos.length > 0 && (
                <div className="space-y-1.5 animate-in fade-in duration-300">
                  <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest ml-1">
                    {clubesEnProvincia.length > 0 ? 'Sede Regional en tu Provincia' : 'Sede Base de Referencia'}
                  </span>
                  <select
                    value={clubId || ''}
                    onChange={(e) => setClubId(Number(e.target.value))}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-3 px-4 text-white font-bold text-xs md:text-sm outline-none focus:border-emerald-500 transition-all cursor-pointer"
                  >
                    {(clubesEnProvincia.length > 0 ? clubesEnProvincia : clubesActivos).map(c => (
                      <option key={c.id} value={c.id}>
                        🏛️ {c.nombre}{c.ciudad ? ` (${c.ciudad})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* EMAIL */}
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-emerald-500/70 uppercase tracking-widest ml-1 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              Correo Electrónico
            </label>
            <input 
              type="email" 
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl md:rounded-2xl py-3.5 md:py-4 px-4 md:px-5 text-white placeholder-zinc-700 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner font-mono text-sm md:text-base"
              placeholder="aventurero@gremio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {/* CONTRASEÑA */}
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-emerald-500/70 uppercase tracking-widest ml-1 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              Contraseña Segura
            </label>
            <div className="relative">
              <input 
                type={mostrarPassword ? "text" : "password"} 
                className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl md:rounded-2xl py-3.5 md:py-4 pl-4 md:pl-5 pr-12 md:pr-14 text-white placeholder-zinc-700 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner text-sm md:text-base"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setMostrarPassword(!mostrarPassword)}
                className="absolute right-3 md:right-4 top-1/2 -translate-y-1/2 text-lg md:text-xl opacity-40 hover:opacity-100 transition-opacity focus:outline-none"
                title={mostrarPassword ? "Ocultar runas" : "Revelar runas"}
              >
                {mostrarPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          {/* BOTÓN SUBMIT */}
          <button 
            type="submit" 
            className="group relative w-full overflow-hidden rounded-xl md:rounded-2xl mt-4"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-600 to-teal-600 group-hover:scale-105 transition-transform duration-500"></div>
            <div className="relative py-4 md:py-5 font-black text-white text-[10px] md:text-xs uppercase tracking-[0.2em] md:tracking-[0.3em] transition-all active:scale-95 flex items-center justify-center gap-3">
                <span className="text-sm md:text-base">📜</span> Sellar Contrato
            </div>
          </button>

          <div className="mt-8 md:mt-10 text-center relative z-10 border-t border-zinc-800/50 pt-6 md:pt-8 space-y-3">
              <button 
                type="button" 
                onClick={irALogin}
                className="text-[9px] md:text-[10px] text-zinc-500 hover:text-emerald-400 font-bold uppercase tracking-widest transition-colors block mx-auto"
              >
                  ¿Ya eres miembro? Volver al Portal
              </button>
              <a href="/privacidad" target="_blank" rel="noreferrer" className="text-[10px] text-zinc-500 hover:text-zinc-300 underline underline-offset-4 inline-block">
                Política de Privacidad
              </a>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}

export default Registro;