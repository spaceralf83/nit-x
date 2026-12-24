export const ENGINE_CACHE_NAME = 'nit-x-bergamot-engine-v1';
export const MODEL_CACHE_NAME = 'nit-x-bergamot-models-v1';

const ENGINE_FILES = [
  'translator.js',
  'registry.json',
  'worker/translator-worker.js',
  'worker/bergamot-translator-worker.js',
  'worker/bergamot-translator-worker.wasm',
] as const;

interface FetchModelOptions {
  checksum?: string;
  signal?: AbortSignal;
  timeout?: number;
}

function hexToBase64(hex: string): string {
  const pairs = hex.match(/.{2}/g) ?? [];
  const binary = pairs
    .map((pair) => String.fromCharCode(Number.parseInt(pair, 16)))
    .join('');
  return btoa(binary);
}

async function openCache(name: string): Promise<Cache | null> {
  if (typeof globalThis.caches === 'undefined') return null;
  return globalThis.caches.open(name).catch(() => null);
}

export async function cacheEngine(baseUrl: string): Promise<void> {
  const cache = await openCache(ENGINE_CACHE_NAME);
  if (!cache) return;
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  await Promise.all(
    ENGINE_FILES.map(async (file) => {
      const url = `${base}bergamot/${file}`;
      try {
        if (await cache.match(url)) return;
        const response = await fetch(url, { credentials: 'same-origin' });
        if (response.ok) await cache.put(url, response);
      } catch {
        return;
      }
    }),
  );
}

export async function fetchModel(
  url: string,
  options: FetchModelOptions = {},
): Promise<ArrayBuffer> {
  const cache = await openCache(MODEL_CACHE_NAME);
  const cached = await cache?.match(url).catch(() => undefined);
  if (cached) return cached.arrayBuffer();

  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener('abort', abort);
  const timeout = options.timeout ? setTimeout(abort, options.timeout) : null;

  try {
    const response = await fetch(url, {
      credentials: 'omit',
      signal: controller.signal,
      ...(options.checksum
        ? { integrity: `sha256-${hexToBase64(options.checksum)}` }
        : {}),
    });
    if (!response.ok) {
      throw new Error(`Could not fetch Bergamot model: ${response.status}`);
    }

    const cacheWrite = cache
      ? cache.put(url, response.clone()).catch(() => undefined)
      : null;
    const buffer = await response.arrayBuffer();
    if (cacheWrite) await cacheWrite;
    return buffer;
  } finally {
    if (timeout) clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abort);
  }
}
