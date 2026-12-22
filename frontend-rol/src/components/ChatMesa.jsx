import React, { useEffect, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import { io } from 'socket.io-client';
import { fetchProtegido } from '../utils/api';
import AvatarUsuario from './AvatarUsuario';
import NombreConMarco from './NombreConMarco';

export default function ChatMesa({
  partidaId,
  usuarioIdActual,
  soyElMaster = false,
  soyAdmin = false,
  eventoEsPasado = false,
}) {
  const [mensajes, setMensajes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const listaRef = useRef(null);

  const cargarMensajes = async () => {
    try {
      const res = await fetchProtegido(`/api/partidas/${partidaId}/mensajes`);
      if (res.ok) {
        const data = await res.json();
        setMensajes(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error('Error cargando chat de mesa:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (!partidaId) return;
    cargarMensajes();
    const socket = io('/', { path: '/api/socket.io' });
    socket.on('actualizacion-chat-mesa', (payload) => {
      if (!payload || Number(payload.partidaId) === Number(partidaId)) {
        cargarMensajes();
      }
    });
    return () => socket.disconnect();
  }, [partidaId]);

  useEffect(() => {
    if (listaRef.current) {
      listaRef.current.scrollTop = listaRef.current.scrollHeight;
    }
  }, [mensajes.length]);

  const enviarMensaje = async (e) => {
    if (e) e.preventDefault();
    const limpio = texto.trim();
    if (!limpio) return;
    setEnviando(true);
    try {
      const res = await fetchProtegido(`/api/partidas/${partidaId}/mensajes`, {
        method: 'POST',
        body: JSON.stringify({ mensaje: limpio }),
      });
      const data = await res.json();
      if (res.ok) {
        setTexto('');
        await cargarMensajes();
      } else {
        Swal.fire({ title: 'Aviso', text: data.error || 'No se pudo enviar el mensaje.', icon: 'warning', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setEnviando(false);
    }
  };

  const borrarMensaje = async (msgId) => {
    try {
      const res = await fetchProtegido(`/api/partidas/mensajes/${msgId}`, { method: 'DELETE' });
      if (res.ok) cargarMensajes();
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    }
  };

  const formatearHora = (fecha) => {
    try {
      return new Date(fecha).toLocaleString('es-AR', {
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
    <div className="mb-10">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h4 className="text-[10px] font-black text-sky-400 uppercase tracking-[0.3em] flex items-center gap-2">
          <span className="w-2 h-2 bg-sky-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(56,189,248,0.8)]"></span>
          Mensajes de la Mesa ({mensajes.length})
        </h4>
        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider">
          DM ⇄ Jugadores · Push activo
        </span>
      </div>

      <div className="bg-sky-950/10 rounded-[2rem] p-4 sm:p-6 border border-sky-500/20 shadow-inner space-y-4">
        {/* Lista de mensajes */}
        <div
          ref={listaRef}
          className="max-h-72 overflow-y-auto space-y-3 pr-1 modal-scroll"
        >
          {cargando ? (
            <p className="text-xs text-zinc-500 font-bold text-center py-6">Cargando mensajes...</p>
          ) : mensajes.length === 0 ? (
            <div className="text-center py-6 px-3">
              <p className="text-xs text-zinc-500 italic">
                {soyElMaster
                  ? 'Todavía no hay mensajes. Dejale un aviso a tus jugadores (les llegará notificación Push).'
                  : 'Todavía no hay mensajes. Podés consultarle dudas al Master o avisar cualquier novedad.'}
              </p>
            </div>
          ) : (
            mensajes.map((m) => {
              const esMio = Number(m.usuario_id) === Number(usuarioIdActual);
              const esDelDM = Boolean(m.es_del_dm);
              const puedeBorrar = esMio || soyElMaster || soyAdmin;

              return (
                <div
                  key={m.id}
                  className={`rounded-2xl p-3.5 border transition-all ${
                    esDelDM
                      ? 'bg-amber-950/25 border-amber-500/35'
                      : esMio
                      ? 'bg-sky-950/35 border-sky-500/35'
                      : 'bg-zinc-950/80 border-zinc-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-full overflow-hidden border border-zinc-700 shrink-0">
                        <AvatarUsuario nombre={m.autor_nombre} avatar={m.autor_avatar} tamaño={24} variante="beam" />
                      </span>
                      <span className="text-xs font-black text-white min-w-0 truncate">
                        <NombreConMarco nombre={m.autor_nombre} esBeta={Boolean(m.autor_es_beta_tester)} tamano="xs" mostrarInsignia={false} />
                      </span>
                      {esDelDM && (
                        <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                          🛡️ Master
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[9px] text-zinc-500 font-mono">{formatearHora(m.creado_en)}</span>
                      {puedeBorrar && (
                        <button
                          type="button"
                          onClick={() => borrarMensaje(m.id)}
                          className="text-zinc-600 hover:text-red-400 text-[11px] transition-colors cursor-pointer"
                          title="Borrar mensaje"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-200 whitespace-pre-line leading-relaxed break-words pl-8">
                    {m.mensaje}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Caja de envío */}
        {!eventoEsPasado && (
          <form onSubmit={enviarMensaje} className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-zinc-800/70">
            <textarea
              rows={2}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  enviarMensaje();
                }
              }}
              maxLength={600}
              placeholder={
                soyElMaster
                  ? 'Escribí un mensaje o aviso para tus jugadores (llega por Push)...'
                  : 'Escribile una consulta o aviso al Master...'
              }
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-2xl py-3 px-4 text-xs sm:text-sm text-white focus:border-sky-500 outline-none transition-all resize-none placeholder:text-zinc-600"
            />
            <button
              type="submit"
              disabled={enviando || !texto.trim()}
              className="sm:self-end bg-sky-600 hover:bg-sky-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white font-black py-3 px-5 rounded-2xl uppercase text-[10px] tracking-widest transition-all active:scale-95 shadow-lg shadow-sky-900/20 cursor-pointer shrink-0"
            >
              {enviando ? 'Enviando...' : '💬 Enviar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
