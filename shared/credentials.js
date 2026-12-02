/**
 * NetPulse - Credential encryption.
 *
 * AES-GCM with a random 256-bit key held in chrome.storage.session, which lives
 * in memory for the browser session and is cleared on browser exit. Ciphertext is
 * kept in chrome.storage.local. Plaintext never reaches local storage.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NetPulseCredentials = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KEY_BYTES = 32;
  const IV_BYTES = 12;

  function toBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function fromBase64(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function generateKey() {
    const key = new Uint8Array(KEY_BYTES);
    crypto.getRandomValues(key);
    return toBase64(key);
  }

  async function importKey(keyBase64) {
    return crypto.subtle.importKey(
      'raw',
      fromBase64(keyBase64),
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encrypt(secret, keyBase64) {
    if (!secret || !keyBase64) return null;
    const key = await importKey(keyBase64);
    const iv = new Uint8Array(IV_BYTES);
    crypto.getRandomValues(iv);
    const plain = new TextEncoder().encode(JSON.stringify(secret));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
    return {
      v: 1,
      iv: toBase64(iv),
      data: toBase64(new Uint8Array(cipher))
    };
  }

  async function decrypt(record, keyBase64) {
    if (!record || !record.iv || !record.data || !keyBase64) return null;
    try {
      const key = await importKey(keyBase64);
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64(record.iv) },
        key,
        fromBase64(record.data)
      );
      return JSON.parse(new TextDecoder().decode(plain));
    } catch (error) {
      return null;
    }
  }

  return { generateKey, encrypt, decrypt };
});
