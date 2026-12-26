import{a as h,j as t}from"./vendor-ui-Crx5Z0k1.js";const d=[{bg:"#ef4444",borde:"#b91c1c"},{bg:"#f59e0b",borde:"#d97706"},{bg:"#10b981",borde:"#059669"},{bg:"#3b82f6",borde:"#2563eb"},{bg:"#8b5cf6",borde:"#7c3aed"},{bg:"#ec4899",borde:"#db2777"},{bg:"#06b6d4",borde:"#0891b2"}];function y({usuario:i,onCerrar:c}){const b=Array.from({length:22}).map((e,a)=>{const o=d[a%d.length],r=Math.floor(Math.random()*92)+2,n=6+a%5*1.5,s=a*.35%4,l=.75+a%4*.15;return{id:a,color:o,left:r,animDuration:n,animDelay:s,scale:l}}),x=Array.from({length:30}).map((e,a)=>{const o=d[a%d.length].bg,r=Math.floor(Math.random()*96)+2,n=4+a%4,s=a*.2%3,l=a%2===0?"rounded-full":"rounded-sm rotate-45";return{id:a,color:o,left:r,animDuration:n,animDelay:s,shape:l}});h.useEffect(()=>{const e=a=>{a.key==="Escape"&&c()};return window.addEventListener("keydown",e),()=>window.removeEventListener("keydown",e)},[c]);const u=i.nombre_completo||i.nombre||"Aventurero",m=(()=>{if(i?.fecha_nacimiento){const e=String(i.fecha_nacimiento).split("T")[0].split("-");if(e.length>=3){const a=parseInt(e[0],10),o=parseInt(e[1],10),r=parseInt(e[2],10);if(!isNaN(a)&&!isNaN(o)&&!isNaN(r)){const n=new Date(Date.now()-108e5);let s=n.getUTCFullYear()-a;const l=n.getUTCMonth()+1,f=n.getUTCDate();if((l<o||l===o&&f<r)&&s--,s>=0)return s}}}return i?.edad??null})();return t.jsxs("div",{className:"fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-hidden animate-in fade-in duration-500",children:[t.jsx("style",{children:`
        @keyframes subirGlobo {
          0% {
            transform: translateY(115vh) rotate(0deg);
            opacity: 0;
          }
          10% {
            opacity: 0.95;
          }
          50% {
            transform: translateY(50vh) rotate(6deg);
          }
          80% {
            transform: translateY(15vh) rotate(-6deg);
          }
          100% {
            transform: translateY(-25vh) rotate(4deg);
            opacity: 0;
          }
        }
        @keyframes caerConfeti {
          0% {
            transform: translateY(-10vh) rotate(0deg);
            opacity: 1;
          }
          100% {
            transform: translateY(110vh) rotate(720deg);
            opacity: 0;
          }
        }
      `}),t.jsxs("div",{className:"absolute inset-0 pointer-events-none overflow-hidden z-10",children:[b.map(e=>t.jsxs("div",{style:{position:"absolute",left:`${e.left}%`,bottom:"-120px",animation:`subirGlobo ${e.animDuration}s ease-in infinite`,animationDelay:`${e.animDelay}s`,transform:`scale(${e.scale})`,zIndex:10},className:"flex flex-col items-center select-none",children:[t.jsx("div",{className:"w-14 h-18 rounded-[50%_50%_50%_50%_/_40%_40%_60%_60%] relative shadow-2xl",style:{backgroundColor:e.color.bg,border:`2px solid ${e.color.borde}`},children:t.jsx("div",{className:"absolute top-2 left-2.5 w-3 h-5 bg-white/40 rounded-full rotate-[-25deg]"})}),t.jsx("div",{className:"w-2.5 h-2 -mt-0.5 rounded-b-md",style:{backgroundColor:e.color.borde}}),t.jsx("div",{className:"w-0.5 h-16 bg-white/40"})]},e.id)),x.map(e=>t.jsx("div",{style:{position:"absolute",left:`${e.left}%`,top:"-20px",width:"10px",height:"10px",backgroundColor:e.color,animation:`caerConfeti ${e.animDuration}s linear infinite`,animationDelay:`${e.animDelay}s`,zIndex:11},className:`${e.shape} shadow-md`},e.id))]}),t.jsxs("div",{className:"relative z-20 max-w-lg w-full bg-stone-950/95 border-2 border-amber-500/50 rounded-[2.5rem] p-6 sm:p-8 shadow-[0_0_60px_rgba(245,158,11,0.25)] text-center text-stone-200 animate-in zoom-in-95 duration-300",children:[t.jsx("div",{className:"w-20 h-20 mx-auto mb-4 bg-amber-500/10 border-2 border-amber-500/40 rounded-full flex items-center justify-center text-4xl shadow-inner animate-bounce",children:"🎂"}),t.jsx("span",{className:"text-[11px] font-black uppercase tracking-widest text-amber-400 bg-amber-500/10 px-4 py-1.5 rounded-full border border-amber-500/30 inline-block mb-3",children:"🎉 ¡El Gremio está de Fiesta! 🎉"}),t.jsxs("h3",{className:"text-2xl sm:text-3xl font-black text-white italic uppercase tracking-tight mb-2",children:["¡Feliz Cumpleaños, ",u,"!"]}),m!=null&&t.jsxs("p",{className:"text-amber-300 font-bold text-sm mb-3",children:["✨ Celebrando hoy tus ",t.jsxs("strong",{children:[m," años"]})," de vida y aventuras ✨"]}),t.jsxs("p",{className:"text-stone-300 text-xs sm:text-sm leading-relaxed mb-6 font-medium",children:["Que tus tiradas siempre saquen ",t.jsx("strong",{children:"20s naturales"}),", que la inspiración nunca abandone tu hoja de personaje y que tus travesías por el reino estén colmadas de risas, botín legendario y buena compañía."]}),t.jsxs("div",{className:"bg-stone-900/80 border border-stone-800 rounded-2xl p-3 mb-6 text-xs text-stone-400 italic",children:["⚔️ Con el cariño y honor de toda la comunidad de la ",t.jsx("strong",{children:"Asociación de Rol La Pampa"}),"."]}),t.jsxs("button",{onClick:c,className:"w-full py-3.5 px-6 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-stone-950 font-black uppercase tracking-wider text-xs rounded-2xl shadow-xl transition-all transform hover:scale-[1.02] cursor-pointer flex items-center justify-center gap-2",children:[t.jsx("span",{children:"🎲"}),t.jsx("span",{children:"¡A Rodar los Dados y Festejar!"}),t.jsx("span",{children:"🎈"})]})]})]})}export{y as default};
