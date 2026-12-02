# HANDOFF

Last updated: 2026-12-02

## Completed this session

5. **On-page HUDs no longer block the page.** Both badges (router and
   Speedtest / Fast.com) were solid boxes that swallowed clicks meant for the page
   underneath. The containers are now `pointer-events: none !important`, and each
   button opts back in with `pointer-events: auto`, so the badge is inert but
   Capture Now / Scan Now / Log In still work.
6. **Both badges are dismissible.** The router HUD gained the same `&times;` close
   button the Speedtest badge already had (`netpulse-hud-close-btn`). Dismissing sets
   `__netpulse_speedtest_hud_dismissed` / `__netpulse_router_hud_dismissed`, and
   `injectSpeedtestHud` / `injectHud` check those flags, so a dismissed badge stays
   hidden for that page instead of reappearing. Re-injecting the script (popup
   "Manual Check / Scan Router Tab", or a page reload) brings it back.

Full read of the extension, then a security and correctness pass. Four defects fixed:

1. **Hardcoded router password removed.** It was committed in five
   shipped files and shown in a portal card with a "Copy password" button:
   `options/options.js`, `options/options.html`, `dashboard/dashboard.js`,
   `dashboard/dashboard.html`, `scripts/router_scraper.js`.
   - Defaults are now `''`; the user enters the password in Settings.
   - `router_scraper.js` returns early and skips auto-fill when no password is
     configured, so it can no longer write an empty value over a password the user is
     typing into the router login form.
   - The scraper no longer prints the password to the router page console.
2. **Stale "@copy password" button fixed.** The dashboard copied a literal string from
   `data-copy`, so it pasted the old password even after the user changed it. Buttons now
   use `data-copy-source="user|pass"` and read the live configured value, show
   `Not configured` when empty, and refuse the copy instead of pasting junk.
3. **Settings schema drift fixed.** `background.js` seeded
   `{routerUrl, autoSyncIntervalSec, notificationsEnabled}` on install while
   `options/options.js` reads `{gatewayIp, pollingRate, desktopNotifications, ...}`.
   The divergent seed is gone; `DEFAULT_SETTINGS` in `options/options.js` is the only
   source of defaults.
4. **`release/build.ps1` was not portable.** It hardcoded
   `c:\Users\Gaming\Desktop\Folders-Z\userscript\NetPulse`, so in this checkout
   (`...\userscript\archive\NetPulse`) it failed with `DirectoryNotFoundException` and
   left the previous `NetPulse.zip` in place, which still shipped the leaked password.
   Paths now derive from `$PSScriptRoot`, and the release directory is created if absent.

Also guarded `popup/popup.js` `applyTheme` against a missing `#popup-theme-icon`
element, which previously threw and killed every listener registered after it.

7. **Auto-fill regression repaired.** The previous guard returned before filling anything when no
   password was stored, which killed username auto-fill for anyone who never saved a password.
   Now the username is always filled, password fields are written only when a password is
   configured, and the HUD says `Password not set in Settings` instead of failing silently.
   The empty-overwrite guard remains on every path: initial fill, Vue state sync, button and
   form re-apply hooks, and the HUD Log In button.
8. **HUDs are translucent by default.** Both badges render as
   `rgba(11, 15, 25, 0.65)` with an 8px backdrop blur, so the router console and the test page
   stay readable behind them. Muted HUD text moved to `#cbd5e1` to keep AA contrast on the
   lighter composite. New setting `hudTransparent` (default `true`) in Settings > Automated
   Credential Vault; turning it off restores the solid `#0b0f19` panel. Both scripts listen
   to `chrome.storage.onChanged`, so the switch restyles an open page immediately.

9. **Dashboard portal card now reads the real credentials.** It only read
   `netpulse_router_creds`, which nothing in the extension writes, so it always showed
   `Not configured` and `admin`. It now reads `netpulse_settings.routerUsername` /
   `routerPassword` first, with the vault as fallback, so the masked dots and both copy
   buttons match what auto-fill actually uses.

10. **Dead settings are gone or live.** The three alert thresholds now drive a real
    notification: `checkThresholdAlerts()` in `background.js` runs on every router telemetry
    commit, fires when RSRP / SINR / RSRQ is numerically below its configured limit, clears
    the latch on recovery so the next dip alerts at once, and rate-limits a sustained breach
    to once per 15 minutes per metric. `desktopNotifications` is now the master switch for
    both these alerts and tower-handover notifications (it previously gated nothing).
    The inert `routerModel` selector was removed from Settings, defaults, form handling and
    the dictionary; the scraper is generic by design. Remaining dead-key mentions in
    `background.js` are gone.

11. **Router adapters with real tests.** Extraction moved out of `scripts/router_scraper.js`
    into `adapters/registry.js` (four-pass engine, label-driven pass 1), with
    `adapters/zyxel.js`, `adapters/huawei.js` and `adapters/zte.js` behind
    `detect({ host, doc })` / `extract(doc)`, plus a generic fallback. The scraper is now a
    one-line delegate. Content script order and every `scripting.executeScript` call site
    (popup, dashboard, analysis) load the registry and adapters first.
    `tests/adapters.test.js` runs all four against synthetic fixtures in jsdom
    (`tests/fixtures/*.html`, clearly marked as not live captures). Tests: 5 passing.
12. **Permissions: optional site access, granted from Settings.** The earlier attempt to
    list IP ranges as match patterns broke extension loading because Chrome rejects a
    wildcard inside an IP host. The manifest now keeps only valid
    `optional_host_permissions` (`http://*/*`, `https://*/*`, Speedtest, Fast.com); there
    are no host permissions and no content scripts at install, so the install warning is
    gone. Settings has Grant / Revoke; the background injects the scrapers on navigation
    only after `chrome.permissions.contains` passes. Unknown hosts and ungranted states do
    nothing. Host selection is `shared/hosts.js`.
13. **History capped.** The serialized writer in `shared/history_store.js` holds 500
    records for appends, merges and range deletes. Full IndexedDB migration not done.
14. **Throughput Probe rename.** UI copy no longer calls the built-in benchmark a
    Speedtest: nav, page title, subtitle and page titles say Throughput Probe, with copy
    stating it is not an Ookla or Fast.com measurement.
15. **Credential handling documented, not encrypted.** Settings now states the saved
    password is unencrypted in `chrome.storage.local` and offers Clear Saved Password,
    which wipes `netpulse_settings.routerPassword` and removes `netpulse_router_creds`.
    Encryption with a passphrase was not implemented; auto-fill runs in content scripts and
    would need a background unlock flow.
16. **Packaging.** `manifest.json` and `package.json` at 1.1.0, `CHANGELOG.md` added,
    privacy page notes plaintext credentials and the 500 record cap, and the release zip
    now excludes `tests`, `node_modules`, `package.json`, `package-lock.json`,
    `CHANGELOG.md`, `.github` and `.freebuff`.

17. **Band and cell row click filters history.** Clicking a ranking row filters the
    history table to that band and PCI, highlights the active row, and clicking again
    clears it. Feedback toast translated. Covered by a page boot test.
18. **Page boot tests.** `tests/helpers/page_env.js` loads each real page HTML plus
    the real script with a chrome stub (storage primed per test, canvas and
    ResizeObserver stubbed), so popup, options, history and dashboard boot failures
    are caught before packaging.
19. **Band and cell performance ranking.** New dashboard panel fed by
    `aggregateByBandAndCell()` in `shared/evaluator.js`: average download, upload and ping
    per band and PCI from paired runs, sorted by download, PCI redacted in privacy mode,
    translated headers and empty state. Unit tested in `tests/evaluator.test.js`.
20. **Send Test Notification.** Settings button that creates a real Chrome notification
    and reports success or the block reason inline, so notification permission is
    verifiable without waiting for a threshold breach.
21. **Serialized history writes.** One background writer in
    `shared/history_store.js` (promise queue) owns every `netpulse_history` mutation.
    Scraper appends and the dashboard/history delete, merge and clear actions send
    messages; two tabs can no longer interleave read-modify-write and lose a record.
    Tested with a delayed fake storage in `tests/history_store.test.js`.
22. **Credential encryption.** AES-GCM in `shared/credentials.js`, random 256-bit key
    in `chrome.storage.session` (memory only). `netpulse_credentials` holds ciphertext;
    `netpulse_settings` no longer holds `routerPassword`. Startup migrates legacy
    plaintext into the vault. Dashboard, options and auto-fill go through background
    `GET_CREDENTIALS` / `SAVE_CREDENTIALS` / `CLEAR_CREDENTIALS`. Trade-off: after a
    browser restart the key is gone, so auto-fill stays off until the password is
    entered once in Settings.
23. **Optional site access + background injection.** Manifest now has only
    `optional_host_permissions`: no host permissions and no content scripts at install.
    Settings has Grant / Revoke. The background injects evaluator, hosts, adapters and
    scraper on `chrome.tabs.onUpdated` complete, only when
    `chrome.permissions.contains` passes. Host selection is `shared/hosts.js`, tested.
24. **Real Chrome smoke test.** `tests/browser/extension_smoke.mjs` loads the unpacked
    extension in headless Chromium: page boots, encrypted credential save and decrypt,
    ungranted gate (no auto-fill, no scraping), serialized history append, and the
    granted path in a copied build (auto-fill, Zyxel metrics, ranking page). The native
    permission prompt cannot be accepted in headless, so the grant click is manual.

## Current status

- `npm test` passes: **30 tests, 0 failed** (5 adapter, 5 aggregation, 5 page boots,
  4 host classification, 5 credential encryption, 6 history store).
- `node verify_netpulse.js` passes: **538 passed, 0 failed**.
- `node tests/browser/extension_smoke.mjs` passes: **20 checks**, 1 skipped
  (the native optional-permission prompt).
- The verifier's credential assertions were rewritten: they now fail if any bundled
  file contains the old password, and require the `if (!targetPass)` guard in the
  scraper. The literal lives only in the verifier, where it is the thing being tested for.
- `release/NetPulse.zip` rebuilt: 67 entries, no credential string, `manifest.json` at
  archive root, `verify_netpulse.js` / `release/` / `.git/` / `tests/` excluded, packaged
  sizes byte-identical to source. Manifest has no `host_permissions` and no
  `content_scripts`; six optional host patterns.
- `node --check` clean on every edited script.

## Verified in real Chrome (headless)

- Extension loads, service worker starts, popup / dashboard / options render.
- Encrypted credential save, no plaintext in settings, session decrypt, auto-fill and
  password injection (granted build).
- Ungranted gate: no auto-fill and no scraping before access is granted.
- Zyxel adapter reads band N78, RSRP -87 and PCI 214 in a real content script.
- Serialized history append lands in storage.
- Screenshots rendered clean: no layout collapse, ranking and empty states correct.

## Not verified

- The optional-permission prompt click. It is native Chrome UI and headless cannot
  accept it, so the shipped manifest's granted path is covered with a copied build that
  has access baked in. A user still has to click Grant once against the real router.
- Live router firmware. The Zyxel fixture is synthetic, so correct parsing on the
  user's actual NR5103E remains unproven.
- Notifications are not clicked. The test button and threshold popups were not exercised.

## Not done

- Real captured router HTML fixture (`outerHTML` from the user's firmware).
- IndexedDB history migration. Only the cap and serialization were done.

## Next steps

- Manual smoke test: load unpacked, open the dashboard portal card with no password set
  (expect `Not configured`), set one in Settings, reopen (expect masked dots plus copy).
- Load `http://192.168.1.1` with auto-fill on and the password field empty, confirm the
  scraper logs the skip message and leaves typed input untouched.
- Rotate the router admin password that was published in this repository's history.
