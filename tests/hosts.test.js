/**
 * Host classification tests. Router and Speedtest pages are selected by this
 * logic, so a regression here silently disables auto-fill or scraping.
 */

const test = require('node:test');
const assert = require('node:assert');
const hosts = require('../shared/hosts.js');

test('recognizes private gateway hosts', () => {
  for (const host of ['192.168.1.1', '10.0.0.1', '172.16.0.1', '172.31.255.1', 'router.local', 'localhost', '127.0.0.1']) {
    assert.equal(hosts.isRouterHost(host), true, host);
  }
});

test('rejects public and adjacent hosts', () => {
  for (const host of ['example.com', '172.15.0.1', '172.32.0.1', '8.8.8.8', '', null]) {
    assert.equal(hosts.isRouterHost(host), false, String(host));
  }
});

test('recognizes Speedtest and Fast.com hosts', () => {
  for (const host of ['speedtest.net', 'www.speedtest.net', 'fast.com', 'www.fast.com']) {
    assert.equal(hosts.isSpeedtestHost(host), true, host);
  }
});

test('rejects other hosts for Speedtest scraping', () => {
  for (const host of ['speedtest.net.example.com', 'notfast.com', 'example.com', '']) {
    assert.equal(hosts.isSpeedtestHost(host), false, host);
  }
});
