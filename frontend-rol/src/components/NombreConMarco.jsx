import React, { useEffect, useRef, useState } from 'react';

/**
 * ✨ Marco eléctrico animado para usuarios que participaron en la Beta de la App (Google Play).
 * Además, si el nombre es demasiado largo para su contenedor, se desplaza suavemente (marquee)
 * para que siempre pueda leerse completo en PC y celulares.
 */
export default function NombreConMarco({
  nombre,
  esBeta = false,
  tamano = 'md', // 'xs' | 'sm' | 'md' | 'lg'
  className = '',
  mostrarInsignia = true,
}) {
  const viewportRef = useRef(null);
  const textoRef = useRef(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    const medir = () => {
      const vp = viewportRef.current;
      const txt = textoRef.current;
      if (!vp || !txt) return;
      const diff = Math.ceil(txt.scrollWidth - vp.clientWidth);
      setOverflowPx(diff > 3 ? diff : 0);
    };

    medir();
    let ro;
    if (typeof ResizeObserver !== 'undefined' && viewportRef.current) {
      ro = new ResizeObserver(medir);
      ro.observe(viewportRef.current);
    }
    window.addEventListener('resize', medir);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, [nombre, esBeta, tamano, mostrarInsignia]);

  const duracionSeg = Math.max(5.5, Math.min(14, 4.5 + overflowPx / 28));
  const estiloMarquee =
    overflowPx > 0
      ? { '--marquee-dist': `-${overflowPx + 6}px`, '--marquee-dur': `${duracionSeg.toFixed(1)}s` }
      : undefined;

  const textoAnimado = (extraClass = '') => (
    <span ref={viewportRef} className="block overflow-hidden whitespace-nowrap min-w-0 flex-1">
      <span
        ref={textoRef}
        style={estiloMarquee}
        className={`${overflowPx > 0 ? 'nombre-marquee-activo' : 'inline-block whitespace-nowrap'} ${extraClass} ${className}`}
      >
        {nombre}
      </span>
    </span>
  );

  if (!esBeta) {
    return (
      <span className="inline-flex items-center max-w-full min-w-0" title={nombre}>
        {textoAnimado()}
      </span>
    );
  }

  const radioExterno = {
    xs: 'rounded-[8px]',
    sm: 'rounded-[10px]',
    md: 'rounded-[14px]',
    lg: 'rounded-[18px]',
  };

  const estilosInterno = {
    xs: 'rounded-[6px] px-1.5 py-0.5 gap-1',
    sm: 'rounded-[8px] px-2 py-0.5 gap-1.5',
    md: 'rounded-[12px] px-2.5 py-1 gap-2',
    lg: 'rounded-[16px] px-3.5 py-1.5 gap-2.5',
  };

  const estiloPill = {
    xs: 'text-[7px] px-1 py-0.5',
    sm: 'text-[8px] px-1.5 py-0.5',
    md: 'text-[9px] px-2 py-0.5',
    lg: 'text-[10px] sm:text-xs px-2.5 py-1',
  };

  return (
    <span
      title={`${nombre} · Pionero Beta App`}
      className={`beta-electric-frame max-w-full min-w-0 ${radioExterno[tamano] || radioExterno.md}`}
    >
      <span className={`beta-electric-inner ${estilosInterno[tamano] || estilosInterno.md}`}>
        {textoAnimado('text-cyan-50 drop-shadow-[0_0_8px_rgba(34,211,238,0.5)]')}
        {mostrarInsignia && (
          <span
            className={`shrink-0 rounded-full font-black uppercase tracking-widest bg-cyan-500/20 text-cyan-200 border border-cyan-300/60 shadow-[0_0_8px_rgba(34,211,238,0.45)] leading-none ${estiloPill[tamano] || estiloPill.md}`}
          >
            BETA
          </span>
        )}
      </span>
    </span>
  );
}
