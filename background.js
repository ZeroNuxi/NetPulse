/**
 * NetPulse - Background Service Worker (Manifest V3)
 * Handles lifecycle, badge updates, storage synchronization, and tab navigation.
 */

// Serialized history store: one writer for every netpulse_history mutation.
importScripts('shared/history_store.js');
// Credential encryption: AES-GCM key lives in session storage (memory only).
importScripts('shared/credentials.js');
// Host classification for navigation injection.
importScripts('shared/hosts.js');

const historyStore = self.NetPulseHistoryStore.createHistoryStore({
  get: (key) => chrome.storage.local.get(key),
  set: (items) => chrome.storage.local.set(items)
});

// The key is random per browser session and never written to local storage.
// After a browser restart it is gone, so auto-fill stays off until the user
// re-enters the password once in Settings.
async function getSessionKey() {
  try {
    const stored = await chrome.storage.session.get('netpulse_session_key');
    if (stored.netpulse_session_key) return stored.netpulse_session_key;
    const key = await self.NetPulseCredentials.generateKey();
    await chrome.storage.session.set({ netpulse_session_key: key });
    return key;
  } catch (error) {
    console.warn('[NetPulse Background] Session key unavailable:', error);
    return null;
  }
}

async function readCredentials() {
  const key = await getSessionKey();
  if (!key) return { status: 'ok', locked: true, username: '', password: '' };

  const stored = await chrome.storage.local.get('netpulse_credentials');
  const plain = await self.NetPulseCredentials.decrypt(stored.netpulse_credentials, key);
  if (!plain) return { status: 'ok', locked: false, username: '', password: '' };

  return {
    status: 'ok',
    locked: false,
    username: plain.username || '',
    password: plain.password || ''
  };
}

async function saveCredentials(payload = {}) {
  const key = await getSessionKey();
  if (!key) return { status: 'error', message: 'Session key unavailable' };

  const current = await readCredentials();
  const username = String(payload.username || current.username || 'admin').trim() || 'admin';
  const password = payload.password === undefined
    ? String(current.password || '')
    : String(payload.password || '');

  if (!password) {
    await chrome.storage.local.remove('netpulse_credentials');
  } else {
    const encrypted = await self.NetPulseCredentials.encrypt({ username, password }, key);
    await chrome.storage.local.set({ netpulse_credentials: encrypted });
  }

  // Strip the plaintext password from settings and keep only the username.
  const storedSettings = await chrome.storage.local.get('netpulse_settings');
  const settings = storedSettings.netpulse_settings || {};
  const clean = Object.assign({}, settings, { routerUsername: username });
  delete clean.routerPassword;
  await chrome.storage.local.set({ netpulse_settings: clean });

  return { status: 'ok', username, hasPassword: !!password };
}

async function clearCredentials() {
  await chrome.storage.local.remove(['netpulse_credentials', 'netpulse_router_creds']);
  return { status: 'ok' };
}

// One-time migration: move any legacy plaintext credential into the vault.
async function migratePlaintextCredentials() {
  try {
    const stored = await chrome.storage.local.get([
      'netpulse_settings',
      'netpulse_router_creds',
      'netpulse_credentials'
    ]);
    const settings = stored.netpulse_settings || {};
    const legacy = stored.netpulse_router_creds || {};
    const password = settings.routerPassword || legacy.pass || '';
    if (!password) return;

    await saveCredentials({
      username: settings.routerUsername || legacy.user || 'admin',
      password
    });
    await chrome.storage.local.remove('netpulse_router_creds');
    console.log('[NetPulse Background] Plaintext credentials migrated to the encrypted vault.');
  } catch (error) {
    console.warn('[NetPulse Background] Credential migration failed:', error);
  }
}

migratePlaintextCredentials();

// ---------------------------------------------------------------------------
// Optional site access. Nothing is granted at install. After the user grants
// access in Settings, the background injects the scrapers on navigation.
// ---------------------------------------------------------------------------
const SITE_ORIGINS = ['http://*/*', 'https://*/*'];

const ROUTER_SCRIPTS = [
  'shared/evaluator.js',
  'shared/hosts.js',
  'adapters/registry.js',
  'adapters/zyxel.js',
  'adapters/huawei.js',
  'adapters/zte.js',
  'scripts/router_scraper.js'
];

const SPEEDTEST_SCRIPTS = [
  'shared/evaluator.js',
  'scripts/speedtest_scraper.js'
];

async function hasSiteAccess() {
  try {
    return await chrome.permissions.contains({ origins: SITE_ORIGINS });
  } catch (error) {
    return false;
  }
}

async function injectContentScripts(tabId, url) {
  if (!url || !/^https?:/i.test(url)) return;
  if (!(await hasSiteAccess())) return;

  let hostname = '';
  try {
    hostname = new URL(url).hostname;
  } catch (error) {
    return;
  }

  const hosts = self.NetPulseHosts;
  if (!hosts) return;

  let files = null;
  if (hosts.isSpeedtestHost(hostname)) {
    files = SPEEDTEST_SCRIPTS;
  } else if (hosts.isRouterHost(hostname)) {
    files = ROUTER_SCRIPTS;
  }
  if (!files) return;

  for (const file of files) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: file === 'scripts/router_scraper.js' },
        files: [file]
      });
    } catch (error) {
      // Restricted page or tab already closed; the next navigation retries.
    }
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return;
  injectContentScripts(tabId, tab && tab.url);
});

// Initialize storage defaults on installation
chrome.runtime.onInstalled.addListener(async (details) => {
  const existing = await chrome.storage.local.get(['netpulse_history', 'netpulse_settings', 'netpulse_router_latest']);
  
  const updates = {};
  if (!existing.netpulse_history) {
    updates.netpulse_history = [];
  }
  // Settings defaults live in one place: DEFAULT_SETTINGS in options/options.js.
  // Do not seed a second copy here; it silently drifts from the options schema.
  if (!existing.netpulse_router_latest) {
    // Initial empty state
    updates.netpulse_router_latest = {
      timestamp: Date.now(),
      status: 'waiting',
      source: 'unconnected',
      metrics: null
    };
  }

  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }

  // Configure initial badge
  updateBadge(null);
});

// Track active cell identifiers for handover detection
let lastKnownPci = null;
let lastKnownCellId = null;

// Initialize in-memory cell IDs from storage
chrome.storage.local.get(['netpulse_router_latest'], (res) => {
  if (res.netpulse_router_latest && res.netpulse_router_latest.metrics) {
    const m = res.netpulse_router_latest.metrics;
    if (m.pci !== null && m.pci !== undefined) lastKnownPci = String(m.pci);
    if (m.cellId !== null && m.cellId !== undefined) lastKnownCellId = String(m.cellId);
  }
});

// Update Action Badge based on RSRP value
function updateBadge(metrics) {
  if (!metrics || metrics.rsrp === undefined || metrics.rsrp === null) {
    chrome.action.setBadgeText({ text: '' });
    return;
  }

  const rsrp = Number(metrics.rsrp);
  let badgeColor = '#3b82f6'; // Default solid blue
  let text = String(Math.round(rsrp));

  if (rsrp >= -80) {
    badgeColor = '#10b981'; // Solid Emerald
  } else if (rsrp >= -90) {
    badgeColor = '#3b82f6'; // Solid Blue
  } else if (rsrp >= -100) {
    badgeColor = '#f59e0b'; // Solid Amber
  } else {
    badgeColor = '#f43f5e'; // Solid Rose
  }

  chrome.action.setBadgeBackgroundColor({ color: badgeColor });
  chrome.action.setBadgeText({ text: text });
}

// Feature 3: Tower Handover & PCI Flapping Background Alert Engine
async function handleHandoverCheck(newMetrics) {
  if (!newMetrics) return;

  const newPci = (newMetrics.pci !== null && newMetrics.pci !== undefined) ? String(newMetrics.pci) : null;
  const newCellId = (newMetrics.cellId !== null && newMetrics.cellId !== undefined) ? String(newMetrics.cellId) : null;
  const newBand = newMetrics.band || 'Cellular';

  if (!newPci && !newCellId) return;

  const hasPciChanged = lastKnownPci && newPci && newPci !== lastKnownPci;
  const hasCellChanged = lastKnownCellId && newCellId && newCellId !== lastKnownCellId;

  if (hasPciChanged || hasCellChanged) {
    const fromPci = lastKnownPci || 'N/A';
    const toPci = newPci || 'N/A';
    const fromCell = lastKnownCellId || 'N/A';
    const toCell = newCellId || 'N/A';

    const handoverEvent = {
      timestamp: Date.now(),
      fromPci,
      toPci,
      fromCell,
      toCell,
      band: newBand
    };

    console.log('[NetPulse Background] Tower handover detected:', handoverEvent);

    // Persist into netpulse_handover_events (max 50 entries)
    try {
      const storage = await chrome.storage.local.get(['netpulse_handover_events', 'netpulse_settings', 'netpulse_lang']);
      let events = storage.netpulse_handover_events || [];
      events.unshift(handoverEvent);
      if (events.length > 50) events = events.slice(0, 50);

      await chrome.storage.local.set({ netpulse_handover_events: events });

      // Dispatch non-intrusive Chrome notification if enabled
      const settings = storage.netpulse_settings || {};
      const isNotificationEnabled = settings.handoverNotificationsEnabled !== false && settings.desktopNotifications !== false;

      if (isNotificationEnabled && chrome.notifications) {
        const isAr = (storage.netpulse_lang === 'ar');
        const notifTitle = isAr ? 'NetPulse: تم رصد تحويل في البرج' : 'NetPulse: Cell Handover Detected';
        const notifMsg = isAr
          ? `تم التبديل من البرج PCI ${fromPci} (خلية ${fromCell}) إلى PCI ${toPci} (خلية ${toCell}).`
          : `Switched from PCI ${fromPci} (Cell ${fromCell}) to PCI ${toPci} (Cell ${toCell}).`;

        chrome.notifications.create(`netpulse_handover_${Date.now()}`, {
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: notifTitle,
          message: notifMsg,
          priority: 1
        }, () => {
          if (chrome.runtime.lastError) {
            // Silently ignore notification creation errors if permissions blocked
          }
        });
      }
    } catch (e) {
      console.warn('[NetPulse Background] Failed to record handover:', e);
    }
  }

  if (newPci) lastKnownPci = newPci;
  if (newCellId) lastKnownCellId = newCellId;
}

// Low-signal alert engine: fires when a metric crosses below the threshold set in
// Settings, re-arms after recovery, and rate-limits a sustained breach.
const ALERT_COOLDOWN_MS = 15 * 60 * 1000;

async function checkThresholdAlerts(metrics) {
  if (!metrics) return;

  try {
    const storage = await chrome.storage.local.get([
      'netpulse_settings',
      'netpulse_alert_state',
      'netpulse_lang'
    ]);
    const settings = storage.netpulse_settings || {};

    // Master switch in Settings; also covers the handover notification.
    if (settings.desktopNotifications === false) return;
    if (!chrome.notifications) return;

    const rules = [
      { key: 'rsrp', label: 'RSRP', unit: 'dBm', value: metrics.rsrp, threshold: Number(settings.alertThresholdRsrp) },
      { key: 'sinr', label: 'SINR', unit: 'dB', value: metrics.sinr, threshold: Number(settings.alertThresholdSinr) },
      { key: 'rsrq', label: 'RSRQ', unit: 'dB', value: metrics.rsrq, threshold: Number(settings.alertThresholdRsrq) }
    ].filter(r => r.value !== null && r.value !== undefined && !isNaN(r.value) && !isNaN(r.threshold));

    if (rules.length === 0) return;

    const state = Object.assign({}, storage.netpulse_alert_state);
    const now = Date.now();
    const breached = [];
    let stateChanged = false;

    for (const rule of rules) {
      const isBelow = Number(rule.value) < rule.threshold;
      const lastFired = Number(state[rule.key]) || 0;

      if (!isBelow) {
        // Recovery clears the latch, so the next dip alerts immediately.
        if (state[rule.key]) {
          delete state[rule.key];
          stateChanged = true;
        }
        continue;
      }

      if (now - lastFired < ALERT_COOLDOWN_MS) continue;

      state[rule.key] = now;
      stateChanged = true;
      breached.push(rule);
    }

    if (stateChanged) {
      await chrome.storage.local.set({ netpulse_alert_state: state });
    }

    if (breached.length === 0) return;

    const isAr = storage.netpulse_lang === 'ar';
    const details = breached
      .map(r => `${r.label} ${r.value} ${r.unit} (${isAr ? 'الحد' : 'threshold'} ${r.threshold} ${r.unit})`)
      .join(isAr ? '، ' : ', ');

    chrome.notifications.create(`netpulse_signal_alert_${now}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: isAr ? 'NetPulse: تنبيه ضعف الإشارة' : 'NetPulse: Weak Signal Alert',
      message: isAr
        ? `انخفضت مؤشرات الإشارة عن الحد المحدد: ${details}.`
        : `Signal dropped below the configured threshold: ${details}.`,
      priority: 1
    }, () => {
      if (chrome.runtime.lastError) {
        // Ignore creation errors when notifications are blocked
      }
    });
  } catch (e) {
    console.warn('[NetPulse Background] Threshold alert check failed:', e);
  }
}

// Listen for storage changes to synchronize badge and monitor tower handovers
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.netpulse_router_latest) {
    const latest = changes.netpulse_router_latest.newValue;
    if (latest && latest.metrics) {
      updateBadge(latest.metrics);
      handleHandoverCheck(latest.metrics);
      checkThresholdAlerts(latest.metrics);
    } else {
      updateBadge(null);
    }
  }
});

// Handle incoming messages from content scripts and UI
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'OPEN_DASHBOARD') {
    const dashboardUrl = chrome.runtime.getURL('dashboard/dashboard.html');
    chrome.tabs.query({ url: dashboardUrl }, (tabs) => {
      if (tabs && tabs.length > 0) {
        chrome.tabs.update(tabs[0].id, { active: true });
        if (tabs[0].windowId) {
          chrome.windows.update(tabs[0].windowId, { focused: true });
        }
      } else {
        chrome.tabs.create({ url: dashboardUrl });
      }
    });
    sendResponse({ status: 'ok' });
    return true;
  }

  if (message.type === 'OPEN_HISTORY') {
    const historyUrl = chrome.runtime.getURL('history/history.html');
    chrome.tabs.query({ url: historyUrl }, (tabs) => {
      if (tabs && tabs.length > 0) {
        chrome.tabs.update(tabs[0].id, { active: true });
        if (tabs[0].windowId) {
          chrome.windows.update(tabs[0].windowId, { focused: true });
        }
      } else {
        chrome.tabs.create({ url: historyUrl });
      }
    });
    sendResponse({ status: 'ok' });
    return true;
  }

  if (message.type === 'OPEN_SPEEDTEST') {
    const speedtestUrl = chrome.runtime.getURL('speedtest/speedtest.html');
    chrome.tabs.query({ url: speedtestUrl }, (tabs) => {
      if (tabs && tabs.length > 0) {
        chrome.tabs.update(tabs[0].id, { active: true });
        if (tabs[0].windowId) {
          chrome.windows.update(tabs[0].windowId, { focused: true });
        }
      } else {
        chrome.tabs.create({ url: speedtestUrl });
      }
    });
    sendResponse({ status: 'ok' });
    return true;
  }

  if (message.type === 'GET_CREDENTIALS') {
    readCredentials()
      .then((credentials) => sendResponse(credentials))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'SAVE_CREDENTIALS') {
    saveCredentials(message)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'CLEAR_CREDENTIALS') {
    clearCredentials()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'HISTORY_APPEND') {
    historyStore.append(message.entry)
      .then((history) => sendResponse({ status: 'ok', history }))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'HISTORY_DELETE') {
    historyStore.remove(message.ids || message.id)
      .then((history) => sendResponse({ status: 'ok', history }))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'HISTORY_DELETE_RANGE') {
    historyStore.removeRange(message.startTs, message.endTs)
      .then((history) => sendResponse({ status: 'ok', history }))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'HISTORY_MERGE') {
    historyStore.merge(message.ids, message.entry)
      .then((history) => sendResponse({ status: 'ok', history }))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'HISTORY_CLEAR') {
    historyStore.clear()
      .then((history) => sendResponse({ status: 'ok', history }))
      .catch((err) => sendResponse({ status: 'error', message: String(err && err.message || err) }));
    return true;
  }

  if (message.type === 'GET_ROUTER_METRICS') {
    chrome.storage.local.get('netpulse_router_latest', (res) => {
      sendResponse(res.netpulse_router_latest || null);
    });
    return true;
  }

  if (message.type === 'ROUTER_TELEMETRY_COMMITTED') {
    if (message.data && message.data.metrics) {
      updateBadge(message.data.metrics);
    }
    sendResponse({ status: 'acknowledged' });
    return true;
  }
});
