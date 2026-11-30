export function renderGoogleButton(target, { onCredential, onError, buttonText = 'signin_with' }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    onError(new Error('El acceso con Google no está configurado.'));
    return;
  }

  let initialized = false;
  const render = () => {
    if (initialized || !window.google?.accounts?.id) return;
    initialized = true;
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
