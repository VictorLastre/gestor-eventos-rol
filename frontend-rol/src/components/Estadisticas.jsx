import { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import Swal from 'sweetalert2';
import { fetchProtegido } from '../utils/api';

const bgClasses = {
  cyan: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400',
  emerald: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
  amber: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
  purple: 'bg-purple-500/10 border-purple-500/30 text-purple-400',
  rose: 'bg-rose-500/10 border-rose-500/30 text-rose-400',
  blue: 'bg-blue-500/10 border-blue-500/30 text-blue-400'
};

const blurClasses = {
  cyan: 'bg-cyan-500/20',
  emerald: 'bg-emerald-500/20',
  amber: 'bg-amber-500/20',
  purple: 'bg-purple-500/20',
  rose: 'bg-rose-500/20',
  blue: 'bg-blue-500/20'
};

const textClasses = {
  cyan: 'text-cyan-400',
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
  purple: 'text-purple-400',
  rose: 'text-rose-400',
  blue: 'text-blue-400'
};

const MetricCard = ({ titulo, valor, subtitulo, color }) => (
  <div className={`border p-4 md:p-5 rounded-2xl flex flex-col justify-center items-center shadow-lg relative overflow-hidden ${bgClasses[color]}`}>
    <div className={`absolute -top-4 -right-4 w-16 h-16 blur-xl rounded-full ${blurClasses[color]}`}></div>
    <p className="text-[9px] md:text-[10px] font-black uppercase tracking-widest mb-1 z-10 text-center opacity-80">{titulo}</p>
    <p className="text-2xl sm:text-3xl md:text-4xl font-black z-10">{valor}</p>
    {subtitulo && <p className="text-[10px] text-zinc-400 font-bold mt-1 z-10 text-center">{subtitulo}</p>}
  </div>
);

const TopRankings = ({ titulo, icono, data, color }) => (
  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 shadow-xl relative overflow-hidden h-fit">
    <div className={`absolute -bottom-10 -right-10 w-32 h-32 blur-3xl rounded-full pointer-events-none ${blurClasses[color]}`}></div>
    <h4 className="text-base sm:text-lg font-black text-white uppercase tracking-tighter mb-5 flex items-center gap-2">
      <span className={textClasses[color]}>{icono}</span> <span className="truncate">{titulo}</span>
    </h4>
    <div className="space-y-2.5 relative z-10">
      {data.length > 0 ? data.map((item, idx) => (
        <div key={idx} className="flex justify-between items-center bg-zinc-950 p-3 rounded-xl border border-zinc-800/50 hover:border-zinc-700 transition-colors group gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`font-black text-sm w-5 text-center shrink-0 ${idx === 0 ? textClasses[color] : 'text-zinc-600'}`}>#{idx + 1}</span>
            <span className="text-zinc-300 font-bold text-[10px] uppercase tracking-wider group-hover:text-white truncate">{item.sistema}</span>
          </div>
          <span className={`${bgClasses[color]} px-2 py-1 rounded-lg text-[9px] font-black shrink-0 whitespace-nowrap`}>
            {item.cantidad} {item.cantidad === 1 ? 'Mesa' : 'Mesas'}
          </span>
        </div>
      )) : <p className="text-zinc-600 text-xs italic text-center py-4">No hay registros aún...</p>}
    </div>
  </div>
);

const calcularVariacion = (anterior, actual) => {
  const a = Number(anterior) || 0;
  const b = Number(actual) || 0;
  const diff = b - a;
  const pct = a > 0 ? Math.round((diff / a) * 100) : (b > 0 ? 100 : 0);
  return { diff, pct };
};

function Estadisticas({ clubActivo }) {
  const [eventos, setEventos] = useState([]);
  const [resumen, setResumen] = useState(null);
  const [cargandoInforme, setCargandoInforme] = useState(true);

  const [eventoSeleccionado, setEventoSeleccionado] = useState('global');
  const [pestanaActiva, setPestanaActiva] = useState('resumen');

  // Comparador Evento A vs Evento B
  const [compararA, setCompararA] = useState('');
  const [compararB, setCompararB] = useState('');

  const [topRol, setTopRol] = useState([]);
  const [topJuegosMesa, setTopJuegosMesa] = useState([]);
  const [topEscapes, setTopEscapes] = useState([]);

  const [mesasRol, setMesasRol] = useState([]);
  const [mesasJuegos, setMesasJuegos] = useState([]);
  const [escapeRooms, setEscapeRooms] = useState([]);
  const [cargandoDetalles, setCargandoDetalles] = useState(false);

  // Cargar informe institucional completo
  useEffect(() => {
    setCargandoInforme(true);
    const clubParam = clubActivo?.id ? `?club_id=${clubActivo.id}` : '';
    fetchProtegido(`/api/usuarios/estadisticas-informe${clubParam}`)
      .then(res => res.json())
      .then(data => {
        const lista = Array.isArray(data?.eventos) ? data.eventos : [];
        setEventos(lista);
        setResumen(data?.resumen || null);
        if (lista.length >= 2) {
          setCompararA(String(lista[1].id)); // Penúltimo evento
          setCompararB(String(lista[0].id)); // Último evento
        } else if (lista.length === 1) {
          setCompararA(String(lista[0].id));
          setCompararB(String(lista[0].id));
        }
      })
      .catch(err => { if (err !== 'Sesión expirada') console.error(err); })
      .finally(() => setCargandoInforme(false));
  }, [clubActivo?.id]);

  // Cargar rankings y detalle de evento puntual
  useEffect(() => {
    const queryParts = [];
    if (eventoSeleccionado !== 'global') queryParts.push(`eventoId=${eventoSeleccionado}`);
    if (clubActivo?.id) queryParts.push(`club_id=${clubActivo.id}`);
    const params = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';

    Promise.all([
      fetchProtegido(`/api/partidas/estadisticas/sistemas${params}`).then(r => r.json()),
      fetchProtegido(`/api/partidas/estadisticas/juegos-mesa${params}`).then(r => r.json()),
      fetchProtegido(`/api/escapes/estadisticas/top${params}`).then(r => r.json())
    ]).then(([rol, juegos, escapes]) => {
      setTopRol(Array.isArray(rol) ? rol : []);
      setTopJuegosMesa(Array.isArray(juegos) ? juegos : []);
      setTopEscapes(Array.isArray(escapes) ? escapes : []);
    }).catch(err => console.error(err));

    if (eventoSeleccionado !== 'global') {
      setCargandoDetalles(true);
      Promise.all([
        fetchProtegido(`/api/eventos/${eventoSeleccionado}/partidas`).then(r => r.json()),
        fetchProtegido(`/api/escapes/${eventoSeleccionado}`).then(r => r.json())
      ]).then(([partidasData, escapeData]) => {
        const pRol = (Array.isArray(partidasData) ? partidasData : []).filter(p => p.etiqueta !== 'Juegos de Mesa');
        const pJuegos = (Array.isArray(partidasData) ? partidasData : []).filter(p => p.etiqueta === 'Juegos de Mesa');
        setMesasRol(pRol);
        setMesasJuegos(pJuegos);
        setEscapeRooms(Array.isArray(escapeData) ? escapeData : []);
      }).catch(err => console.error(err)).finally(() => setCargandoDetalles(false));
    } else {
      setMesasRol([]);
      setMesasJuegos([]);
      setEscapeRooms([]);
    }
  }, [eventoSeleccionado, clubActivo?.id]);

  const eventoActualObj = useMemo(
    () => eventos.find(e => String(e.id) === String(eventoSeleccionado)) || null,
    [eventos, eventoSeleccionado]
  );

  // Últimas 10 jornadas en orden cronológico (más vieja → más nueva) para el gráfico de evolución
  const eventosCronologicos = useMemo(
    () => [...eventos].slice(0, 10).reverse(),
    [eventos]
  );

  const maxInscriptosGrafico = useMemo(
    () => Math.max(1, ...eventosCronologicos.map(e => e.inscriptos_titulares || 0)),
    [eventosCronologicos]
  );

  const maxMesasGrafico = useMemo(
    () => Math.max(1, ...eventosCronologicos.map(e => e.total_mesas || 0)),
    [eventosCronologicos]
  );

  // 📥 EXPORTAR INFORME INSTITUCIONAL EN EXCEL (.xlsx con 3 hojas)
  const exportarInformeExcel = () => {
    if (!resumen && eventos.length === 0) {
      return Swal.fire({ title: 'Sin datos', text: 'Todavía no hay datos para exportar.', icon: 'info', background: '#09090b', color: '#fff' });
    }

    const nombreSede = clubActivo?.id === 'todos' ? 'Todas las Sedes' : (clubActivo?.nombre || 'Asociación de Rol La Pampa');
    const fechaHoy = new Date().toISOString().split('T')[0];

    const hojaResumen = [
      { Métrica: 'Comunidad / Sede', Valor: nombreSede },
      { Métrica: 'Fecha de emisión del informe', Valor: fechaHoy },
      { Métrica: 'Jornadas Realizadas', Valor: resumen?.total_jornadas ?? eventos.length },
      { Métrica: 'Personas Únicas Participantes', Valor: resumen?.personas_unicas ?? 0 },
      { Métrica: 'Miembros Registrados en Plataforma', Valor: resumen?.usuarios_registrados ?? 0 },
      { Métrica: 'Directores de Juego (DMs) Activos', Valor: resumen?.total_dms ?? 0 },
      { Métrica: 'Mesas Totales Desplegadas', Valor: resumen?.total_mesas ?? 0 },
      { Métrica: 'Promedio de Mesas por Jornada', Valor: resumen?.promedio_mesas_jornada ?? 0 },
      { Métrica: 'Inscripciones Totales en Mesas', Valor: resumen?.total_inscripciones ?? 0 },
      { Métrica: 'Promedio de Inscriptos por Jornada', Valor: resumen?.promedio_inscriptos_jornada ?? 0 },
      { Métrica: 'Ocupación Promedio de Cupos (%)', Valor: `${resumen?.ocupacion_promedio_pct ?? 0}%` },
      { Métrica: 'Tasa de Asistencia Real (%)', Valor: resumen?.tasa_asistencia_pct !== null && resumen?.tasa_asistencia_pct !== undefined ? `${resumen.tasa_asistencia_pct}%` : 'Sin registros de asistencia' },
      { Métrica: 'Talleres y Cursos Dictados', Valor: resumen?.talleres_total ?? 0 },
      { Métrica: 'Inscriptos en Talleres', Valor: resumen?.inscriptos_talleres ?? 0 },
      { Métrica: 'Público Mayor de 18 años (Registrados)', Valor: resumen?.mayores_18 ?? 0 },
      { Métrica: 'Público Menor de 18 años (Registrados)', Valor: resumen?.menores_18 ?? 0 }
    ];

    const hojaJornadas = eventos.map(e => ({
      Fecha: e.fecha,
      Evento: e.nombre,
      Lugar: e.lugar || '-',
      Ciudad: e.ciudad || '-',
      Estado: e.estado,
      'Mesas Rol': e.mesas_rol,
      'Juegos de Mesa': e.mesas_juegos,
      'Total Mesas': e.total_mesas,
      'DMs / Organizadores': e.dms_activos,
      'Cupo Total': e.cupo_total,
      'Inscriptos Titulares': e.inscriptos_titulares,
      'Lista de Espera': e.inscriptos_espera,
      'Ocupación (%)': `${e.ocupacion_pct}%`,
      'Presentes Confirmados': e.asistentes_presentes,
      Ausentes: e.ausentes,
      'Asistencia Real (%)': e.asistencia_pct !== null ? `${e.asistencia_pct}%` : 'N/D'
    }));

    const hojaRankings = [
      ...topRol.map((r, i) => ({ Categoría: 'Rol', Puesto: i + 1, 'Sistema / Juego': r.sistema, 'Mesas Jugadas': r.cantidad })),
      ...topJuegosMesa.map((j, i) => ({ Categoría: 'Juegos de Mesa', Puesto: i + 1, 'Sistema / Juego': j.sistema, 'Mesas Jugadas': j.cantidad })),
      ...topEscapes.map((es, i) => ({ Categoría: 'Escape Room', Puesto: i + 1, 'Sistema / Juego': es.sistema, 'Mesas Jugadas': es.cantidad }))
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaResumen), 'Resumen Institucional');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaJornadas), 'Evolución por Jornada');
    if (hojaRankings.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaRankings), 'Top Sistemas y Juegos');
    }

    XLSX.writeFile(wb, `Informe_Estadistico_${nombreSede.replace(/[^a-zA-Z0-9]/g, '_')}_${fechaHoy}.xlsx`);
  };

  // 🖨️ EXPORTAR INFORME IMPRIMIBLE / PDF PARA EL MOLINO O INSTITUCIONES
  const imprimirInformePDF = () => {
    const nombreSede = clubActivo?.id === 'todos' ? 'Todas las Sedes' : (clubActivo?.nombre || 'Asociación de Rol La Pampa');
    const fechaHoy = new Date().toLocaleDateString('es-AR', { year: 'numeric', month: 'long', day: 'numeric' });
    const ventana = window.open('', '_blank');
    if (!ventana) {
      return Swal.fire({ title: 'Popup bloqueado', text: 'Habilitá las ventanas emergentes para generar el PDF.', icon: 'warning', background: '#09090b', color: '#fff' });
    }

    const filasEventos = eventos.map(e => `
      <tr>
        <td>${e.fecha || '-'}</td>
        <td><strong>${e.nombre}</strong></td>
        <td>${e.lugar || '-'}</td>
        <td style="text-align:center">${e.total_mesas} (${e.mesas_rol}R / ${e.mesas_juegos}J)</td>
        <td style="text-align:center">${e.inscriptos_titulares} / ${e.cupo_total}</td>
        <td style="text-align:center"><strong>${e.ocupacion_pct}%</strong></td>
        <td style="text-align:center">${e.dms_activos}</td>
        <td style="text-align:center">${e.asistencia_pct !== null ? `${e.asistencia_pct}%` : '-'}</td>
      </tr>
    `).join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>Informe de Impacto — ${nombreSede}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; color: #18181b; padding: 32px; max-width: 960px; margin: 0 auto; }
          h1 { margin: 0; font-size: 24px; text-transform: uppercase; letter-spacing: -0.5px; }
          .sub { color: #52525b; font-size: 12px; margin-top: 4px; margin-bottom: 24px; }
          .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
          .kpi { border: 1px solid #d4d4d8; border-radius: 12px; padding: 14px; text-align: center; background: #fafafa; }
          .kpi-label { font-size: 10px; text-transform: uppercase; color: #71717a; font-weight: 700; letter-spacing: 0.08em; }
          .kpi-val { font-size: 26px; font-weight: 900; margin-top: 4px; color: #09090b; }
          .kpi-sub { font-size: 11px; color: #52525b; margin-top: 2px; }
          h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 2px solid #18181b; padding-bottom: 6px; margin-top: 28px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
          th, td { border: 1px solid #e4e4e7; padding: 8px 10px; text-align: left; }
          th { background: #f4f4f5; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h1>Informe de Actividad Cultural y Comunitaria</h1>
        <div class="sub">${nombreSede} • Emitido el ${fechaHoy}</div>

        <div class="kpis">
          <div class="kpi"><div class="kpi-label">Jornadas Realizadas</div><div class="kpi-val">${resumen?.total_jornadas ?? eventos.length}</div><div class="kpi-sub">Eventos registrados</div></div>
          <div class="kpi"><div class="kpi-label">Personas Únicas</div><div class="kpi-val">${resumen?.personas_unicas ?? 0}</div><div class="kpi-sub">${resumen?.usuarios_registrados ?? 0} miembros totales</div></div>
          <div class="kpi"><div class="kpi-label">Mesas Desplegadas</div><div class="kpi-val">${resumen?.total_mesas ?? 0}</div><div class="kpi-sub">Prom. ${resumen?.promedio_mesas_jornada ?? 0} / jornada</div></div>
          <div class="kpi"><div class="kpi-label">Ocupación Promedio</div><div class="kpi-val">${resumen?.ocupacion_promedio_pct ?? 0}%</div><div class="kpi-sub">Prom. ${resumen?.promedio_inscriptos_jornada ?? 0} inscriptos</div></div>
        </div>

        <p style="font-size:12px;color:#3f3f46;line-height:1.6;">
          <strong>Comunidad y Formación:</strong> ${resumen?.total_dms ?? 0} Directores de Juego / organizadores •
          ${resumen?.talleres_total ?? 0} talleres dictados (${resumen?.inscriptos_talleres ?? 0} inscriptos) •
          Público registrado: ${resumen?.mayores_18 ?? 0} mayores de 18 años y ${resumen?.menores_18 ?? 0} jóvenes/menores.
          ${resumen?.tasa_asistencia_pct !== null && resumen?.tasa_asistencia_pct !== undefined ? `• Tasa de asistencia confirmada: <strong>${resumen.tasa_asistencia_pct}%</strong>.` : ''}
        </p>

        <h2>Detalle Histórico por Jornada</h2>
        <table>
          <thead>
            <tr>
              <th>Fecha</th><th>Evento</th><th>Lugar</th><th style="text-align:center">Mesas</th>
              <th style="text-align:center">Inscriptos / Cupo</th><th style="text-align:center">Ocupación</th>
              <th style="text-align:center">DMs</th><th style="text-align:center">Asistencia</th>
            </tr>
          </thead>
          <tbody>${filasEventos}</tbody>
        </table>
        <script>window.onload = () => { window.print(); };</script>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  const evA = eventos.find(e => String(e.id) === String(compararA));
  const evB = eventos.find(e => String(e.id) === String(compararB));

  return (
    <div className="animate-in fade-in slide-in-from-top-2 duration-500 space-y-6">
      {/* Cabecera + Acciones de Exportación */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-cyan-500/20 text-cyan-400 flex items-center justify-center rounded-xl border border-cyan-500/30 text-xl shrink-0">📊</div>
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tighter">Oráculo de Datos</h3>
            <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">Informes Institucionales, Evolución y Comparativas</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
          <select
            value={eventoSeleccionado}
            onChange={(e) => setEventoSeleccionado(e.target.value)}
            className="bg-zinc-950 border border-cyan-500/30 text-white font-bold text-xs uppercase tracking-wider rounded-xl py-2.5 px-3.5 outline-none focus:border-cyan-400 transition-colors cursor-pointer"
          >
            <option value="global">🌍 Panorama Histórico Global</option>
            {eventos.map(ev => (
              <option key={ev.id} value={ev.id.toString()}>⚔️ {ev.nombre} ({ev.fecha})</option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportarInformeExcel}
            className="px-4 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span>📥</span> Exportar Excel
          </button>

          <button
            type="button"
            onClick={imprimirInformePDF}
            className="px-4 py-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/30 font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span>🖨️</span> Informe PDF
          </button>
        </div>
      </div>

      {/* Sub-pestañas del Oráculo */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 border-b border-zinc-800 pb-4">
        {[
          { id: 'resumen', label: '📈 Resumen y Gráficos' },
          { id: 'comparar', label: '⚖️ Comparar Eventos' },
          { id: 'rol', label: '🎲 Rol' },
          { id: 'juegos_mesa', label: '🃏 Juegos de Mesa' },
          { id: 'escapes', label: '🔐 Escape Rooms' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setPestanaActiva(tab.id)}
            className={`px-3.5 py-2.5 font-black text-[10px] uppercase tracking-[0.14em] transition-all rounded-xl cursor-pointer text-center ${
              pestanaActiva === tab.id
                ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-900/40'
                : 'bg-zinc-950/60 text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ========================================================= */}
      {/* PESTAÑA 1: RESUMEN INSTITUCIONAL + GRÁFICOS DE EVOLUCIÓN  */}
      {/* ========================================================= */}
      {pestanaActiva === 'resumen' && (
        <div className="animate-in fade-in duration-500 space-y-6">
          {cargandoInforme ? (
            <p className="text-center text-zinc-500 text-xs uppercase tracking-widest py-12">Consultando el Oráculo...</p>
          ) : eventoSeleccionado === 'global' && resumen ? (
            <>
              {/* KPIs Globales */}
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                <MetricCard titulo="Jornadas Realizadas" valor={resumen.total_jornadas} subtitulo={`${resumen.talleres_total} talleres (${resumen.inscriptos_talleres} inscr.)`} color="cyan" />
                <MetricCard titulo="Personas Únicas" valor={resumen.personas_unicas} subtitulo={`${resumen.usuarios_registrados} registrados en la sede`} color="emerald" />
                <MetricCard titulo="Mesas Desplegadas" valor={resumen.total_mesas} subtitulo={`Prom. ${resumen.promedio_mesas_jornada} mesas / jornada`} color="amber" />
                <MetricCard titulo="Inscripciones Totales" valor={resumen.total_inscripciones} subtitulo={`Prom. ${resumen.promedio_inscriptos_jornada} jugadores / jornada`} color="blue" />
                <MetricCard titulo="Ocupación Promedio" valor={`${resumen.ocupacion_promedio_pct}%`} subtitulo={resumen.tasa_asistencia_pct !== null ? `Asistencia real: ${resumen.tasa_asistencia_pct}%` : 'Basado en cupos totales'} color="purple" />
                <MetricCard titulo="Comunidad & Edades" valor={`${resumen.total_dms} DMs`} subtitulo={`+18: ${resumen.mayores_18} • Menores: ${resumen.menores_18}`} color="rose" />
              </div>

              {/* Gráfico 1: Evolución de Inscriptos y Mesas por Jornada */}
              {eventosCronologicos.length > 0 && (
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                    <div>
                      <h4 className="text-sm font-black text-white uppercase tracking-widest">📈 Evolución por Jornada (Últimas {eventosCronologicos.length})</h4>
                      <p className="text-[11px] text-zinc-500 mt-0.5">Comparación visual de participación (inscriptos) y mesas desplegadas en orden cronológico.</p>
                    </div>
                    <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-wider">
                      <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block"></span> Inscriptos</span>
                      <span className="flex items-center gap-1.5 text-cyan-400"><span className="w-2.5 h-2.5 rounded-sm bg-cyan-500 inline-block"></span> Mesas</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto pb-2">
                    <div className="flex items-end gap-3 sm:gap-5 min-w-[460px] h-52 pt-6 px-2 border-b border-zinc-800">
                      {eventosCronologicos.map((ev) => {
                        const hInscr = Math.max(8, Math.round(((ev.inscriptos_titulares || 0) / maxInscriptosGrafico) * 100));
                        const hMesas = Math.max(8, Math.round(((ev.total_mesas || 0) / maxMesasGrafico) * 100));
                        return (
                          <div key={ev.id} className="flex-1 flex flex-col items-center gap-2 min-w-[44px] h-full justify-end group">
                            <div className="flex items-end justify-center gap-1.5 w-full h-36">
                              <div className="flex flex-col items-center justify-end h-full w-4 sm:w-6">
                                <span className="text-[9px] font-mono font-black text-emerald-400 mb-1">{ev.inscriptos_titulares}</span>
                                <div
                                  style={{ height: `${hInscr}%` }}
                                  className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-500 group-hover:brightness-125"
                                  title={`${ev.nombre}: ${ev.inscriptos_titulares} inscriptos`}
                                />
                              </div>
                              <div className="flex flex-col items-center justify-end h-full w-4 sm:w-6">
                                <span className="text-[9px] font-mono font-black text-cyan-400 mb-1">{ev.total_mesas}</span>
                                <div
                                  style={{ height: `${hMesas}%` }}
                                  className="w-full rounded-t-md bg-gradient-to-t from-cyan-700 to-cyan-400 transition-all duration-500 group-hover:brightness-125"
                                  title={`${ev.nombre}: ${ev.total_mesas} mesas`}
                                />
                              </div>
                            </div>
                            <span className="text-[9px] text-zinc-400 font-bold text-center truncate w-full max-w-[76px]" title={`${ev.nombre} (${ev.fecha})`}>
                              {ev.fecha ? ev.fecha.slice(5) : ev.nombre.slice(0, 8)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Gráfico 2: Ocupación % por Jornada */}
              {eventosCronologicos.length > 0 && (
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-5 sm:p-6">
                  <h4 className="text-sm font-black text-white uppercase tracking-widest mb-4">🎯 Tasa de Ocupación por Jornada</h4>
                  <div className="space-y-3">
                    {eventos.slice(0, 8).map((ev) => {
                      const barColor = ev.ocupacion_pct >= 80 ? 'bg-emerald-500' : ev.ocupacion_pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';
                      return (
                        <div key={ev.id} className="space-y-1">
                          <div className="flex justify-between items-center text-xs gap-2">
                            <span className="text-zinc-300 font-bold truncate">{ev.nombre} <span className="text-zinc-500 text-[10px]">({ev.fecha})</span></span>
                            <span className="font-mono font-black text-white shrink-0">
                              {ev.ocupacion_pct}% <span className="text-zinc-500 text-[10px] font-normal">({ev.inscriptos_titulares}/{ev.cupo_total})</span>
                            </span>
                          </div>
                          <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                            <div style={{ width: `${ev.ocupacion_pct}%` }} className={`h-full rounded-full transition-all duration-700 ${barColor}`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tabla Histórica Detallada */}
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 shadow-2xl">
                <div className="p-4 border-b border-zinc-800 bg-zinc-950/50 flex justify-between items-center">
                  <h4 className="text-sm font-black text-white uppercase tracking-widest">📜 Detalle Histórico de Jornadas</h4>
                  <span className="text-[10px] text-zinc-500 font-bold">{eventos.length} registros</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[640px]">
                    <thead className="bg-zinc-800/30 text-[9px] font-black uppercase tracking-widest text-zinc-500">
                      <tr>
                        <th className="p-3.5">Fecha</th>
                        <th className="p-3.5">Evento</th>
                        <th className="p-3.5 text-center">Mesas (Rol/JM)</th>
                        <th className="p-3.5 text-center">Inscriptos / Cupo</th>
                        <th className="p-3.5 text-center">Ocupación</th>
                        <th className="p-3.5 text-center">DMs</th>
                        <th className="p-3.5 text-center">Asistencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/50 text-xs">
                      {eventos.map((e) => (
                        <tr key={e.id} className="hover:bg-cyan-500/5 transition-colors">
                          <td className="p-3.5 font-mono text-zinc-400 whitespace-nowrap">{e.fecha}</td>
                          <td className="p-3.5 font-bold text-zinc-200 uppercase italic max-w-[220px] truncate" title={e.nombre}>{e.nombre}</td>
                          <td className="p-3.5 text-center font-mono text-zinc-300">
                            {e.total_mesas} <span className="text-[10px] text-zinc-500">({e.mesas_rol}/{e.mesas_juegos})</span>
                          </td>
                          <td className="p-3.5 text-center font-mono text-emerald-400 font-bold">
                            {e.inscriptos_titulares} <span className="text-zinc-600">/ {e.cupo_total}</span>
                          </td>
                          <td className="p-3.5 text-center">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              e.ocupacion_pct >= 80 ? 'bg-emerald-500/15 text-emerald-400' : e.ocupacion_pct >= 50 ? 'bg-amber-500/15 text-amber-400' : 'bg-zinc-800 text-zinc-400'
                            }`}>
                              {e.ocupacion_pct}%
                            </span>
                          </td>
                          <td className="p-3.5 text-center font-mono text-purple-300 font-bold">{e.dms_activos}</td>
                          <td className="p-3.5 text-center font-mono text-cyan-300">
                            {e.asistencia_pct !== null ? `${e.asistencia_pct}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : eventoActualObj ? (
            /* Vista de 1 Jornada Puntual */
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              <MetricCard titulo="Mesas Totales" valor={eventoActualObj.total_mesas} subtitulo={`${eventoActualObj.mesas_rol} Rol • ${eventoActualObj.mesas_juegos} JM`} color="emerald" />
              <MetricCard titulo="Inscriptos" valor={eventoActualObj.inscriptos_titulares} subtitulo={`${eventoActualObj.inscriptos_espera} en espera`} color="amber" />
              <MetricCard titulo="Ocupación" valor={`${eventoActualObj.ocupacion_pct}%`} subtitulo={`Cupo: ${eventoActualObj.cupo_total}`} color="purple" />
              <MetricCard titulo="Organizadores" valor={eventoActualObj.dms_activos} subtitulo="DMs activos" color="rose" />
              <MetricCard titulo="Asistencia Real" valor={eventoActualObj.asistencia_pct !== null ? `${eventoActualObj.asistencia_pct}%` : 'N/D'} subtitulo={`${eventoActualObj.asistentes_presentes} pres. / ${eventoActualObj.ausentes} aus.`} color="cyan" />
            </div>
          ) : null}
        </div>
      )}

      {/* ========================================================= */}
      {/* PESTAÑA 2: COMPARADOR MANO A MANO ENTRE 2 EVENTOS         */}
      {/* ========================================================= */}
      {pestanaActiva === 'comparar' && (
        <div className="animate-in fade-in duration-500 space-y-6">
          {eventos.length < 2 ? (
            <div className="bg-zinc-950/60 border border-zinc-800 rounded-2xl p-8 text-center text-zinc-400 text-xs uppercase tracking-widest font-bold">
              Se necesitan al menos 2 jornadas registradas para comparar evolución.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-zinc-950/70 border border-zinc-800 p-5 rounded-2xl">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400">📅 Evento A (Base de referencia)</label>
                  <select
                    value={compararA}
                    onChange={(e) => setCompararA(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl py-3 px-4 text-white font-bold text-xs outline-none focus:border-cyan-500 cursor-pointer"
                  >
                    {eventos.map(ev => (
                      <option key={ev.id} value={ev.id}>{ev.fecha} — {ev.nombre}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-cyan-400">⚔️ Evento B (A comparar contra A)</label>
                  <select
                    value={compararB}
                    onChange={(e) => setCompararB(e.target.value)}
                    className="w-full bg-zinc-900 border border-cyan-500/40 rounded-xl py-3 px-4 text-white font-bold text-xs outline-none focus:border-cyan-400 cursor-pointer"
                  >
                    {eventos.map(ev => (
                      <option key={ev.id} value={ev.id}>{ev.fecha} — {ev.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>

              {evA && evB && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    { label: 'Inscriptos Titulares', valA: evA.inscriptos_titulares, valB: evB.inscriptos_titulares, sufijo: '' },
                    { label: 'Mesas Totales', valA: evA.total_mesas, valB: evB.total_mesas, sufijo: '' },
                    { label: 'Ocupación de Cupos', valA: evA.ocupacion_pct, valB: evB.ocupacion_pct, sufijo: '%' },
                    { label: 'DMs / Organizadores', valA: evA.dms_activos, valB: evB.dms_activos, sufijo: '' },
                    { label: 'Mesas de Rol', valA: evA.mesas_rol, valB: evB.mesas_rol, sufijo: '' },
                    { label: 'Juegos de Mesa', valA: evA.mesas_juegos, valB: evB.mesas_juegos, sufijo: '' }
                  ].map((m, idx) => {
                    const { diff, pct } = calcularVariacion(m.valA, m.valB);
                    const maxVal = Math.max(1, m.valA, m.valB);
                    const colorVar = diff > 0 ? 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' : diff < 0 ? 'text-rose-400 bg-rose-500/15 border-rose-500/30' : 'text-zinc-400 bg-zinc-800 border-zinc-700';
                    return (
                      <div key={idx} className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">{m.label}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${colorVar}`}>
                            {diff > 0 ? `▲ +${pct}%` : diff < 0 ? `▼ ${pct}%` : '= 0%'}
                          </span>
                        </div>

                        <div className="space-y-2.5 text-xs">
                          <div>
                            <div className="flex justify-between text-zinc-400 mb-1">
                              <span className="truncate max-w-[160px]">A: {evA.nombre}</span>
                              <span className="font-mono font-bold text-zinc-200">{m.valA}{m.sufijo}</span>
                            </div>
                            <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
                              <div style={{ width: `${Math.round((m.valA / maxVal) * 100)}%` }} className="h-full bg-zinc-500 rounded-full" />
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between text-cyan-300 mb-1">
                              <span className="truncate max-w-[160px]">B: {evB.nombre}</span>
                              <span className="font-mono font-black text-white">{m.valB}{m.sufijo}</span>
                            </div>
                            <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
                              <div style={{ width: `${Math.round((m.valB / maxVal) * 100)}%` }} className="h-full bg-cyan-500 rounded-full" />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* PESTAÑAS DE DETALLE: ROL / JUEGOS DE MESA / ESCAPES       */}
      {/* ========================================================= */}
      {pestanaActiva === 'rol' && (
        <div className="animate-in fade-in duration-500 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1">
            <TopRankings titulo="Top Sistemas Rol" icono="🎲" data={topRol} color="amber" />
          </div>
          <div className="lg:col-span-2">
            {eventoSeleccionado === 'global' ? (
              <div className="bg-zinc-900/50 border border-zinc-800 p-8 rounded-2xl text-center text-zinc-500 text-xs uppercase tracking-widest font-black italic">
                Seleccioná una jornada específica arriba para ver el detalle mesa por mesa.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 shadow-2xl h-fit">
                <div className="p-4 border-b border-zinc-800 bg-zinc-950/50"><h4 className="text-sm font-black text-white uppercase tracking-widest">Mesas de Rol Desplegadas</h4></div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[460px]">
                    <thead className="bg-zinc-800/30 text-[9px] font-black uppercase tracking-widest text-zinc-500">
                      <tr><th className="p-4">Aventura</th><th className="p-4">Dungeon Master</th><th className="p-4 text-center">Ocupación</th></tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/50">
                      {cargandoDetalles ? <tr><td colSpan="3" className="p-8 text-center text-zinc-500">Cargando...</td></tr> :
                        mesasRol.length > 0 ? mesasRol.map(m => (
                          <tr key={m.id} className="hover:bg-amber-500/5">
                            <td className="p-4">
                              <p className="text-zinc-200 text-xs font-bold uppercase truncate max-w-[200px]">{m.titulo}</p>
                              <p className="text-[9px] text-zinc-500 uppercase tracking-widest truncate">{m.sistema}</p>
                            </td>
                            <td className="p-4 text-[10px] font-bold text-zinc-400 uppercase italic truncate">{m.dmNombre}</td>
                            <td className="p-4 text-center">
                              <span className="text-amber-500 font-black">{m.jugadoresIniciales}</span><span className="text-zinc-600 font-bold text-xs"> / {m.cupo}</span>
                            </td>
                          </tr>
                        )) : <tr><td colSpan="3" className="p-8 text-center text-zinc-600 font-bold italic text-xs uppercase tracking-widest">No se abrieron mesas de rol en este evento.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {pestanaActiva === 'juegos_mesa' && (
        <div className="animate-in fade-in duration-500 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1">
            <TopRankings titulo="Top Juegos de Mesa" icono="🃏" data={topJuegosMesa} color="rose" />
          </div>
          <div className="lg:col-span-2">
            {eventoSeleccionado === 'global' ? (
              <div className="bg-zinc-900/50 border border-zinc-800 p-8 rounded-2xl text-center text-zinc-500 text-xs uppercase tracking-widest font-black italic">
                Seleccioná una jornada específica arriba para ver el detalle de Juegos de Mesa.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 shadow-2xl h-fit">
                <div className="p-4 border-b border-zinc-800 bg-zinc-950/50"><h4 className="text-sm font-black text-white uppercase tracking-widest">Juegos Convocados</h4></div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[460px]">
                    <thead className="bg-zinc-800/30 text-[9px] font-black uppercase tracking-widest text-zinc-500">
                      <tr><th className="p-4">Título</th><th className="p-4">Organizador</th><th className="p-4 text-center">Ocupación</th></tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/50">
                      {cargandoDetalles ? <tr><td colSpan="3" className="p-8 text-center text-zinc-500">Cargando...</td></tr> :
                        mesasJuegos.length > 0 ? mesasJuegos.map(m => (
                          <tr key={m.id} className="hover:bg-rose-500/5">
                            <td className="p-4">
                              <p className="text-zinc-200 text-xs font-bold uppercase truncate max-w-[200px]">{m.titulo}</p>
                              <p className="text-[9px] text-zinc-500 uppercase tracking-widest truncate">{m.sistema}</p>
                            </td>
                            <td className="p-4 text-[10px] font-bold text-zinc-400 uppercase italic truncate">{m.dmNombre}</td>
                            <td className="p-4 text-center">
                              <span className="text-rose-500 font-black">{m.jugadoresIniciales}</span><span className="text-zinc-600 font-bold text-xs"> / {m.cupo}</span>
                            </td>
                          </tr>
                        )) : <tr><td colSpan="3" className="p-8 text-center text-zinc-600 font-bold italic text-xs uppercase tracking-widest">No se convocaron juegos de mesa.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {pestanaActiva === 'escapes' && (
        <div className="animate-in fade-in duration-500 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1">
            <TopRankings titulo="Top Escape Rooms" icono="🔐" data={topEscapes} color="purple" />
          </div>
          <div className="lg:col-span-2">
            {eventoSeleccionado === 'global' ? (
              <div className="bg-zinc-900/50 border border-zinc-800 p-8 rounded-2xl text-center text-zinc-500 text-xs uppercase tracking-widest font-black italic">
                Seleccioná una jornada específica arriba para ver el detalle de Escape Rooms.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 shadow-2xl h-fit">
                <div className="p-4 border-b border-zinc-800 bg-zinc-950/50"><h4 className="text-sm font-black text-white uppercase tracking-widest">Escape Rooms Activos</h4></div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[460px]">
                    <thead className="bg-zinc-800/30 text-[9px] font-black uppercase tracking-widest text-zinc-500">
                      <tr><th className="p-4">Sala</th><th className="p-4">Turnos</th><th className="p-4 text-center">Anotados</th></tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/50">
                      {cargandoDetalles ? <tr><td colSpan="3" className="p-8 text-center text-zinc-500">Cargando...</td></tr> :
                        escapeRooms.length > 0 ? escapeRooms.map(room => {
                          const totalAnotados = (room.turnos || []).reduce((acc, t) => acc + (t.anotados || 0), 0);
                          const totalCapacidad = (room.cupo_por_turno || 0) * (room.turnos?.length || 0);
                          return (
                            <tr key={room.id} className="hover:bg-purple-500/5">
                              <td className="p-4 font-bold text-xs text-zinc-200 uppercase">{room.titulo}</td>
                              <td className="p-4 text-xs text-zinc-400">{room.turnos?.length || 0} turnos</td>
                              <td className="p-4 text-center font-mono">
                                <span className="text-purple-400 font-black">{totalAnotados}</span><span className="text-zinc-600"> / {totalCapacidad}</span>
                              </td>
                            </tr>
                          );
                        }) : <tr><td colSpan="3" className="p-8 text-center text-zinc-600 font-bold italic text-xs uppercase tracking-widest">No se registraron Escape Rooms en este evento.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Estadisticas;
