import { api } from './api.js';

const CACHE_TTL_MS = 5 * 60 * 1000;
const STORAGE_PREFIX = 'donatrack.subcategorias.';
const cacheByRole = new Map();
const inflightByRole = new Map();

export function isAbortError(error) {
  return Boolean(
    error
    && (error.code === 'ERR_CANCELED' || error.name === 'CanceledError' || error.name === 'AbortError'),
  );
}

export function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function createAbortError() {
  const error = new Error('Búsqueda cancelada');
  error.name = 'AbortError';
  return error;
}

function readStorageCache(role) {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${role}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items) || !parsed.items.length || Date.now() > Number(parsed.expiresAt || 0)) {
      sessionStorage.removeItem(`${STORAGE_PREFIX}${role}`);
      return null;
    }
    return {
      items: parsed.items,
      expiresAt: Number(parsed.expiresAt),
      complete: Boolean(parsed.complete),
    };
  } catch {
    return null;
  }
}

function writeStorageCache(role, entry) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${role}`, JSON.stringify(entry));
  } catch {
    /* Ignorar si sessionStorage no está disponible o lleno. */
  }
}

function removeStorageCache(role) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (role) {
      sessionStorage.removeItem(`${STORAGE_PREFIX}${role}`);
    } else {
      Object.keys(sessionStorage)
        .filter((key) => key.startsWith(STORAGE_PREFIX))
        .forEach((key) => sessionStorage.removeItem(key));
    }
  } catch {
    /* Ignorar errores de almacenamiento. */
  }
}

function extractSubcategoryFields(raw, fallbackCategory = '') {
  if (raw && typeof raw === 'object') {
    return {
      name: raw.descripcion || raw.nombre || raw.subCategoria || raw.subcategoria || '',
      category: raw.categoria || fallbackCategory,
    };
  }
  return { name: raw, category: fallbackCategory };
}

function addCandidate(map, rawName, rawCategory = '') {
  const extracted = extractSubcategoryFields(rawName, rawCategory);
  const name = String(extracted.name || '').trim();
  const key = normalizeSearchText(name);
  if (!key) return;
  const category = String(extracted.category || '').trim().toUpperCase();
  const existing = map.get(key);
  if (!existing) {
    map.set(key, { name, category });
  } else if (!existing.category && category) {
    existing.category = category;
  }
}

export function collectSubcategories({
  donations = [],
  needs = [],
  donacionesEntidadBeneficiaria = [],
  featured = [],
  existing = [],
} = {}) {
  const map = new Map();

  (Array.isArray(existing) ? existing : []).forEach((item) => {
    addCandidate(map, item?.name, item?.category);
  });

  const donationItems = Array.isArray(donations) ? donations : donations?.content || [];
  donationItems.forEach((donation) => {
    (donation?.donacionesSegmentadas || []).forEach((segment) => {
      addCandidate(map, segment?.subCategoria || segment?.subcategoria, segment?.categoria);
    });
    (donation?.bienes || []).forEach((good) => {
      addCandidate(map, good?.subCategoria || good?.subcategoria, good?.categoria);
    });
  });

  (Array.isArray(needs) ? needs : []).forEach((need) => {
    addCandidate(map, need?.subCategoriaNombre || need?.subCategoria, need?.categoria);
  });

  (Array.isArray(donacionesEntidadBeneficiaria) ? donacionesEntidadBeneficiaria : []).forEach((donation) => {
    (donation?.segmentos || []).forEach((segment) => {
      addCandidate(map, segment?.subcategoria || segment?.subCategoria, segment?.categoria);
    });
  });

  (Array.isArray(featured) ? featured : []).forEach((item) => {
    addCandidate(map, item?.subCategoria || item?.subcategoria, item?.categoria);
  });

  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function filterSubcategories(items, query, { category = '', limit = 8 } = {}) {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedCategory = normalizeSearchText(category);

  const hasExactMatch = normalizedQuery.length > 0
    && items.some((item) => normalizeSearchText(item.name) === normalizedQuery);

  const matched = normalizedQuery
    ? items.filter((item) => normalizeSearchText(item.name).includes(normalizedQuery))
    : [...items];

  matched.sort((a, b) => {
    const normA = normalizeSearchText(a.name);
    const normB = normalizeSearchText(b.name);
    const exactA = normalizedQuery && normA === normalizedQuery ? 0 : 1;
    const exactB = normalizedQuery && normB === normalizedQuery ? 0 : 1;
    if (exactA !== exactB) return exactA - exactB;
    if (normalizedCategory) {
      const catA = normalizeSearchText(a.category) === normalizedCategory ? 0 : 1;
      const catB = normalizeSearchText(b.category) === normalizedCategory ? 0 : 1;
      if (catA !== catB) return catA - catB;
    }
    const startsA = normalizedQuery && normA.startsWith(normalizedQuery) ? 0 : 1;
    const startsB = normalizedQuery && normB.startsWith(normalizedQuery) ? 0 : 1;
    if (startsA !== startsB) return startsA - startsB;
    return a.name.localeCompare(b.name, 'es');
  });

  return {
    suggestions: matched.slice(0, limit),
    hasExactMatch,
  };
}

function getFreshEntry(role) {
  let entry = cacheByRole.get(role);
  if (!entry) {
    entry = readStorageCache(role);
    if (entry) cacheByRole.set(role, entry);
  }
  if (!entry) return null;
  if (Date.now() > entry.expiresAt || !entry.items.length) {
    cacheByRole.delete(role);
    removeStorageCache(role);
    return null;
  }
  return entry;
}

function saveCache(role, items, { complete = false } = {}) {
  if (!items.length) return items;
  const previous = cacheByRole.get(role);
  const entry = {
    items,
    expiresAt: Date.now() + CACHE_TTL_MS,
    complete: complete || Boolean(previous?.complete),
  };
  cacheByRole.set(role, entry);
  writeStorageCache(role, entry);
  return items;
}

export function hasCachedSubcategories(role = 'ADMIN') {
  return Boolean(getFreshEntry(role)?.items.length);
}

export function seedSubcategories(role, sources) {
  const current = getFreshEntry(role)?.items || [];
  const merged = collectSubcategories({ ...sources, existing: current });
  if (merged.length) {
    saveCache(role, merged);
  }
  return merged;
}

export function addSubcategoryToCache(role, name, category = '') {
  const current = getFreshEntry(role)?.items || [];
  const merged = collectSubcategories({
    existing: [...current, { name, category }],
  });
  return saveCache(role, merged);
}

export function clearSubcategoryCache(role) {
  if (role) {
    cacheByRole.delete(role);
    inflightByRole.delete(role);
    removeStorageCache(role);
  } else {
    cacheByRole.clear();
    inflightByRole.clear();
    removeStorageCache();
  }
}

async function fetchAdminEntidadBeneficiariaNeeds() {
  try {
    const { data = [] } = await api.get('/entidadBeneficiaria');
    const list = Array.isArray(data) ? data : data.content || [];
    const needResponses = await Promise.allSettled(
      list
        .map((raw) => raw.idEntidadBeneficiaria ?? raw.id)
        .filter((id) => id !== undefined && id !== null)
        .map((id) => api.get(`/api/necesidades/entidad/${encodeURIComponent(id)}`)),
    );
    return needResponses.flatMap((res) => (
      res.status === 'fulfilled' && Array.isArray(res.value?.data) ? res.value.data : []
    ));
  } catch {
    return [];
  }
}

function fetchCatalogForRole(role) {
  const existingPromise = inflightByRole.get(role);
  if (existingPromise) return existingPromise;

  const requestPromise = (async () => {
    if (role === 'ENTIDAD_BENEFICIARIA') {
      const settled = await Promise.allSettled([
        api.get('/api/necesidades/me'),
        api.get('/entidades/me/donaciones'),
        api.get('/api/publico/donaciones/destacadas'),
      ]);
      const values = settled.map((res) => (res.status === 'fulfilled' ? res.value?.data : []));
      const previous = getFreshEntry(role)?.items || [];
      const catalog = collectSubcategories({
        needs: values[0],
        donacionesEntidadBeneficiaria: values[1],
        featured: values[2],
        existing: previous,
      });
      return saveCache(role, catalog, { complete: true });
    }

    const donationsPromise = api.get('/donaciones').then(({ data }) => {
      seedSubcategories(role, { donations: data });
      return data;
    });
    const featuredPromise = api.get('/api/publico/donaciones/destacadas').then(({ data }) => {
      seedSubcategories(role, { featured: data });
      return data;
    });
    const needsPromise = fetchAdminEntidadBeneficiariaNeeds().then((needs) => {
      seedSubcategories(role, { needs });
      return needs;
    });

    const settled = await Promise.allSettled([donationsPromise, featuredPromise, needsPromise]);
    const values = settled.map((res) => (res.status === 'fulfilled' ? res.value : []));
    const previous = getFreshEntry(role)?.items || [];
    const catalog = collectSubcategories({
      donations: values[0],
      featured: values[1],
      needs: values[2],
      existing: previous,
    });
    return saveCache(role, catalog, { complete: true });
  })().finally(() => {
    inflightByRole.delete(role);
  });

  inflightByRole.set(role, requestPromise);
  return requestPromise;
}

export function prefetchSubcategories(role = 'ADMIN') {
  const entry = getFreshEntry(role);
  if (entry?.complete) return Promise.resolve(entry.items);
  return fetchCatalogForRole(role).catch(() => entry?.items || []);
}

function awaitWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

export async function searchSubcategories(query, { signal, role = 'ADMIN', category = '', limit = 8 } = {}) {
  if (signal?.aborted) throw createAbortError();
  const entry = getFreshEntry(role);
  if (entry?.items.length) {
    return filterSubcategories(entry.items, query, { category, limit });
  }
  const catalog = await awaitWithSignal(fetchCatalogForRole(role), signal);
  if (signal?.aborted) throw createAbortError();
  return filterSubcategories(catalog, query, { category, limit });
}
