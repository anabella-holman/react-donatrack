const PREFIX = 'dt_cache:';
const DEFAULT_TTL_MS = 2 * 60 * 1000;

function getStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.sessionStorage || null;
  } catch {
    return null;
  }
}

export async function cachedGet(key, fetcher, { ttlMs = DEFAULT_TTL_MS, storage } = {}) {
  const store = getStorage(storage);
  try {
    const raw = store?.getItem(PREFIX + key);
    if (raw) {
      const { expiresAt, data } = JSON.parse(raw);
      if (Date.now() < expiresAt) return data;
      store.removeItem(PREFIX + key);
    }
  } catch { /* sin storage */ }

  const data = await fetcher();
  try {
    store?.setItem(PREFIX + key, JSON.stringify({ expiresAt: Date.now() + ttlMs, data }));
  } catch { /* cuota llena */ }
  return data;
}

export function clearCache(prefix = '', { storage } = {}) {
  const store = getStorage(storage);
  if (!store) return;
  try {
    for (let i = store.length - 1; i >= 0; i -= 1) {
      const key = store.key(i);
      if (key?.startsWith(PREFIX + prefix)) store.removeItem(key);
    }
  } catch { /* sin storage */ }
}
