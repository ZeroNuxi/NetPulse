/**
 * Serialized history store tests. The store exists because two tabs doing
 * read-modify-write on netpulse_history can lose a record. These tests use a
 * fake async storage with a real delay so an unserialized implementation fails.
 */

const test = require('node:test');
const assert = require('node:assert');
const { createHistoryStore, entryId, MAX_ENTRIES } = require('../shared/history_store.js');

function createFakeStorage(initial) {
  let value = JSON.parse(JSON.stringify(initial || {}));
  const delay = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 5));
  return {
    async get(key) {
      await delay();
      return { [key]: value[key] };
    },
    async set(update) {
      await delay();
      Object.assign(value, update);
    },
    snapshot() {
      return JSON.parse(JSON.stringify(value));
    }
  };
}

test('serializes concurrent appends without losing records', async () => {
  const storage = createFakeStorage({ netpulse_history: [] });
  const store = createHistoryStore(storage);

  await Promise.all(
    Array.from({ length: 25 }, (_, i) =>
      store.append({ id: 'run-' + i, timestamp: 1000 + i, source: 'Speedtest.net' })
    )
  );

  const history = storage.snapshot().netpulse_history;
  assert.equal(history.length, 25);
  assert.equal(new Set(history.map((item) => item.id)).size, 25);
});

test('appending the same id twice does not duplicate', async () => {
  const storage = createFakeStorage({ netpulse_history: [] });
  const store = createHistoryStore(storage);

  await store.append({ id: 'one', timestamp: 1 });
  await store.append({ id: 'one', timestamp: 1 });

  assert.equal(storage.snapshot().netpulse_history.length, 1);
});

test('remove deletes only matching ids', async () => {
  const storage = createFakeStorage({
    netpulse_history: [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  });
  const store = createHistoryStore(storage);

  const history = await store.remove(['a', 'c']);
  assert.deepEqual(history.map((item) => item.id), ['b']);
});

test('removeRange deletes only entries inside the window', async () => {
  const storage = createFakeStorage({
    netpulse_history: [
      { id: 'old', timestamp: 100 },
      { id: 'inside', timestamp: 200 },
      { id: 'newer', timestamp: 300 }
    ]
  });
  const store = createHistoryStore(storage);

  const history = await store.removeRange(150, 250);
  assert.deepEqual(history.map((item) => item.id), ['old', 'newer']);
});

test('merge removes originals and puts the merged entry first', async () => {
  const storage = createFakeStorage({
    netpulse_history: [{ id: 'a' }, { id: 'b' }, { id: 'keep' }]
  });
  const store = createHistoryStore(storage);

  const history = await store.merge(['a', 'b'], { id: 'merged', timestamp: 5 });
  assert.deepEqual(history.map((item) => item.id), ['merged', 'keep']);
});

test('caps history at the record limit', async () => {
  const storage = createFakeStorage({
    netpulse_history: Array.from({ length: MAX_ENTRIES }, (_, i) => ({ id: 'old-' + i }))
  });
  const store = createHistoryStore(storage);

  await store.append({ id: 'newest', timestamp: 1 });
  const history = storage.snapshot().netpulse_history;
  assert.equal(history.length, MAX_ENTRIES);
  assert.equal(history[0].id, 'newest');
});
