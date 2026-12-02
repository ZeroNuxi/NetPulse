/**
 * Shared jsdom harness for page boot tests.
 * Builds the real page HTML, stubs the chrome.* surface, loads the real
 * shared scripts and page script, then fires DOMContentLoaded.
 */

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '../..');

function createChromeStub(seed) {
  const store = JSON.parse(JSON.stringify(seed || {}));
  const noop = () => {};
  const readKeys = (keys) => {
    const out = {};
    if (keys === null || keys === undefined) return Object.assign(out, store);
    if (typeof keys === 'string') {
      if (keys in store) out[keys] = store[keys];
      return out;
    }
    if (Array.isArray(keys)) {
      keys.forEach((key) => {
        if (key in store) out[key] = store[key];
      });
      return out;
    }
    Object.keys(keys).forEach((key) => {
      out[key] = key in store ? store[key] : keys[key];
    });
    return out;
  };

  const local = {
    get(keys, callback) {
      const result = readKeys(keys);
      if (typeof callback === 'function') setTimeout(() => callback(result), 0);
      return Promise.resolve(result);
    },
    set(items, callback) {
      Object.assign(store, items || {});
      if (typeof callback === 'function') setTimeout(callback, 0);
      return Promise.resolve();
    },
    remove(keys, callback) {
      (Array.isArray(keys) ? keys : [keys]).forEach((key) => delete store[key]);
      if (typeof callback === 'function') setTimeout(callback, 0);
      return Promise.resolve();
    },
    clear(callback) {
      Object.keys(store).forEach((key) => delete store[key]);
      if (typeof callback === 'function') setTimeout(callback, 0);
      return Promise.resolve();
    }
  };

  return {
    storage: { local, onChanged: { addListener: noop } },
    runtime: {
      getURL: (value) => `chrome-extension://test/${value}`,
      lastError: null,
      sendMessage: (message, callback) => {
        if (typeof callback === 'function') setTimeout(() => callback({ ok: true }), 0);
        return Promise.resolve({ ok: true });
      },
      onMessage: { addListener: noop }
    },
    tabs: {
      query: (query, callback) => {
        if (typeof callback === 'function') setTimeout(() => callback([]), 0);
        return Promise.resolve([]);
      },
      create: noop,
      update: noop,
      sendMessage: (id, message, callback) => {
        if (typeof callback === 'function') setTimeout(() => callback({}), 0);
      }
    },
    windows: { update: noop, create: noop },
    scripting: {
      executeScript: (options, callback) => {
        if (typeof callback === 'function') setTimeout(() => callback([]), 0);
        return Promise.resolve([]);
      }
    },
    notifications: {
      create: (id, options, callback) => {
        if (typeof callback === 'function') setTimeout(callback, 0);
        return Promise.resolve(id);
      },
      clear: noop
    },
    alarms: { create: noop, clear: noop },
    permissions: {
      contains: () => Promise.resolve(false),
      request: () => Promise.resolve(true),
      remove: () => Promise.resolve(true),
      getAll: () => Promise.resolve({ origins: [] })
    },
    action: { setBadgeText: noop, setBadgeBackgroundColor: noop, setIcon: noop }
  };
}

function createCanvasContext() {
  const state = {};
  return new Proxy(state, {
    get(target, prop) {
      if (prop === 'measureText') return () => ({ width: 0 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient' || prop === 'createPattern') {
        return () => ({ addColorStop() {} });
      }
      if (prop in target) return target[prop];
      return () => {};
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    }
  });
}

async function loadPage(pagePath, seed = {}, waitMs = 250) {
  const htmlPath = path.join(ROOT, pagePath);
  const dom = new JSDOM(fs.readFileSync(htmlPath, 'utf8'), {
    url: `https://localhost/${pagePath}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });

  const { window } = dom;
  const document = window.document;
  const errors = [];

  window.addEventListener('error', (event) => {
    errors.push(event.error ? String(event.error.stack || event.error) : String(event.message));
  });
  window.addEventListener('unhandledrejection', (event) => {
    errors.push(String(event.reason && event.reason.stack ? event.reason.stack : event.reason));
  });

  window.chrome = createChromeStub(seed);
  window.matchMedia = window.matchMedia || (() => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {}
  }));
  window.ResizeObserver = window.ResizeObserver || class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.HTMLCanvasElement.prototype.getContext = () => createCanvasContext();
  window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
  window.navigator.clipboard = { writeText: () => Promise.resolve() };
  window.scrollTo = () => {};
  window.alert = () => {};
  window.confirm = () => true;
  window.fetch = window.fetch || (() => Promise.reject(new Error('network disabled in page tests')));

  const scripts = [
    path.join(ROOT, 'shared/evaluator.js'),
    path.join(ROOT, 'shared/i18n.js'),
    htmlPath.replace(/\.html$/, '.js').replace(path.sep + 'dashboard' + path.sep, path.sep + 'dashboard' + path.sep)
  ];

  scripts.forEach((file) => {
    window.eval(fs.readFileSync(file, 'utf8'));
  });

  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, waitMs));

  return { dom, window, document, errors };
}

module.exports = { loadPage, createChromeStub };
