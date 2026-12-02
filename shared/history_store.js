/**
 * NetPulse - Serialized history store.
 *
 * All writes to netpulse_history go through one promise queue in the background
 * service worker. Read-modify-write from two tabs can no longer interleave and
 * drop a record. Pure logic with an injected storage adapter, so it is testable
 * in Node without chrome.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NetPulseHistoryStore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_ENTRIES = 500;

  function entryId(entry) {
    if (!entry) return '';
    if (entry.id) return String(entry.id);
    return String(entry.timestamp) + '_' + String(entry.source || '');
  }

  function trim(list) {
    return list.length > MAX_ENTRIES ? list.slice(0, MAX_ENTRIES) : list;
  }

  function createHistoryStore(storage) {
    let tail = Promise.resolve();

    function enqueue(task) {
      const run = tail.then(task, task);
      tail = run.then(() => undefined, () => undefined);
      return run;
    }

    async function read() {
      const result = await storage.get('netpulse_history');
      return Array.isArray(result && result.netpulse_history) ? result.netpulse_history : [];
    }

    async function write(history) {
      const trimmed = trim(history || []);
      await storage.set({ netpulse_history: trimmed });
      return trimmed;
    }

    return {
      read,

      append(entry) {
        return enqueue(async () => {
          if (!entry) return read();
          const id = entryId(entry);
          const history = await read();
          if (id && history.some((item) => entryId(item) === id)) return history;
          history.unshift(entry);
          return write(history);
        });
      },

      remove(ids) {
        return enqueue(async () => {
          const set = new Set((Array.isArray(ids) ? ids : [ids]).map(String));
          const history = (await read()).filter((item) => !set.has(entryId(item)));
          return write(history);
        });
      },

      removeRange(startTs, endTs) {
        return enqueue(async () => {
          const start = Number(startTs) || 0;
          const end = Number(endTs) || 0;
          const history = (await read()).filter((item) => {
            const ts = Number(item.timestamp) || 0;
            return ts < start || ts > end;
          });
          return write(history);
        });
      },

      merge(ids, mergedEntry) {
        return enqueue(async () => {
          if (!mergedEntry) return read();
          const set = new Set((Array.isArray(ids) ? ids : [ids]).map(String));
          const history = (await read()).filter((item) => !set.has(entryId(item)));
          history.unshift(mergedEntry);
          return write(history);
        });
      },

      clear() {
        return enqueue(() => write([]));
      }
    };
  }

  return { createHistoryStore, entryId, MAX_ENTRIES };
});
