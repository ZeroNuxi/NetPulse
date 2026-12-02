/**
 * NetPulse - ZTE MC801A / MC888 adapter.
 * Status view: "Band Width" spelling, split DL and UL bandwidth rows.
 */

(function (root) {
  'use strict';

  const NS = root.NetPulseAdapters;
  if (!NS) return;

  NS.register({
    id: 'zte',
    label: 'ZTE MC801A / MC888',
    detect({ doc }) {
      const text = ((doc && doc.body && doc.body.textContent) || '').toLowerCase();
      let score = 0;
      if (text.includes('zte')) score += 3;
      if (/mc801|mc888|mc889/.test(text)) score += 2;
      if (text.includes('band width')) score += 1;
      return score;
    },
    labels: {
      band: ['Band', 'Frequency Band'],
      pci: ['PCI', 'Physical Cell ID'],
      dlBandwidth: ['Band Width', 'Bandwidth', 'DL Bandwidth'],
      ulBandwidth: ['UL Band Width', 'UL Bandwidth']
    },
    extract(doc) {
      return NS.extractMetrics(doc, this.labels);
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
