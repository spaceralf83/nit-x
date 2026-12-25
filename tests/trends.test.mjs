import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateTrends,
  fetchAggregatedTrends,
} from '../src/api/trends.ts';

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

function tag(name, uses, accounts, day = '1') {
  return {
    name,
    url: `https://one.example/tags/${name.toLowerCase()}`,
    history: [{ day, uses: String(uses), accounts: String(accounts) }],
  };
}

test('aggregates hashtags case-insensitively and ranks them by total uses', () => {
  const trends = aggregateTrends([
    {
      instanceUrl: 'https://one.example',
      tags: [
        {
          ...tag('Fediverse', 10, 4),
          history: [
            { day: '1', uses: '10', accounts: '4' },
            { day: '2', uses: '5', accounts: '2' },
          ],
        },
        tag('React', 7, 3),
      ],
    },
    {
      instanceUrl: 'https://two.example',
      tags: [tag('fediverse', 20, 8), tag('Mastodon', 50, 20)],
    },
  ]);

  assert.deepEqual(
    trends.map((trend) => trend.name),
    ['Mastodon', 'Fediverse', 'React'],
  );
  assert.equal(trends[1].uses, 35);
  assert.equal(trends[1].accounts, 14);
  assert.equal(trends[1].sources.length, 2);
  assert.deepEqual(
    trends[1].sources.map((source) => source.instanceUrl),
    ['https://one.example', 'https://two.example'],
  );
});

test('keeps API order when trends have no usage history', () => {
  const trends = aggregateTrends([
    {
      instanceUrl: 'https://one.example',
      tags: [
        { name: 'First', url: 'https://one.example/tags/first' },
        { name: 'Second', url: 'https://one.example/tags/second' },
      ],
    },
  ]);

  assert.deepEqual(
    trends.map((trend) => trend.name),
    ['First', 'Second'],
  );
  assert.equal(trends[0].uses, 0);
});

test('returns successful instance trends alongside per-instance errors', async (t) => {
  const requests = [];
  replaceGlobal(t, 'fetch', async (url) => {
    requests.push(String(url));
    if (String(url).startsWith('https://broken.example/')) {
      return new Response('unavailable', { status: 503 });
    }
    return Response.json([tag('Fediverse', 12, 5)]);
  });

  const result = await fetchAggregatedTrends([
    'https://one.example',
    'https://broken.example',
  ]);

  assert.equal(requests.length, 2);
  assert.equal(result.trends.length, 1);
  assert.equal(result.trends[0].name, 'Fediverse');
  assert.equal(result.trends[0].uses, 12);
  assert.deepEqual(result.errors, [
    { instanceUrl: 'https://broken.example', message: 'HTTP 503' },
  ]);
  assert.equal(typeof result.fetchedAt, 'number');
});
