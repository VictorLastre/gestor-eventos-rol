// Utilidades de PWA (solo habilitada para Admins por ahora) y Web Push

let deferredInstallPrompt = null;
const installListeners = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installListeners.forEach((cb) => cb(true));
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installListeners.forEach((cb) => cb(false));
  });
}

export const esAppInstalada = () => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
};

export const esDispositivoIOS = () => {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
};

export const soportaWebPush = () => {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
};

export const suscribirEventoInstalacion = (cb) => {
  installListeners.add(cb);
  cb(Boolean(deferredInstallPrompt));
  return () => installListeners.delete(cb);
};

export const dispararInstalacionPWA = async () => {
  if (!deferredInstallPrompt) return { outcome: 'unavailable' };
  deferredInstallPrompt.prompt();
  const resultado = await deferredInstallPrompt.userChoice;
  if (resultado?.outcome === 'accepted') {
    deferredInstallPrompt = null;
    installListeners.forEach((cb) => cb(false));
  }
  return resultado;
};

// Inyecta el manifest y registra el Service Worker SOLO cuando el usuario es Admin / Superadmin
export const habilitarPWAParaAdmin = async () => {
  if (typeof document === 'undefined') return null;

  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.webmanifest';
    link.setAttribute('data-admin-pwa', 'true');
    document.head.appendChild(link);
  }

  if ('serviceWorker' in navigator) {
    try {
      return await navigator.serviceWorker.register('/sw.js');
    } catch (err) {
      console.warn('No se pudo registrar el Service Worker:', err);
      return null;
    }
  }
  return null;
};

export const deshabilitarPWA = () => {
  if (typeof document === 'undefined') return;
  const link = document.querySelector('link[rel="manifest"][data-admin-pwa="true"]');
  if (link) link.remove();
};

export const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export const detectarNombreDispositivo = () => {
  if (typeof navigator === 'undefined') return 'Dispositivo';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android (Móvil)';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone / iPad';
  if (/Windows/i.test(ua)) return 'PC Windows';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'PC Linux';
  return 'Navegador Web';
};
