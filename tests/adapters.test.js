/**
 * Router adapter extraction tests.
 * Runs the shipped adapters against synthetic fixture pages in jsdom.
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

require('../adapters/registry.js');
require('../adapters/zyxel.js');
require('../adapters/huawei.js');
require('../adapters/zte.js');

const NS = globalThis.NetPulseAdapters;

function load(fixture) {
  const html = fs.readFileSync(path.join(__dirname, 'fixtures', fixture), 'utf8');
  const dom = new JSDOM(html);
  // jsdom has no innerText; the extractor accepts textContent as a fallback,
  // and this getter keeps the label lookups working the same way.
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', {
    get() { return this.textContent; },
    configurable: true
  });
  return dom.window.document;
}

test('registry exposes the shipped adapters', () => {
  const ids = NS.list().map(a => a.id);
  assert.deepEqual(ids.sort(), ['generic', 'huawei', 'zte', 'zyxel']);
});

test('zyxel: detected by console markers and full RF set extracted', () => {
  const doc = load('zyxel.html');
  const m = NS.extract(doc, '192.168.1.1');

  assert.equal(m.adapterId, 'zyxel');
  assert.equal(m.rsrp, -87);
  assert.equal(m.rsrq, -11);
  assert.equal(m.sinr, 17);
  assert.equal(m.rssi, -62);
  assert.equal(m.pci, 214);
  assert.equal(m.cellId, '123456789');
  assert.equal(m.band, 'N78');
  assert.equal(m.dlBandwidth, '100 MHz');
  assert.equal(m.ulBandwidth, '20 MHz');
  assert.equal(m.networkType, '5G NR');
});

test('huawei: single Bandwidth row and bare PCI label extracted', () => {
  const doc = load('huawei.html');
  const m = NS.extract(doc, '192.168.8.1');

  assert.equal(m.adapterId, 'huawei');
  assert.equal(m.rsrp, -95);
  assert.equal(m.sinr, 9);
  assert.equal(m.pci, 88);
  assert.equal(m.band, 'B3');
  assert.equal(m.dlBandwidth, '20 MHz');
});

test('zte: Band Width spelling extracted', () => {
  const doc = load('zte.html');
  const m = NS.extract(doc, '192.168.0.1');

  assert.equal(m.adapterId, 'zte');
  assert.equal(m.rsrp, -101);
  assert.equal(m.sinr, 4);
  assert.equal(m.pci, 310);
  assert.equal(m.band, 'N78');
  assert.equal(m.dlBandwidth, '100 MHz');
});

test('generic fallback handles a plain table with no vendor markers', () => {
  const doc = load('zyxel.html');
  // Strip the vendor markers so detection has nothing to score.
  doc.title = 'Gateway';
  doc.body.querySelector('.zypasswordBox').remove();
  doc.body.querySelector('h2').textContent = 'Status';

  const m = NS.extract(doc, '10.0.0.1');
  assert.equal(m.adapterId, 'generic');
  assert.equal(m.rsrp, -87);
  assert.equal(m.rsrq, -11);
  assert.equal(m.band, 'N78');
});
