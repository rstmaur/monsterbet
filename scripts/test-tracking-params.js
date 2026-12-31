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
    addEventListener: function (type, fn) { if (type === 'click') a._handlers.push(fn); else (a._other = a._other || {})[type] = fn; },
    click: function () { a._handlers.forEach(function (fn) { fn(); }); }
  };
  return a;
}

function run(opts) {
  var u = new URL(opts.url);
  var win = {
    performance: opts.navType ? {
      getEntriesByType: function (kind) {
        return kind === 'navigation' ? [{ type: opts.navType }] : [];
      }
    } : undefined,
    location: { search: u.search, hostname: u.hostname, pathname: u.pathname, href: u.href },
    dataLayer: undefined,
    gtag: undefined,
    mbAnalyticsDebug: undefined
  };
  win._events = {};
  win.addEventListener = function (type, fn) { (win._events[type] = win._events[type] || []).push(fn); };
  win.dispatchEvent = function (ev) { (win._events[ev.type] || []).forEach(function (fn) { fn(ev); }); return true; };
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
  var Clock = opts.now !== undefined ? { now: function () { return opts.now; } } : Date;
  fn(win, doc, win.location, opts.session || store(), opts.local || store(),
     URL, URLSearchParams, Clock);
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

  /* 13. Regression: fixed 30-min handoff TTL. A direct visit at +29 min in a new
         session may still inherit the initial campaign, but MUST NOT reset the
         localStorage timestamp so that a later new-session direct visit at +55 min
         inherits it. */
  var T0 = 1797868800000; /* 2026-12-21T16:00:00Z */
  var MIN = 60 * 1000;
  var loc13 = store();
  var a13_0 = link(CHECKOUT);
  fresh({
    url: BASE + '?utm_id=MBPO-US-S1&utm_source=facebook&utm_medium=paid_social'
       + '&utm_campaign=mb_playoffs_us&utm_content=s1_tabs&utm_term=nfl&ad_id=120777',
    session: store(), local: loc13, links: [a13_0], now: T0
  });
  var a13_29 = link(CHECKOUT);
  fresh({
    url: BASE,
    session: store(), local: loc13, links: [a13_29], now: T0 + 29 * MIN
  });
  var h29 = JSON.parse(loc13.getItem('mb_campaign_handoff') || 'null');
  assert('direct visit at +29 min still inherits initial campaign',
    new URL(a13_29.href).searchParams.get('utm_id') === 'MBPO-US-S1', a13_29.href);
  assert('direct visit at +29 min does not refresh handoff timestamp',
    !!h29 && h29.t === T0, h29 && String(h29.t - T0));

  var a13_55 = link(CHECKOUT);
  var r13_55 = fresh({
    url: BASE,
    session: store(), local: loc13, links: [a13_55], now: T0 + 55 * MIN
  });
  assert('new session direct visit at +55 min does not inherit expired campaign',
    new URL(a13_55.href).searchParams.get('utm_id') === null
    && new URL(a13_55.href).searchParams.get('utm_source') === null, a13_55.href);
  assert('a=xentraffic still preserved after handoff expires at +55 min',
    new URL(a13_55.href).searchParams.get('a') === 'xentraffic', a13_55.href);
  a13_55.click();
  var e13_55 = (r13_55.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
  assert('GA4 payload at +55 min reports (not set) / (direct)',
    !!e13_55 && e13_55[1].utm_id === '(not set)' && e13_55[1].utm_source === '(direct)',
    e13_55 && e13_55[1].utm_id + ' / ' + e13_55[1].utm_source);

  /* 14. Regression: ad_id alone at +29 min must not extend the handoff TTL either. */
  var loc14 = store();
  fresh({
    url: BASE + '?utm_id=MBPO-US-S1&utm_source=facebook&utm_campaign=mb_playoffs_us',
    session: store(), local: loc14, links: [link(CHECKOUT)], now: T0
  });
  var a14_29 = link(CHECKOUT);
  fresh({
    url: BASE + 'edge-calculator/?ad_id=999',
    session: store(), local: loc14, links: [a14_29], now: T0 + 29 * MIN
  });
  var h14_29 = JSON.parse(loc14.getItem('mb_campaign_handoff') || 'null');
  assert('ad_id alone at +29 min keeps UTMs and does not refresh handoff timestamp',
    !!h14_29 && h14_29.t === T0 && h14_29.c.utm_id === 'MBPO-US-S1' && h14_29.c.ad_id === '999',
    JSON.stringify(h14_29));
  var a14_55 = link(CHECKOUT);
  fresh({
    url: BASE,
    session: store(), local: loc14, links: [a14_55], now: T0 + 55 * MIN
  });
  assert('after ad_id at +29 min, new session at +55 min is still expired',
    new URL(a14_55.href).searchParams.get('utm_id') === null, a14_55.href);

  /* 16. Regression reported by Remi:
         T+0 arrival with utm_id=OLD&utm_source=facebook,
         T+31 same session navigates with ad_id=999 only,
         T+55 new direct session.
         The current session at T+31 must keep OLD + facebook + ad_id=999,
         but ad_id alone must not resurrect the expired localStorage handoff. */
  var loc16 = store();
  var sess16 = store();
  fresh({
    url: BASE + '?utm_id=OLD&utm_source=facebook',
    session: sess16, local: loc16, links: [link(CHECKOUT)], now: T0
  });
  var a16_31 = link(CHECKOUT);
  fresh({
    url: BASE + 'edge-calculator/?ad_id=999',
    session: sess16, local: loc16, links: [a16_31], now: T0 + 31 * MIN
  });
  var q16_31 = new URL(a16_31.href).searchParams;
  assert('T+31 same session with ad_id only keeps current-session attribution',
    q16_31.get('utm_id') === 'OLD' && q16_31.get('utm_source') === 'facebook' && q16_31.get('ad_id') === '999',
    a16_31.href);
  assert('T+31 same session with ad_id only keeps a=xentraffic',
    q16_31.get('a') === 'xentraffic', a16_31.href);
  var sessKept16 = JSON.parse(sess16.getItem('mb_campaign') || '{}');
  assert('T+31 sessionStorage keeps OLD, facebook and ad_id=999',
    sessKept16.utm_id === 'OLD' && sessKept16.utm_source === 'facebook' && sessKept16.ad_id === '999',
    JSON.stringify(sessKept16));
  assert('T+31 ad_id alone does not resurrect the expired handoff',
    loc16.getItem('mb_campaign_handoff') === null, String(loc16.getItem('mb_campaign_handoff')));

  var a16_55 = link(CHECKOUT);
  var r16_55 = fresh({
    url: BASE,
    session: store(), local: loc16, links: [a16_55], now: T0 + 55 * MIN
  });
  var q16_55 = new URL(a16_55.href).searchParams;
  assert('T+55 new direct session does not receive the expired campaign',
    q16_55.get('utm_id') === null && q16_55.get('utm_source') === null && q16_55.get('ad_id') === null,
    a16_55.href);
  assert('T+55 new direct session still keeps a=xentraffic',
    q16_55.get('a') === 'xentraffic', a16_55.href);
  a16_55.click();
  var e16_55 = (r16_55.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
  assert('T+55 GA4 payload reports (not set) / (direct)',
    !!e16_55 && e16_55[1].utm_id === '(not set)' && e16_55[1].utm_source === '(direct)',
    e16_55 && e16_55[1].utm_id + ' / ' + e16_55[1].utm_source);

  /* 17. A fresh campaign touch at T+31 in the same session starts a new 30-min window. */
  var loc17 = store();
  var sess17 = store();
  fresh({
    url: BASE + '?utm_id=OLD&utm_source=facebook',
    session: sess17, local: loc17, links: [link(CHECKOUT)], now: T0
  });
  var a17_31 = link(CHECKOUT);
  fresh({
    url: BASE + '?utm_id=NEW&utm_source=google',
    session: sess17, local: loc17, links: [a17_31], now: T0 + 31 * MIN
  });
  var h17 = JSON.parse(loc17.getItem('mb_campaign_handoff') || 'null');
  assert('fresh campaign at T+31 replaces the session and starts a new handoff',
    new URL(a17_31.href).searchParams.get('utm_id') === 'NEW'
    && new URL(a17_31.href).searchParams.get('utm_source') === 'google'
    && !!h17 && h17.t === T0 + 31 * MIN && h17.c.utm_id === 'NEW',
    JSON.stringify(h17));
  var a17_55 = link(CHECKOUT);
  fresh({
    url: BASE,
    session: store(), local: loc17, links: [a17_55], now: T0 + 55 * MIN
  });
  assert('new session at T+55 inherits the fresh T+31 campaign, not OLD',
    new URL(a17_55.href).searchParams.get('utm_id') === 'NEW'
    && new URL(a17_55.href).searchParams.get('utm_source') === 'google',
    a17_55.href);

  /* 18. Direct arrival with ad_id only and no prior campaign must not revive an expired handoff. */
  var loc18 = store();
  loc18.setItem('mb_campaign_handoff', JSON.stringify({
    t: T0,
    c: { utm_id: 'OLD', utm_source: 'facebook' }
  }));
  var a18 = link(CHECKOUT);
  fresh({
    url: BASE + '?ad_id=999',
    session: store(), local: loc18, links: [a18], now: T0 + 31 * MIN
  });
  var q18 = new URL(a18.href).searchParams;
  assert('ad_id-only arrival after expiry does not revive OLD',
    q18.get('utm_id') === null && q18.get('utm_source') === null && q18.get('ad_id') === '999',
    a18.href);
  assert('ad_id-only arrival after expiry does not rewrite the handoff',
    loc18.getItem('mb_campaign_handoff') === null, String(loc18.getItem('mb_campaign_handoff')));
  assert('ad_id-only arrival keeps a=xentraffic', q18.get('a') === 'xentraffic', a18.href);

  /* 19. Multi-tab regression:
         tab A at t0 with CAMP_A; tab B at +27 min with CAMP_B (relay becomes B, t=t0+27);
         tab A at +31 min navigates with ad_id=999 only; a new direct tab at +35 min.
         A keeps its own session campaign, must not inherit B's timestamp and must not
         overwrite B's relay; the +35 min direct tab must receive B, not A. */
  var loc19 = store();
  var sessA19 = store();
  var sessB19 = store();
  var a19_A0 = link(CHECKOUT);
  fresh({
    url: BASE + '?utm_id=CAMP_A&utm_source=facebook&utm_campaign=camp_a',
    session: sessA19, local: loc19, links: [a19_A0], now: T0
  });
  fresh({
    url: BASE + '?utm_id=CAMP_B&utm_source=facebook&utm_campaign=camp_b',
    session: sessB19, local: loc19, links: [link(CHECKOUT)], now: T0 + 27 * MIN
  });
  var relayB19 = loc19.getItem('mb_campaign_handoff');
  var hB19 = JSON.parse(relayB19 || 'null');
  assert('multi-tab: tab B at +27 min writes relay CAMP_B with t=t0+27',
    !!hB19 && hB19.t === T0 + 27 * MIN && hB19.c.utm_id === 'CAMP_B', relayB19);
  var a19_A31 = link(CHECKOUT);
  fresh({
    url: BASE + '?ad_id=999',
    session: sessA19, local: loc19, links: [a19_A31], now: T0 + 31 * MIN
  });
  var q19 = new URL(a19_A31.href).searchParams;
  assert('multi-tab: tab A at +31 min ad_id-only keeps CAMP_A + ad_id 999 and a=xentraffic',
    q19.get('utm_id') === 'CAMP_A' && q19.get('utm_campaign') === 'camp_a' && q19.get('ad_id') === '999' && q19.get('a') === 'xentraffic',
    a19_A31.href);
  assert('multi-tab: tab A at +31 min does not overwrite B relay (still CAMP_B, t=t0+27)',
    loc19.getItem('mb_campaign_handoff') === relayB19,
    'expected ' + relayB19 + ' got ' + loc19.getItem('mb_campaign_handoff'));
  var a19_C35 = link(CHECKOUT);
  fresh({
    url: BASE,
    session: store(), local: loc19, links: [a19_C35], now: T0 + 35 * MIN
  });
  var q19c = new URL(a19_C35.href).searchParams;
  var h19c = JSON.parse(loc19.getItem('mb_campaign_handoff') || 'null');
  assert('multi-tab: new direct tab at +35 min receives CAMP_B intact, not A',
    q19c.get('utm_id') === 'CAMP_B' && q19c.get('utm_campaign') === 'camp_b' && q19c.get('ad_id') === null
    && !!h19c && h19c.t === T0 + 27 * MIN && h19c.c.utm_id === 'CAMP_B',
    a19_C35.href + ' / ' + JSON.stringify(h19c));
  var a19_C58 = link(CHECKOUT);
  fresh({
    url: BASE,
    session: store(), local: loc19, links: [a19_C58], now: T0 + 58 * MIN
  });
  assert('multi-tab: new direct tab at +58 min (31 min after B) finds B expired',
    new URL(a19_C58.href).searchParams.get('utm_id') === null && loc19.getItem('mb_campaign_handoff') === null,
    a19_C58.href);

  /* 20. Same tab, same campaign: ad_id alone still updates its own relay and keeps the original timestamp. */
  var loc20 = store();
  var sess20 = store();
  fresh({
    url: BASE + '?utm_id=CAMP_A&utm_source=facebook&utm_campaign=camp_a',
    session: sess20, local: loc20, links: [link(CHECKOUT)], now: T0
  });
  fresh({
    url: BASE + '?ad_id=999',
    session: sess20, local: loc20, links: [link(CHECKOUT)], now: T0 + 5 * MIN
  });
  var h20 = JSON.parse(loc20.getItem('mb_campaign_handoff') || 'null');
  assert('same-campaign ad_id at +5 min updates own relay ad_id and keeps t=t0',
    !!h20 && h20.t === T0 && h20.c.utm_id === 'CAMP_A' && h20.c.ad_id === '999', JSON.stringify(h20));

  /* 21. Multi-tab across pages: tab A session on the homepage script is not visible here, but a
         tab whose session holds all five UTMs + utm_id + ad_id must keep them when another tab
         replaced the relay, and ad_id alone must not erase the five UTMs. */
  var loc21 = store();
  var sess21 = store();
  var FIVE = '?utm_id=CAMP_A&utm_source=facebook&utm_medium=paid_social&utm_campaign=camp_a&utm_content=c1&utm_term=nfl&ad_id=111';
  fresh({ url: BASE + FIVE, session: sess21, local: loc21, links: [link(CHECKOUT)], now: T0 });
  fresh({
    url: BASE + '?utm_id=CAMP_B&utm_source=facebook&utm_medium=paid_social&utm_campaign=camp_b&utm_content=c2&utm_term=edge&ad_id=222',
    session: store(), local: loc21, links: [link(CHECKOUT)], now: T0 + 27 * MIN
  });
  var relayB21 = loc21.getItem('mb_campaign_handoff');
  var a21 = link(CHECKOUT);
  fresh({ url: BASE + '?ad_id=999', session: sess21, local: loc21, links: [a21], now: T0 + 31 * MIN });
  var q21 = new URL(a21.href).searchParams;
  assert('multi-tab: five UTMs + utm_id kept in tab A, ad_id updated to 999',
    q21.get('utm_id') === 'CAMP_A' && q21.get('utm_source') === 'facebook' && q21.get('utm_medium') === 'paid_social'
    && q21.get('utm_campaign') === 'camp_a' && q21.get('utm_content') === 'c1' && q21.get('utm_term') === 'nfl'
    && q21.get('ad_id') === '999' && q21.get('a') === 'xentraffic', a21.href);
  assert('multi-tab: relay B with five UTMs left untouched by tab A',
    loc21.getItem('mb_campaign_handoff') === relayB21,
    'expected ' + relayB21 + ' got ' + loc21.getItem('mb_campaign_handoff'));
  var a21c = link(CHECKOUT);
  fresh({ url: BASE, session: store(), local: loc21, links: [a21c], now: T0 + 35 * MIN });
  var q21c = new URL(a21c.href).searchParams;
  assert('multi-tab: new direct tab at +35 min receives B with its five UTMs and ad_id 222',
    q21c.get('utm_id') === 'CAMP_B' && q21c.get('utm_content') === 'c2' && q21c.get('utm_term') === 'edge' && q21c.get('ad_id') === '222',
    a21c.href);

  /* Replaying an existing entry is not a new ad click. The URL still has its UTMs. */
  ['reload', 'back_forward'].forEach(function (navType) {
    var local = store(), tabA = store();
    function visit(session, query, minute, type) {
      var cta = link(CHECKOUT);
      fresh({ url: BASE + query, session: session, local: local, links: [cta],
        now: T0 + minute * MIN, navType: type || 'navigate' });
      return new URL(cta.href).searchParams;
    }
    visit(tabA, FIVE, 0);
    visit(store(), '?utm_id=CAMP_B&utm_campaign=camp_b&ad_id=222', 27);
    var relay = local.getItem('mb_campaign_handoff');
    var own = visit(tabA, FIVE, 31, navType);
    assert(navType + ': A retains its own CTA', own.get('utm_id') === 'CAMP_A'
      && own.get('ad_id') === '111' && own.get('a') === 'xentraffic');
    assert(navType + ': shared relay still B at +27', local.getItem('mb_campaign_handoff') === relay);
    var direct = visit(store(), '', 35);
    assert(navType + ': direct +35 receives B', direct.get('utm_id') === 'CAMP_B'
      && direct.get('ad_id') === '222' && direct.get('a') === 'xentraffic', direct.toString());
    var expired = visit(store(), '', 57);
    assert(navType + ': B expires at +57', !expired.has('utm_id') && !expired.has('ad_id')
      && expired.get('a') === 'xentraffic' && !local.getItem('mb_campaign_handoff'));
    visit(tabA, FIVE, 58, navType);
    assert(navType + ': no resurrection', !local.getItem('mb_campaign_handoff'));
    visit(tabA, FIVE, 60, 'navigate');
    var reentry = visit(store(), '', 89);
    assert(navType + ': new click to same URL opens a new window', reentry.get('utm_id') === 'CAMP_A'
      && reentry.get('ad_id') === '111' && reentry.get('utm_term') === 'nfl');
    visit(tabA, FIVE, 89, navType);
    assert(navType + ': replay at +29 cannot extend lifetime', !visit(store(), '', 90).has('utm_id'));
  });

  /* 15. Tool-page and Variant B Whop events carry plan_id, landing_variant and price. */
  if (file === 'js/whop-cta.js' || file === 'b/js/variant-b.js') {
    var a15 = link('https://whop.com/checkout/plan_doi8pWTmGnEFr/?a=xentraffic');
    a15.dataset = { product: 'arbitrage_pro_weekly', planId: 'plan_doi8pWTmGnEFr', billingPeriod: 'weekly', price: '34', currency: 'USD' };
    var r15 = fresh({
      url: BASE + 'edge-calculator/?utm_id=MBPO-US-01&utm_source=facebook&utm_campaign=mb_playoffs_us&ad_id=555',
      links: [a15]
    });
    a15.click();
    var e15 = (r15.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
    assert('whop_cta_click carries plan_id', !!e15 && e15[1].plan_id === 'plan_doi8pWTmGnEFr', e15 && e15[1].plan_id);
    assert('whop_cta_click carries numeric price', !!e15 && e15[1].price === 34, e15 && String(e15[1].price));
    var expectedVariant = file === 'b/js/variant-b.js' ? 'variant_b' : 'tool_edge_calculator';
    assert('whop_cta_click carries landing_variant', !!e15 && e15[1].landing_variant === expectedVariant, e15 && e15[1].landing_variant);
  }
  if (file === 'js/whop-cta.js') {
    /* Fallback extraction when data-plan-id / data-price are omitted on a tool link. */
    var a16 = link('https://whop.com/checkout/plan_doi8pWTmGnEFr/?a=xentraffic');
    a16.dataset = { product: 'arbitrage_pro_weekly' };
    var r16 = fresh({
      url: BASE + 'verify-an-edge/?utm_id=MBPO-CA-01&utm_source=facebook&utm_campaign=mb_playoffs_ca&ad_id=777',
      links: [a16]
    });
    a16.click();
    var e16 = (r16.window.mbAnalyticsDebug || []).filter(function (r) { return r[0] === 'whop_cta_click'; })[0];
    assert('tool fallback derives plan_id from Whop URL', !!e16 && e16[1].plan_id === 'plan_doi8pWTmGnEFr', e16 && e16[1].plan_id);
    assert('tool fallback derives numeric price from plan map', !!e16 && e16[1].price === 34, e16 && String(e16[1].price));
    assert('tool fallback resolves verify-an-edge landing_variant', !!e16 && e16[1].landing_variant === 'tool_verify_an_edge', e16 && e16[1].landing_variant);
  }
  /* 17. Email prefill after a successful guide signup. */
  var mail = 'buyer+edge@example.com';
  var mailStore = store();
  mailStore.setItem('mb_guide_email', mail);
  var em1 = link('https://whop.com/checkout/plan_doi8pWTmGnEFr/?a=xentraffic&extra=one%20two#pay');
  var emr1 = fresh({
    url: BASE + '?utm_id=MB1&utm_source=facebook&utm_medium=paid_social&utm_campaign=cmp&utm_content=cnt&utm_term=term&ad_id=42',
    links: [em1], local: mailStore
  });
  var emu1 = new URL(em1.href);
  assert('saved email is prefilled on the Whop link', emu1.searchParams.get('email') === mail, em1.href);
  assert('prefilled email is URL-encoded', em1.href.indexOf('email=buyer%2Bedge%40example.com') !== -1, em1.href);
  assert('email prefill keeps a=xentraffic', JSON.stringify(emu1.searchParams.getAll('a')) === '["xentraffic"]', em1.href);
  assert('email prefill keeps campaign and existing extra parameters',
    ['utm_id','utm_source','utm_medium','utm_campaign','utm_content','utm_term','ad_id'].every(function (k) { return !!emu1.searchParams.get(k); })
    && emu1.searchParams.get('extra') === 'one two' && emu1.pathname === '/checkout/plan_doi8pWTmGnEFr/' && emu1.hash === '#pay', em1.href);
  assert('prefilled email stays editable', !emu1.searchParams.has('email.disabled') && !emu1.searchParams.has('email.hidden'), em1.href);
  em1.click();
  assert('repeated clicks do not duplicate the email', new URL(em1.href).searchParams.getAll('email').length === 1, em1.href);
  assert('prefilled email is not sent to GA4',
    JSON.stringify(emr1.window.mbAnalyticsDebug || []).indexOf('buyer') === -1);

  var em2 = link(CHECKOUT);
  var em2store = store();
  var emr2 = fresh({ url: BASE + 'verify-an-edge/', links: [em2], local: em2store });
  assert('no email is added before a signup', !new URL(em2.href).searchParams.has('email'), em2.href);
  em2store.setItem('mb_guide_email', mail);
  emr2.window.dispatchEvent(new CustomEvent('mb:guide-email', { detail: mail }));
  assert('successful signup updates links on the same page', new URL(em2.href).searchParams.get('email') === mail, em2.href);

  var em3 = link(CHECKOUT + '&email=old%40example.com&email=older%40example.com');
  fresh({ url: BASE, links: [em3], local: mailStore });
  assert('existing email parameters are replaced by one saved email',
    JSON.stringify(new URL(em3.href).searchParams.getAll('email')) === JSON.stringify([mail])
    && new URL(em3.href).searchParams.get('a') === 'xentraffic', em3.href);

  var em4 = link('https://example.com/checkout/plan_test/?a=xentraffic');
  fresh({ url: BASE, links: [em4], local: mailStore });
  assert('email is never added to a non-Whop link', !new URL(em4.href).searchParams.has('email'), em4.href);

  var badMail = store();
  badMail.setItem('mb_guide_email', 'not-an-email');
  var em5 = link(CHECKOUT);
  fresh({ url: BASE, links: [em5], local: badMail });
  assert('invalid stored email is ignored', !new URL(em5.href).searchParams.has('email'), em5.href);

  var em6 = link(CHECKOUT);
  var em6store = store();
  fresh({ url: BASE, links: [em6], local: em6store });
  em6store.setItem('mb_guide_email', mail);
  em6.click();
  assert('click picks up an email saved after the page loaded', new URL(em6.href).searchParams.get('email') === mail, em6.href);
}


/* Run the real guide form and connect it to each real tracking script. */
async function checkSignup(file, scenario) {
  var cta = link(CHECKOUT);
  var local = scenario === 'blocked storage' ? brokenStore() : store();
  var r = run({ url: BASE + 'verify-an-edge/', source: sourceOf(file), links: [cta], local: local });
  var fields = {
    firstname: { value: 'Test', setAttribute: function () {}, removeAttribute: function () {} },
    email: { value: '  buyer+edge@example.com  ', setAttribute: function () {}, removeAttribute: function () {} },
    consent: { checked: scenario !== 'no consent', focus: function () {} },
    website: { value: scenario === 'honeypot' ? 'spam' : '' }
  };
  var status = { className: '', textContent: '' };
  var button = { disabled: false };
  var submit;
  var form = {
    hidden: false,
    getAttribute: function () { return 'verify-an-edge'; },
    addEventListener: function (type, fn) { if (type === 'submit') submit = fn; },
    querySelector: function (sel) {
      if (sel === '.lead-status') return status;
      if (sel === '[type="submit"]') return button;
      var m = sel.match(/\[name="([^"]+)"\]/);
      return m ? fields[m[1]] : null;
    },
    parentNode: { querySelector: function () { return { click: function () {} }; } }
  };
  r.window.MONSTERBET_GUIDE_SIGNUP = { endpoint: 'https://signup.example.test/subscribe' };
  var doc = { querySelectorAll: function () { return [form]; } };
  var requests = 0;
  var fakeFetch = function () {
    requests += 1;
    if (scenario === 'network error') return Promise.reject(new Error('offline'));
    var ok = scenario !== 'server error';
    return Promise.resolve({ ok: ok, json: function () { return Promise.resolve({ ok: ok }); } });
  };
  new Function('window', 'document', 'location', 'localStorage', 'fetch', sourceOf('js/guide-signup.js'))(
    r.window, doc, r.window.location, local, fakeFetch);
  submit({ preventDefault: function () {} });
  for (var i = 0; i < 20; i++) await new Promise(function (resolve) { setImmediate(resolve); });

  function assert(name, cond, detail) {
    if (cond) { passed += 1; console.log('  ok  signup (' + scenario + '): ' + name); }
    else { failed += 1; console.log('  FAIL  signup (' + scenario + '): ' + name + (detail ? ' — ' + detail : '')); }
  }
  if (scenario === 'success' || scenario === 'blocked storage') {
    assert('email reaches the Whop link and the guide is released',
      new URL(cta.href).searchParams.get('email') === 'buyer+edge@example.com' && form.hidden === true, cta.href);
    if (scenario === 'success') assert('normalized email is stored', local.getItem('mb_guide_email') === 'buyer+edge@example.com');
    assert('signup analytics contain no email', JSON.stringify(r.window.mbAnalyticsDebug || []).indexOf('buyer') === -1);
  } else {
    assert('nothing is stored or added to the Whop link',
      local.getItem('mb_guide_email') === null && !new URL(cta.href).searchParams.has('email') && !form.hidden, cta.href);
    if (scenario === 'no consent' || scenario === 'honeypot') assert('no signup request is sent', requests === 0);
  }
}


/* Pre-checkout email step: run the real script with a minimal DOM. */
var precheckoutSource = fs.readFileSync(path.join(root, 'js/precheckout.js'), 'utf8');
async function precheckoutEnv(opts) {
  opts = opts || {};
  var local = opts.blocked ? brokenStore() : store();
  if (opts.saved) local.setItem('mb_guide_email', opts.saved);
  var timers = [], requests = [], navigations = [], popups = [];
  var doc, win;

  function Node(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = tag === 'svg' ? 1 : 1;
    this.attrs = {}; this.children = []; this.parentNode = null; this.parentElement = null;
    this.listeners = {}; this.style = {}; this.value = ''; this.checked = false;
    this.disabled = false; this.textContent = '';
  }
  Node.prototype.setAttribute = function (k, v) {
    this.attrs[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'href') this.href = String(v);
  };
  Node.prototype.getAttribute = function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; };
  Node.prototype.removeAttribute = function (k) { delete this.attrs[k]; };
  Node.prototype.appendChild = function (n) { n.parentNode = this; n.parentElement = this; this.children.push(n); return n; };
  Node.prototype.removeChild = function (n) { this.children = this.children.filter(function (c) { return c !== n; }); n.parentNode = null; n.parentElement = null; };
  Node.prototype.contains = function (n) { for (; n; n = n.parentNode) if (n === this) return true; return false; };
  Node.prototype.closest = function (sel) {
    for (var n = this; n; n = n.parentNode) {
      if (sel === 'a[href]' && n.tagName === 'A' && n.getAttribute('href') !== null) return n;
    }
    return null;
  };
  Node.prototype.addEventListener = function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); };
  Node.prototype.removeEventListener = function (type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(function (f) { return f !== fn; }); };
  Node.prototype.focus = function () { doc.activeElement = this; };
  Node.prototype.find = function (pred) {
    var out = [];
    (function walk(n) { if (pred(n)) out.push(n); n.children.forEach(walk); })(this);
    return out;
  };
  function emit(target, type, extra) {
    var e = Object.assign({ type: type, target: target, button: 0, defaultPrevented: false,
      preventDefault: function () { this.defaultPrevented = true; } }, extra || {});
    var chain = [];
    if (target === doc) chain = [doc];
    else {
      for (var n = target; n; n = n.parentNode) chain.push(n);
      if (doc.body.contains(target)) chain.push(doc);
    }
    chain.forEach(function (n) { (n.listeners[type] || []).slice().forEach(function (fn) { fn(e); }); });
    return e;
  }
  doc = new Node('document');
  doc.head = new Node('head'); doc.body = new Node('body');
  doc.addEventListener = Node.prototype.addEventListener.bind(doc);
  doc.createElement = function (tag) { return new Node(tag); };
  doc.getElementById = function (id) {
    return doc.head.find(function (n) { return n.id === id; }).concat(doc.body.find(function (n) { return n.id === id; }))[0] || null;
  };
  var url = opts.url || 'https://monsterbet.ai/b/?utm_source=facebook&ad_id=42';
  var loc = new URL(url);
  win = {
    location: { href: loc.href, hostname: loc.hostname, pathname: loc.pathname, search: loc.search,
      assign: function (u) { navigations.push(u); } },
    listeners: {},
    addEventListener: Node.prototype.addEventListener,
    dispatchEvent: function (e) { (this.listeners[e.type] || []).forEach(function (fn) { fn(e); }); return true; },
    open: function () {
      if (opts.popupBlocked) return null;
      var p = { closed: false, opener: win, document: { title: '', body: { textContent: '' } },
        location: { replace: function (u) { navigations.push(u); } } };
      popups.push(p); return p;
    },
    fetch: function (endpoint, init) {
      requests.push({ endpoint: endpoint, init: init, body: JSON.parse(init.body) });
      if (opts.mode === 'throw') throw new Error('fetch failed');
      if (opts.mode === 'network') return Promise.reject(new Error('offline'));
      if (opts.mode === 'timeout') return new Promise(function () {});
      return Promise.resolve({ ok: opts.mode !== 'server', status: opts.mode === 'server' ? 500 : 200 });
    }
  };
  function setT(fn, ms) { timers.push({ fn: fn, ms: ms, cleared: false }); return timers.length; }
  function clearT(id) { if (timers[id - 1]) timers[id - 1].cleared = true; }
  new Function('window', 'document', 'localStorage', 'URL', 'CustomEvent', 'AbortController', 'setTimeout', 'clearTimeout', precheckoutSource)(
    win, doc, local, URL, CustomEvent, AbortController, setT, clearT);

  var href = opts.href || 'https://whop.com/checkout/plan_doi8pWTmGnEFr/?a=xentraffic&utm_source=facebook&utm_campaign=nfl+research&ad_id=42#checkout';
  var a = new Node('a');
  a.setAttribute('href', href);
  a.setAttribute('target', opts.sameTab ? '_self' : '_blank');
  a.setAttribute('data-product', 'arbitrage_pro');
  a.setAttribute('data-plan-id', 'plan_doi8pWTmGnEFr');
  var tracking = 0;
  a.addEventListener('click', function () { tracking += 1; });
  doc.body.appendChild(a);

  function by(id) { return doc.getElementById(id); }
  function cls(c) { return doc.body.find(function (n) { return (n.getAttribute('class') || '').split(' ').indexOf(c) !== -1; })[0] || null; }
  async function flush() { for (var i = 0; i < 5; i++) await new Promise(function (r) { setImmediate(r); }); }
  return {
    doc: doc, win: win, local: local, a: a, requests: requests, navigations: navigations, popups: popups, timers: timers,
    tracking: function () { return tracking; },
    modal: function () { return by('mb-precheckout'); },
    by: by, cls: cls, flush: flush,
    click: function (type, extra) { return emit(a, type || 'click', extra); },
    skip: function () { return emit(cls('mbpc-skip'), 'click'); },
    close: function () { return emit(cls('mbpc-close'), 'click'); },
    submit: async function (v) {
      v = v || {};
      by('mbpc-email').value = v.email === undefined ? ' buyer+checkout@example.com ' : v.email;
      by('mbpc-firstname').value = v.firstname || '';
      by('mbpc-consent').checked = v.consent !== false;
      by('mbpc-website').value = v.honey || '';
      emit(cls('mbpc-form'), 'submit');
      await flush();
    },
    expire: async function () {
      timers.filter(function (t) { return !t.cleared; }).forEach(function (t) { t.cleared = true; t.fn(); });
      await flush();
    }
  };
}

async function checkPrecheckout() {
  console.log('\njs/precheckout.js');
  function assert(name, cond, detail) {
    if (cond) { passed += 1; console.log('  ok  ' + name); }
    else { failed += 1; console.log('  FAIL  ' + name + (detail !== undefined ? ' — ' + detail : '')); }
  }
  var mail = 'buyer+checkout@example.com';
  function sameWithoutEmail(actual, original) {
    var a = new URL(actual), b = new URL(original);
    a.searchParams.delete('email');
    return a.pathname === b.pathname && a.hostname === b.hostname && a.hash === b.hash &&
      a.searchParams.toString() === b.searchParams.toString();
  }

  ['index.html', 'b/index.html', 'verify-an-edge/index.html', 'edge-calculator/index.html'].forEach(function (f) {
    var html = fs.readFileSync(path.join(root, f), 'utf8');
    assert(f + ' loads the pre-checkout step once', html.split('<script src="/js/precheckout.js" defer><\/script>').length === 2);
  });

  var e = await precheckoutEnv();
  var click = e.click();
  assert('unknown visitor sees the modal and one existing tracking event', !!e.modal() && click.defaultPrevented && e.tracking() === 1);
  assert('consent starts unchecked and first name is optional',
    !e.by('mbpc-consent').checked && e.by('mbpc-firstname').getAttribute('required') === null &&
    e.by('mbpc-email').getAttribute('required') !== null);
  assert('modal has no phone field and says 21+',
    e.modal().find(function (n) { return n.getAttribute('type') === 'tel' || n.getAttribute('name') === 'phone'; }).length === 0 &&
    e.modal().find(function (n) { return /21\+/.test(n.textContent); }).length > 0);

  await e.submit({ email: 'invalid' });
  assert('invalid email is rejected', e.requests.length === 0 && e.navigations.length === 0 && !!e.modal());
  await e.submit({ consent: false });
  assert('missing consent sends and stores nothing', e.requests.length === 0 && e.local.getItem('mb_guide_email') === null && e.navigations.length === 0);
  await e.submit();
  var req = e.requests[0], b = req && req.body;
  assert('submit posts once to the subscription endpoint',
    e.requests.length === 1 && req.endpoint === 'https://api.goechoxen.com/subscribe' && req.init.method === 'POST');
  assert('payload matches the checkout contract', !!b &&
    b.email === mail && b.firstname === '' && b.groupId === '144' && b.consent === true &&
    b.source === 'monsterbet-checkout' && b.product === 'arbitrage_pro' &&
    b.plan_id === 'plan_doi8pWTmGnEFr' && !isNaN(Date.parse(b.submittedAt)) && b.page === e.win.location.href,
    JSON.stringify(b));
  assert('email is saved for the existing prefill', e.local.getItem('mb_guide_email') === mail);
  assert('checkout opens once with encoded, editable email',
    e.navigations.length === 1 && e.navigations[0].indexOf('email=buyer%2Bcheckout%40example.com') !== -1 &&
    !new URL(e.navigations[0]).searchParams.has('email.disabled') && e.popups.length === 1 && e.popups[0].opener === null,
    e.navigations.join(','));
  assert('affiliate, tracking parameters and fragment are preserved',
    e.navigations.length === 1 && sameWithoutEmail(e.navigations[0], e.a.href) &&
    e.navigations[0].indexOf('utm_campaign=nfl+research') !== -1);
  assert('modal closes and tracking is not duplicated', !e.modal() && e.tracking() === 1 && !e.doc.body.style.overflow);
  var again = e.click();
  assert('next click goes directly to checkout', !e.modal() && !again.defaultPrevented && e.tracking() === 2);

  e = await precheckoutEnv({ saved: mail });
  click = e.click();
  assert('visitor who gave an email earlier bypasses the modal', !e.modal() && !click.defaultPrevented && e.requests.length === 0);

  e = await precheckoutEnv();
  e.win.dispatchEvent(new CustomEvent('mb:guide-email', { detail: mail }));
  click = e.click();
  assert('guide signup on the same page bypasses the modal', !e.modal() && !click.defaultPrevented);

  e = await precheckoutEnv();
  e.click();
  var skip = e.skip();
  assert('skip follows the original checkout link without saving or sending',
    !skip.defaultPrevented && !e.modal() && e.cls('mbpc-skip') === null &&
    e.requests.length === 0 && e.local.getItem('mb_guide_email') === null);

  e = await precheckoutEnv();
  e.click();
  var skipLink = e.cls('mbpc-skip');
  assert('skip link keeps affiliate and tracking parameters', skipLink.href === e.a.href && skipLink.getAttribute('target') === '_blank');
  e.close();
  assert('closing the modal stays on the page and stores nothing', !e.modal() && e.requests.length === 0 && e.navigations.length === 0);

  for (var mode of ['server', 'network', 'throw', 'timeout']) {
    e = await precheckoutEnv({ mode: mode });
    e.click();
    await e.submit({ firstname: 'Alex' });
    if (mode === 'timeout') {
      assert('timeout waits three seconds before continuing',
        e.navigations.length === 0 && e.timers.length === 1 && e.timers[0].ms === 3000);
      await e.expire();
    }
    assert(mode + ': buyer still reaches checkout with email',
      e.requests.length === 1 && e.requests[0].body.firstname === 'Alex' &&
      e.navigations.length === 1 && new URL(e.navigations[0]).searchParams.get('email') === mail &&
      sameWithoutEmail(e.navigations[0], e.a.href));
  }

  e = await precheckoutEnv();
  e.click();
  await e.submit({ honey: 'spam' });
  assert('honeypot sends and stores nothing', e.requests.length === 0 && e.local.getItem('mb_guide_email') === null &&
    e.navigations.length === 1 && e.navigations[0] === e.a.href);

  e = await precheckoutEnv({ blocked: true, popupBlocked: true });
  e.click();
  await e.submit();
  assert('blocked storage and blocked popup still continue to prefilled checkout',
    e.navigations.length === 1 && new URL(e.navigations[0]).searchParams.get('email') === mail);
  click = e.click();
  assert('blocked storage still remembers the email for this page', !e.modal() && !click.defaultPrevented);

  e = await precheckoutEnv({ href: 'https://example.com/checkout/plan_test/?a=xentraffic' });
  click = e.click();
  assert('non-Whop links are not intercepted', !e.modal() && !click.defaultPrevented);

  e = await precheckoutEnv();
  click = e.click('auxclick', { button: 1 });
  assert('middle click also shows the pre-checkout step', !!e.modal() && click.defaultPrevented);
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

(async function () {
  for (var f of FILES) {
    console.log('\n'  + f + ' + js/guide-signup.js');
    for (var scenario of ['success', 'blocked storage', 'server error', 'network error', 'no consent', 'honeypot']) {
      await checkSignup(f, scenario);
    }
  }
  await checkPrecheckout();
  console.log('\n' + passed + ' passed, ' + failed + ' failed, across ' + FILES.length + ' copies');
  if (failed) {
    console.log('The same logic lives in all three files; a failure in one is a drift between them.');
    process.exit(1);
  }
  process.exit(0);
})().catch(function (err) { console.error(err); process.exit(1); });
