/**
 * NetPulse - Host classification.
 *
 * One source of truth for which pages the router scraper and the Speedtest
 * scraper may touch. Used by the background injector and the content script.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NetPulseHosts = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalize(hostname) {
    return String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  }

  function isRouterHost(hostname) {
    const host = normalize(hostname);
    if (!host) return false;

    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    if (host.startsWith('192.168.')) return true;
    if (host.startsWith('10.')) return true;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
    if (host.includes('router')) return true;

    return false;
  }

  function isSpeedtestHost(hostname) {
    const host = normalize(hostname);
    if (!host) return false;
    return host === 'speedtest.net' ||
      host.endsWith('.speedtest.net') ||
      host === 'fast.com' ||
      host.endsWith('.fast.com');
  }

  return { isRouterHost, isSpeedtestHost };
});
