/**
 * Page boot tests: the real page HTML plus the real page script, with a
 * chrome.* stub. Catches the class of bug that ships when a page crashes on
 * load (null element, stale schema, unguarded API) and no other test looks.
 */

const test = require('node:test');
const assert = require('node:assert');
const { loadPage } = require('./helpers/page_env.js');

const SETTINGS = {
  gatewayIp: '10.0.0.1',
  routerUsername: 'admin',
  routerPassword: '',
  autofillEnabled: true,
  pollingRate: 5,
  desktopNotifications: true,
  handoverNotificationsEnabled: true,
  hudTransparent: true
};

const HISTORY = [
  {
    id: 'run-1',
    timestamp: Date.now() - 60000,
    source: 'Speedtest.net',
    speedtest: { downloadMbps: 250, uploadMbps: 25, pingMs: 20, isp: 'ISP', server: 'Local' },
    router: { band: 'N78', pci: 214, cellId: '1234567', rsrp: -85, sinr: 18, rsrq: -9, networkType: '5G SA' }
  }
];

const SEED = {
  netpulse_settings: SETTINGS,
  netpulse_router_latest: { timestamp: Date.now(), source: 'Zyxel', metrics: HISTORY[0].router },
  netpulse_history: HISTORY,
  netpulse_lang: 'en',
  netpulse_theme: 'dark'
};

test('popup boots without throwing and applies the stored theme', async () => {
  const { document, errors } = await loadPage('popup/popup.html', SEED);
  assert.deepEqual(errors, []);
  assert.equal(document.documentElement.getAttribute('data-theme'), 'dark');
  assert.ok(document.getElementById('connection-label'));
});

test('options boots, loads settings and shows the stored gateway', async () => {
  const { document, errors } = await loadPage('options/options.html', SEED);
  assert.deepEqual(errors, []);
  assert.equal(document.getElementById('cfg-gateway-ip').value, '10.0.0.1');
  assert.equal(document.getElementById('cfg-username').value, 'admin');
});

test('history page boots and shows its empty state with no records', async () => {
  const { document, errors } = await loadPage('history/history.html', {
    netpulse_settings: SETTINGS,
    netpulse_history: [],
    netpulse_rf_timeline: []
  });
  assert.deepEqual(errors, []);
  assert.equal(document.getElementById('hourly-empty-state').style.display, 'block');
});

test('dashboard boots, applies theme and renders the band ranking from history', async () => {
  const { document, errors } = await loadPage('dashboard/dashboard.html', SEED, 400);
  assert.deepEqual(errors, []);
  assert.equal(document.documentElement.getAttribute('data-theme'), 'dark');

  const ranking = document.getElementById('band-cell-tbody').textContent;
  assert.match(ranking, /N78/);
  assert.match(ranking, /250/);
});

test('clicking a band ranking row filters history to that band and cell', async () => {
  const { document, errors } = await loadPage('dashboard/dashboard.html', {
    ...SEED,
    netpulse_history: [
      ...HISTORY,
      {
        id: 'run-2',
        timestamp: Date.now() - 120000,
        source: 'Speedtest.net',
        speedtest: { downloadMbps: 90, uploadMbps: 10, pingMs: 35, isp: 'ISP', server: 'Local' },
        router: { band: 'B3', pci: 88, cellId: '7654321', rsrp: -100, sinr: 6, rsrq: -13, networkType: 'LTE' }
      }
    ]
  }, 400);

  const row = document.querySelector('#band-cell-tbody tr.band-cell-row');
  assert.ok(row, 'ranking renders a clickable row');
  row.click();

  await new Promise((resolve) => setTimeout(resolve, 100));

  assert.deepEqual(errors, []);
  assert.ok(
    document.querySelector('#band-cell-tbody tr.band-cell-row').classList.contains('is-active'),
    'clicked row is marked active'
  );
  assert.match(document.getElementById('history-count-badge').textContent, /1 of 2/);
});
