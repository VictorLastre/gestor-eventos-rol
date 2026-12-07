import React from 'react';

/**
 * ✨ Marco especial holográfico para usuarios que participaron en la Beta de la App (Google Play).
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

  const estilosTamano = {
    sm: 'px-2 py-0.5 rounded-lg gap-1.5 border',
    md: 'px-2.5 py-1 rounded-xl gap-2 border',
    lg: 'px-3.5 py-1.5 rounded-2xl gap-2.5 border-2',
  };

  const estiloPill = {
    sm: 'text-[8px] px-1.5 py-0.5',
    md: 'text-[9px] px-2 py-0.5',
    lg: 'text-[10px] sm:text-xs px-2.5 py-1',
  };

  return (
    <span
      title={`${nombre} · Pionero Beta App`}
      className={`inline-flex items-center max-w-full min-w-0 bg-gradient-to-r from-cyan-500/15 via-indigo-500/20 to-purple-500/15 border-cyan-400/60 shadow-[0_0_16px_rgba(34,211,238,0.28)] ${estilosTamano[tamano] || estilosTamano.md}`}
    >
      <span className={`truncate bg-gradient-to-r from-cyan-200 via-white to-purple-200 bg-clip-text text-transparent ${className}`}>
        {nombre}
      </span>
      {mostrarInsignia && (
        <span
          className={`shrink-0 rounded-full font-black uppercase tracking-widest bg-cyan-400/20 text-cyan-200 border border-cyan-300/50 leading-none ${estiloPill[tamano] || estiloPill.md}`}
        >
          ⚡ BETA
        </span>
      )}
    </span>
  );
}
