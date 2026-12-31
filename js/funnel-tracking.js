/* Shared MonsterBet checkout funnel, Meta Pixel and scroll tracking. */
(function () {
  'use strict';
  if (window.mbFunnel) return;

  /* TODO: Rémi must provide the Meta Pixel ID for monsterbet.ai.
     XENHIVE10 currently has only pixels dedicated to other products.
     Meta Pixel stays disabled while this value is empty. */
  var META_PIXEL_ID = '';

  var host = window.location.hostname;
  var production = host === 'monsterbet.ai' || host === 'www.monsterbet.ai';
  var query = new URLSearchParams(window.location.search);
  var pathName = String(window.location.pathname || '').replace(/^\/+|\/+$/g, '');
  var variant = pathName === 'b' || pathName === 'b/index.html' ? 'variant_b'
    : pathName === '' || pathName === 'index.html' ? 'home'
    : pathName === 'thank-you' ? 'thank_you'
    : pathName === 'edge-calculator' ? 'tool_edge_calculator'
    : pathName === 'verify-an-edge' ? 'tool_verify_an_edge'
    : 'tool_' + pathName.replace(/[^a-z0-9]+/gi, '_').toLowerCase();

  var PRICES = {
    plan_zRyg7Gq4PH7X6: 27, plan_chjd7TzIFvcQA: 77, plan_8eY2DlEFfTFnW: 770,
    plan_quUMZmvJYh8Zu: 90, plan_kzlFQg0cGQdWn: 300, plan_1q8i0KM5ieJQ1: 3000,
    plan_doi8pWTmGnEFr: 34, plan_W6g9YbKpUMMMA: 27, plan_Ry7eiiyN731pS: 77,
    plan_H6s6AeCBGTVY1: 770
  };

  var KEYS = ['utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ad_id'];

  function unresolved(v) {
    if (v === null || v === undefined) return false;
    var s = String(v);
    for (var i = 0; i < 2; i++) {
      try { var d = decodeURIComponent(s); if (d === s) break; s = d; } catch (e) { break; }
    }
    return /\{\{|\}\}/.test(s);
  }
  function clean(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(function (k) {
      if (!unresolved(obj[k])) out[k] = obj[k];
    });
    return out;
  }
  function storeGet(type, key) {
    try { return JSON.parse(window[type].getItem(key) || 'null'); } catch (e) { return null; }
  }
  function storeSet(type, key, value) {
    try { window[type].setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function readCookie(name) {
    try {
      var parts = document.cookie ? document.cookie.split(';') : [];
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i].replace(/^\s+/, '');
        if (p.indexOf(name + '=') === 0) {
          try { return decodeURIComponent(p.slice(name.length + 1)); } catch (e) { return p.slice(name.length + 1); }
        }
      }
    } catch (e) {}
    return '';
  }

  /* fbclid values are longer than UTM values, so keep them separate and untruncated. */
  var fbclid = '';
  var now = Date.now();
  var urlClick = query.get('fbclid') || '';
  if (unresolved(urlClick)) urlClick = '';
  var newCampaign = KEYS.slice(0, 4).some(function (k) { return !!query.get(k); });
  if (urlClick) {
    fbclid = urlClick;
    var existing = readCookie('_fbc');
    var match = existing.match(/^fb\.\d+\.(\d+)\.(.+)$/);
    var created = match && match[2] === fbclid ? Number(match[1]) : now;
    try {
      document.cookie = '_fbc=' + encodeURIComponent('fb.1.' + created + '.' + fbclid) +
        '; Max-Age=' + (90 * 24 * 60 * 60) + '; Path=/; SameSite=Lax' +
        (window.location.protocol === 'https:' ? '; Secure' : '');
    } catch (e) {}
    storeSet('sessionStorage', 'mb_fbclid', { value: fbclid, t: created });
    storeSet('localStorage', 'mb_fbclid_handoff', { value: fbclid, t: created });
  } else if (newCampaign) {
    storeSet('sessionStorage', 'mb_fbclid', { value: '', t: now });
    storeSet('localStorage', 'mb_fbclid_handoff', { value: '', t: now });
  } else {
    var saved = storeGet('sessionStorage', 'mb_fbclid');
    if (!saved) {
      var handoff = storeGet('localStorage', 'mb_fbclid_handoff');
      if (handoff && now - handoff.t < 1800000) saved = handoff;
    }
    if (saved && saved.value && !unresolved(saved.value)) fbclid = String(saved.value);
  }

  var campaign = null;
  function setCampaign(c) { campaign = c; }
  function context() {
    var c = campaign;
    if (!c) {
      c = clean(storeGet('sessionStorage', 'mb_campaign') || {});
      var h = storeGet('localStorage', 'mb_campaign_handoff');
      if (!Object.keys(c).length && h && h.c && now - h.t < 1800000) c = clean(h.c);
    }
    return {
      page_path: window.location.pathname,
      landing_variant: variant,
      utm_id: c.utm_id || '(not set)',
      utm_source: c.utm_source || '(direct)',
      utm_medium: c.utm_medium || '(none)',
      utm_campaign: c.utm_campaign || '(not set)',
      utm_content: c.utm_content || '(not set)',
      utm_term: c.utm_term || '(not set)',
      ad_id: c.ad_id || '(not set)'
    };
  }

  function decorate(href) {
    try {
      var u = new URL(href, window.location.href);
      if (u.protocol !== 'https:' || (u.hostname !== 'whop.com' && u.hostname !== 'www.whop.com') ||
          u.pathname.indexOf('/checkout/') !== 0) return href;
      var full = u.toString();
      var hashAt = full.indexOf('#');
      var hash = hashAt < 0 ? '' : full.slice(hashAt);
      var base = hashAt < 0 ? full : full.slice(0, hashAt);
      var qAt = base.indexOf('?');
      var root = qAt < 0 ? base : base.slice(0, qAt);
      var parts = qAt < 0 ? [] : base.slice(qAt + 1).split('?').join('%3F').split('&').filter(Boolean);
      var changed = false;
      parts = parts.filter(function (part) {
        var eq = part.indexOf('=');
        var raw = eq < 0 ? '' : part.slice(eq + 1);
        var key = eq < 0 ? part : part.slice(0, eq);
        if (KEYS.concat(['fbclid']).indexOf(key) >= 0 && unresolved(raw)) {
          changed = true;
          return false;
        }
        return true;
      });
      if (fbclid && u.searchParams.get('fbclid') !== fbclid) {
        parts = parts.filter(function (part) { return part.split('=')[0] !== 'fbclid'; });
        parts.push('fbclid=' + encodeURIComponent(fbclid));
        changed = true;
      }
      if (!changed) return href;
      return root + (parts.length ? '?' + parts.join('&') : '') + hash;
    } catch (e) { return href; }
  }

  function eventId(prefix) {
    var random = '';
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') random = window.crypto.randomUUID();
    } catch (e) {}
    if (!random) random = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
    return 'mb_' + prefix + '_' + random;
  }

  var metaEnabled = production && /^\d+$/.test(META_PIXEL_ID);
  function meta(name, params, id) {
    try {
      if (!production) {
        (window.mbMetaDebug = window.mbMetaDebug || []).push([name, params || {}, id]);
        return;
      }
      if (metaEnabled && typeof window.fbq === 'function') {
        window.fbq('track', name, params || {}, { eventID: id });
      }
    } catch (e) {}
  }

  function sanitize(params) {
    var out = {};
    Object.keys(params || {}).forEach(function (k) {
      if (/^(email|firstname|first_name|last_name|lastname|name|phone)$/i.test(k)) return;
      var v = params[k];
      if (typeof v === 'string' && unresolved(v)) return;
      out[k] = v;
    });
    return out;
  }

  function send(name, params) {
    try {
      var payload = Object.assign(context(), sanitize(params), { transport_type: 'beacon' });
      if (!production) {
        (window.mbAnalyticsDebug = window.mbAnalyticsDebug || []).push([name, payload]);
      } else if (typeof window.gtag === 'function') {
        window.gtag('event', name, payload);
      }
    } catch (e) {}
  }

  function lead(params) {
    var id = eventId('lead');
    send('generate_lead', Object.assign({}, params, { event_id: id }));
    var data = { content_name: params.lead_source || 'lead' };
    if (params.plan_id && params.plan_id !== '(not set)') {
      data.content_ids = [String(params.plan_id)];
      data.content_type = 'product';
    }
    meta('Lead', data, id);
  }

  var registry = typeof WeakMap === 'function' ? new WeakMap() : null;
  function bind(a, getPayload, legacySend) {
    if (registry) {
      registry.set(a, getPayload);
    } else {
      a.addEventListener('click', function () { legacySend('whop_cta_click', getPayload()); });
    }
  }

  function ctaInfo(a) {
    var p = {};
    try { if (registry && a && registry.has(a)) p = registry.get(a)() || {}; } catch (e) {}
    var plan = String(p.plan_id || (a && a.getAttribute ? a.getAttribute('data-plan-id') : '') || '');
    var href = p.destination_path || (a && a.href) || '';
    var m = String(href).match(/\/checkout\/(plan_[^/?#]+)/);
    if ((!plan || plan === '(not set)') && m) plan = m[1];
    if (!plan) plan = '(not set)';
    var value = typeof p.price === 'number' && p.price > 0 ? p.price : (PRICES[plan] || 0);
    return {
      payload: p,
      plan_id: plan,
      value: value,
      cta_location: p.cta_location || (a && a.getAttribute && a.getAttribute('data-cta-location')) || 'other'
    };
  }
  function modalParams(a) {
    var i = ctaInfo(a);
    return { plan_id: i.plan_id, cta_location: i.cta_location, form_location: i.cta_location };
  }

  function checkout(a, checkoutPath) {
    var i = ctaInfo(a);
    var id = eventId('checkout');
    var common = Object.assign({}, i.payload, {
      plan_id: i.plan_id,
      cta_location: i.cta_location,
      checkout_path: checkoutPath,
      landing_variant: variant,
      event_id: id
    });
    send('whop_cta_click', common);

    var completed = false;
    var waiting = null;
    send('begin_checkout', Object.assign({}, common, {
      currency: 'USD',
      value: i.value,
      items: [{
        item_id: i.plan_id,
        item_name: String(i.payload.product || i.plan_id),
        plan_id: i.plan_id,
        price: i.value,
        quantity: 1
      }],
      event_callback: function () {
        completed = true;
        if (waiting) { var w = waiting; waiting = null; w(); }
      },
      event_timeout: 300
    }));
    meta('InitiateCheckout', {
      currency: 'USD',
      value: i.value,
      content_ids: [i.plan_id],
      content_type: 'product',
      contents: [{ id: i.plan_id, quantity: 1, item_price: i.value }],
      num_items: 1,
      checkout_path: checkoutPath
    }, id);

    return function (go) {
      if (!production || completed || typeof window.gtag !== 'function') { go(); return; }
      var timer = window.setTimeout(run, 300);
      function run() {
        window.clearTimeout(timer);
        waiting = null;
        if (started) return;
        started = true;
        go();
      }
      var started = false;
      waiting = run;
    };
  }

  /* Whop can append personal checkout details to the thank-you URL.
     Remove them before Meta Pixel reads the page URL. */
  if (variant === 'thank_you') {
    try {
      if (window.location.search || window.location.hash) {
        window.history.replaceState(window.history.state, '', window.location.pathname);
      }
    } catch (e) {}
  }

  var pageViewId = eventId('pageview');
  if (metaEnabled) {
    var f = window;
    if (!f.fbq) {
      var n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      var t = document.createElement('script');
      t.async = true;
      t.src = 'https://connect.facebook.net/en_US/fbevents.js';
      var first = document.getElementsByTagName('script')[0];
      if (first && first.parentNode) first.parentNode.insertBefore(t, first);
      else document.head.appendChild(t);
    }
    /* Avoid automatic collection of form and button content. */
    f.fbq('set', 'autoConfig', false, META_PIXEL_ID);
    f.fbq('init', META_PIXEL_ID);
  }
  meta('PageView', {}, pageViewId);

  window.mbFunnel = {
    unresolved: unresolved,
    clean: clean,
    setCampaign: setCampaign,
    decorate: decorate,
    send: send,
    lead: lead,
    bind: bind,
    modalParams: modalParams,
    checkout: checkout,
    context: context
  };

  function decorateAll() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="whop.com/checkout/"]'), function (a) {
      var next = decorate(a.href);
      if (next !== a.href) a.href = next;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorateAll);
  else window.setTimeout(decorateAll, 0);

  var sentDepth = {};
  function onScroll() {
    var doc = document.documentElement;
    var body = document.body || doc;
    var height = Math.max(doc.scrollHeight, body.scrollHeight, doc.offsetHeight, body.offsetHeight);
    var viewport = window.innerHeight || doc.clientHeight;
    var top = window.pageYOffset || doc.scrollTop || 0;
    if (height <= 0 || top <= 0) return;
    var percent = Math.min(100, ((top + viewport) / height) * 100);
    if (top + viewport >= height - 2) percent = 100;
    [25, 50, 75, 90].forEach(function (threshold) {
      if (percent >= threshold && !sentDepth[threshold]) {
        sentDepth[threshold] = true;
        send('scroll_depth', { percent_scrolled: threshold });
      }
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });

})();
