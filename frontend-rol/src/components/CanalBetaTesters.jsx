import React, { useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import { io } from 'socket.io-client';
import { fetchProtegido } from '../utils/api';
import AvatarUsuario from './AvatarUsuario';
import NombreConMarco from './NombreConMarco';

const PLANTILLA_AGRADECIMIENTO = {
  titulo: '🎉 ¡7 días de Beta! Gracias por ayudarnos a forjar la App',
  mensaje:
    '¡Hola Pioneros de Rol La Pampa! 🎲📱\n\nYa cumplimos nuestra primera semana de prueba beta en Google Play y todo viene funcionando de diez gracias a ustedes.\n\nEste mensaje también inaugura nuestro primer Canal de Comunicación interno. Por favor tocá el botón "Confirmar Lectura" acá abajo para validar que te llegó bien y probar las confirmaciones en tiempo real.\n\n¡Gracias por el aguante, nos vemos en las mesas!',
};

export default function CanalBetaTesters({ usuarioLogueado }) {
  const [mensajes, setMensajes] = useState([]);
  const [testers, setTesters] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [titulo, setTitulo] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [enviarPush, setEnviarPush] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [confirmandoId, setConfirmandoId] = useState(null);

  const esAdmin = usuarioLogueado?.rol === 'admin' || usuarioLogueado?.rol === 'superadmin';

  const cargarCanal = async () => {
    try {
      const res = await fetchProtegido('/api/canales/beta-testers');
      if (res.ok) {
        const data = await res.json();
        setMensajes(Array.isArray(data.mensajes) ? data.mensajes : []);
        setTesters(Array.isArray(data.testers) ? data.testers : []);
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error('Error cargando Canal Beta:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarCanal();
    const socket = io('/', { path: '/api/socket.io' });
    socket.on('actualizacion-canales', () => {
      cargarCanal();
    });
    return () => socket.disconnect();
  }, []);

  const cargarPlantilla = () => {
    setTitulo(PLANTILLA_AGRADECIMIENTO.titulo);
    setMensaje(PLANTILLA_AGRADECIMIENTO.mensaje);
  };

  const publicarMensaje = async (e) => {
    e.preventDefault();
    if (!titulo.trim() || !mensaje.trim()) {
      return Swal.fire({
        title: 'Faltan datos',
        text: 'Escribí un título y un mensaje para el canal.',
        icon: 'warning',
        background: '#09090b',
        color: '#fff',
      });
    }

    setEnviando(true);
    try {
      const res = await fetchProtegido('/api/canales/beta-testers/mensajes', {
        method: 'POST',
        body: JSON.stringify({ titulo, mensaje, enviar_push: enviarPush }),
      });
      const data = await res.json();
      if (res.ok) {
        setTitulo('');
        setMensaje('');
        await cargarCanal();
        Swal.fire({
          title: '📡 ¡Mensaje enviado al Canal Beta!',
          text: enviarPush
            ? `Publicado correctamente. Notificaciones push enviadas: ${data.push_enviados || 0}.`
            : 'Publicado en el canal.',
          icon: 'success',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#06b6d4',
        });
      } else {
        Swal.fire({ title: 'Error', text: data.error || 'No se pudo publicar.', icon: 'error', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setEnviando(false);
    }
  };

  const confirmarLectura = async (mensajeId) => {
    setConfirmandoId(mensajeId);
    try {
      const res = await fetchProtegido(`/api/canales/mensajes/${mensajeId}/confirmar`, {
        method: 'POST',
      });
      if (res.ok) {
        await cargarCanal();
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: '¡Confirmación registrada! Gracias por probar el canal',
          showConfirmButton: false,
          timer: 2600,
          background: '#09090b',
          color: '#fff',
        });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setConfirmandoId(null);
    }
  };

  const eliminarMensaje = async (mensajeId) => {
    const ok = await Swal.fire({
      title: '¿Eliminar mensaje del canal?',
      text: 'También se borrarán las confirmaciones asociadas a este aviso.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#ef4444',
    });
    if (!ok.isConfirmed) return;

    try {
      const res = await fetchProtegido(`/api/canales/mensajes/${mensajeId}`, { method: 'DELETE' });
      if (res.ok) cargarCanal();
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    }
  };

  const formatearFecha = (f) => {
    try {
      return new Date(f).toLocaleString('es-AR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 md:py-8 pb-24 animate-in fade-in duration-500">
      {/* Encabezado */}
      <div className="bg-gradient-to-br from-cyan-950/40 via-zinc-900/90 to-indigo-950/40 border border-cyan-500/30 rounded-[2rem] p-6 sm:p-8 mb-8 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.25em] text-cyan-300 bg-cyan-500/15 border border-cyan-400/30 px-3 py-1 rounded-full mb-3">
              📡 Canal Experimental · Solo Pioneros
            </span>
            <h1 className="text-2xl sm:text-4xl font-black text-white uppercase italic tracking-tight">
              Canal de Prueba Beta
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 max-w-xl">
              Espacio exclusivo para los testers de la App de Rol La Pampa en Google Play. Acá probamos los futuros canales oficiales y las confirmaciones de lectura en tiempo real.
            </p>
          </div>
          <div className="bg-zinc-950/80 border border-cyan-500/30 rounded-2xl px-4 py-3 text-center shrink-0">
            <div className="text-2xl font-black text-cyan-300">{testers.length}</div>
            <div className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Pioneros Beta</div>
          </div>
        </div>
      </div>

      {/* Compositor para Admins */}
      {esAdmin && (
        <form
          onSubmit={publicarMensaje}
          className="bg-zinc-900/70 border border-zinc-800 rounded-[2rem] p-5 sm:p-7 mb-8 space-y-4 shadow-xl"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm sm:text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
              ✉️ Publicar aviso en el Canal Beta
            </h2>
            <button
              type="button"
              onClick={cargarPlantilla}
              className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-400/40 text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer"
            >
              🎉 Cargar mensaje de agradecimiento
            </button>
          </div>

          <input
            type="text"
            placeholder="Título del comunicado..."
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            maxLength={200}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white font-bold focus:outline-none focus:border-cyan-500 transition-colors"
          />

          <textarea
            rows={5}
            placeholder="Escribí el mensaje para los testers..."
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-cyan-500 transition-colors resize-y"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <label className="flex items-center gap-2.5 text-xs text-zinc-300 font-bold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enviarPush}
                onChange={(e) => setEnviarPush(e.target.checked)}
                className="w-4 h-4 accent-cyan-500 rounded"
              />
              🔔 Enviar también notificación Push a todos los Beta Testers
            </label>

            <button
              type="submit"
              disabled={enviando}
              className="px-6 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-cyan-900/30 transition-all cursor-pointer"
            >
              {enviando ? 'Enviando...' : '📡 Enviar al Canal Beta'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de mensajes del canal */}
      {cargando ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-cyan-500/20 border-t-cyan-400 rounded-full animate-spin" />
        </div>
      ) : mensajes.length === 0 ? (
        <div className="text-center py-16 bg-zinc-900/40 border border-dashed border-zinc-800 rounded-[2rem]">
          <span className="text-4xl block mb-3">📡</span>
          <p className="text-zinc-400 font-bold text-sm">Todavía no hay comunicados en el Canal Beta.</p>
          {esAdmin && (
            <p className="text-zinc-500 text-xs mt-1">
              Usá el botón <span className="text-cyan-400 font-bold">"🎉 Cargar mensaje de agradecimiento"</span> arriba para enviar el primero.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {mensajes.map((m) => {
            const totalBase = Math.max(testers.length, m.total_confirmados || 0, 1);
            const porcentaje = Math.min(100, Math.round(((m.total_confirmados || 0) / totalBase) * 100));
            const idsConfirmados = new Set((m.confirmados || []).map((c) => Number(c.usuario_id)));
            const faltan = testers.filter((t) => !idsConfirmados.has(Number(t.id)));

            return (
              <article
                key={m.id}
                className="bg-zinc-900/70 border border-zinc-800 rounded-[2rem] p-5 sm:p-7 shadow-xl space-y-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                      {m.titulo}
                    </h3>
                    <p className="text-[11px] text-zinc-500 font-bold mt-1">
                      Por <span className="text-cyan-400">{m.autor_nombre || 'Alto Mando'}</span> · {formatearFecha(m.creado_en)}
                    </p>
                  </div>
                  {esAdmin && (
                    <button
                      type="button"
                      onClick={() => eliminarMensaje(m.id)}
                      className="text-zinc-600 hover:text-red-400 p-2 rounded-xl hover:bg-red-500/10 transition-colors shrink-0"
                      title="Eliminar mensaje"
                    >
                      🗑️
                    </button>
                  )}
                </div>

                <p className="text-sm sm:text-base text-zinc-200 whitespace-pre-line leading-relaxed bg-zinc-950/60 border border-zinc-800/70 rounded-2xl p-4 sm:p-5">
                  {m.mensaje}
                </p>

                {/* Botón de confirmación */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                  {m.ya_confirme ? (
                    <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-black uppercase tracking-wider">
                      ✅ Lectura confirmada — ¡Gracias por probar el canal!
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={confirmandoId === m.id}
                      onClick={() => confirmarLectura(m.id)}
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-cyan-900/40 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {confirmandoId === m.id ? 'Confirmando...' : '✅ Confirmar Lectura / Recibido'}
                    </button>
                  )}

                  <div className="text-right">
                    <div className="text-xs font-black text-cyan-300">
                      {m.total_confirmados} / {testers.length} testers confirmaron ({porcentaje}%)
                    </div>
                    <div className="w-44 h-2 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800 mt-1.5 ml-auto">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-500"
                        style={{ width: `${porcentaje}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Lista de confirmados */}
                {m.confirmados && m.confirmados.length > 0 && (
                  <div className="pt-3 border-t border-zinc-800/80">
                    <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-2.5">
                      Confirmaron lectura:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {m.confirmados.map((c) => (
                        <div
                          key={c.usuario_id}
                          className="inline-flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-1.5"
                        >
                          <span className="w-5 h-5 rounded-full overflow-hidden shrink-0">
                            <AvatarUsuario nombre={c.nombre} avatar={c.avatar} tamaño={20} variante="beam" />
                          </span>
                          <span className="text-[11px] font-bold text-zinc-200">
                            <NombreConMarco nombre={c.nombre} esBeta={Boolean(c.es_beta_tester)} tamano="xs" mostrarInsignia={false} />
                          </span>
                          <span className="text-emerald-400 text-[10px]">✓</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Solo Admin: quiénes faltan confirmar */}
                {esAdmin && faltan.length > 0 && (
                  <div className="pt-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-500/80 mb-1.5">
                      Pendientes de confirmar ({faltan.length}):
                    </p>
                    <p className="text-xs text-zinc-500">
                      {faltan.map((t) => t.nombre).join(', ')}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
