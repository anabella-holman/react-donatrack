export function extractGoogleEmail(credential) {
  try {
    const parts = String(credential || '').split('.');
    if (parts.length < 2) return '';
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    );
    const payload = JSON.parse(json);
    return typeof payload?.email === 'string' ? payload.email.trim() : '';
  } catch {
    return '';
  }
}

export function renderGoogleButton(target, { onCredential, onError, buttonText = 'signin_with' }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    onError(new Error('El acceso con Google no está configurado.'));
    return;
  }

  let initialized = false;
  const render = () => {
    if (initialized || !window.google?.accounts?.id || !target) return;
    initialized = true;
    target.replaceChildren();
    window.google.accounts.id.initialize({ client_id: clientId, callback: ({ credential }) => onCredential(credential) });
    window.google.accounts.id.renderButton(target, { theme: 'outline', size: 'large', shape: 'pill', text: buttonText, width: 320 });
  };

  if (window.google?.accounts?.id) {
    render();
    return;
  }
  let script = document.querySelector('script[data-google-identity]');
  if (!script) {
    script = document.createElement('script');
    script.dataset.googleIdentity = 'true';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    document.head.append(script);
  }
  script.addEventListener('load', render, { once: true });
  script.addEventListener('error', () => onError(new Error('No se pudo cargar el acceso con Google.')), { once: true });
}
