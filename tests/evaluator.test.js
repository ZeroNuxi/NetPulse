/**
 * Band / cell aggregation tests.
 * Pure evaluator function, no DOM, no chrome API.
 */

const test = require('node:test');
const assert = require('node:assert');
const E = require('../shared/evaluator.js');

test('groups paired runs by band and PCI and ranks by download', () => {
  const rows = E.aggregateByBandAndCell([
    { timestamp: 1, router: { band: 'n78', pci: 214 }, speedtest: { downloadMbps: 300, uploadMbps: 30, pingMs: 20 } },
    { timestamp: 2, router: { band: 'N78', pci: 214 }, speedtest: { downloadMbps: 200, uploadMbps: 20, pingMs: 30 } },
    { timestamp: 3, router: { band: 'B3', pci: 88 }, speedtest: { downloadMbps: 100, uploadMbps: 10, pingMs: 40 } },
    { timestamp: 4, router: { band: 'B3', pci: 88 }, speedtest: { downloadMbps: 50 } }
  ]);

  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    band: 'N78',
    pci: '214',
    runs: 2,
    avgDownloadMbps: 250,
    avgUploadMbps: 25,
    avgPingMs: 25
  });
  assert.deepEqual(rows[1], {
    band: 'B3',
    pci: '88',
    runs: 2,
    avgDownloadMbps: 75,
    avgUploadMbps: 10,
    avgPingMs: 40
  });
});

test('separates different cells on the same band', () => {
  const rows = E.aggregateByBandAndCell([
    { router: { band: 'B3', pci: 1 }, speedtest: { downloadMbps: 80 } },
    { router: { band: 'B3', pci: 2 }, speedtest: { downloadMbps: 40 } }
  ]);

  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(r => r.pci), ['1', '2']);
});

test('reports null averages when a run lacks upload or ping', () => {
  const rows = E.aggregateByBandAndCell([
    { router: { band: 'B1', pci: 7 }, speedtest: { downloadMbps: 60 } }
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].avgUploadMbps, null);
  assert.equal(rows[0].avgPingMs, null);
});

test('skips unpaired runs, zero throughput and malformed input', () => {
  const rows = E.aggregateByBandAndCell([
    { router: null, speedtest: { downloadMbps: 999 } },
    { router: { band: 'B3', pci: 1 }, speedtest: null },
    { router: { band: 'B3', pci: 1 }, speedtest: { downloadMbps: 0 } },
    { router: { band: 'B3', pci: 1 }, speedtest: { downloadMbps: 'nope' } },
    null
  ]);

  assert.deepEqual(rows, []);
  assert.deepEqual(E.aggregateByBandAndCell(null), []);
});

test('labels a missing band as Unknown', () => {
  const rows = E.aggregateByBandAndCell([
    { router: {}, speedtest: { downloadMbps: 42 } }
  ]);

  assert.equal(rows[0].band, 'Unknown');
  assert.equal(rows[0].pci, null);
});
