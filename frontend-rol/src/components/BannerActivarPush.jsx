import React, { useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import { fetchProtegido } from '../utils/api';
import {
  soportaWebPush,
  habilitarPWAParaAdmin,
  urlBase64ToUint8Array,
  detectarNombreDispositivo,
  esAppInstalada,
} from '../utils/pwa';

export default function BannerActivarPush({ usuario }) {
  const [visible, setVisible] = useState(false);
  const [publicKey, setPublicKey] = useState('');
  const [activando, setActivando] = useState(false);

  useEffect(() => {
    if (!usuario || !soportaWebPush()) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return;
    if (localStorage.getItem('push_banner_omitido') === '1') return;

    let cancelado = false;
    (async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (sub) return; // Ya suscripto en este dispositivo

        const res = await fetchProtegido('/api/push/mi-estado');
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelado && data?.configurado && data?.publicKey) {
          setPublicKey(data.publicKey);
          setVisible(true);
        }
      } catch (_) {}
    })();

    return () => { cancelado = true; };
  }, [usuario?.id]);

  if (!visible) return null;

  const activarAhora = async () => {
    setActivando(true);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== 'granted') {
        setVisible(false);
        return;
      }
      const reg = (await habilitarPWAParaAdmin()) || (await navigator.serviceWorker.ready);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }
      const res = await fetchProtegido('/api/push/suscribir', {
        method: 'POST',
        body: JSON.stringify({
          subscription: sub.toJSON(),
          dispositivo: `${detectarNombreDispositivo()}${esAppInstalada() ? ' (App)' : ''}`,
        }),
      });
      if (res.ok) {
        setVisible(false);
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: '🔔 ¡Notificaciones Push activadas!',
          showConfirmButton: false,
          timer: 2600,
          background: '#09090b',
          color: '#fff',
        });
      }
    } catch (err) {
      console.error('Error activando push desde banner:', err);
    } finally {
      setActivando(false);
    }
  };

  const omitir = () => {
    localStorage.setItem('push_banner_omitido', '1');
    setVisible(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 mb-4 animate-in fade-in slide-in-from-top-2 duration-300">
      <div className="bg-emerald-950/50 border border-emerald-500/35 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-lg shrink-0">🔔</span>
          <p className="text-xs text-zinc-200 font-bold leading-snug">
            Activá las notificaciones para enterarte al instante de nuevas mesas, ascensos de suplente y avisos de tu Master.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <button
            type="button"
            disabled={activando}
            onClick={activarAhora}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer shadow-md"
          >
            {activando ? 'Activando...' : 'Activar ahora'}
          </button>
          <button
            type="button"
            onClick={omitir}
            className="w-8 h-8 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer"
            title="Omitir por ahora"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
