import React, { useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import { io } from 'socket.io-client';
import { fetchProtegido } from '../utils/api';

const MAX_MB = 5;

export default function PersonajesPregenerados({
  partidaId,
  puedeGestionar = false, // DM de la mesa o Admin
  esTitular = false,      // Jugador inscripto como titular
  usuarioIdActual,
  eventoEsPasado = false,
}) {
  const [personajes, setPersonajes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [mostrarForm, setMostrarForm] = useState(false);

  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [archivoNombre, setArchivoNombre] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [procesandoId, setProcesandoId] = useState(null);

  const cargarPersonajes = async () => {
    try {
      const res = await fetchProtegido(`/api/partidas/${partidaId}/personajes`);
      if (res.ok) {
        const data = await res.json();
        setPersonajes(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error('Error cargando PJs:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (!partidaId) return;
    cargarPersonajes();
    const socket = io('/', { path: '/api/socket.io' });
    socket.on('actualizacion-mesas', () => cargarPersonajes());
    return () => socket.disconnect();
  }, [partidaId]);

  const manejarArchivo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      Swal.fire({ title: 'Solo archivos PDF', text: 'Seleccioná una ficha de personaje en formato .pdf.', icon: 'warning', background: '#09090b', color: '#fff' });
      e.target.value = '';
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      Swal.fire({ title: 'PDF muy pesado', text: `El archivo supera el límite de ${MAX_MB} MB.`, icon: 'warning', background: '#09090b', color: '#fff' });
      e.target.value = '';
      return;
    }

    setArchivoNombre(file.name);
    if (!nombre.trim()) {
      setNombre(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 120));
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPdfBase64(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const subirPersonaje = async (e) => {
    e.preventDefault();
    if (!nombre.trim() || !pdfBase64) {
      return Swal.fire({ title: 'Faltan datos', text: 'Ingresá el nombre y adjuntá el PDF del personaje.', icon: 'warning', background: '#09090b', color: '#fff' });
    }
    setSubiendo(true);
    try {
      const res = await fetchProtegido(`/api/partidas/${partidaId}/personajes`, {
        method: 'POST',
        body: JSON.stringify({
          nombre: nombre.trim(),
          descripcion: descripcion.trim(),
          nombre_archivo: archivoNombre || `${nombre.trim()}.pdf`,
          pdf_base64: pdfBase64,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNombre('');
        setDescripcion('');
        setArchivoNombre('');
        setPdfBase64('');
        setMostrarForm(false);
        await cargarPersonajes();
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: data.mensaje || 'Personaje cargado',
          showConfirmButton: false,
          timer: 2200,
          background: '#09090b',
          color: '#fff',
        });
      } else {
        Swal.fire({ title: 'No se pudo subir', text: data.error || 'Error al cargar el PDF.', icon: 'error', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setSubiendo(false);
    }
  };

  const abrirPDF = async (pj) => {
    setProcesandoId(pj.id);
    try {
      const res = await fetchProtegido(`/api/partidas/personajes/${pj.id}/pdf`);
      if (!res.ok) {
        return Swal.fire({ title: 'Error', text: 'No se pudo abrir la ficha PDF.', icon: 'error', background: '#09090b', color: '#fff' });
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win) {
        // Fallback de descarga directa si el navegador bloquea popups
        const a = document.createElement('a');
        a.href = url;
        a.download = pj.nombre_archivo || `${pj.nombre}.pdf`;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setProcesandoId(null);
    }
  };

  const elegirPJ = async (pj) => {
    setProcesandoId(pj.id);
    try {
      const res = await fetchProtegido(`/api/partidas/personajes/${pj.id}/elegir`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        await cargarPersonajes();
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: data.mensaje || `¡Elegiste a ${pj.nombre}!`,
          showConfirmButton: false,
          timer: 2500,
          background: '#09090b',
          color: '#fff',
        });
      } else {
        Swal.fire({ title: 'Aviso', text: data.error || 'No se pudo elegir este personaje.', icon: 'warning', background: '#09090b', color: '#fff' });
      }
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setProcesandoId(null);
    }
  };

  const liberarPJ = async (pj) => {
    setProcesandoId(pj.id);
    try {
      const res = await fetchProtegido(`/api/partidas/personajes/${pj.id}/liberar`, { method: 'POST' });
      if (res.ok) await cargarPersonajes();
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setProcesandoId(null);
    }
  };

  const eliminarPJ = async (pj) => {
    const ok = await Swal.fire({
      title: `¿Eliminar a "${pj.nombre}"?`,
      text: 'Se borrará la ficha PDF de esta mesa.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, borrar',
      cancelButtonText: 'Cancelar',
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#ef4444',
    });
    if (!ok.isConfirmed) return;
    setProcesandoId(pj.id);
    try {
      const res = await fetchProtegido(`/api/partidas/personajes/${pj.id}`, { method: 'DELETE' });
      if (res.ok) await cargarPersonajes();
    } catch (err) {
      if (err !== 'Sesión expirada') console.error(err);
    } finally {
      setProcesandoId(null);
    }
  };

  const formatearKB = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Si no hay personajes cargados y no es DM/Admin, no mostrar la sección para mantener el modal limpio
  if (!cargando && personajes.length === 0 && !puedeGestionar) {
    return null;
  }

  return (
    <div className="mb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <h4 className="text-[10px] font-black text-amber-400 uppercase tracking-[0.3em] flex items-center gap-2">
          <span className="w-2 h-2 bg-amber-400 rounded-full shadow-[0_0_8px_rgba(251,191,36,0.8)]"></span>
          Personajes Pregenerados ({personajes.length})
        </h4>

        {puedeGestionar && !eventoEsPasado && (
          <button
            type="button"
            onClick={() => setMostrarForm(!mostrarForm)}
            className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer self-start sm:self-auto"
          >
            {mostrarForm ? '✕ Cerrar' : '➕ Subir Personaje (PDF)'}
          </button>
        )}
      </div>

      <div className="bg-black/40 rounded-[2rem] p-5 md:p-6 border border-zinc-800/60 shadow-inner space-y-4">
        {/* Formulario de carga de PDF (Solo DM / Admin) */}
        {puedeGestionar && mostrarForm && !eventoEsPasado && (
          <form onSubmit={subirPersonaje} className="bg-zinc-950/90 border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
            <p className="text-xs text-zinc-400 font-bold">
              Cargá la ficha en formato <span className="text-amber-400">PDF (máx. {MAX_MB} MB)</span>. Los jugadores podrán leerla y reservar su favorito.
            </p>
            <div>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={manejarArchivo}
                required
                className="block w-full text-xs text-zinc-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-[10px] file:font-black file:uppercase file:tracking-widest file:bg-amber-500/20 file:text-amber-300 hover:file:bg-amber-500/30 cursor-pointer"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Nombre del PJ (ej: Thorin)"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                required
                maxLength={120}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white font-bold focus:outline-none focus:border-amber-500"
              />
              <input
                type="text"
                placeholder="Clase / Nivel / Rol (opcional)"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                maxLength={255}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-200 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={subiendo}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer"
              >
                {subiendo ? 'Subiendo PDF...' : '📄 Guardar Ficha PDF'}
              </button>
            </div>
          </form>
        )}

        {cargando ? (
          <p className="text-xs text-zinc-500 font-bold">Cargando fichas...</p>
        ) : personajes.length === 0 ? (
          <p className="text-xs text-zinc-500 italic">
            ¿Llevás personajes pregenerados? Subí sus fichas en PDF con el botón de arriba para que tus jugadores puedan leerlos y elegir antes de la partida.
          </p>
        ) : (
          <>
            {!esTitular && !puedeGestionar && !eventoEsPasado && (
              <p className="text-[11px] text-zinc-400 font-bold">
                👀 Podés abrir y leer los PDFs ahora. Anotate como titular en la mesa para reservar el que más te guste.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {personajes.map((pj) => {
                const esMio = Number(pj.elegido_por_usuario_id) === Number(usuarioIdActual);
                const estaOcupado = Boolean(pj.elegido_por_usuario_id) && !esMio;
                const ocupado = procesandoId === pj.id;

                return (
                  <div
                    key={pj.id}
                    className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-all ${
                      esMio
                        ? 'bg-emerald-950/30 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
                        : estaOcupado
                        ? 'bg-zinc-950/70 border-zinc-800/80 opacity-85'
                        : 'bg-zinc-950/80 border-zinc-800 hover:border-amber-500/40'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h5 className="text-sm font-black text-white leading-tight break-words">
                          🧙‍♂️ {pj.nombre}
                        </h5>
                        <span className="text-[9px] text-zinc-500 font-mono shrink-0">
                          {formatearKB(pj.tamano_bytes)}
                        </span>
                      </div>
                      {pj.descripcion && (
                        <p className="text-[11px] text-zinc-400 leading-snug">{pj.descripcion}</p>
                      )}
                      <div className="pt-1">
                        {esMio ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            ✨ Tu Personaje
                          </span>
                        ) : estaOcupado ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
                            🔒 Elegido por {pj.elegido_por_nombre || 'otro jugador'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            🟢 Disponible
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => abrirPDF(pj)}
                        className="flex-1 py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-black text-[10px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                      >
                        📄 Leer PDF
                      </button>

                      {esTitular && !eventoEsPasado && !estaOcupado && !esMio && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => elegirPJ(pj)}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                        >
                          ⚔️ Elegir PJ
                        </button>
                      )}

                      {(esMio || (puedeGestionar && estaOcupado)) && !eventoEsPasado && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => liberarPJ(pj)}
                          className="py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-black text-[10px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                          title="Liberar personaje"
                        >
                          ↩️ Liberar
                        </button>
                      )}

                      {puedeGestionar && !eventoEsPasado && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => eliminarPJ(pj)}
                          className="py-2 px-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/25 border border-red-500/30 text-red-400 text-xs transition-all cursor-pointer disabled:opacity-50"
                          title="Eliminar ficha PDF"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
