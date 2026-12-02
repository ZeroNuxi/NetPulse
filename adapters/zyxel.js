/**
 * NetPulse - Zyxel NR5103E / NR5101 adapter.
 * Service Information view: stacked labels, duplicate #userpassword nodes.
 */

(function (root) {
  'use strict';

  const NS = root.NetPulseAdapters;
  if (!NS) return;

  NS.register({
    id: 'zyxel',
    label: 'Zyxel NR5103E',
    detect({ host, doc }) {
      const text = ((doc && doc.body && doc.body.textContent) || '').toLowerCase();
      let score = 0;
      if (text.includes('zyxel')) score += 3;
      if (doc && doc.querySelector('.zypasswordBox')) score += 3;
      if (/nr5103|nr5101/.test(text)) score += 2;
      if (/^192\.168\.1\.1$/.test(host || '')) score += 1;
      return score;
    },
    labels: {
      pci: ['Physical Cell ID', 'PCI'],
      dlBandwidth: ['DL Bandwidth'],
      ulBandwidth: ['UL Bandwidth']
    },
    extract(doc) {
      return NS.extractMetrics(doc, this.labels);
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
