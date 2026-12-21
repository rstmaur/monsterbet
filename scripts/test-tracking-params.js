#!/usr/bin/env node
/* Campaign-parameter checks for the three copies of the tracking logic:
   index.html (inline), js/whop-cta.js and b/js/variant-b.js.

   Why this exists next to test-tracking-browser.js: that one needs Chrome and
   puppeteer-core, so it cannot run on a machine or a runner without them, and a
   tracking regression then ships unchallenged. This file needs neither. It loads
   each real file — not a copy of its logic, which would drift away from what we
   ship — inside a minimal DOM and reads what GA4 would receive. Off the
   production hostnames the scripts never load gtag.js and never send; they push
   to window.mbAnalyticsDebug instead, and that is the probe used here.

   Run: node scripts/test-tracking-params.js        (from the repo root)
*/
'use strict';
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var CHECKOUT = 'https://whop.com/checkout/plan_W6g9YbKpUMMMA/?a=xentraffic';
var BASE = 'https://preview.monsterbet.test/';

/* ---------------------------------------------------------------- harness */
function store() {
  var m = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; }
  };
}

function brokenStore() {
  return {
    getItem: function () { throw new Error('SecurityError'); },
    setItem: function () { throw new Error('SecurityError'); },
    removeItem: function () {}
  };
}

/* A CTA link reduced to what the scripts touch. index.html and js/whop-cta.js
   select a[data-product]; b/js/variant-b.js selects a[data-plan-id]; the stub
   carries both so one suite covers all three. */
function link(href) {
  var a = {
    href: href,
    dataset: {
      product: 'monstergpt_weekly',
      planId: 'plan_W6g9YbKpUMMMA',
      billingPeriod: 'weekly',
      price: '27'
    },
    textContent: 'Get MonsterGPT',
    _handlers: [],
    closest: function () { return null; },
    addEventListener: function (type, fn) { a._handlers.push(fn); },
    click: function () { a._handlers.forEach(function (fn) { fn(); }); }
  };
  return a;
}

function run(opts) {
  var u = new URL(opts.url);
  var win = {
    location: { search: u.search, hostname: u.hostname, pathname: u.pathname, href: u.href },
    dataLayer: undefined,
    gtag: undefined,
    mbAnalyticsDebug: undefined
  };
  var links = opts.links || [];
  var doc = {
    referrer: opts.referrer || '',
    head: { appendChild: function () {} },
    createElement: function () { return {}; },
    getElementById: function () { return null; },
    addEventListener: function () {},
    querySelectorAll: function (sel) {
      return (sel.indexOf('data-product') !== -1 || sel.indexOf('data-plan-id') !== -1)
        ? links : [];
    }
  };
  /* index.html and b/js/variant-b.js read a bare `location`; js/whop-cta.js reads
     window.location. Both forms are supplied. */
  var fn = new Function(
    'window', 'document', 'location', 'sessionStorage', 'localStorage',
    'URL', 'URLSearchParams', 'Date',
    opts.source
  );
  fn(win, doc, win.location, opts.session || store(), opts.local || store(),
     URL, URLSearchParams, Date);
  return { window: win, session: opts.session, local: opts.local, links: links };
}

function sourceOf(file) {
  var src = fs.readFileSync(path.join(root, file), 'utf8');
  if (!/\.html?$/.test(file)) return src;
  var blocks = src.match(/<script>([\s\S]*?)<\/script>/g) || [];
  if (!blocks.length) throw new Error('no inline script in ' + file);
  /* The analytics block is the last inline script on the page. */
  return blocks[blocks.length - 1].replace(/^<script>/, '').replace(/<\/script>$/, '');
}

/* ---------------------------------------------------------------- the checks */
function checkFile(file, assert) {
  var source = sourceOf(file);
  var fresh = function (o) { o = o || {}; o.source = source; return run(o); };

  /* 1. utm_id arrives on the URL: read, stored, forwarded, reported. */
  var a1 = link(CHECKOUT);
  var sess1 = store();
  var loc1 = store();
  var r1 = fresh({
    url: BASE + '?utm_id=MBPO-US-S1&utm_source=facebook&utm_medium=paid_social'
       + '&utm_campaign=mb_playoffs&utm_content=s1_tabs&ad_id=123',
    links: [a1], session: sess1, local: loc1
  });
  assert('utm_id reaches the Whop link',
    new URL(a1.href).searchParams.get('utm_id') === 'MBPO-US-S1', a1.href);
  assert('utm_id is stored for the visit',
    JSON.parse(sess1.getItem('mb_campaign') || '{}').utm_id === 'MBPO-US-S1');
  assert('utm_id is stored in the cross-browser relay',
    (JSON.parse(loc1.getItem('mb_campaign_handoff') || '{}').c || {}).utm_id === 'MBPO-US-S1');
  a1.click();
  var e1 = (r1.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
  assert('whop_cta_click is emitted', !!e1);
  assert('whop_cta_click carries utm_id', !!e1 && e1[1].utm_id === 'MBPO-US-S1', e1 && e1[1].utm_id);

  /* 2. No utm_id on the URL: "(not set)", never an invented value. */
  var a2 = link(CHECKOUT);
  var r2 = fresh({ url: BASE + '?utm_source=facebook&utm_campaign=mb_playoffs', links: [a2] });
  a2.click();
  var e2 = (r2.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
  assert('absent utm_id reports "(not set)"', !!e2 && e2[1].utm_id === '(not set)', e2 && e2[1].utm_id);
  assert('absent utm_id is not added to the Whop link',
    new URL(a2.href).searchParams.get('utm_id') === null);

  /* 3. The defect that mattered: a URL carrying only an ancillary key used to
        erase everything collected on landing. The tool-page links do exactly that. */
  var sess3 = store();
  sess3.setItem('mb_campaign', JSON.stringify({
    utm_id: 'MBPO-US-S1', utm_source: 'facebook', utm_medium: 'paid_social',
    utm_campaign: 'mb_playoffs', utm_content: 's1_tabs'
  }));
  var a3 = link(CHECKOUT);
  fresh({ url: BASE + 'edge-calculator/?ad_id=999', session: sess3, links: [a3] });
  var kept = JSON.parse(sess3.getItem('mb_campaign') || '{}');
  assert('ad_id alone completes instead of erasing',
    kept.utm_id === 'MBPO-US-S1' && kept.utm_campaign === 'mb_playoffs', JSON.stringify(kept));
  assert('ad_id alone is still recorded', kept.ad_id === '999');

  /* 4. A new campaign touch replaces; it does not blend with the previous one. */
  var sess4 = store();
  sess4.setItem('mb_campaign', JSON.stringify({
    utm_id: 'OLD', utm_source: 'facebook', utm_campaign: 'mgpt_static_test', utm_content: 'homework'
  }));
  fresh({ url: BASE + '?utm_id=NEW&utm_source=facebook&utm_campaign=mb_playoffs', session: sess4 });
  var kept4 = JSON.parse(sess4.getItem('mb_campaign') || '{}');
  assert('a new campaign touch replaces the old one',
    kept4.utm_id === 'NEW' && kept4.utm_campaign === 'mb_playoffs', JSON.stringify(kept4));
  assert('no residue of the previous campaign', kept4.utm_content === undefined, JSON.stringify(kept4));

  /* 5. Meta's in-app browser hands off to the system browser: sessionStorage is
        empty there, the relay is fresh. */
  var loc5 = store();
  loc5.setItem('mb_campaign_handoff', JSON.stringify({
    t: Date.now() - 60 * 1000,
    c: { utm_id: 'MBPO-US-S1', utm_source: 'facebook', utm_campaign: 'mb_playoffs' }
  }));
  var a5 = link(CHECKOUT);
  fresh({ url: BASE, local: loc5, links: [a5] });
  assert('a fresh relay rehydrates the campaign',
    new URL(a5.href).searchParams.get('utm_id') === 'MBPO-US-S1', a5.href);

  /* 6. A stale relay must not attach a visit to a finished campaign. */
  var loc6 = store();
  loc6.setItem('mb_campaign_handoff', JSON.stringify({
    t: Date.now() - 31 * 60 * 1000,
    c: { utm_id: 'OLD', utm_source: 'facebook', utm_campaign: 'mgpt_static_test' }
  }));
  var a6 = link(CHECKOUT);
  var r6 = fresh({ url: BASE, local: loc6, links: [a6] });
  assert('a stale relay is ignored',
    new URL(a6.href).searchParams.get('utm_id') === null, a6.href);
  a6.click();
  var e6 = (r6.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
  assert('a stale relay reports (not set) / (direct)',
    !!e6 && e6[1].utm_id === '(not set)' && e6[1].utm_source === '(direct)',
    e6 && e6[1].utm_id + ' / ' + e6[1].utm_source);

  /* 7. Private browsing: storage throws. Nothing may escape. */
  var threw = null;
  var a7 = link(CHECKOUT);
  try {
    fresh({
      url: BASE + '?utm_id=MBPO-US-S1&utm_source=facebook',
      session: brokenStore(), local: brokenStore(), links: [a7]
    });
  } catch (err) { threw = err; }
  assert('broken storage throws nothing', threw === null, threw && threw.message);
  assert('broken storage still passes utm_id through the URL',
    new URL(a7.href).searchParams.get('utm_id') === 'MBPO-US-S1', a7.href);

  /* 8. Oversized value is capped like every other key. */
  var a8 = link(CHECKOUT);
  fresh({ url: BASE + '?utm_id=' + new Array(251).join('x') + '&utm_source=facebook', links: [a8] });
  assert('utm_id is capped at 100 characters',
    (new URL(a8.href).searchParams.get('utm_id') || '').length === 100,
    String((new URL(a8.href).searchParams.get('utm_id') || '').length));

  /* 9. Everything the paid funnel depends on reaches the checkout link together,
        and the affiliate reference survives untouched — it is what carries the
        commission, and no campaign parameter may displace or duplicate it. */
  var a9 = link(CHECKOUT);
  fresh({
    url: BASE + '?utm_id=MBPO-US-S1&utm_source=facebook&utm_medium=paid_social'
       + '&utm_campaign=mb_playoffs_us&utm_content=s1_tabs&utm_term=nfl+research&ad_id=120999',
    links: [a9]
  });
  var q9 = new URL(a9.href).searchParams;
  var want = {
    utm_id: 'MBPO-US-S1', utm_source: 'facebook', utm_medium: 'paid_social',
    utm_campaign: 'mb_playoffs_us', utm_content: 's1_tabs', utm_term: 'nfl research',
    ad_id: '120999'
  };
  var missing = Object.keys(want).filter(function (k) { return q9.get(k) !== want[k]; });
  assert('five UTMs, utm_id and ad_id all reach the Whop link', missing.length === 0, missing.join(', '));
  assert('a=xentraffic is preserved', q9.get('a') === 'xentraffic', a9.href);
  assert('a=xentraffic is not duplicated', (a9.href.match(/[?&]a=/g) || []).length === 1, a9.href);
  assert('the plan path is untouched',
    new URL(a9.href).pathname === '/checkout/plan_W6g9YbKpUMMMA/', new URL(a9.href).pathname);

  /* 10. With no campaign at all, the affiliate reference still survives. */
  var a10 = link(CHECKOUT);
  fresh({ url: BASE, links: [a10] });
  assert('a=xentraffic survives with no campaign parameters',
    new URL(a10.href).searchParams.get('a') === 'xentraffic', a10.href);

  /* 11. A landing URL carrying its own `a=` must not divert the commission:
         `a` is not a campaign key and is never copied from the page URL. */
  var a11 = link(CHECKOUT);
  fresh({ url: BASE + '?a=someone-else&utm_source=facebook', links: [a11] });
  assert('a= on the landing URL cannot divert the commission',
    new URL(a11.href).searchParams.get('a') === 'xentraffic', a11.href);

  /* 12. GA4 receives all seven, not just the link. */
  var a12 = link(CHECKOUT);
  var r12 = fresh({
    url: BASE + '?utm_id=MBPO-CA-V2&utm_source=facebook&utm_medium=paid_social'
       + '&utm_campaign=mb_playoffs_ca&utm_content=v2_linemove&utm_term=line+movement&ad_id=120888',
    links: [a12]
  });
  a12.click();
  var e12 = (r12.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
  var want12 = {
    utm_id: 'MBPO-CA-V2', utm_source: 'facebook', utm_medium: 'paid_social',
    utm_campaign: 'mb_playoffs_ca', utm_content: 'v2_linemove', utm_term: 'line movement',
    ad_id: '120888'
  };
  var wrong = !e12 ? ['event missing']
    : Object.keys(want12).filter(function (k) { return e12[1][k] !== want12[k]; });
  assert('whop_cta_click carries five UTMs, utm_id and ad_id', wrong.length === 0, wrong.join(', '));
  assert('whop_cta_click carries billing_period',
    !!e12 && e12[1].billing_period === 'weekly', e12 && e12[1].billing_period);
}

/* ---------------------------------------------------------------- main */
var FILES = ['index.html', 'js/whop-cta.js', 'b/js/variant-b.js'];
var failed = 0;
var passed = 0;

FILES.forEach(function (file) {
  console.log('\n' + file);
  checkFile(file, function (name, cond, detail) {
    if (cond) { passed += 1; console.log('  ok  ' + name); }
    else { failed += 1; console.log('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
  });
});

console.log('\n' + passed + ' passed, ' + failed + ' failed, across ' + FILES.length + ' copies');
if (failed) {
  console.log('The same logic lives in all three files; a failure in one is a drift between them.');
  process.exit(1);
}
process.exit(0);
