import { useState, useEffect, useCallback } from 'react';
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

function CanalNotificacionesAdmin() {
  const [estado, setEstado] = useState({
    configurado: false,
    publicKey: '',
    totalSuscripciones: 0,
    misDispositivos: [],
    historial: []
  });
  const [cargando, setCargando] = useState(true);
  const [procesandoPush, setProcesandoPush] = useState(false);
  const [suscriptoAqui, setSuscriptoAqui] = useState(false);
  const [puedeInstalar, setPuedeInstalar] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [cuerpo, setCuerpo] = useState('');
  const [enviando, setEnviando] = useState(false);

  const instalada = esAppInstalada();
  const esIOS = esDispositivoIOS();
  const pushSoportado = soportaWebPush();

  const cargarEstado = useCallback(async () => {
    try {
      const res = await fetchProtegido('/api/push/estado');
      const data = await res.json();
      if (res.ok) {
        setEstado(data);
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error('Error cargando estado push:', err);
    } finally {
      setCargando(false);
    }
  }, []);

  const verificarSuscripcionLocal = useCallback(async () => {
    if (!pushSoportado) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (!reg) {
        setSuscriptoAqui(false);
        return;
      }
      const sub = await reg.pushManager.getSubscription();
      setSuscriptoAqui(Boolean(sub));
    } catch {
      setSuscriptoAqui(false);
    }
  }, [pushSoportado]);

  useEffect(() => {
    habilitarPWAParaAdmin().then(() => verificarSuscripcionLocal());
    cargarEstado();
    const unsub = suscribirEventoInstalacion(setPuedeInstalar);
    return unsub;
  }, [cargarEstado, verificarSuscripcionLocal]);

  const activarNotificaciones = async () => {
    if (!pushSoportado) {
      Swal.fire({
        title: 'Navegador no compatible',
        text: esIOS
          ? 'En iPhone primero debes tocar Compartir → "Agregar a pantalla de inicio" y abrir la app desde ese ícono.'
          : 'Este navegador no soporta notificaciones Web Push.',
        icon: 'info',
        background: '#09090b',
        color: '#fff'
      });
      return;
    }

    if (!estado.configurado || !estado.publicKey) {
      Swal.fire({
        title: 'Faltan claves VAPID',
        text: 'El servidor aún no tiene configuradas las variables VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY.',
        icon: 'warning',
        background: '#09090b',
        color: '#fff'
      });
      return;
    }

    setProcesandoPush(true);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== 'granted') {
        Swal.fire({
          title: 'Permiso denegado',
          text: 'Debes permitir las notificaciones en los ajustes del navegador para recibir alertas del Alto Mando.',
          icon: 'warning',
          background: '#09090b',
          color: '#fff'
        });
        return;
      }

      const reg = (await habilitarPWAParaAdmin()) || (await navigator.serviceWorker.ready);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(estado.publicKey)
        });
      }

      const res = await fetchProtegido('/api/push/suscribir', {
        method: 'POST',
        body: JSON.stringify({
          subscription: sub.toJSON(),
          dispositivo: `${detectarNombreDispositivo()}${instalada ? ' (App)' : ''}`
        })
      });
      const data = await res.json();

      if (res.ok) {
        setSuscriptoAqui(true);
        cargarEstado();
        Swal.fire({
          title: '🔔 ¡Canal Activado!',
          text: 'Este dispositivo recibirá notificaciones del Alto Mando incluso con la app cerrada.',
          icon: 'success',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#9333ea'
        });
      } else {
        Swal.fire({ title: 'Error', text: data.error || 'No se pudo activar.', icon: 'error', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      console.error('Error activando push:', err);
      Swal.fire({ title: 'Error', text: 'No se pudo completar la suscripción Push.', icon: 'error', background: '#09090b', color: '#fff' });
    } finally {
      setProcesandoPush(false);
    }
  };

  const desactivarNotificaciones = async () => {
    setProcesandoPush(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await fetchProtegido('/api/push/desuscribir', {
          method: 'POST',
          body: JSON.stringify({ endpoint: sub.endpoint })
        });
        await sub.unsubscribe();
      }
      setSuscriptoAqui(false);
      cargarEstado();
      Swal.fire({ title: 'Notificaciones desactivadas', icon: 'info', background: '#09090b', color: '#fff' });
    } catch (err) {
      console.error('Error desactivando push:', err);
    } finally {
      setProcesandoPush(false);
    }
  };

  const probarNotificacion = async () => {
    try {
      const res = await fetchProtegido('/api/push/probar', { method: 'POST' });
      const data = await res.json();
      Swal.fire({
        title: res.ok ? 'Prueba enviada' : 'Aviso',
        text: data.mensaje || data.error,
        icon: res.ok ? 'success' : 'warning',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#9333ea'
      });
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    }
  };

  const enviarDifusion = async (e) => {
    e.preventDefault();
    if (!titulo.trim() || !cuerpo.trim()) return;
    setEnviando(true);
    try {
      const res = await fetchProtegido('/api/push/canal-admins', {
        method: 'POST',
        body: JSON.stringify({ titulo: titulo.trim(), cuerpo: cuerpo.trim(), url: '/' })
      });
      const data = await res.json();
      if (res.ok) {
        setTitulo('');
        setCuerpo('');
        cargarEstado();
        Swal.fire({
          title: '📢 Aviso Difundido',
          text: data.mensaje,
          icon: 'success',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#9333ea'
        });
      } else {
        Swal.fire({ title: 'Error', text: data.error, icon: 'error', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setEnviando(false);
    }
  };

  const instalarApp = async () => {
    const res = await dispararInstalacionPWA();
    if (res?.outcome === 'unavailable') {
      Swal.fire({
        title: 'Cómo instalar la App',
        html: esIOS
          ? 'En Safari toca el botón <b>Compartir (↑)</b> y selecciona <b>"Agregar a pantalla de inicio"</b>.'
          : 'Abre el menú de tu navegador (<b>⋮</b>) y selecciona <b>"Instalar aplicación"</b> o <b>"Agregar a pantalla principal"</b>.',
        icon: 'info',
        background: '#09090b',
        color: '#fff'
      });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <h3 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tighter">
            🔔 Canal de Notificaciones & App (Beta Admin)
          </h3>
          <p className="text-xs text-zinc-400 mt-1">
            Acceso exclusivo para Administradores y Superadmin. En la App móvil instalada, La Cripta se omite automáticamente.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 px-4 py-2.5 rounded-2xl shrink-0">
          <span className={`w-2.5 h-2.5 rounded-full ${estado.configurado ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
          <span className="text-[11px] font-black uppercase tracking-widest text-zinc-300">
            {cargando ? 'Consultando...' : `${estado.totalSuscripciones} dispositivo(s) conectados`}
          </span>
        </div>
      </div>

      {/* Tarjetas de App y Suscripción */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Instalación de App */}
        <div className="bg-zinc-950/70 border border-purple-500/20 rounded-3xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-black uppercase tracking-widest text-purple-400">📲 App Móvil (PWA)</span>
              {instalada && (
                <span className="text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  ✅ Instalada
                </span>
              )}
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {instalada
                ? 'Estás ejecutando Rol La Pampa como aplicación instalada. El módulo de La Cripta queda oculto automáticamente para una experiencia más liviana en celular.'
                : 'Instala Rol La Pampa en tu celular sin pasar por tiendas. Solo los usuarios con rango Admin o Superadmin ven esta opción por ahora.'}
            </p>
            {esIOS && !instalada && (
              <p className="text-xs text-amber-400/90 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 mt-3">
                🍎 <b>iPhone / iPad:</b> Toca <b>Compartir (↑)</b> → <b>"Agregar a pantalla de inicio"</b> y luego abre la app desde el ícono para activar las notificaciones.
              </p>
            )}
          </div>

          {!instalada && (
            <button
              type="button"
              onClick={instalarApp}
              className="w-full py-3.5 px-5 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-widest transition-all shadow-lg shadow-purple-900/30"
            >
              {puedeInstalar ? '📲 Instalar App en este dispositivo' : '📲 Ver cómo instalar en este dispositivo'}
            </button>
          )}
        </div>

        {/* 2. Suscripción Push de este dispositivo */}
        <div className="bg-zinc-950/70 border border-emerald-500/20 rounded-3xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-black uppercase tracking-widest text-emerald-400">🔔 Alertas en este dispositivo</span>
              <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full border ${suscriptoAqui ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>
                {suscriptoAqui ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Recibirás alertas push automáticas cuando llegue un mensaje al <b>Buzón</b>, una <b>Petición de DM</b> o un aviso manual del canal de Alto Mando, incluso con el navegador cerrado.
            </p>
            {!estado.configurado && !cargando && (
              <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 mt-3">
                ⚠️ Faltan configurar <code>VAPID_PUBLIC_KEY</code> y <code>VAPID_PRIVATE_KEY</code> en las variables de entorno del servidor.
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            {!suscriptoAqui ? (
              <button
                type="button"
                disabled={procesandoPush || !estado.configurado}
                onClick={activarNotificaciones}
                className="flex-1 py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-xs uppercase tracking-widest transition-all"
              >
                {procesandoPush ? 'Activando...' : '🔔 Activar Notificaciones'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={probarNotificacion}
                  className="flex-1 py-3.5 px-5 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-emerald-400 border border-emerald-500/30 font-black text-xs uppercase tracking-widest transition-all"
                >
                  🧪 Enviarme Prueba
                </button>
                <button
                  type="button"
                  disabled={procesandoPush}
                  onClick={desactivarNotificaciones}
                  className="py-3.5 px-5 rounded-2xl bg-zinc-900 hover:bg-red-950/60 text-zinc-400 hover:text-red-400 border border-zinc-800 hover:border-red-500/30 font-black text-xs uppercase tracking-widest transition-all"
                >
                  🔕 Desactivar
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Enviar Aviso Manual al Canal de Admins */}
      <form onSubmit={enviarDifusion} className="bg-zinc-950/70 border border-zinc-800 rounded-3xl p-6 space-y-4">
        <h4 className="text-sm font-black uppercase tracking-widest text-white">
          📢 Enviar Aviso al Canal de Administradores
        </h4>
        <div className="grid grid-cols-1 gap-4">
          <input
            type="text"
            maxLength={140}
            required
            placeholder="Título del aviso (ej: Reunión previa al Molino)"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 focus:border-purple-500 rounded-2xl px-4 py-3 text-sm text-white outline-none"
          />
          <textarea
            rows={3}
            maxLength={400}
            required
            placeholder="Escribe el mensaje que llegará como notificación push a todos los admins suscriptos..."
            value={cuerpo}
            onChange={(e) => setCuerpo(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 focus:border-purple-500 rounded-2xl px-4 py-3 text-sm text-white outline-none resize-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={enviando || !estado.configurado}
            className="py-3 px-6 rounded-2xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-black text-xs uppercase tracking-widest transition-all"
          >
            {enviando ? 'Enviando...' : '🚀 Difundir al Alto Mando'}
          </button>
        </div>
      </form>

      {/* 4. Historial reciente del canal */}
      <div className="bg-zinc-950/70 border border-zinc-800 rounded-3xl p-6">
        <h4 className="text-sm font-black uppercase tracking-widest text-zinc-300 mb-4">
          📜 Últimos Avisos del Canal
        </h4>
        {estado.historial.length === 0 ? (
          <p className="text-xs text-zinc-500 italic">Todavía no se enviaron avisos por este canal.</p>
        ) : (
          <div className="space-y-3">
            {estado.historial.map((item) => (
              <div key={item.id} className="bg-zinc-900/70 border border-zinc-800/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{item.titulo}</p>
                  <p className="text-xs text-zinc-400 mt-0.5 break-words">{item.cuerpo}</p>
                  <p className="text-[10px] text-zinc-500 uppercase tracking-wider mt-1.5">
                    Por {item.enviado_por_nombre} • {new Date(item.created_at).toLocaleString('es-AR')}
                  </p>
                </div>
                <span className="shrink-0 self-start sm:self-center text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
                  {item.enviados_ok}/{item.destinatarios} entregadas
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default CanalNotificacionesAdmin;
