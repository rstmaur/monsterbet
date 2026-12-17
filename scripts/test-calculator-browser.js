#!/usr/bin/env node
/* Local browser check for the edge calculator.
   Aborts every request to Google tag/collect hosts. A probe collect is
   also aborted on purpose, with a non-production measurement id, so the
   log shows the guard and not a hit. */
'use strict';
var http = require('http');
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var shots = process.env.SCREENSHOT_DIR || '';
var port = Number(process.env.PORT || 8765);
var GA_HOSTS = [
  'google-analytics.com',
  'googletagmanager.com',
  'googleadservices.com',
  'doubleclick.net',
  'analytics.google.com'
];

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
    await page.setRequestInterception(true);
    page.on('request', function (req) {
      if (isGa(req.url())) { attempted.push(req.url()); req.abort('blockedbyclient'); return; }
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

    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:' + port + '/edge-calculator/', { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(function () {
      var el = document.getElementById('equivReadout');
      return el && el.textContent.indexOf('2.083333333') !== -1;
    }, { timeout: 10000 });

    var initial = await page.evaluate(function () {
      return {
        equiv: document.getElementById('equivReadout').textContent,
        result: document.getElementById('edgeResults').innerText,
        raised: document.querySelectorAll('#edgeResults .warning').length,
        standingCards: document.querySelectorAll('#warnings-explained .warning').length,
        priceA: document.getElementById('priceA').value,
        priceB: document.getElementById('priceB').value
      };
    });
    console.log('  reference readout: ' + initial.equiv);
    console.log('  result excerpt: ' + initial.result.split('\n').slice(0, 6).join(' | '));
    assert('readout has 48¢, 2.083333333 and +108.333333333',
      initial.equiv.indexOf('48¢') !== -1 && initial.equiv.indexOf('2.083333333') !== -1 && initial.equiv.indexOf('+108.333333333') !== -1);
    assert('readout has 50¢, decimal 2 and +100',
      initial.equiv.indexOf('50¢') !== -1 && initial.equiv.indexOf('decimal 2') !== -1 && initial.equiv.indexOf('+100') !== -1);
    assert('default result shows $1.03', initial.result.indexOf('$1.03') !== -1, initial.result);
    assert('inputs stay 48 and 50', initial.priceA === '48' && initial.priceB === '50');
    assert('result does not repeat the always-on warning cards', initial.raised === 0, String(initial.raised));
    assert('one standing disclaimer card under the form', initial.standingCards === 1);
    await shot('calculator-cents-desktop');

    await page.click('[data-format="decimal"]');
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '2.083333333'; });
    var asDecimal = await page.evaluate(function () {
      return {
        a: document.getElementById('priceA').value,
        b: document.getElementById('priceB').value,
        result: document.getElementById('edgeResults').innerText
      };
    });
    console.log('  decimal inputs: ' + asDecimal.a + ' / ' + asDecimal.b);
    assert('decimal fields are 2.083333333 and 2', asDecimal.a === '2.083333333' && asDecimal.b === '2');
    assert('decimal result is still $1.03', asDecimal.result.indexOf('$1.03') !== -1);
    await shot('calculator-decimal-desktop');

    await page.click('[data-format="american"]');
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '+108.333333333'; });
    var asAmerican = await page.evaluate(function () {
      return {
        a: document.getElementById('priceA').value,
        b: document.getElementById('priceB').value,
        result: document.getElementById('edgeResults').innerText
      };
    });
    console.log('  american inputs: ' + asAmerican.a + ' / ' + asAmerican.b);
    assert('american fields are +108.333333333 and +100', asAmerican.a === '+108.333333333' && asAmerican.b === '+100');
    assert('american result is still $1.03', asAmerican.result.indexOf('$1.03') !== -1);
    await shot('calculator-american-desktop');

    await page.click('[data-format="cents"]');
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '48'; });
    var back = await page.evaluate(function () {
      return { a: document.getElementById('priceA').value, b: document.getElementById('priceB').value, result: document.getElementById('edgeResults').innerText };
    });
    assert('round-trip back to 48 and 50', back.a === '48' && back.b === '50');
    assert('cents result is still $1.03', back.result.indexOf('$1.03') !== -1);

    console.log('format-switch regressions');
    async function formatState() {
      return page.evaluate(function () {
        var pressed = {};
        document.querySelectorAll('[data-format]').forEach(function (b) {
          pressed[b.getAttribute('data-format')] = b.getAttribute('aria-pressed');
        });
        var on = Object.keys(pressed).filter(function (k) { return pressed[k] === 'true'; });
        return {
          format: document.querySelector('input[name="format"]').value,
          pressed: pressed,
          pressedOnly: on,
          a: document.getElementById('priceA').value,
          b: document.getElementById('priceB').value,
          result: document.getElementById('edgeResults').innerText
        };
      });
    }
    async function typePrice(id, value) {
      await page.evaluate(function (fieldId, next) {
        var el = document.getElementById(fieldId);
        el.value = next;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, id, value);
    }
    function stillOn(name, state, format, target) {
      assert(name,
        state.format === format &&
        state.pressedOnly.length === 1 &&
        state.pressedOnly[0] === format &&
        state.pressed[target] === 'false',
        JSON.stringify(state));
    }

    await page.goto('http://127.0.0.1:' + port + '/edge-calculator/', { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(function () {
      return document.getElementById('edgeResults').innerText.indexOf('$1.03') !== -1;
    });
    var centsResult = await formatState();
    console.log('  cents result has $1.03: ' + (centsResult.result.indexOf('$1.03') !== -1) + ' format=' + centsResult.format);
    await page.click('[data-format="decimal"]');
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '2.083333333'; });
    var decimalResult = await formatState();
    console.log('  decimal fields ' + decimalResult.a + ' / ' + decimalResult.b);
    await page.click('[data-format="american"]');
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '+108.333333333'; });
    var americanResult = await formatState();
    console.log('  american fields ' + americanResult.a + ' / ' + americanResult.b);
    assert('48¢ / 50¢ → +$1.03 result preserved across all three formats',
      centsResult.result.indexOf('$1.03') !== -1 && centsResult.format === 'cents' &&
      decimalResult.result.indexOf('$1.03') !== -1 && decimalResult.format === 'decimal' && decimalResult.pressedOnly[0] === 'decimal' &&
      americanResult.result.indexOf('$1.03') !== -1 && americanResult.format === 'american' && americanResult.pressedOnly[0] === 'american');

    await page.goto('http://127.0.0.1:' + port + '/edge-calculator/', { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '48'; });
    await typePrice('priceA', '100');
    var beforeCents = await formatState();
    await page.click('[data-format="decimal"]');
    var blockedCents = await formatState();
    console.log('  100¢ click decimal → format ' + blockedCents.format + ' pressed ' + blockedCents.pressedOnly.join(',') + ' field ' + blockedCents.a);
    stillOn('100¢ invalid → decimal: format switch is blocked', blockedCents, 'cents', 'decimal');
    assert('100¢ field is left unchanged', blockedCents.a === '100' && blockedCents.b === '50');
    assert('100¢ selector stays synced with the hidden format', blockedCents.format === beforeCents.format && blockedCents.pressed.cents === 'true');

    await page.goto('http://127.0.0.1:' + port + '/edge-calculator/', { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '48'; });
    await page.click('[data-format="american"]');
    await page.waitForFunction(function () { return document.querySelector('input[name="format"]').value === 'american'; });
    await typePrice('priceA', '+48');
    await page.click('[data-format="cents"]');
    var blockedAmerican = await formatState();
    console.log('  +48 click cents → format ' + blockedAmerican.format + ' pressed ' + blockedAmerican.pressedOnly.join(',') + ' field ' + blockedAmerican.a);
    stillOn('+48 American invalid → cents: format switch is blocked', blockedAmerican, 'american', 'cents');
    assert('+48 field is left unchanged', blockedAmerican.a === '+48');

    await page.goto('http://127.0.0.1:' + port + '/edge-calculator/', { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '48'; });
    await typePrice('priceA', '');
    await page.click('[data-format="decimal"]');
    var blockedEmpty = await formatState();
    console.log('  empty click decimal → format ' + blockedEmpty.format + ' pressed ' + blockedEmpty.pressedOnly.join(',') + ' field "' + blockedEmpty.a + '"');
    stillOn('Empty field → format switch is blocked', blockedEmpty, 'cents', 'decimal');
    assert('empty field is left empty', blockedEmpty.a === '');

    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:' + port + '/edge-calculator/', { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '48'; });
    await page.click('[data-format="cents"]');
    await page.setViewport({ width: 390, height: 844 });
    await shot('calculator-cents-mobile');
    await page.click('[data-format="decimal"]');
    await page.waitForFunction(function () { return document.getElementById('priceA').value === '2.083333333'; });
    await shot('calculator-decimal-mobile');

    var beforeProbe = attempted.length;
    var probe = await page.evaluate(function () {
      return fetch('https://www.google-analytics.com/g/collect?v=2&tid=G-PROBE&en=qa_probe', { method: 'POST', mode: 'no-cors' })
        .then(function () { return 'settled'; })
        .catch(function () { return 'threw'; });
    });
    await new Promise(function (r) { setTimeout(r, 300); });
    console.log('GA4 network guard');
    console.log('  hosts blocked: ' + GA_HOSTS.join(', '));
    console.log('  page requests attempted before probe: ' + beforeProbe);
    console.log('  probe collect (tid=G-PROBE, not the site id): ' + probe);
    console.log('  total aborted GA requests: ' + attempted.length);
    console.log('  completed GA responses: ' + completed.length);
    attempted.forEach(function (url) { console.log('  aborted  ' + url.split('?')[0]); });
    assert('no GA request completed', completed.length === 0);
    assert('probe collect was aborted', attempted.length > beforeProbe);
    assert('calculator page itself did not request GA before the probe', beforeProbe === 0, String(beforeProbe));
  } finally {
    await browser.close();
    server.close();
  }
  if (failed) { console.log('\n' + failed + ' failed'); process.exit(1); }
  console.log('\ncalculator browser test passed');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
