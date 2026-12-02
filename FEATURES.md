# FEATURES

Everything the extension supports today. Check here before planning a feature; do not
re-propose what already exists.

## Telemetry capture

- Router RF scraping through model adapters (Zyxel NR5103E, Huawei B535/B818, ZTE
  MC801A/MC888) with a generic fallback chosen by page markers and host.
- Extracted metrics: RSRP, SINR, RSRQ, RSSI,
  band, PCI, Cell ID, DL/UL bandwidth, access technology, carrier aggregation.
- Four-pass extraction (line tokens, table rows, sibling nodes, global regex) so
  different router GUIs parse with the same code.
- SPA support via debounced `MutationObserver` plus a polling loop at the configured
  `pollingRate`.
- On-page HUD on the router page: live RSRP/RSRQ, "Scan Now", "Log In", a `×`
  dismiss, and click-through so it never blocks the router console underneath.
  Translucent by default, solid if the user turns transparency off.
- Dismissed badges stay hidden for that page; re-injecting from the popup or
  reloading the page brings them back.
- Manual scan from the popup and daemon: injects the scraper into the active tab and
  reads every frame.
- Credential auto-fill in the router login form, with reactive-framework value
  injection. Off until the user sets a password in Settings.
- RF timeline in storage, capped at 100 points, for waveforms and sparklines.

## Speedtest capture

- Passive capture from Speedtest.net and Fast.com: download, upload, ping, jitter.
- Built-in Throughput Probe: multi-stream parallel download, upload, ping against public
  edge nodes, with Anycast mirror fallback and stream cancellation. Labelled as a probe,
  not an Ookla or Fast.com measurement.
- Bufferbloat and CSI preview computed against independent edge nodes.
- Each run paired with the RF snapshot active at the time.
- Run saved to history under `NetPulse Test`.

## RF evaluation

- 3GPP threshold grading for RSRP / SINR / RSRQ / RSSI with tier colors.
- Overall health classification: optimal, good, sector congestion, RF interference,
  weak coverage, critical.
- Written diagnosis and throughput-vs-RF correlation explanations.
- Carrier aggregation parser with per-carrier bandwidth and total DL MHz.
- Spectral efficiency and theoretical peak capacity against achieved throughput.
- Bufferbloat grade A+..F from idle vs loaded latency.
- Competitive Stability Index 0..100 with tier.
- Household headroom: concurrent 4K streams, video calls, gaming.
- Shareable diagnostic PNG card and a PNG export.

## Popup HUD (380px)

- RF grid, overall health banner, connection pill, last-updated time.
- Carrier aggregation mini card, latest speedtest with RF pairing line.
- Manual scan for the router tab and manual capture for a speedtest tab.
- Speedtest / Fast.com on-page badge with "Capture Now" and `×`, click-through and
  dismissible like the router badge.
- Active-tab detection: Speedtest.net, Fast.com, or a private gateway.
- Open Router plus auto-fill, and links to every other page.

## Dashboard

- Live RF cards and gauges, band and CA card, spectral efficiency panel.
- Bufferbloat and household headroom panel.
- Band and cell performance ranking: average download, upload and ping per band
  and PCI from paired runs, sorted by throughput, empty state included, PCI redacted
  in privacy mode. Clicking a row filters history to that band and cell; clicking it
  again clears the filter.
- History table with filters, sorting, row selection, merge, delete, clear.
- Live gaming latency HUD with per-probe sparkline and jitter stats.
- 15-second pre-match flight check with a verdict.
- Latency spike and route-deviation detection with cause classification.
- Network portals modal: gateway, Speedtest.net, Fast.com, with credential copy fed
  from Settings (vault as fallback).

## Analysis studio

- Consolidated RF scatter matrix with correlation R².
- Waveforms from the RF timeline, handover radar from handover events.
- Carrier aggregation view, spectral efficiency view, KPI row.
- One-click sync with the dashboard, CSV audit export, clear data.

## Hourly history audit

- Hourly rollups with collapsible blocks, search and date filters.
- Peak vs off-peak comparison matrix (ISP throttling vs tower load).
- Markdown report generator for pasting into an LLM.
- CSV export, per-hour delete, clear all data, screenshot export.

## Settings

- Gateway IP, router username, router password (no default, user-supplied).
- Auto-fill toggle, polling rate radios, auto-capture toggles, minimum speed,
  transparent HUD badge toggle (default on).
- RSRP / SINR / RSRQ alert thresholds as sliders with live badges.
- Clear Saved Password action and a plaintext-storage warning.
- Send Test Notification button to confirm Chrome notification permission.
- Page boot tests for popup, options, history and dashboard with a chrome stub.
- Desktop notifications master switch, handover toggle, RSRP / SINR / RSRQ alert
  thresholds that actually raise a notification (15 minute cooldown, re-arm on recovery).
- Gateway reachability test.
- Save, reset to defaults, JSON export.

## Cross-cutting

- English and Arabic with automatic RTL, applied to every page and content script.
- Dark and flat light themes, persisted and synced live across open pages.
- Privacy mode: redacts IPs, PCIs, Cell IDs and MACs everywhere, including exports.
- Toolbar badge showing the current RSRP, colored by tier.
- Desktop notifications on tower handover, with PCI / Cell ID from and to.
- Interactive documentation site, changelog, privacy policy, developer page, about page.
- Node verification suite: 538 assertions over manifests, files, math, i18n parity,
  gradients, emoji, gauge geometry, scrapers and build hygiene.
- Serialized history writer, so concurrent captures and deletes cannot lose a record.
- AES-GCM credential encryption with a session-only key; plaintext migrated on startup.
- Optional site access granted from Settings, with background injection only after the
  grant. Manual popup scan still works through `activeTab`.
- Real headless Chrome smoke test for page boots, auto-fill, scraping and history.
