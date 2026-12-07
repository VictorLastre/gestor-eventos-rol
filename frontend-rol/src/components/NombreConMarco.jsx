import React from 'react';

/**
 * ✨ Marco eléctrico animado para usuarios que participaron en la Beta de la App (Google Play).
 * Si `esBeta` es false, renderiza el nombre tal cual con `className`.
 */
export default function NombreConMarco({
  nombre,
  esBeta = false,
  tamano = 'md', // 'sm' | 'md' | 'lg'
  className = '',
  mostrarInsignia = true,
}) {
  if (!esBeta) {
    return (
      <span className={className} title={nombre}>
        {nombre}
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
        <span className={`truncate text-cyan-50 drop-shadow-[0_0_8px_rgba(34,211,238,0.5)] ${className}`}>
          {nombre}
        </span>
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
