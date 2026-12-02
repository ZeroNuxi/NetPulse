# FUNCTIONS

Catalog of every function in the extension. Check here before adding one; reuse the
existing implementation instead of writing a second copy.

## adapters/, router adapters (loaded before the scraper)

| Function | Purpose |
| --- | --- |
| `NetPulseAdapters.register(adapter)` | Adds one adapter; duplicate ids ignored. |
| `NetPulseAdapters.detect(host, doc)` | Highest-scoring adapter, or null. |
| `NetPulseAdapters.extract(doc, host)` | Runs the detected adapter and returns metrics plus `adapterId`. |
| `NetPulseAdapters.extractMetrics(doc, labels)` | Shared four-pass engine; pass 1 uses the adapter's label aliases. |
| `zyxel.detect` / `.extract` | Zyxel markers, `.zypasswordBox`, NR5103/NR5101. |
| `huawei.detect` / `.extract` | Huawei markers, single `Bandwidth` row, bare `PCI`. |
| `zte.detect` / `.extract` | ZTE markers, `Band Width` spelling. |

## background.js, MV3 service worker

| Function | Purpose |
| --- | --- |
| `updateBadge(metrics)` | Toolbar text and color from RSRP. |
| `handleHandoverCheck(metrics)` | PCI / Cell ID change detection, event log, handover notification. |
| `checkThresholdAlerts(metrics)` | Fires when RSRP / SINR / RSRQ is below its configured threshold; latches per metric, clears on recovery, 15 minute cooldown; gated by `desktopNotifications`. |

## shared/history_store.js, UMD, exported as `window.NetPulseHistoryStore` / `module.exports`

| Function | Purpose |
|---|---|
| `createHistoryStore(storage)` | Returns a serialized store: `append`, `remove`, `removeRange`, `merge`, `clear`, `read`. One promise queue per store. |
| `entryId(entry)` | Stable id: `entry.id`, else `timestamp_source`. |

## shared/credentials.js, UMD, exported as `window.NetPulseCredentials` / `module.exports`

| Function | Purpose |
|---|---|
| `generateKey()` | Random 256-bit AES-GCM key as base64. |
| `encrypt(secret, key)` | AES-GCM with a fresh 12-byte IV; returns `{v, iv, data}`. |
| `decrypt(record, key)` | Returns the parsed secret, or null on wrong key / tampered data. |

## shared/hosts.js, UMD, exported as `window.NetPulseHosts` / `module.exports`

| Function | Purpose |
|---|---|
| `isRouterHost(hostname)` | Private IPv4 ranges, `router`, `localhost`, loopback. |
| `isSpeedtestHost(hostname)` | `speedtest.net` and `fast.com` plus their subdomains. |

## shared/evaluator.js, UMD, exported as `window.NetPulseEvaluator` / `module.exports`

| Function | Purpose |
| --- | --- |
| `evaluateMetric(type, value)` | Grade a value against `BENCHMARKS[type]`; returns `{grade, color, label}`. |
| `evaluateRSRP(v)` / `evaluateSINR(v)` / `evaluateRSRQ(v)` | Same, plus `statusClass` for CSS. |
| `getOverallHealth(rsrp, sinr, rsrq)` | Combined status, `badgeClass`, `color`, `summary`. |
| `generateDiagnosticAdvice(metrics)` | One-paragraph technical diagnosis from an RF snapshot. |
| `correlateSpeedtestWithRF(speedtest, routerMetrics)` | Explains throughput against signal state. |
| `parseCarrierAggregation(metrics)` | Carrier list (PCC/SCCn), per-carrier bandwidth, total DL MHz. |
| `computeSpectralEfficiency(metrics, speedtest)` | bps/Hz from SINR, theoretical peak, efficiency tier. |
| `redactSensitiveData(val, type)` | Privacy mode: `ip`, `pci`, `cell_id`, `mac`, `generic`. |
| `evaluateBufferbloat(st)` | Idle vs loaded ping, grade A+..F, bilingual summary. |
| `calculateCSI(params)` | Competitive Stability Index 0..100 plus tier. |
| `calculateHouseholdHeadroom(params)` | Concurrent 4K / calls / gaming headroom. |
| `aggregateByBandAndCell(history)` | Average download, upload, ping and run count per band and PCI, sorted by download. |
| `generateDiagnosticCardCanvas(options)` | Builds the shareable diagnostic PNG card. |
| `downloadDiagnosticCardPng(options)` | Triggers the download for that card. |
| `roundRect(...)` | Internal canvas helper for the card. |

## shared/i18n.js, exported as `window.NetPulseI18n`

| Function | Purpose |
| --- | --- |
| `t(key, lang, params)` | Dictionary lookup with `{placeholder}` substitution. |
| `applyLanguage(lang, targetDoc)` | Applies `lang`/`dir` and rewrites `data-i18n*` nodes across a document. |

## scripts/router_scraper.js, content script

| Function | Purpose |
| --- | --- |
| `isExtensionContextValid()` | False after an extension reload; guards every `chrome.*` call. |
| `setNativeInputValue(el, value)` | Prototype-descriptor value write for framework-masked inputs. |
| `findLoginButton()` | Resolves the router's Login button by text, id, class, role. |
| `autoFillRouterCredentials(force)` | Fills the username always and the password when one is stored, syncs Vue state, exposes HUD login, reports `Password not set in Settings` otherwise. |
| `parseNumeric(val)` | Extracts a signed float from a display string. |
| `extractRouterMetrics()` | Four-pass extraction: line tokens, table rows, siblings, global regex. |
| `commitTelemetry(metrics, source)` | Adds evaluation, writes storage keys, messages background. |
| `injectHud()` | Adds the click-through, dismissible top-right HUD with Scan Now, Log In and a close button; reads `hudTransparent` to pick translucent or solid. Returns early when `__netpulse_router_hud_dismissed` is set. |
| `updateHud(payload)` | Renders the current RSRP / RSRQ into the HUD; no-op if dismissed. |
| `runExtraction()` | Extract and commit only when RSRP or RSSI is present. |
| `observeMutations()` | Debounced `MutationObserver` for SPA updates and late login forms. |
| `init()` | HUD, auto-fill, first extraction, observer, polling timer, retry series. |

Globals: `__netpulse_manual_scrape`, `__netpulse_extract_now`, `__netpulse_autofill_now`.

## scripts/speedtest_scraper.js, content script

| Function | Purpose |
| --- | --- |
| `isExtensionContextValid()` | Same guard as above. |
| `parseSpeed(valStr, unitStr)` / `parseLatency(valStr)` | Numeric parsing for speeds and latency. |
| `showToast(message, subtext, isSuccess)` | On-page capture toast. |
| `injectSpeedtestHud()` | Badge with a manual "Capture Now" button. |
| `updateHudStatus(text, color)` | HUD state line. |
| `findNumericFromSelectors(selectors, isLatency)` | Multi-selector numeric scan. |
| `getSpeedtestResultInfo()` | Result id and server info for the current run. |
| `extractSpeedtestNetMetrics()` / `extractFastComMetrics()` / `extractCurrentSpeedtest()` | Per-platform extraction. |
| `getBodyText()` | Cached page text for the regex fallbacks. |
| `recordSpeedtestResult(testData, isManual)` | Pairs with router RF, prepends to history (max 200). |
| `init()` / `initSpeedtestNet()` / `initFastCom()` | Polling loop and idle short-circuit. |

## speedtest/speedtest_worker.js

| Function | Purpose |
| --- | --- |
| `buildDownloadUrl(base, streamIndex)` | Mirror URL for one download stream. |
| Stream engine | Multi-stream download, upload and ping probes over `ReadableStream`. |

## speedtest/speedtest.js

| Function | Purpose |
| --- | --- |
| `speedToFraction(speed)` | Non-linear scale mapping (`SCALE_POINTS`). |
| `resizeCanvas()` / `drawGauge()` | High-DPI 240-degree gauge rendering. |
| `startGaugeAnimationLoop()` | Eased needle animation loop. |
| `setGaugePhase(phase, speedVal, unitVal)` | Phase pill, center readout, colors. |
| `startSpeedtest()` / `abortSpeedtest()` | Lifecycle control. |
| `handleTestProgress` / `handleTestComplete` / `handleTestError` | Worker message handlers. |
| `renderRfSnapshot(m)` | Pairs live RF metrics beside the gauge. |
| `applyTheme` / `applyLanguage` / `applyPrivacyMode` / `showToast` | Page preferences. |
| `init()` / `setupListeners()` | Bootstrap. |

## popup/popup.js

| Function | Purpose |
| --- | --- |
| `applyPrivacyMode(enabled)` | Redacted re-render. |
| `applyTheme(theme)` | `data-theme` plus sun/moon icon, null-safe. |
| `applyLanguage(lang)` | i18n plus full re-render. |
| `formatTime(ts)` / `formatRelativeTime(ts)` | Clock and "12m ago" formatting. |
| `getTranslatedTier(grade)` / `updateTierBadge(el, evalResult)` | Localized tier chips. |
| `renderRouterTelemetry(latestData)` | RF grid, health banner, CA mini card. |
| `renderLatestSpeedtest(history)` | Latest run plus RF pairing line. |
| `detectActiveTabContext()` | Detects Speedtest / Fast.com / router in the active tab. |
| `openAndAutofillRouter()` | Opens the gateway tab and triggers auto-fill. |
| `resetScanButton(btn, labelElem, defaultText)` | Restores a scan button after a scan. |

## dashboard/dashboard.js

| Function | Purpose |
| --- | --- |
| `updatePrivacyUi` / `applyTheme` / `applyLanguage` / `showToast` | Page preferences, toast types. |
| `openClearModal` / `closeClearModal` / `openPortalsModal` / `closePortalsModal` | Modals. |
| `openMergeModal` / `closeMergeModal` / `closeDeleteEntryModal` / `openDeleteEntryModal` | Modals. |
| `loadStorageData()` | Reads every key, applies preferences, credential vault, probe target. |
| `renderLiveTelemetry(data)` | RF cards, CA, spectral efficiency, bufferbloat, headroom. |
| `renderSpectralEfficiency()` / `renderBufferbloatAndHeadroom()` | Derived panels. |
| `updateGauge(type, value, ...)` / `calcPercent(val, min, max)` | Gauge arcs and ranges. |
| `renderTable()` / `applyFiltersAndSort()` | History table with filters and sorting. |
| `updateMergeBar` / `executeMerge()` / `closeDeleteEntryModal` | Row selection and merge. |
| `startGamingHud` / `pauseGamingHud` / `toggleGamingHud` / `updateGamingHudUi` | Live latency HUD. |
| `runSingleGamingProbe` / `recordProbeSuccess` / `recordProbeDrop` / `resetGamingStats` | Probe engine. |
| `drawGamingSparkline()` | Jitter sparkline canvas. |
| `executeFlightProbe` / `finalizeFlightCheck` / `run15sFlightCheck` | Pre-match 15s check. |
| `triggerRouteDeviationAlert()` | Spike and route-deviation classification. |
| `formatTimestamp(ts)` / `getTranslatedTier(grade)` | Formatters. |

## analysis/analysis.js

`showToast`, `updatePrivacyUi`, `applyTheme`, `applyLanguage`, `loadData`,
`getConsolidatedRfPoints`, `renderAll`, `renderKpis`, `renderWaveforms`,
`renderHandoverRadar`, `renderCarrierAggregation`, `renderSpectralEfficiency`,
`renderScatterMatrix`, `calculateCorrelationR2`, `exportAuditCsv`, `syncWithDashboard`,
`openClearModal`, `closeClearModal`, `executeClearAnalysis`.

## history/history.js

`updateRouterConnectionStatus`, `updatePrivacyUi`, `showToast`, `copyTextToClipboard`,
`fallbackCopy`, `loadData`, `getHourKey`, `getDateStr`, `buildHourlyBuckets`, `applyFilters`,
`computePeakOffPeakMatrix`, `renderPeakOffPeakMatrix`, `formatCleanBandwidth`,
`generateAiReportMarkdown`, `renderHourlyBlocks`, `exportHistoryCsv`, `openScreenshotModal`,
`closeScreenshotModal`, `onDone`, `openDeleteHourModal`, `closeDeleteHourModal`,
`executeDeleteHour`, `openClearModal`, `closeClearModal`, `executeClearData`,
`applyTheme`, `applyLanguage`.

## options/options.js

| Function | Purpose |
| --- | --- |
| `showToast(message)` | Save/reset feedback. |
| `loadSettings()` | Reads settings, lang, theme; applies and populates. |
| `populateForm(cfg)` | Form fields, sliders, radio, toggles. |
| `collectForm()` | Form to settings object. |
| `saveSettings()` | Persists `netpulse_settings`. |
| `resetDefaults()` | Writes `DEFAULT_SETTINGS` (single source of truth for defaults). |
| `exportSettings()` | Downloads `netpulse_config.json`. |
| `testGateway()` | Reachability probe with a 4s abort. |
| `applyTheme(theme)` / `applyLanguage(lang)` | Preferences. |

## about/about.js and docs/assets/js/script.js

`init`, `loadPreferences`, `applyTheme`, `applyLanguage`, `setupEventListeners`,
`listenForStorageChanges`; the docs site adds `filterDocs(query)`.
