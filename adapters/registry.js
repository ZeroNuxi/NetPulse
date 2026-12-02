/**
 * NetPulse - Router adapter registry and shared extraction engine.
 * Adapters expose detect({ host, doc }) and extract(doc). The registry picks the
 * highest-scoring adapter and falls back to the generic label set.
 */

(function (root) {
  'use strict';

  const adapters = [];

  const DEFAULT_LABELS = {
    rsrp: ['RSRP'],
    sinr: ['SINR', 'SNR'],
    rsrq: ['RSRQ'],
    rssi: ['RSSI'],
    pci: ['Physical Cell ID', 'PCI'],
    cellId: ['Cell ID', 'eNB ID', 'gNB ID'],
    band: ['Band', 'Frequency Band', 'Serving Band'],
    networkType: ['Access Technology'],
    dlBandwidth: ['DL Bandwidth'],
    ulBandwidth: ['UL Bandwidth']
  };

  function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function exactLabel(labels, key) {
    const list = (labels && labels[key]) || DEFAULT_LABELS[key];
    return new RegExp('^(?:' + list.map(escapeRegex).join('|') + ')$', 'i');
  }

  function bandwidthLabel(labels, key) {
    const list = (labels && labels[key]) || DEFAULT_LABELS[key];
    return new RegExp('^(?:' + list.map(escapeRegex).join('|') + ')(?:\\s*\\(MHz\\))?$', 'i');
  }

  function parseNumeric(val) {
    if (val === null || val === undefined) return null;
    const clean = String(val).replace(/[^\d.-]/g, '');
    const num = parseFloat(clean);
    return isNaN(num) ? null : num;
  }

  /**
   * Four-pass extraction. Pass 1 reads stacked label/value lines using the
   * adapter's label aliases; passes 2 to 4 are layout-agnostic.
   */
  function extractMetrics(doc, labels) {
    const bodyText = doc.body ? (doc.body.innerText || doc.body.textContent || '') : '';
    const R = {
      rsrp: exactLabel(labels, 'rsrp'),
      sinr: exactLabel(labels, 'sinr'),
      rsrq: exactLabel(labels, 'rsrq'),
      rssi: exactLabel(labels, 'rssi'),
      pci: exactLabel(labels, 'pci'),
      cellId: exactLabel(labels, 'cellId'),
      band: exactLabel(labels, 'band'),
      networkType: exactLabel(labels, 'networkType'),
      dl: bandwidthLabel(labels, 'dlBandwidth'),
      ul: bandwidthLabel(labels, 'ulBandwidth')
    };

    const metrics = {
      rsrp: null,
      sinr: null,
      rsrq: null,
      rssi: null,
      band: null,
      pci: null,
      cellId: null,
      dlBandwidth: null,
      ulBandwidth: null,
      caBands: [],
      networkType: null
    };

    // --- PASS 1: stacked label / value lines ---
    const lines = bodyText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const nextLine = lines[i + 1] || '';
      const nextNextLine = lines[i + 2] || '';

      if (R.rsrp.test(line) && metrics.rsrp === null) {
        metrics.rsrp = parseNumeric(parseNumeric(nextLine) !== null ? nextLine : nextNextLine);
      }
      if (R.rsrq.test(line) && metrics.rsrq === null) {
        metrics.rsrq = parseNumeric(parseNumeric(nextLine) !== null ? nextLine : nextNextLine);
      }
      if (R.sinr.test(line) && metrics.sinr === null) {
        metrics.sinr = parseNumeric(parseNumeric(nextLine) !== null ? nextLine : nextNextLine);
      }
      if (R.rssi.test(line) && metrics.rssi === null) {
        metrics.rssi = parseNumeric(parseNumeric(nextLine) !== null ? nextLine : nextNextLine);
      }
      if (R.pci.test(line) && metrics.pci === null) {
        const pciNum = parseInt(nextLine, 10);
        if (!isNaN(pciNum)) metrics.pci = pciNum;
      }
      if (R.cellId.test(line) && metrics.cellId === null) {
        if (/^[0-9a-fA-F]+$/.test(nextLine)) metrics.cellId = nextLine;
      }
      if (R.band.test(line) && metrics.band === null) {
        if (/^[a-zA-Z0-9_-]+$/.test(nextLine) && !/width/i.test(nextLine)) {
          metrics.band = nextLine.toUpperCase();
        }
      }
      if (R.networkType.test(line) && metrics.networkType === null) {
        metrics.networkType = nextLine;
      }
      if (R.dl.test(line) && metrics.dlBandwidth === null) {
        metrics.dlBandwidth = nextLine.includes('MHz') ? nextLine : `${nextLine} MHz`;
      }
      if (R.ul.test(line) && metrics.ulBandwidth === null) {
        metrics.ulBandwidth = nextLine.includes('MHz') ? nextLine : `${nextLine} MHz`;
      }
    }

    // --- PASS 2: table rows and key/value siblings ---
    const allElements = doc.querySelectorAll('tr, div, li, dl, td, th');
    allElements.forEach((elem) => {
      const text = elem.innerText || elem.textContent || '';
      if (text.length > 250) return;

      if (elem.tagName === 'TR') {
        const cells = elem.querySelectorAll('td, th');
        if (cells.length >= 2) {
          const label = (cells[0].innerText || cells[0].textContent || '').trim();
          const val = (cells[1].innerText || cells[1].textContent || '').trim();

          if (R.rsrp.test(label) && metrics.rsrp === null) metrics.rsrp = parseNumeric(val);
          if (R.rsrq.test(label) && metrics.rsrq === null) metrics.rsrq = parseNumeric(val);
          if (R.sinr.test(label) && metrics.sinr === null) metrics.sinr = parseNumeric(val);
          if (R.rssi.test(label) && metrics.rssi === null) metrics.rssi = parseNumeric(val);
          if (R.pci.test(label) && metrics.pci === null) metrics.pci = parseInt(val, 10);
          if (R.cellId.test(label) && metrics.cellId === null) metrics.cellId = val;
          if (R.band.test(label) && !/width/i.test(label) && metrics.band === null) metrics.band = val.toUpperCase();
          if (R.networkType.test(label) && metrics.networkType === null) metrics.networkType = val;
          if (R.dl.test(label) && metrics.dlBandwidth === null) metrics.dlBandwidth = val.includes('MHz') ? val : `${val} MHz`;
          if (R.ul.test(label) && metrics.ulBandwidth === null) metrics.ulBandwidth = val.includes('MHz') ? val : `${val} MHz`;
        }
      }

      if (elem.nextElementSibling) {
        const label = (elem.innerText || elem.textContent || '').trim();
        const nextVal = (elem.nextElementSibling.innerText || elem.nextElementSibling.textContent || '').trim();

        if (R.rsrp.test(label) && metrics.rsrp === null) metrics.rsrp = parseNumeric(nextVal);
        if (R.rsrq.test(label) && metrics.rsrq === null) metrics.rsrq = parseNumeric(nextVal);
        if (R.sinr.test(label) && metrics.sinr === null) metrics.sinr = parseNumeric(nextVal);
        if (R.rssi.test(label) && metrics.rssi === null) metrics.rssi = parseNumeric(nextVal);
        if (R.pci.test(label) && metrics.pci === null) metrics.pci = parseInt(nextVal, 10);
        if (R.cellId.test(label) && metrics.cellId === null) metrics.cellId = nextVal;
        if (R.band.test(label) && !/width/i.test(label) && metrics.band === null) metrics.band = nextVal.toUpperCase();
        if (R.networkType.test(label) && metrics.networkType === null) metrics.networkType = nextVal;
      }
    });

    // --- PASS 3: resilient global regex on the full text ---
    if (metrics.rsrp === null) {
      const m = bodyText.match(/RSRP[\s:\t\r\n]+(-?\d+(?:\.\d+)?)\s*(?:dBm)?/i);
      if (m) metrics.rsrp = parseNumeric(m[1]);
    }
    if (metrics.rsrq === null) {
      const m = bodyText.match(/RSRQ[\s:\t\r\n]+(-?\d+(?:\.\d+)?)\s*(?:dB)?/i);
      if (m) metrics.rsrq = parseNumeric(m[1]);
    }
    if (metrics.sinr === null) {
      const m = bodyText.match(/(?:SINR|SNR)[\s:\t\r\n]+(-?\d+(?:\.\d+)?)\s*(?:dB)?/i);
      if (m) metrics.sinr = parseNumeric(m[1]);
    }
    if (metrics.rssi === null) {
      const m = bodyText.match(/RSSI[\s:\t\r\n]+(-?\d+(?:\.\d+)?)\s*(?:dBm)?/i);
      if (m) metrics.rssi = parseNumeric(m[1]);
    }
    if (metrics.band === null) {
      const m = bodyText.match(/(?:Serving Band|Band)[\s:\t\r\n]+(n\d+|B\d+)/i);
      if (m) metrics.band = m[1].toUpperCase();
    }
    if (metrics.pci === null) {
      const m = bodyText.match(/(?:Physical Cell ID|PCI)[\s:\t\r\n]+(\d+)/i);
      if (m) metrics.pci = parseInt(m[1], 10);
    }
    if (metrics.cellId === null) {
      const m = bodyText.match(/(?:Cell ID)[\s:\t\r\n]+([0-9a-fA-F]+)/i);
      if (m) metrics.cellId = m[1].trim();
    }
    if (metrics.dlBandwidth === null) {
      const m = bodyText.match(/DL\s*Bandwidth(?:\s*\(MHz\))?[\s:\t\r\n]+([0-9.]+(?:\s*MHz)?)/i);
      if (m) metrics.dlBandwidth = m[1].includes('MHz') ? m[1] : `${m[1]} MHz`;
    }
    if (metrics.ulBandwidth === null) {
      const m = bodyText.match(/UL\s*Bandwidth(?:\s*\(MHz\))?[\s:\t\r\n]+([0-9.]+(?:\s*MHz)?)/i);
      if (m) metrics.ulBandwidth = m[1].includes('MHz') ? m[1] : `${m[1]} MHz`;
    }

    // --- PASS 4: carrier aggregation ---
    const caMatches = bodyText.match(/(?:SCC\d|Secondary Carrier|Carrier Aggregation)[\s:=]+([A-Za-z0-9]+)/gi);
    if (caMatches) {
      metrics.caBands = caMatches.map(m => m.split(/[\s:=]+/).pop().trim().toUpperCase());
    } else if (metrics.band) {
      metrics.caBands = [metrics.band];
    }

    if (!metrics.networkType && metrics.band) {
      metrics.networkType = metrics.band.startsWith('N') ? '5G NR' : 'LTE-Advanced';
    }
    if (!metrics.dlBandwidth && metrics.band) {
      metrics.dlBandwidth = metrics.band.startsWith('N') ? '100 MHz' : '20 MHz';
    }
    if (!metrics.ulBandwidth && metrics.band) {
      metrics.ulBandwidth = '20 MHz';
    }

    return metrics;
  }

  const NetPulseAdapters = {
    register(adapter) {
      if (!adapter || !adapter.id) return;
      if (adapters.some(a => a.id === adapter.id)) return;
      adapters.push(adapter);
    },
    list() {
      return adapters.slice();
    },
    detect(host, doc) {
      let best = null;
      let bestScore = 0;
      for (const adapter of adapters) {
        let score = 0;
        try {
          score = adapter.detect({ host: host || '', doc }) || 0;
        } catch (e) {
          score = 0;
        }
        if (score > bestScore) {
          best = adapter;
          bestScore = score;
        }
      }
      return best;
    },
    extract(doc, host) {
      const adapter = NetPulseAdapters.detect(host, doc);
      const metrics = extractMetrics(doc, adapter ? adapter.labels : {});
      metrics.adapterId = adapter ? adapter.id : 'generic';
      return metrics;
    },
    extractMetrics,
    DEFAULT_LABELS
  };

  NetPulseAdapters.register({
    id: 'generic',
    label: 'Generic gateway',
    detect: () => 0,
    labels: {},
    extract(doc) { return extractMetrics(doc, {}); }
  });

  root.NetPulseAdapters = NetPulseAdapters;
})(typeof globalThis !== 'undefined' ? globalThis : this);
