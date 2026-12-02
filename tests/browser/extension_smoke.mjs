/**
 * Real Chrome smoke test for the unpacked extension.
 *
 * Phase 1 uses the shipped manifest: no host access at install, so the optional
 * grant gate is exercised (auto-fill must stay off until granted). Chrome's
 * optional-permission prompt is native UI that headless cannot accept, so the
 * granted path is exercised in phase 2 with a copied build whose access is
 * pre-granted. That verifies the injection pipeline itself in real Chrome;
 * the prompt click remains a manual user check.
 *
 * Run: node tests/browser/extension_smoke.mjs
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const loginHtml = `<!DOCTYPE html>
<html><head><title>Router Login</title></head><body>
  <form>
    <label for="username">User Name</label>
    <input id="username" name="username" type="text">
    <label for="userpassword">Password</label>
    <input id="userpassword" name="userpassword" type="password">
    <button type="button">Login</button>
  </form>
</body></html>`;

const statusHtml = fs.readFileSync(path.join(ROOT, 'tests/fixtures/zyxel.html'), 'utf8')
  .replace('<div class="zypasswordBox"><input id="userpassword" type="password"></div>', '');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === '/login') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(loginHtml);
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(statusHtml);
    });
    server.listen(0, 'localhost', () => resolve(server));
  });
}

const failures = [];
const skipped = [];
function check(name, condition) {
  if (condition) {
    console.log('PASS ' + name);
  } else {
    failures.push(name);
    console.log('FAIL ' + name);
  }
}

function skip(name, reason) {
  skipped.push(name);
  console.log('SKIP ' + name + ' (' + reason + ')');
}

function makeProfile() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'netpulse-chrome-'));
}

async function launch(extensionDir) {
  const profileDir = makeProfile();
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
      '--no-first-run',
      '--no-default-browser-check'
    ]
  });

  let workers = context.serviceWorkers();
  if (workers.length === 0) {
    workers = [await context.waitForEvent('serviceworker', { timeout: 20000 })];
  }

  return { context, profileDir, extensionId: new URL(workers[0].url()).host };
}

async function saveCredentials(options) {
  await options.fill('#cfg-username', 'admin');
  await options.fill('#cfg-password', 'secret-pass');
  await options.click('#btn-save-settings');
  await options.waitForTimeout(500);
}

async function checkEncryptedAtRest(options) {
  const saved = await options.evaluate(() =>
    chrome.storage.local.get(['netpulse_settings', 'netpulse_credentials'])
  );
  check('options saves the router username', saved.netpulse_settings.routerUsername === 'admin');
  check('plaintext password never reaches settings', saved.netpulse_settings.routerPassword === undefined);
  check(
    'credentials are encrypted at rest',
    !!saved.netpulse_credentials &&
      !!saved.netpulse_credentials.iv &&
      !!saved.netpulse_credentials.data &&
      !JSON.stringify(saved.netpulse_credentials).includes('secret-pass')
  );

  const decrypted = await options.evaluate(() =>
    chrome.runtime.sendMessage({ type: 'GET_CREDENTIALS' })
  );
  check('background decrypts the vault for the session', decrypted && decrypted.password === 'secret-pass');
}

function copyExtensionForGrantedRun() {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'netpulse-ext-'));
  const skipDirs = new Set(['node_modules', 'tests', '.git', 'release', '.freebuff', '.github', '.cloud-attachments']);
  fs.cpSync(ROOT, target, {
    recursive: true,
    filter: (source) => {
      const rel = path.relative(ROOT, source);
      if (!rel) return true;
      return !skipDirs.has(rel.split(path.sep)[0]);
    }
  });

  const manifestPath = path.join(target, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  return target;
}

const server = await startServer();
const port = server.address().port;
const launched = [];

try {
  // ---------------------------------------------------------------- phase 1
  const phase1 = await launch(ROOT);
  launched.push(phase1);
  console.log('extension id:', phase1.extensionId);
  check('extension service worker starts', !!phase1.extensionId);

  const pageErrors = [];
  const attach = (page) => page.on('pageerror', (error) => pageErrors.push(String(error)));

  const options = await phase1.context.newPage();
  attach(options);
  await options.goto(`chrome-extension://${phase1.extensionId}/options/options.html`, { waitUntil: 'domcontentloaded' });
  await options.waitForTimeout(700);
  await saveCredentials(options);
  await checkEncryptedAtRest(options);

  await options.click('#btn-grant-site-access');
  await options.waitForTimeout(1500);
  const granted = await options.evaluate(() =>
    chrome.permissions.contains({ origins: ['http://*/*', 'https://*/*'] })
  );
  if (granted) {
    check('optional site access is granted', granted === true);
  } else {
    skip('optional site access grant', 'native permission prompt cannot be accepted in headless Chrome');
    check('optional access stays ungranted until the user allows it', granted === false);
  }

  const login = await phase1.context.newPage();
  attach(login);
  await login.goto(`http://localhost:${port}/login`, { waitUntil: 'domcontentloaded' });
  await login.waitForTimeout(1500);
  check('no auto-fill without site access', (await login.inputValue('#username')) === '');
  check('no password injection without site access', (await login.inputValue('#userpassword')) === '');

  const status = await phase1.context.newPage();
  attach(status);
  await status.goto(`http://localhost:${port}/status`, { waitUntil: 'domcontentloaded' });
  await status.waitForTimeout(2000);

  const ungrantedStorage = await options.evaluate(() =>
    chrome.storage.local.get(['netpulse_router_latest'])
  );
  const ungrantedMetrics = ungrantedStorage.netpulse_router_latest &&
    ungrantedStorage.netpulse_router_latest.metrics;
  check('no router scraping without site access', !ungrantedMetrics);

  const appendResult = await options.evaluate(() =>
    chrome.runtime.sendMessage({
      type: 'HISTORY_APPEND',
      entry: { id: 'smoke-1', timestamp: Date.now(), source: 'Smoke', speedtest: { downloadMbps: 123 } }
    })
  );
  check('background accepts a serialized history append', appendResult && appendResult.status === 'ok');

  const stored = await options.evaluate(() => chrome.storage.local.get('netpulse_history'));
  check(
    'history append lands in storage',
    Array.isArray(stored.netpulse_history) && stored.netpulse_history.some((entry) => entry.id === 'smoke-1')
  );

  const dashboard = await phase1.context.newPage();
  attach(dashboard);
  await dashboard.goto(`chrome-extension://${phase1.extensionId}/dashboard/dashboard.html`, { waitUntil: 'domcontentloaded' });
  await dashboard.waitForTimeout(1200);
  check('dashboard renders the ranking section', (await dashboard.locator('#band-cell-tbody').count()) === 1);

  const popup = await phase1.context.newPage();
  attach(popup);
  await popup.goto(`chrome-extension://${phase1.extensionId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
  await popup.waitForTimeout(700);
  check('popup loads with a connection label', (await popup.locator('#connection-label').count()) === 1);

  check('no uncaught page errors', pageErrors.length === 0);
  if (pageErrors.length) console.log(pageErrors.join('\n---\n'));

  await popup.screenshot({ path: path.join(HERE, 'popup.png') });
  await dashboard.screenshot({ path: path.join(HERE, 'dashboard.png'), fullPage: true });
  await options.screenshot({ path: path.join(HERE, 'options.png') });

  // ---------------------------------------------------------------- phase 2
  const grantedBuild = copyExtensionForGrantedRun();
  const phase2 = await launch(grantedBuild);
  launched.push(phase2);
  console.log('granted-build extension id:', phase2.extensionId);

  const options2 = await phase2.context.newPage();
  attach(options2);
  await options2.goto(`chrome-extension://${phase2.extensionId}/options/options.html`, { waitUntil: 'domcontentloaded' });
  await options2.waitForTimeout(700);
  await saveCredentials(options2);

  const login2 = await phase2.context.newPage();
  attach(login2);
  await login2.goto(`http://localhost:${port}/login`, { waitUntil: 'domcontentloaded' });
  await login2.waitForTimeout(2000);
  check('auto-fill works once access is granted', (await login2.inputValue('#username')) === 'admin');
  check('password injection works once access is granted', (await login2.inputValue('#userpassword')) === 'secret-pass');

  const status2 = await phase2.context.newPage();
  attach(status2);
  await status2.goto(`http://localhost:${port}/status`, { waitUntil: 'domcontentloaded' });
  await status2.waitForTimeout(2500);

  const grantedStorage = await options2.evaluate(() =>
    chrome.storage.local.get('netpulse_router_latest')
  );
  const metrics = grantedStorage.netpulse_router_latest && grantedStorage.netpulse_router_latest.metrics;
  check('background injects the router scraper on navigation', !!metrics);
  check('Zyxel adapter reads the band in Chrome', metrics && metrics.band === 'N78');
  check('Zyxel adapter reads RSRP in Chrome', metrics && metrics.rsrp === -87);
  check('Zyxel adapter reads PCI in Chrome', metrics && String(metrics.pci) === '214');
} catch (error) {
  failures.push('harness: ' + error.message);
  console.error('HARNESS ERROR:', error);
} finally {
  for (const item of launched) {
    await item.context.close();
    fs.rmSync(item.profileDir, { recursive: true, force: true });
  }
  server.close();
}

console.log('screenshots: tests/browser/{popup,dashboard,options}.png');
if (skipped.length) console.log('skipped:', skipped.join(', '));
console.log(failures.length === 0 ? 'CHROME SMOKE PASSED' : 'CHROME SMOKE FAILED: ' + failures.length);
process.exit(failures.length === 0 ? 0 : 1);
