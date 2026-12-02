# Changelog

## 1.1.0 (2026-12-02)

### Added

- Router adapter registry (`adapters/`) with `detect()` / `extract()` for Zyxel
  NR5103E, Huawei B535/B818, ZTE MC801A/MC888, plus a generic fallback. Extraction
  tests run in jsdom against fixture pages (`tests/`).
- Threshold alerts: RSRP, SINR and RSRQ below their configured limits raise a
  desktop notification, with a 15 minute cooldown per metric and re-arm on recovery.
- Transparent HUD badge by default, with a Settings toggle for the solid panel.
- Serialized history writer in the background: appends, deletes, merges and clears
  go through one promise queue, so two tabs cannot lose a record.
- AES-GCM credential encryption. The key is random per browser session and lives in
  `chrome.storage.session`; `netpulse_settings` no longer stores the password, and
  legacy plaintext is migrated on startup.
- Optional site access. Settings has Grant / Revoke; the background injects the
  scrapers on navigation only after access is granted.
- Real headless Chrome smoke test (`tests/browser/extension_smoke.mjs`).

### Changed

- `desktopNotifications` is now the master switch for every notification.
- Built-in benchmark renamed to Throughput Probe in the UI, because it measures
  against public edge nodes rather than an Ookla or Fast.com server.
- Manifest no longer requests host access at install. It declares only
  `optional_host_permissions`; the scrapers are injected by the background after the
  user grants access in Settings. Host selection is `shared/hosts.js`.
- Credentials leave Settings: the dashboard and auto-fill read them from the
  background vault, so no page reads a plaintext password.
- Speedtest history is capped at 500 records in every writer.

### Fixed

- Removed the hardcoded router password that shipped in five files.
- Username auto-fill works when no password is stored; password fields are only
  written when a password is configured.
- Dashboard portal card reads username and password from Settings, with the
  credential vault as fallback.
- Copy buttons use the live credential values instead of a fixed string.
- Two tabs capturing at once no longer drop one history record.
- The plaintext router password is removed from `chrome.storage.local` on startup.
- Settings defaults exist in one place; the background no longer seeds a drifting
  second schema.
- `release/build.ps1` resolves paths from its own location.

### Security

- No credential is bundled with the extension.
- Settings warns that the saved router password is stored unencrypted, and offers
  a Clear Saved Password action.

## 1.0.2

Previous public release: router telemetry scraping, Speedtest / Fast.com capture,
dashboard, analysis, history, bilingual UI, dual theme, verification suite.
