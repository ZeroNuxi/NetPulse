# CONTEXT

## What this is

NetPulse is a Chrome Manifest V3 extension that reads cellular RF telemetry from a
router's local web console (target: Zyxel NR5103E) and pairs it with Speedtest.net and
Fast.com results, so signal quality and achieved throughput can be compared side by side.
Vanilla HTML/CSS/JS, no build step, no framework, no bundler, no dependencies.

## Runtime shape

- HUD appearance is driven by `netpulse_settings.hudTransparent` (default `true`):
  translucent `rgba(11, 15, 25, 0.65)` plus 8px backdrop blur, solid `#0b0f19` when the
  user turns the setting off. Muted HUD text is `#cbd5e1` so it holds contrast over light
  pages. Both scrapers subscribe to `chrome.storage.onChanged` and restyle the live HUD.
- On-page HUDs (`#netpulse-router-hud`, `#netpulse-speedtest-hud`) are overlays in
  the page context with inline styles and `!important`. They must stay
  `pointer-events: none` on the container with `pointer-events: auto` on each button,
  so the badge never intercepts a click meant for the page. Both are dismissible via
  a `&times;` button and a `window.__netpulse_*_hud_dismissed` session flag.
- `background.js`, the MV3 service worker: seeds storage, sets the toolbar badge from
  RSRP, detects PCI / Cell ID handovers, raises threshold alerts when RSRP / SINR / RSRQ
  falls below the configured limits, fires notifications, opens extension tabs.
  `desktopNotifications` is the master switch for every notification.
- Content scripts on private gateway ranges only (`192.168.*`, `10.*`, `172.16`-`172.31`),
  `all_frames: true`, `run_at: document_end`, in this order: `shared/evaluator.js`,
  `adapters/registry.js`, `adapters/zyxel.js`, `adapters/huawei.js`, `adapters/zte.js`,
  `scripts/router_scraper.js`. The scraper still guards by host and returns on non-gateway
  pages reached through manual injection.
- Router extraction lives in `adapters/`. `registry.js` owns the four-pass engine and picks
  the highest-scoring adapter via `detect({ host, doc })`; each adapter supplies label
  aliases and an `extract(doc)`. `scripts/router_scraper.js` only delegates. Tests in
  `tests/adapters.test.js` run the adapters against `tests/fixtures/*.html` in jsdom.
- Manifest permissions are optional at install: no `host_permissions`, no
  `content_scripts`, only `optional_host_permissions` for http/https plus
  Speedtest/Fast.com. Settings has the Grant / Revoke buttons
  (`chrome.permissions.request` / `remove`). The background injects
  `shared/evaluator.js`, `shared/hosts.js`, the adapters and the scraper on
  `chrome.tabs.onUpdated` complete, only when `chrome.permissions.contains` is true.
  Without the grant, auto-fill and automatic capture are off; the popup manual scan
  still works through `activeTab`.
- Host selection is one module, `shared/hosts.js` (`isRouterHost`,
  `isSpeedtestHost`), used by the background injector and by the router scraper guard.
  Chrome match patterns cannot express private IP ranges (`192.168.*` is invalid), and
  adding IP-range wildcards rejects the entire manifest at load.
- Credentials: the password is encrypted with AES-GCM (`shared/credentials.js`) and
  stored as `netpulse_credentials`; the random key lives in `chrome.storage.session`
  (memory only). Settings no longer stores `routerPassword`. After a browser restart,
  auto-fill stays off until the password is entered once in Settings. Legacy plaintext is
  migrated on service worker start.
- History: every `netpulse_history` mutation goes through `shared/history_store.js` in the
  background, which serializes reads and writes so two tabs cannot lose a record. Pages
  send `HISTORY_APPEND`, `HISTORY_DELETE`, `HISTORY_DELETE_RANGE`, `HISTORY_MERGE` or
  `HISTORY_CLEAR` instead of writing the array.
- Pages: `popup/` (380px HUD), `dashboard/`, `analysis/`, `history/`, `options/`,
  `speedtest/`, `about/`. All open extension pages read `chrome.storage.local` directly
  and react to `chrome.storage.onChanged`; there is no page-to-page messaging except
  `runtime.sendMessage` for navigation and telemetry commit.

## Storage keys (`chrome.storage.local`)

| Key | Written by | Read by |
| --- | --- | --- |
| `netpulse_router_latest` | router_scraper | background, popup, dashboard, analysis |
| `netpulse_history` | speedtest_scraper, speedtest page, dashboard merge (capped 500) | popup, dashboard, history, analysis |
| `netpulse_rf_timeline` | router_scraper (max 100) | analysis, dashboard sparkline |
| `netpulse_handover_events` | background (max 50) | analysis |
| `netpulse_alert_state` | background | background (per-metric alert latch + last-fired time) |
| `netpulse_settings` | options | scrapers, popup |
| `netpulse_router_creds` | dashboard credential vault | scraper, dashboard |
| `netpulse_theme` | any page | all pages (`data-theme` on `<html>`) |
| `netpulse_lang` | any page | all pages (`en` / `ar`) |
| `netpulse_privacy_mode` | any page | all pages |

## Settings schema (`netpulse_settings`)

`DEFAULT_SETTINGS` in `options/options.js` is the single source of truth; do not seed a
second copy anywhere. Keys: `gatewayIp`, `routerUsername`,
`routerPassword` (no default, empty until the user sets one), `autofillEnabled`,
`pollingRate`, `autoCaptureSpeedtest`, `autoCaptureFast`, `minSpeedThreshold`,
`alertThresholdRsrp`, `alertThresholdSinr`, `alertThresholdRsrq`,
`desktopNotifications`, `handoverNotificationsEnabled`.

## Domain rules (3GPP / SQM thresholds)

- RSRP: excellent `>= -80`, good `-80..-90`, fair `-90..-100`, poor `< -100` dBm.
- SINR: excellent `>= 20`, good `13..19`, fair `5..12`, poor `< 5` dB.
- RSRQ: clean `>= -9`, congested `-10..-15`, heavy load `< -15` dB.
- RSSI: strong `>= -65`, good `-66..-75`, fair `-76..-85`, weak `< -85` dBm.
- Bufferbloat delta (idle vs worst loaded ping), cellular-calibrated:
  A+ `<= 15`, A `<= 45`, B `<= 90`, C `<= 160`, D `<= 280`, F `> 280` ms.
- CSI and household headroom are composite scores over jitter, loss, ping and bloat.

## Design constraints (enforced by the verifier)

- Zero gradients: solid fills only, in CSS, canvas and generated PNG cards.
- Overlay HUDs are click-through and dismissible (see above); a new badge must follow
  the same pattern, never a solid box that blocks the page.
- Zero emoji: every indicator is an inline SVG.
- Two themes, `data-theme="dark"` (`#0b0f19` canvas / `#111827` cards / `#1f2937`
  borders) and `light` (`#f3f4f6` / `#ffffff` / `#e5e7eb`).
- Accent set is fixed and semantic: emerald `#10b981`, blue `#3b82f6`, amber `#f59e0b`,
  rose `#f43f5e`, grey `#9ca3af`. Reuse these, do not introduce new hues.
- Bilingual EN/AR with automatic RTL; Arabic strings are inline where the page has no
  dictionary key, and `shared/i18n.js` holds the shared dictionary with key parity
  asserted by the verifier.

## Known structural constraints

- `shared/evaluator.js` is UMD: it attaches `NetPulseEvaluator` to `self`, so it can be
  required from Node in the verifier and used in content scripts and pages from one copy.
- The verifier (`verify_netpulse.js`) is Node-only and intentionally excluded from the
  release archive.
- The release archive is built by `release/build.ps1`, paths resolved from
  `$PSScriptRoot`; it excludes `.git`, `release`, `node_modules` and
  `verify_netpulse.js`.
