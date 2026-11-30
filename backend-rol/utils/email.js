// 📧 Servicio de envío de correos transaccionales vía Resend (API HTTPS, sin dependencias extra)

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const EMAIL_FROM = process.env.EMAIL_FROM || 'Rol La Pampa <no-reply@rollapampa.org>';

const estaEmailConfigurado = () => Boolean(RESEND_API_KEY && RESEND_API_KEY.trim());

const enviarEmail = async ({ to, subject, html }) => {
  if (!estaEmailConfigurado()) {
    return { ok: false, error: 'RESEND_API_KEY no configurada' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: Array.isArray(to) ? to : [to],
        subject,
        html
      }),
      signal: AbortSignal.timeout(8000)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('❌ Error Resend:', res.status, data);
      return { ok: false, error: data.message || `HTTP ${res.status}` };
    }

    return { ok: true, id: data.id };
  } catch (err) {
    console.error('❌ Error de red enviando email con Resend:', err.message);
    return { ok: false, error: err.message };
  }
};

const enviarCodigoVerificacion = async ({ to, nombre, codigo }) => {
  const nombreSeguro = String(nombre || 'Aventurero').replace(/[<>]/g, '');
  const html = `
    <div style="background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:480px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:20px;padding:32px;text-align:center;">
        <div style="font-size:36px;margin-bottom:8px;">🎲</div>
        <h1 style="margin:0;font-size:22px;font-weight:900;color:#ffffff;letter-spacing:-0.02em;text-transform:uppercase;">
          Verificá tu Cuenta del Gremio
        </h1>
        <p style="color:#a1a1aa;font-size:14px;line-height:1.6;margin:16px 0 24px;">
          ¡Hola <strong style="color:#34d399;">${nombreSeguro}</strong>! Para activar tu ficha en <strong>rollapampa.org</strong>, ingresá este código de 6 dígitos:
        </p>
        <div style="background:#09090b;border:1px solid #10b981;border-radius:16px;padding:18px 24px;margin:0 auto 24px;display:inline-block;">
          <span style="font-family:monospace;font-size:32px;font-weight:900;letter-spacing:0.3em;color:#34d399;">
            ${codigo}
          </span>
        </div>
        <p style="color:#71717a;font-size:12px;margin:0;">
          Este código vence en 30 minutos. Si no creaste esta cuenta, podés ignorar este mensaje.
        </p>
      </div>
    </div>
  `;

  return enviarEmail({
    to,
    subject: `🎲 Tu código de verificación de Rol La Pampa: ${codigo}`,
    html
  });
};

const enviarCodigoRecuperacion = async ({ to, nombre, codigo }) => {
  const nombreSeguro = String(nombre || 'Aventurero').replace(/[<>]/g, '');
  const html = `
    <div style="background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:480px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:20px;padding:32px;text-align:center;">
        <div style="font-size:36px;margin-bottom:8px;">🔑</div>
        <h1 style="margin:0;font-size:22px;font-weight:900;color:#ffffff;letter-spacing:-0.02em;text-transform:uppercase;">
          Restablecer Contraseña
        </h1>
        <p style="color:#a1a1aa;font-size:14px;line-height:1.6;margin:16px 0 24px;">
          Hola <strong style="color:#f59e0b;">${nombreSeguro}</strong>, recibimos un pedido para restablecer tu contraseña en <strong>rollapampa.org</strong>. Ingresá este código de 6 dígitos en la web:
        </p>
        <div style="background:#09090b;border:1px solid #f59e0b;border-radius:16px;padding:18px 24px;margin:0 auto 24px;display:inline-block;">
          <span style="font-family:monospace;font-size:32px;font-weight:900;letter-spacing:0.3em;color:#fbbf24;">
            ${codigo}
          </span>
        </div>
        <p style="color:#71717a;font-size:12px;margin:0;">
          Este código vence en 30 minutos. Si no pediste este cambio, ignorá este correo y tu contraseña seguirá intacta.
        </p>
      </div>
    </div>
  `;

  return enviarEmail({
    to,
    subject: `🔑 Código para recuperar tu contraseña en Rol La Pampa: ${codigo}`,
    html
  });
};

module.exports = {
  estaEmailConfigurado,
  enviarEmail,
  enviarCodigoVerificacion,
  enviarCodigoRecuperacion
};
