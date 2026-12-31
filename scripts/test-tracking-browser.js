#!/usr/bin/env node
/* Local browser check for Whop link decoration and the three events.
   GA4 is not loaded on 127.0.0.1. Requests to tag/collect hosts are aborted,
   and a probe collect using tid=G-PROBE (not the site measurement id) is
   aborted as well. Nothing here is a production hit. */
'use strict';
var http = require('http');
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var shots = process.env.SCREENSHOT_DIR || '';
var port = Number(process.env.PORT || 8766);
var GA_HOSTS = [
  'google-analytics.com',
  'googletagmanager.com',
  'googleadservices.com',
  'doubleclick.net',
  'analytics.google.com'
];
var QS = 'utm_id=qa_id&utm_source=qa_src&utm_medium=qa_med&utm_campaign=qa_cmp'
  + '&utm_content=qa_cnt&utm_term=qa_term&ad_id=qa_ad';

function isGa(url) {
  return GA_HOSTS.some(function (host) { return url.indexOf(host) !== -1; });
}

function serve() {
  return http.createServer(function (req, res) {
    var url = new URL(req.url, 'http://127.0.0.1');
    var rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    var file = path.normalize(path.join(root, rel));
    if (file.indexOf(root) !== 0) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, function (err, buf) {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200); res.end(buf);
    });
  });
}

(async function main() {
  var puppeteer;
  try { puppeteer = require('puppeteer-core'); }
  catch (e) {
    console.error('puppeteer-core is not installed; browser test not run');
    process.exit(1);
  }
  var server = serve();
  await new Promise(function (resolve) { server.listen(port, '127.0.0.1', resolve); });
  var attempted = [];
  var completed = [];
  var browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  var failed = 0;
  function assert(name, cond, detail) {
    if (cond) console.log('  ok  ' + name);
    else { failed += 1; console.log('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
  }
  try {
    var page = await browser.newPage();
    await page.evaluateOnNewDocument(function () {
      try { localStorage.setItem('mb_consent', JSON.stringify({choice:'granted',timestamp:new Date().toISOString()})); } catch (e) {}
    });
    var whopRequests = [];
    function installSkipGuard() {
      window.addEventListener('click', function (e) {
        var skip = e.target && e.target.closest ? e.target.closest('[data-precheckout-skip]') : null;
        if (!skip) return;
        window.__whopExits = window.__whopExits || [];
        window.__whopExits.push(skip.href);
        e.preventDefault();
      });
    }
    await page.evaluateOnNewDocument(installSkipGuard);
    await page.setRequestInterception(true);
    page.on('request', function (req) {
      if (isGa(req.url())) { attempted.push(req.url()); req.abort('blockedbyclient'); return; }
      if (/^https:\/\/(www\.)?whop\.com\//.test(req.url())) {
        whopRequests.push(req.url());
        req.abort('blockedbyclient');
        return;
      }
      req.continue();
    });
    page.on('response', function (res) {
      if (isGa(res.url())) completed.push(res.status() + ' ' + res.url());
    });
    async function shot(name) {
      if (!shots) return;
      fs.mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true });
      console.log('  shot  ' + name + '.png');
    }
    async function blockOutbound() {
      await page.evaluate(function () {
        document.addEventListener('click', function (e) {
          var a = e.target && e.target.closest ? e.target.closest('a') : null;
          if (!a) return;
          var href = a.getAttribute('href') || '';
          if (a.hasAttribute('data-product') || /\.pdf($|\?)/.test(href) || href.charAt(0) === '/') e.preventDefault();
        }, true);
      });
    }
    function count(name) {
      return page.evaluate(function (eventName) {
        return (window.mbAnalyticsDebug || []).filter(function (row) { return row[0] === eventName; }).length;
      }, name);
    }

    await page.setViewport({ width: 1440, height: 900 });
    var homeUrl = 'http://127.0.0.1:' + port + '/?' + QS;
    await page.goto(homeUrl, { waitUntil: 'networkidle0', timeout: 30000 });
    await blockOutbound();
    var home = await page.evaluate(function () {
      var a = document.querySelector('a[data-product="monstergpt_weekly"]');
      var u = new URL(a.href);
      var keys = ['a', 'utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ad_id'];
      var params = {};
      keys.forEach(function (k) { params[k] = u.searchParams.get(k); });
      return {
        params: params,
        gtag: typeof window.gtag,
        gaScript: !!document.querySelector('script[src*="googletagmanager"],script[src*="google-analytics"]')
      };
    });
    console.log('  homepage Whop params: ' + JSON.stringify(home.params));
    assert('a=xentraffic preserved', home.params.a === 'xentraffic');
    assert('five UTMs, utm_id and ad_id on the Whop link',
      home.params.utm_id === 'qa_id' &&
      home.params.utm_source === 'qa_src' && home.params.utm_medium === 'qa_med' &&
      home.params.utm_campaign === 'qa_cmp' && home.params.utm_content === 'qa_cnt' &&
      home.params.utm_term === 'qa_term' && home.params.ad_id === 'qa_ad');
    assert('gtag was not installed on localhost', home.gtag === 'undefined' && home.gaScript === false);
    await shot('home-desktop');

    async function exits(target) {
      await new Promise(function (r) { setTimeout(r, 350); });
      return target.evaluate(function () { return window.__whopExits || []; });
    }
    await page.click('a[data-product="monstergpt_weekly"]');
    assert('opening checkout fires no whop_cta_click or begin_checkout',
      (await count('whop_cta_click')) === 0 && (await count('begin_checkout')) === 0);
    assert('first checkout click opens the pre-checkout step', await page.$eval('#mb-precheckout', function (n) { return !!n; }).catch(function () { return false; }));
    await page.click('#mb-precheckout .mbpc-close');
    assert('closing checkout fires no whop_cta_click or begin_checkout',
      (await count('whop_cta_click')) === 0 && (await count('begin_checkout')) === 0);
    for (var attempt = 1; attempt <= 2; attempt++) {
      await page.click('a[data-product="monstergpt_weekly"]');
      assert('checkout click ' + attempt + ' opens the modal without a checkout event',
        (await count('begin_checkout')) === attempt - 1);
      await page.click('#mb-precheckout .mbpc-skip');
      var exited = await exits(page);
      assert('Whop exit ' + attempt + ' fires one whop_cta_click and one begin_checkout per exit',
        exited.length === attempt && exited[attempt - 1].indexOf('https://whop.com/checkout/') === 0 &&
        (await count('whop_cta_click')) === attempt && (await count('begin_checkout')) === attempt);
    }
    var beginPayload = await page.evaluate(function () {
      var rows = (window.mbAnalyticsDebug || []).filter(function (row) { return row[0] === 'begin_checkout'; });
      return rows.length ? rows[0][1] : {};
    });
    assert('begin_checkout carries currency, value, items and checkout path',
      beginPayload.currency === 'USD' && typeof beginPayload.value === 'number' &&
      Array.isArray(beginPayload.items) && beginPayload.items.length > 0 &&
      beginPayload.checkout_path === 'skip');

    var whopPayload = await page.evaluate(function () {
      return window.mbAnalyticsDebug.filter(function (row) { return row[0] === 'whop_cta_click'; })[0][1];
    });
    console.log('  whop_cta_click params: ' + JSON.stringify(whopPayload));
    assert('whop_cta_click carries product, billing period, the five UTMs and utm_id',
      whopPayload.product === 'monstergpt_weekly' && whopPayload.billing_period === 'weekly' &&
      whopPayload.utm_id === 'qa_id' &&
      whopPayload.utm_source === 'qa_src' && whopPayload.utm_term === 'qa_term' && whopPayload.ad_id === 'qa_ad');

    var toolLinks = await page.$$('a[href="/edge-calculator/"]');
    await toolLinks[0].click();
    assert('one tool_link_click', (await count('tool_link_click')) === 1);
    await toolLinks[0].click();
    assert('second tool click is one more event', (await count('tool_link_click')) === 2);

    await page.setViewport({ width: 390, height: 844 });
    await shot('home-mobile');

    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:' + port + '/edge-calculator/', { waitUntil: 'networkidle0', timeout: 30000 });
    await blockOutbound();
    var calcLink = await page.evaluate(function () {
      var a = document.querySelector('a[data-product]');
      var u = new URL(a.href);
      return {
        a: u.searchParams.get('a'),
        utm_term: u.searchParams.get('utm_term'),
        ad_id: u.searchParams.get('ad_id'),
        utm_source: u.searchParams.get('utm_source')
      };
    });
    console.log('  calculator Whop params after leaving the homepage: ' + JSON.stringify(calcLink));
    assert('calculator Whop link keeps a=xentraffic and the stored UTMs',
      calcLink.a === 'xentraffic' && calcLink.utm_source === 'qa_src' && calcLink.utm_term === 'qa_term' && calcLink.ad_id === 'qa_ad');
    await shot('calculator-desktop');
    await page.setViewport({ width: 390, height: 844 });
    await shot('calculator-mobile');

    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:' + port + '/verify-an-edge/', { waitUntil: 'networkidle0', timeout: 30000 });
    await blockOutbound();
    var guideLink = await page.evaluate(function () {
      var a = document.querySelector('a[data-product]');
      var u = new URL(a.href);
      return { a: u.searchParams.get('a'), utm_medium: u.searchParams.get('utm_medium'), ad_id: u.searchParams.get('ad_id') };
    });
    assert('guide Whop link keeps a=xentraffic, utm_medium and ad_id',
      guideLink.a === 'xentraffic' && guideLink.utm_medium === 'qa_med' && guideLink.ad_id === 'qa_ad');
    var beforePdf = await count('guide_pdf_download');
    /* The PDF link now lives in the thank-you state shown after a successful signup. */
    await page.evaluate(function () {
      document.getElementById('guideForm').hidden = true;
      document.getElementById('guideThanks').hidden = false;
    });
    await page.click('a[href="/guides/how-to-verify-an-edge.pdf"]');
    assert('one guide_pdf_download', (await count('guide_pdf_download')) === beforePdf + 1);
    await page.click('a[href="/guides/how-to-verify-an-edge.pdf"]');
    assert('second PDF click is one more event', (await count('guide_pdf_download')) === beforePdf + 2);
    var pdfPayload = await page.evaluate(function () {
      var rows = window.mbAnalyticsDebug.filter(function (row) { return row[0] === 'guide_pdf_download'; });
      return rows[rows.length - 1][1];
    });
    console.log('  guide_pdf_download params: ' + JSON.stringify(pdfPayload));
    assert('PDF event names the file', pdfPayload.file_name === 'how-to-verify-an-edge.pdf' && pdfPayload.utm_campaign === 'qa_cmp');
    await shot('guide-desktop');
    await page.setViewport({ width: 390, height: 844 });
    await shot('guide-mobile');

    var pdfStatus = await page.evaluate(function (p) {
      return fetch(p).then(function (r) { return r.status; });
    }, 'http://127.0.0.1:' + port + '/guides/how-to-verify-an-edge.pdf');
    assert('local PDF responds 200', pdfStatus === 200, String(pdfStatus));

    /* A separate browser context has no saved consent. */
    for (var choice of ['first visit', 'denied']) {
      var context = await (browser.createBrowserContext ? browser.createBrowserContext() : browser.createIncognitoBrowserContext());
      try {
        var visitor = await context.newPage();
        var visitorWhop = 0;
        var visitorTracking = [];
        await visitor.setRequestInterception(true);
        visitor.on('request', function (req) {
          var u = req.url();
          if (isGa(u) || /connect\.facebook\.net|facebook\.com/.test(u)) {
            visitorTracking.push(u); req.abort('blockedbyclient'); return;
          }
          if (/^https:\/\/(www\.)?whop\.com\//.test(u)) {
            visitorWhop++; req.respond({ status: 204, body: '' }); return;
          }
          req.continue();
        });
        await visitor.evaluateOnNewDocument(installSkipGuard);
        await visitor.goto(homeUrl, { waitUntil: 'networkidle0', timeout: 30000 });
        assert(choice + ': consent banner is visible', !!(await visitor.$('#mb-consent')));
        if (choice === 'denied') await visitor.click('#mb-consent [data-consent="denied"]');
        await visitor.click('a[data-product="monstergpt_weekly"]');
        await visitor.click('#mb-precheckout .mbpc-skip');
        visitorWhop = (await exits(visitor)).length;
        var visitorState = await visitor.evaluate(function () {
          return {
            checkout: (window.mbAnalyticsDebug || []).filter(function (row) {
              return row[0] === 'whop_cta_click' || row[0] === 'begin_checkout';
            }).length,
            gtag: typeof window.gtag,
            fbq: typeof window.fbq,
            cookie: document.cookie
          };
        });
        assert(choice + ': visitor reaches Whop without tracking',
          visitorWhop === 1 && visitorState.checkout === 0 && visitorTracking.length === 0 &&
          visitorState.gtag === 'undefined' && visitorState.fbq === 'undefined' &&
          !/_(ga|fbc|fbp)/.test(visitorState.cookie));

        if (choice === 'denied') await visitor.click('footer .mbc-preferences');
        await visitor.click('#mb-consent [data-consent="granted"]');
        await visitor.click('a[data-product="monstergpt_weekly"]');
        await visitor.click('#mb-precheckout .mbpc-skip');
        visitorWhop = (await exits(visitor)).length;
        var accepted = await visitor.evaluate(function () {
          var rows = window.mbAnalyticsDebug || [];
          return {
            click: rows.filter(function (row) { return row[0] === 'whop_cta_click'; }).length,
            begin: rows.filter(function (row) { return row[0] === 'begin_checkout'; }).length
          };
        });
        assert(choice + ': after accepting, the next Whop exit fires both checkout events',
          visitorWhop === 2 && accepted.click === 1 && accepted.begin === 1);
      } finally {
        await context.close();
      }
    }

    var beforeProbe = attempted.length;
    await page.evaluate(function () {
      return fetch('https://www.google-analytics.com/g/collect?v=2&tid=G-PROBE&en=qa_probe', { method: 'POST', mode: 'no-cors' })
        .then(function () { return 'settled'; }).catch(function () { return 'threw'; });
    });
    await new Promise(function (r) { setTimeout(r, 300); });
    console.log('GA4 network guard');
    console.log('  hosts blocked: ' + GA_HOSTS.join(', '));
    console.log('  page requests attempted before probe: ' + beforeProbe);
    console.log('  total aborted GA requests: ' + attempted.length);
    console.log('  completed GA responses: ' + completed.length);
    attempted.forEach(function (url) { console.log('  aborted  ' + url.split('?')[0]); });
    assert('no GA request completed', completed.length === 0);
    assert('pages did not request GA before the probe', beforeProbe === 0, String(beforeProbe));
    assert('probe collect was aborted', attempted.length > beforeProbe);
  } finally {
    await browser.close();
    server.close();
  }
  if (failed) { console.log('\n' + failed + ' failed'); process.exit(1); }
  console.log('\ntracking browser test passed');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
