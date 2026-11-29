import { isAxiosError } from 'axios';

export function errorRegistro(error: unknown) {
  const fallback = 'No se pudo crear la cuenta. Revisá los datos.';
  if (!isAxiosError(error)) return fallback;

  const response = error.response;
  const tipo = String(response?.headers?.['content-type'] ?? '');
  let datos: unknown = response?.data;
  if (!response || response.status >= 500 || /\btext\/html\b/i.test(tipo)
      || (typeof datos === 'string' && datos.trimStart().startsWith('<'))) {
    return 'El servicio de registro no está disponible. Esperá un momento y volvé a intentar con los mismos datos.';
  }
  if (typeof datos === 'string' && datos.trimStart().startsWith('{')) {
    try { datos = JSON.parse(datos); } catch { datos = undefined; }
  }
  if (datos && typeof datos === 'object') {
    const { detail, message } = datos as { detail?: unknown; message?: unknown };
    datos = typeof detail === 'string' && detail.trim() ? detail : message;
  }
  if (typeof datos === 'string' && datos.trim() && !datos.trimStart().startsWith('<')) {
    return datos.trim();
  }
  if (response.status === 409) {
    return 'Ya existe una cuenta o perfil con esos datos. Si necesitás recuperar el acceso, consultá a administración.';
  }
  return fallback;
}
