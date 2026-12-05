import { useState } from 'react';
import Swal from 'sweetalert2';
import LogoSVG from '../assets/Logo.svg'; 

function Login(props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false); 

  const manejarLogin = async (e) => {
    e.preventDefault();

    try {
      const respuesta = await fetch('/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password })
      });

      if (respuesta.ok) {
        const datos = await respuesta.json(); 
        
        localStorage.setItem('token', datos.token);
        localStorage.setItem('usuario', JSON.stringify(datos.usuario)); 

        const Toast = Swal.mixin({
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 2000,
          timerProgressBar: true,
          background: '#09090b',
          color: '#fff',
          customClass: {
            popup: 'border border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
          }
        });

        Toast.fire({
          icon: 'success',
          title: `¡Bienvenido, ${datos.usuario.nombre}!`
        });

        setEmail('');
        setPassword('');
        props.alLoguearse(datos.usuario);
        
      } else {
        let mensajeError = 'Credenciales inválidas.';
        let dataError = {};
        try {
          dataError = await respuesta.json();
          mensajeError = dataError.error || mensajeError;
        } catch (e) {
          mensajeError = 'Los sellos mágicos están bloqueados.';
        }

        // 📧 Si falta verificar el correo, ofrecemos ingresar el código de 6 dígitos en el acto
        if (respuesta.status === 403 && dataError.requiere_verificacion) {
          const emailTarget = dataError.email || email;
          const resModal = await Swal.fire({
            title: '📧 Verificá tu Correo',
            html: `<p class="text-sm text-zinc-300 mb-3">Ingresá el código de 6 dígitos que enviamos a <b class="text-emerald-400">${emailTarget}</b>.</p>`,
            input: 'text',
            inputPlaceholder: '000000',
            inputAttributes: { maxlength: 6, inputmode: 'numeric', style: 'text-align:center;letter-spacing:0.4em;font-family:monospace;font-size:1.4rem;' },
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonText: '✅ Verificar',
            denyButtonText: '🔄 Reenviar código',
            cancelButtonText: 'Cerrar',
            background: '#09090b',
            color: '#fff',
            confirmButtonColor: '#10b981',
            denyButtonColor: '#f59e0b'
          });

          if (resModal.isDenied) {
            await fetch('/api/reenviar-verificacion', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: emailTarget })
            });
            Swal.fire({ title: '📧 Código reenviado', text: 'Revisá tu bandeja de entrada o spam.', icon: 'info', background: '#09090b', color: '#fff' });
          } else if (resModal.isConfirmed && resModal.value) {
            const resVer = await fetch('/api/verificar-email', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: emailTarget, codigo: String(resModal.value).trim() })
            });
            const dataVer = await resVer.json();
            Swal.fire({
              title: resVer.ok ? '✅ ¡Cuenta Verificada!' : 'Código inválido',
              text: dataVer.mensaje || dataVer.error,
              icon: resVer.ok ? 'success' : 'warning',
              background: '#09090b',
              color: '#fff',
              confirmButtonColor: '#10b981'
            });
          }
          return;
        }

        Swal.fire({
          title: 'Acceso Denegado',
          text: mensajeError,
          icon: 'error',
          background: '#09090b',
          color: '#fff',
          confirmButtonColor: '#10b981',
          customClass: {
            popup: 'border border-red-500/30 rounded-[2rem]'
          }
        });
      }
    } catch (error) {
      Swal.fire({
        title: 'Error de Conexión',
        text: 'El Oráculo no responde. Intenta más tarde.',
        icon: 'warning',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#ef4444'
      });
    }
  };

  const manejarOlvidePassword = async () => {
    // Paso 1: Pedir email
    const { value: emailRecuperar } = await Swal.fire({
      title: '🔑 Recuperar Contraseña',
      html: '<p class="text-sm text-zinc-300 mb-3">Ingresá el correo con el que te registraste y te enviaremos un código de 6 dígitos.</p>',
      input: 'email',
      inputValue: email || '',
      inputPlaceholder: 'aventurero@gremio.com',
      showCancelButton: true,
      confirmButtonText: 'Enviar Código',
      cancelButtonText: 'Cancelar',
      background: '#09090b',
      color: '#fff',
      confirmButtonColor: '#f59e0b',
      customClass: { popup: 'border border-amber-500/30 rounded-[2rem]' }
    });

    if (!emailRecuperar) return;

    try {
      const resEnvio = await fetch('/api/olvide-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailRecuperar.trim() })
      });
      const dataEnvio = await resEnvio.json();
      if (!resEnvio.ok) {
        return Swal.fire({ title: 'No se pudo enviar', text: dataEnvio.error || 'Intentá de nuevo más tarde.', icon: 'error', background: '#09090b', color: '#fff' });
      }

      // Paso 2: Pedir código de 6 dígitos + nueva contraseña
      const { value: formReset } = await Swal.fire({
        title: '📧 Ingresá el Código',
        html: `
          <p class="text-xs text-zinc-400 mb-4">${dataEnvio.mensaje}</p>
          <div class="flex flex-col gap-3 text-left">
            <input id="swal-reset-code" maxlength="6" inputmode="numeric" placeholder="Código de 6 dígitos" class="swal2-input !m-0 !w-full !bg-zinc-900 !text-amber-400 !border-amber-500/40 !rounded-xl !text-center !font-mono !text-xl !tracking-[0.35em]" />
            <input id="swal-reset-pass" type="password" placeholder="Nueva contraseña (mín. 8, mayúscula y número)" class="swal2-input !m-0 !w-full !bg-zinc-900 !text-white !border-zinc-700 !rounded-xl !text-sm" />
            <input id="swal-reset-pass2" type="password" placeholder="Confirmar nueva contraseña" class="swal2-input !m-0 !w-full !bg-zinc-900 !text-white !border-zinc-700 !rounded-xl !text-sm" />
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: '✅ Guardar Contraseña',
        cancelButtonText: 'Cancelar',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#10b981',
        customClass: { popup: 'border border-emerald-500/30 rounded-[2rem]' },
        preConfirm: () => {
          const codigo = document.getElementById('swal-reset-code').value.trim();
          const p1 = document.getElementById('swal-reset-pass').value;
          const p2 = document.getElementById('swal-reset-pass2').value;
          if (!/^\d{6}$/.test(codigo)) {
            Swal.showValidationMessage('Ingresá el código numérico de 6 dígitos.');
            return false;
          }
          if (p1 !== p2) {
            Swal.showValidationMessage('Las contraseñas no coinciden.');
            return false;
          }
          if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d@$!%*?&._-]{8,}$/.test(p1)) {
            Swal.showValidationMessage('Mínimo 8 caracteres, una mayúscula, una minúscula y un número.');
            return false;
          }
          return { codigo, newPassword: p1 };
        }
      });

      if (!formReset) return;

      const resReset = await fetch('/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailRecuperar.trim(), codigo: formReset.codigo, newPassword: formReset.newPassword })
      });
      const dataReset = await resReset.json();
      Swal.fire({
        title: resReset.ok ? '✅ ¡Contraseña Actualizada!' : 'No se pudo restablecer',
        text: dataReset.mensaje || dataReset.error,
        icon: resReset.ok ? 'success' : 'error',
        background: '#09090b',
        color: '#fff',
        confirmButtonColor: '#10b981'
      });
    } catch {
      Swal.fire({ title: 'Error de conexión', text: 'No pudimos conectar con el servidor.', icon: 'error', background: '#09090b', color: '#fff' });
    }
  };

  return (
    <div className="w-full flex flex-col items-center justify-center py-2 animate-in fade-in zoom-in-95 duration-700">
      
      {/* 🛡️ ESCUDO DEL GREMIO */}
      <div className="mb-6 md:mb-8 flex flex-col items-center group text-center">
        <div className="relative w-20 h-20 md:w-24 md:h-24 mb-4">
            <div className="absolute inset-0 bg-emerald-500/20 blur-2xl rounded-full group-hover:bg-emerald-500/40 transition-all duration-500"></div>
            <img 
                src={LogoSVG} 
                alt="Logo Gremio" 
                className="w-full h-full object-contain relative z-10 drop-shadow-[0_0_10px_rgba(16,185,129,0.5)] transition-transform group-hover:scale-110 duration-500" 
            />
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tighter italic">
            Asociación de Rol <span className="text-emerald-500">La Pampa</span>
        </h1>
        <p className="text-zinc-500 text-[9px] md:text-[10px] font-black tracking-[0.4em] uppercase mt-2">
            Portal de Crónicas y Aventuras
        </p>
      </div>

      {/* 🏰 TARJETA DE LOGIN */}
      <div className="w-full max-w-md bg-zinc-900/50 backdrop-blur-xl border border-zinc-800 p-6 sm:p-8 md:p-10 rounded-[2rem] md:rounded-[2.5rem] shadow-2xl relative overflow-hidden">
        
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-emerald-500/5 blur-[80px] rounded-full pointer-events-none"></div>
        <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-emerald-500/5 blur-[80px] rounded-full pointer-events-none"></div>
        
        <h2 className="text-xs md:text-sm font-black text-zinc-400 mb-8 md:mb-10 text-center uppercase tracking-[0.2em] md:tracking-[0.3em] border-b border-zinc-800 pb-4">
            Identificación de Héroe
        </h2>
        
        <form onSubmit={manejarLogin} className="space-y-6 md:space-y-8 relative z-10">
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-emerald-500/70 uppercase tracking-widest ml-1 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
              Correo Electrónico
            </label>
            <input 
              type="email" 
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl md:rounded-2xl py-3.5 md:py-4 px-4 md:px-5 text-white placeholder-zinc-700 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner font-bold text-sm md:text-base"
              placeholder="aventurero@gremio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[10px] font-black text-emerald-500/70 uppercase tracking-widest ml-1 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              Contraseña
            </label>
            <div className="relative">
              <input 
                type={mostrarPassword ? "text" : "password"}
                className="w-full bg-zinc-950/50 border border-zinc-800 rounded-xl md:rounded-2xl py-3.5 md:py-4 pl-4 md:pl-5 pr-12 md:pr-14 text-white placeholder-zinc-700 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all shadow-inner text-sm md:text-base"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setMostrarPassword(!mostrarPassword)}
                className="absolute right-3 md:right-4 top-1/2 -translate-y-1/2 text-lg md:text-xl opacity-40 hover:opacity-100 transition-opacity focus:outline-none"
                title={mostrarPassword ? "Ocultar runas" : "Revelar runas"}
              >
                {mostrarPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          <button 
            type="submit"
            className="group relative w-full overflow-hidden rounded-xl md:rounded-2xl mt-4"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-600 to-teal-600 group-hover:scale-105 transition-transform duration-500"></div>
            <div className="relative py-4 md:py-5 font-black text-white text-[10px] md:text-xs uppercase tracking-[0.2em] md:tracking-[0.3em] transition-all active:scale-95 flex items-center justify-center gap-3">
                <span className="text-sm md:text-base">⚔️</span> Entrar al Portal
            </div>
          </button>
        </form>

        {/* 🔑 RECUPERACIÓN DE CONTRASEÑA POR CORREO */}
        <div className="mt-8 md:mt-10 text-center relative z-10 border-t border-zinc-800/50 pt-6 md:pt-8 space-y-2">
            <button
              type="button"
              onClick={manejarOlvidePassword}
              className="text-xs md:text-sm font-black text-amber-400 hover:text-amber-300 uppercase tracking-widest transition-colors cursor-pointer"
            >
              🔑 ¿Olvidaste tu contraseña? Recuperar por correo
            </button>
            <p className="text-[11px] text-zinc-500">
              También podés pedir ayuda a un <span className="text-emerald-500/80 font-bold">Administrador</span> del gremio.
            </p>
            <div className="pt-2">
              <a href="/privacidad" target="_blank" rel="noreferrer" className="text-[10px] text-zinc-500 hover:text-zinc-300 underline underline-offset-4">
                Política de Privacidad
              </a>
            </div>
        </div>
      </div>

    </div>
  );
}

export default Login;