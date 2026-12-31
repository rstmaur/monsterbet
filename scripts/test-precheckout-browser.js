#!/usr/bin/env node
/* Browser checks for the pre-checkout email step.
   Subscription requests are mocked and Whop is never contacted. */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
var root = path.join(__dirname, '..');
var shots = process.env.SCREENSHOT_DIR || '';
var types = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.webp':'image/webp', '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.png':'image/png' };
var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
var mail = 'buyer+checkout@example.com';

(async function () {
  var puppeteer;
  try { puppeteer = require('puppeteer-core'); }
  catch (e) { console.error('puppeteer-core is not installed; browser test not run'); process.exit(1); }
  var server = http.createServer(function (req, res) {
    var rel = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    var file = path.resolve(root, '.' + rel);
    if (file.indexOf(root + path.sep) !== 0) { res.writeHead(404); res.end(); return; }
    fs.readFile(file, function (err, buf) {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var base = 'http://127.0.0.1:' + server.address().port;
  var browser;
  var checks = 0;
  function ok(cond, msg) { assert(cond, msg); checks += 1; console.log('  ok  ' + msg); }
  try {
    browser = await puppeteer.launch({
      executablePath: process.env.CHROME || '/usr/bin/google-chrome',
      headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage',
        /* Fail closed: popups can navigate before request interception attaches. */
        '--host-resolver-rules=MAP whop.com ~NOTFOUND, MAP *.whop.com ~NOTFOUND']
    });
    var state = { mode:'success', posts:[], errors:[] };
    /* Use the Fetch domain for every page, including popups, before navigation. */
    async function guard(p) {
      await p.setRequestInterception(true);
      p.on('request', function (req) {
        var u = req.url();
        try {
          if (u.indexOf('https://api.goechoxen.com/') === 0) {
            var headers = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'*', 'Access-Control-Allow-Methods':'POST' };
            if (req.method() === 'OPTIONS') return void req.respond({ status:204, headers:headers });
            state.posts.push(JSON.parse(req.postData() || '{}'));
            if (state.mode === 'timeout') return;
            if (state.mode === 'network') return void req.abort();
            return void req.respond({ status:state.mode === 'error' ? 500 : 200, contentType:'application/json', headers:headers,
              body:JSON.stringify({ ok:state.mode !== 'error' }) });
          }
          if (u.indexOf('https://whop.com/') === 0 || u.indexOf('https://www.whop.com/') === 0) {
            
            return void req.respond({ status:200, contentType:'text/html', body:'<title>Mock checkout</title>Mock checkout' });
          }
          if (u.indexOf(base) === 0 || u === 'about:blank') return void req.continue();
          if (shots && (u.indexOf('https://fonts.googleapis.com') === 0 || u.indexOf('https://fonts.gstatic.com') === 0)) return void req.continue();
          return void req.abort();
        } catch (e) { /* page may have closed */ }
      });
      p.on('pageerror', function (e) { state.errors.push(e.message); });
    }
    state.whop = [];
    function recordTarget(t) {
      var u = t.url();
      if (/^https:\/\/(www\.)?whop\.com\//.test(u)) state.whop.push(u);
    }
    browser.on('targetchanged', recordTarget);
    browser.on('targetcreated', recordTarget);
    browser.on('targetcreated', async function (t) {
      if (t.type() === 'page') {
        try { var p = await t.page(); if (p && !p.__guarded) { p.__guarded = true; await guard(p); } } catch (e) {}
      }
    });

    var ctx = await browser.createBrowserContext(); var page = await ctx.newPage();
    await page.evaluateOnNewDocument(function () {
      try { localStorage.setItem('mb_consent', JSON.stringify({choice:'granted',timestamp:new Date().toISOString()})); } catch (e) {}
    });
    await sleep(200);
    if (!page.__guarded) { page.__guarded = true; await guard(page); }

    async function load(route, saved) {
      for (var p of await browser.pages()) {
        if (p !== page) { try { await p.close(); } catch (e) {} }
      }
      await page.goto(base + route + '?utm_id=qa_id&utm_source=qa_src&utm_medium=qa_med&utm_campaign=qa_cmp&utm_content=qa_cnt&utm_term=qa_term&ad_id=qa_ad',
        { waitUntil:'networkidle0', timeout:30000 });
      await page.evaluate(function (saved) {
        localStorage.clear();
        if (saved) {
          localStorage.setItem('mb_guide_email', saved);
        }
      }, saved || '');
      await page.reload({ waitUntil:'networkidle0' });
      state.posts = []; state.whop = [];
    }
    async function clickCta(index) {
      return page.evaluate(function (index) {
        var links = Array.from(document.querySelectorAll('a[href*="whop.com/checkout/"]'));
        var a = links[index || 0];
        var info = { href:a.href, product:a.getAttribute('data-product') || '', plan:new URL(a.href).pathname.split('/')[2] };
        a.click();
        return info;
      }, index || 0);
    }
    async function waitFor(fn, ms) {
      var end = Date.now() + (ms || 5000);
      while (Date.now() < end) {
        if (await fn()) return true;
        await sleep(50);
      }
      return false;
    }
    var modal = function () { return page.$('#mb-precheckout').then(Boolean); };
    var events = function () {
      return page.evaluate(function () {
        return (window.mbAnalyticsDebug || []).filter(function (e) { return e[0] === 'whop_cta_click'; });
      });
    };
    async function fill(opts) {
      opts = opts || {};
      await page.type('#mbpc-email', opts.email || mail);
      if (opts.firstname) await page.type('#mbpc-firstname', opts.firstname);
      if (opts.consent === false) await page.click('#mbpc-consent'); // box is checked by default; click unchecks it
      await page.click('#mb-precheckout .mbpc-submit');
    }

    await page.setViewport({ width:1280, height:900 });
    var routes = ['/', '/b/', '/verify-an-edge/', '/edge-calculator/'];
    for (var route of routes) {
      await load(route);
      var count = await page.$$eval('a[href*="whop.com/checkout/"]', function (as) { return as.length; });
      var allOpen = true;
      for (var i = 0; i < count; i++) {
        var before = await clickCta(i);
        if (!(await modal())) { allOpen = false; break; }
        var skipHref = await page.$eval('#mb-precheckout .mbpc-skip', function (a) { return a.href; });
        if (skipHref !== before.href) { allOpen = false; break; }
        await page.keyboard.press('Escape');
        if (await modal()) { allOpen = false; break; }
      }
      ok(count > 0 && allOpen, route + ': all ' + count + ' Whop CTAs open the step; Escape closes it');
      ok((await events()).length === 0 && state.whop.length === 0, route + ': opening and closing the modal sends no whop_cta_click');

      if (route === '/b/') {
        var toggled = await page.evaluate(function () {
          var t = Array.from(document.querySelectorAll('[data-period]')).pop();
          if (!t) return false;
          t.click(); return true;
        });
        if (toggled) {
          var changed = await clickCta(await page.evaluate(function () {
            return Array.from(document.querySelectorAll('a[href*="whop.com/checkout/"]')).indexOf(document.getElementById('mgptCta'));
          }));
          await fill({ firstname:'Alex' });
          ok(await waitFor(function () { return state.whop.length === 1; }), '/b/: checkout opens after switching billing period');
          ok(state.posts.length === 1 && state.posts[0].plan_id === changed.plan && state.posts[0].product === changed.product &&
             new URL(state.whop[0]).pathname === new URL(changed.href).pathname, '/b/: switched plan is sent and opened');
          continue;
        }
      }

      var info = await clickCta();
      await fill({ firstname: route === '/' ? 'Alex' : '' });
      ok(await waitFor(function () { return state.whop.length === 1; }), route + ': submit opens checkout');
      var dest = new URL(state.whop[0]), orig = new URL(info.href);
      ok(dest.searchParams.get('email') === mail && dest.searchParams.get('a') === 'xentraffic' &&
        ['utm_id','utm_source','utm_medium','utm_campaign','utm_content','utm_term','ad_id'].every(function (k) {
          return dest.searchParams.get(k) === orig.searchParams.get(k) && !!dest.searchParams.get(k);
        }), route + ': checkout keeps affiliate and tracking parameters and prefills email');
      ok(state.posts.length === 1 && state.posts[0].groupId === '144' && state.posts[0].source === 'monsterbet-checkout' &&
        state.posts[0].product === info.product && state.posts[0].plan_id === info.plan, route + ': correct subscription payload');
      ok(JSON.stringify(await events()).indexOf('buyer') === -1 &&
         (await events()).length === 1, route + ': no duplicate or personal data in GA4');
    }

    await load('/');
    await clickCta();
    await page.click('#mb-precheckout .mbpc-submit');
    ok(await modal() && state.posts.length === 0, 'empty submission stays in the modal');
    await page.click('#mb-precheckout .mbpc-skip');
    ok(await waitFor(function () { return state.whop.length === 1; }), 'skip opens checkout');
    ok(!new URL(state.whop[0]).searchParams.has('email') && new URL(state.whop[0]).searchParams.get('a') === 'xentraffic' &&
       state.posts.length === 0 && await page.evaluate(function () { return localStorage.getItem('mb_guide_email') === null; }) &&
       !(await modal()), 'skip sends and stores nothing');

    await load('/verify-an-edge/', mail);
    await clickCta();
    ok(await waitFor(function () { return state.whop.length === 1; }) && !(await modal()) &&
       new URL(state.whop[0]).searchParams.get('email') === mail && state.posts.length === 0,
       'returning visitor goes straight to prefilled checkout');

    for (var mode of ['error','network','timeout']) {
      state.mode = mode;
      await load('/edge-calculator/');
      var start = Date.now();
      await clickCta();
      await fill();
      var reached = await waitFor(function () { return state.whop.length === 1; }, 6000);
      var elapsed = Date.now() - start;
      ok(reached && new URL(state.whop[0]).searchParams.get('email') === mail,
        mode + ': buyer continues to checkout (' + elapsed + ' ms)');
      if (mode === 'timeout') ok(elapsed >= 2800 && elapsed < 5500, 'timeout continues after about three seconds');
    }
    state.mode = 'success';

    for (var view of [{name:'desktop',width:1280,height:900},{name:'mobile',width:390,height:844}]) {
      await page.setViewport({ width:view.width, height:view.height, isMobile:view.name === 'mobile', deviceScaleFactor:1 });
      for (var r of ['/', '/b/', '/verify-an-edge/', '/edge-calculator/']) {
        await load(r);
        await page.evaluate(function () { document.documentElement.style.scrollBehavior = 'auto'; });
        var beforeLayout = await page.evaluate(function () { return { w:document.documentElement.scrollWidth, h:document.body.scrollHeight }; });
        await clickCta();
        await page.evaluate(function () { return document.fonts.ready; });
        var layout = await page.evaluate(function () {
          var d = document.querySelector('#mb-precheckout [role=dialog]');
          var b = d.getBoundingClientRect();
          var hp = document.getElementById('mbpc-website').getBoundingClientRect();
          return {
            fits:b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight,
            honeypotHidden:hp.right < 0,
            focused:document.activeElement.id === 'mbpc-email',
            h:document.body.scrollHeight
          };
        });
        ok(layout.fits && layout.honeypotHidden && layout.focused,
          view.name + ' ' + r + ': modal fits, honeypot hidden, email focused');
        if (shots) {
          fs.mkdirSync(shots, { recursive:true });
          await page.screenshot({ path:path.join(shots, 'precheckout-' + view.name + (r === '/' ? '' : '-' + r.replace(/\//g, '')) + '.png') });
        }
        await page.keyboard.press('Escape');
        var after = await page.evaluate(function () { return { overflow:document.body.style.overflow, w:document.documentElement.scrollWidth }; });
        ok(after.overflow === '' && after.w === beforeLayout.w, view.name + ' ' + r + ': closing restores page layout');
      }
    }
    ok(state.errors.length === 0, 'no page errors' + (state.errors.length ? ': ' + state.errors.join('; ') : ''));
    console.log('\nprecheckout browser test passed (' + checks + ' checks)');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(function (e) { console.error(e); process.exit(1); });
