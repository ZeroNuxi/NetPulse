/**
 * Credential encryption tests. Plaintext credentials must never reach
 * chrome.storage.local; ciphertext must round-trip and fail closed.
 */

const test = require('node:test');
const assert = require('node:assert');
const C = require('../shared/credentials.js');

test('encrypts and decrypts the credential pair', async () => {
  const key = await C.generateKey();
  const record = await C.encrypt({ username: 'admin', password: 's3cret' }, key);

  assert.ok(record.iv && record.data);
  assert.ok(!record.data.includes('s3cret'));

  const plain = await C.decrypt(record, key);
  assert.deepEqual(plain, { username: 'admin', password: 's3cret' });
});

test('uses a fresh IV for every encryption', async () => {
  const key = await C.generateKey();
  const a = await C.encrypt({ username: 'admin', password: 'x' }, key);
  const b = await C.encrypt({ username: 'admin', password: 'x' }, key);

  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.data, b.data);
});

test('fails closed with the wrong key', async () => {
  const key = await C.generateKey();
  const other = await C.generateKey();
  const record = await C.encrypt({ username: 'admin', password: 'x' }, key);

  assert.equal(await C.decrypt(record, other), null);
});

test('fails closed on tampered ciphertext', async () => {
  const key = await C.generateKey();
  const record = await C.encrypt({ username: 'admin', password: 'x' }, key);
  const bytes = Buffer.from(record.data, 'base64');
  bytes[0] = bytes[0] ^ 0xff;

  assert.equal(await C.decrypt({ ...record, data: bytes.toString('base64') }, key), null);
});

test('returns null for missing records or keys', async () => {
  const key = await C.generateKey();
  assert.equal(await C.decrypt(null, key), null);
  assert.equal(await C.decrypt({ iv: 'x', data: 'y' }, null), null);
});
