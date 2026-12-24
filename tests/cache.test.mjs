import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cacheEngine,
  ENGINE_CACHE_NAME,
  fetchModel,
  MODEL_CACHE_NAME,
} from '../src/translation/cache.ts';

function replaceGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value,
  });
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, name, original);
    } else {
      delete globalThis[name];
    }
  });
}

function mockCaches(t) {
  const stores = new Map();
  replaceGlobal(t, 'caches', {
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        match: async (url) => store.get(url),
        put: async (url, response) => {
          store.set(url, response.clone());
        },
      };
    },
  });
  return stores;
}

test('downloads a model once and serves the next request from cache', async (t) => {
  const stores = mockCaches(t);
  let requests = 0;
  let requestOptions;
  replaceGlobal(t, 'fetch', async (url, options) => {
    requests += 1;
    requestOptions = options;
    return new Response(Uint8Array.from([1, 2, 3]), {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  });

  const url = 'https://models.example/model.bin';
  const first = await fetchModel(url, { checksum: '0001', timeout: 1000 });
  const second = await fetchModel(url, { checksum: '0001', timeout: 1000 });

  assert.deepEqual([...new Uint8Array(first)], [1, 2, 3]);
  assert.deepEqual([...new Uint8Array(second)], [1, 2, 3]);
  assert.equal(requests, 1);
  assert.equal(requestOptions.integrity, 'sha256-AAE=');
  assert.equal(stores.get(MODEL_CACHE_NAME).has(url), true);
});

test('rejects unsuccessful model responses', async (t) => {
  mockCaches(t);
  replaceGlobal(t, 'fetch', async () => new Response('unavailable', { status: 503 }));
  await assert.rejects(
    fetchModel('https://models.example/unavailable.bin'),
    /503/,
  );
});

test('caches every engine file on first use', async (t) => {
  const stores = mockCaches(t);
  const requests = [];
  replaceGlobal(t, 'fetch', async (url) => {
    requests.push(url);
    return new Response(`cached: ${url}`, { status: 200 });
  });

  await cacheEngine('/');
  await cacheEngine('/');

  assert.equal(requests.length, 5);
  assert.equal(stores.get(ENGINE_CACHE_NAME).size, 5);
  assert.equal(requests.includes('/bergamot/translator.js'), true);
  assert.equal(
    requests.includes('/bergamot/worker/bergamot-translator-worker.wasm'),
    true,
  );
});
