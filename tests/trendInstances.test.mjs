import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTrendInstance,
  DEFAULT_TREND_INSTANCES,
  loadTrendInstances,
  MAX_TREND_INSTANCES,
  normalizeTrendInstance,
  saveTrendInstances,
} from '../src/utils/trendInstances.ts';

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

function mockLocalStorage(t) {
  const values = new Map();
  replaceGlobal(t, 'localStorage', {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  });
  return values;
}

test('normalizes instance input and requires HTTPS for remote instances', () => {
  assert.equal(
    normalizeTrendInstance('mastodon.social/a/path'),
    'https://mastodon.social',
  );
  assert.equal(
    normalizeTrendInstance('http://localhost:3000'),
    'http://localhost:3000',
  );
  assert.throws(
    () => normalizeTrendInstance('http://mastodon.social'),
    /HTTPS/,
  );
});

test('rejects duplicate instances and enforces the four-instance limit', () => {
  const withDuplicate = addTrendInstance([], 'mastodon.social');
  assert.throws(
    () => addTrendInstance(withDuplicate, 'https://mastodon.social'),
    /bereits/,
  );

  const full = ['a.example', 'b.example', 'c.example', 'd.example'].map(
    (host) => `https://${host}`,
  );
  assert.equal(full.length, MAX_TREND_INSTANCES);
  assert.throws(() => addTrendInstance(full, 'e.example'), /höchstens 4/);
});

test('persists instance choices including an intentionally empty list', (t) => {
  mockLocalStorage(t);
  assert.deepEqual(loadTrendInstances(), DEFAULT_TREND_INSTANCES);

  saveTrendInstances([]);
  assert.deepEqual(loadTrendInstances(), []);

  const instances = addTrendInstance([], 'mastodon.online');
  saveTrendInstances(instances);
  assert.deepEqual(loadTrendInstances(), ['https://mastodon.online']);
});
