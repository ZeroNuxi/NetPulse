/**
 * NetPulse - Huawei B535 / B818 adapter.
 * Device Information view: a single "Bandwidth" row, PCI without the
 * "Physical Cell ID" prefix.
 */

(function (root) {
  'use strict';

  const NS = root.NetPulseAdapters;
  if (!NS) return;

  NS.register({
    id: 'huawei',
    label: 'Huawei B535 / B818',
    detect({ doc }) {
      const text = ((doc && doc.body && doc.body.textContent) || '').toLowerCase();
      let score = 0;
      if (text.includes('huawei')) score += 3;
      if (/b535|b818|b525/.test(text)) score += 2;
      if (text.includes('device information')) score += 1;
      return score;
    },
    labels: {
      band: ['Band', 'Frequency Band'],
      pci: ['PCI', 'Physical Cell ID'],
      dlBandwidth: ['Bandwidth', 'DL Bandwidth'],
      ulBandwidth: ['UL Bandwidth']
    },
    extract(doc) {
      return NS.extractMetrics(doc, this.labels);
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
