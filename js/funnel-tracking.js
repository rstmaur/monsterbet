/* Shared MonsterBet checkout funnel, Meta Pixel and scroll tracking. */
(function () {
  'use strict';
  if (window.mbFunnel) return;

  /* Dedicated Meta Pixel "monster" for monsterbet.ai, XENHIVE10.
     Meta Pixel stays disabled if this value is empty. */
  var META_PIXEL_ID = '2068535187154357';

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

  var CONSENT_KEY = 'mb_consent';
  var consent = '';
  try {
    var storedConsent = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || 'null');
    if (storedConsent && (storedConsent.choice === 'granted' || storedConsent.choice === 'denied') &&
        typeof storedConsent.timestamp === 'string') consent = storedConsent.choice;
  } catch (e) {}

  function granted() { return consent === 'granted'; }
  function removeTrackingData() {
    try {
      (document.cookie ? document.cookie.split(';') : []).forEach(function (part) {
        var name = part.split('=')[0].replace(/^\s+|\s+$/g, '');
        if (/^(_ga($|_)|_gid$|_gat($|_)|_gcl_|_fbc$|_fbp$)/.test(name)) {
          var domains = ['', host];
          var bits = host.split('.');
          if (bits.length > 1) domains.push(bits.slice(-2).join('.'));
          domains.forEach(function (d) {
            document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax' +
              (d ? '; Domain=' + d : '') + (window.location.protocol === 'https:' ? '; Secure' : '');
          });
        }
      });
    } catch (e) {}
    ['localStorage', 'sessionStorage'].forEach(function (type) {
      try {
        window[type].removeItem('mb_fbclid');
        window[type].removeItem('mb_fbclid_handoff');
        window[type].removeItem('mb_campaign');
        window[type].removeItem('mb_campaign_handoff');
      } catch (e) {}
    });
  }
  if (!granted()) removeTrackingData();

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
  function captureFbclid() {
  fbclid = '';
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

  }
  if (granted()) captureFbclid();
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
      if (!granted()) {
        parts = parts.filter(function (part) {
          if (part.split('=')[0] === 'fbclid') { changed = true; return false; }
          return true;
        });
      }
      if (granted() && fbclid && u.searchParams.get('fbclid') !== fbclid) {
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
    if (!granted()) return;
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

  var pendingGA = [];
  var gaStarts = [];
  function whenGranted(fn) {
    if (granted()) fn();
    else gaStarts.push(fn);
  }
  function prepareConsentMode() {
    window.dataLayer = window.dataLayer || [];
    var g = window.gtag || function () {};
    if (!window.gtag || !window.__mbGtagReady) {
      g = function () { window.dataLayer.push(arguments); };
      window.gtag = g;
    }
    window['ga-disable-G-5VBBKZWLYL'] = false;
    window.gtag('consent', 'default', {
      ad_storage: 'denied',
      analytics_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    window.gtag('consent', 'update', {
      ad_storage: 'granted',
      analytics_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted'
    });
    window.__mbGtagReady = true;
  }

  function send(name, params) {
    if (!granted()) {
      /* Only the thank-you page's initial view waits for consent.
         Other activity before consent is not recorded. */
      if (consent === '' && name === 'whop_thank_you_view') pendingGA.push([name, params]);
      return;
    }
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
    if (!granted()) return;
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
    if (!granted()) return function (go) { go(); };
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

  var trackingStarted = false;
  function startTracking() {
    if (trackingStarted || !granted()) return;
    trackingStarted = true;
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

    var pending = pendingGA;
    pendingGA = [];
    pending.forEach(function (item) { send(item[0], item[1]); });
  }
  function campaignStorage(type) {
    return {
      getItem: function (key) {
        if (!granted()) return null;
        return window[type].getItem(key);
      },
      setItem: function (key, value) {
        if (granted()) window[type].setItem(key, value);
      },
      removeItem: function (key) {
        if (granted()) window[type].removeItem(key);
      }
    };
  }

  window.mbFunnel = {
    granted: granted,
    whenGranted: whenGranted,
    prepareConsentMode: prepareConsentMode,
    campaignStorage: campaignStorage,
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
    if (!granted()) return;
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


  /* ---- Consent banner ---- */
  startTracking();

  var style = document.createElement('style');
  style.textContent =
    '#mb-consent{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:900;max-width:760px;margin:0 auto;padding:14px 16px;box-sizing:border-box;background:#171023;color:#fff;border:1px solid #8b5cf6;border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,.38);font-family:Inter,Archivo,"Public Sans",Arial,sans-serif;text-align:left;max-height:60vh;overflow:auto}' +
    '#mb-consent *{box-sizing:border-box}' +
    '#mb-consent .mbc-row{display:flex;align-items:center;gap:16px}' +
    '#mb-consent p{margin:0;flex:1;color:#f3edff;font-size:13px;line-height:1.45}' +
    '#mb-consent .mbc-banner-privacy{color:#c4ff43;text-decoration:underline;text-underline-offset:2px;font-weight:700;white-space:nowrap}' +
    '.mbc-privacy{color:inherit;text-decoration:underline;text-underline-offset:2px;font-size:12px}' +
    '#mb-consent .mbc-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:0 0 240px}' +
    '#mb-consent button{min-height:42px;padding:8px 14px;border:1px solid #b69cff;border-radius:9px;background:#6d3df0;color:#fff;font:700 14px Inter,Archivo,"Public Sans",Arial,sans-serif;cursor:pointer}' +
    '#mb-consent button:hover{background:#7c4dff}' +
    '#mb-consent button:focus-visible,.mbc-preferences:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #6d3df0}' +
    '#mb-consent.mbc-above-sticky{bottom:calc(8px + var(--mb-sticky-height,0px))}' +
    'body.mb-consent-pad{padding-bottom:var(--mb-consent-space,0px)!important;scroll-padding-bottom:var(--mb-consent-space,0px)}' +
    'html.mb-consent-open{scroll-padding-bottom:var(--mb-consent-space,0px)}' +
    '.mbc-preferences{display:inline;margin:10px 0 0;padding:2px 0;border:0;background:transparent;color:inherit;font:inherit;font-size:12px;text-decoration:underline;cursor:pointer}' +
    '@media(max-width:600px){#mb-consent{left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));padding:11px 12px}#mb-consent .mbc-row{display:flex;gap:10px}#mb-consent .mbc-actions{grid-template-columns:1fr;margin-top:0;width:88px;flex:0 0 88px;gap:4px}#mb-consent button{min-height:36px;padding:5px 8px;font-size:13px}}';
  document.head.appendChild(style);

  var banner = null;
  var returnFocus = null;
  var stickyObserver = null;
  var consentResizeObserver = null;
  var observedSticky = null;

  function resizeConsent() {
    if (!banner) return;
    var sticky = document.querySelector('.sticky-cta');
    if (sticky && consentResizeObserver && observedSticky !== sticky) {
      consentResizeObserver.observe(sticky);
      observedSticky = sticky;
    }
    var offset = 0;
    if (sticky && sticky.classList.contains('show')) {
      var cs = window.getComputedStyle(sticky);
      if (cs.display !== 'none') {
        offset = Math.ceil(sticky.offsetHeight + (parseFloat(cs.bottom) || 0));
      }
    }
    banner.classList.toggle('mbc-above-sticky', offset > 0);
    document.documentElement.style.setProperty('--mb-sticky-height', offset + 'px');
    var height = Math.ceil(banner.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--mb-consent-space', (height + 24 + offset) + 'px');
  }
  function hideBanner() {
    if (stickyObserver) stickyObserver.disconnect();
    if (consentResizeObserver) consentResizeObserver.disconnect();
    stickyObserver = null;
    consentResizeObserver = null;
    observedSticky = null;
    document.documentElement.style.removeProperty('--mb-sticky-height');
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
    document.documentElement.classList.remove('mb-consent-open');
    if (document.body) document.body.classList.remove('mb-consent-pad');
    document.documentElement.style.removeProperty('--mb-consent-space');
  }

  function saveChoice(choice) {
    consent = choice;
    try {
      window.localStorage.setItem(CONSENT_KEY, JSON.stringify({
        choice: choice,
        timestamp: new Date().toISOString()
      }));
    } catch (e) {}
  }

  function activate() {
    captureFbclid();
    if (campaign && Object.keys(campaign).length) {
      storeSet('sessionStorage', 'mb_campaign', campaign);
      if (hasCampaignUrl()) {
        storeSet('localStorage', 'mb_campaign_handoff', { t: now, c: campaign });
      } else {
        var existingHandoff = storeGet('localStorage', 'mb_campaign_handoff');
        if (!existingHandoff || Date.now() - existingHandoff.t >= 1800000) {
          storeSet('localStorage', 'mb_campaign_handoff', { t: now, c: campaign });
        }
      }
    }
    var starts = gaStarts;
    gaStarts = [];
    starts.forEach(function (fn) {
      try { fn(); } catch (e) {}
    });
    startTracking();
    decorateAll();
  }
  function hasCampaignUrl() {
    return KEYS.some(function (k) { return !!query.get(k); });
  }

  function stopTracking(reload) {
    pendingGA = [];
    fbclid = '';
    window['ga-disable-G-5VBBKZWLYL'] = true;
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('consent', 'update', {
          ad_storage: 'denied',
          analytics_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied'
        });
      }
      if (typeof window.fbq === 'function') window.fbq('consent', 'revoke');
    } catch (e) {}
    removeTrackingData();
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="whop.com/checkout/"]'), function (a) {
      var next = decorate(a.href);
      if (next !== a.href) a.href = next;
    });
    /* Reload to unload tracking scripts that already ran. */
    if (reload && trackingStarted) {
      if (!persistedConsent()) return;
      window.location.reload();
    }
  }
  function persistedConsent() {
    try {
      var v = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || 'null');
      return !!v && v.choice === consent;
    } catch (e) { return false; }
  }

  function choose(choice) {
    var previous = consent;
    saveChoice(choice);
    hideBanner();
    if (returnFocus && returnFocus.focus) {
      try { returnFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    returnFocus = null;
    if (choice === 'granted') {
      if (!trackingStarted) activate();
    } else {
      stopTracking(previous === 'granted');
    }
  }

  var english = !/^fr(?:-|$)/.test(String(document.documentElement.lang || '').toLowerCase());
  var privacyPath = english ? '/privacy/' : '/confidentialite/';
  var privacyLabel = english ? 'Privacy Policy' : 'Politique de confidentialité';

  function showBanner(reopened) {
    if (banner || !document.body) return;
    returnFocus = reopened ? document.activeElement : null;
    banner = document.createElement('div');
    banner.id = 'mb-consent';
    banner.lang = english ? 'en' : 'fr';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', english ? 'Cookie preferences' : 'Préférences cookies');

    var row = document.createElement('div');
    row.className = 'mbc-row';
    var text = document.createElement('p');
    text.textContent = english ? 'We use cookies for analytics and ads.' :
      'Nous utilisons des cookies de Google Analytics et de Meta pour mesurer l’audience et nos publicités. Vous pouvez utiliser le site quel que soit votre choix.';
    var privacy = document.createElement('a');
    privacy.href = privacyPath;
    privacy.className = 'mbc-banner-privacy';
    privacy.lang = english ? 'en' : 'fr';
    privacy.textContent = privacyLabel;
    text.appendChild(document.createTextNode(' '));
    text.appendChild(privacy);
    var actions = document.createElement('div');
    actions.className = 'mbc-actions';

    [[english ? 'Decline' : 'Refuser', 'denied'], [english ? 'Accept' : 'Accepter', 'granted']].forEach(function (item) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = item[0];
      button.setAttribute('data-consent', item[1]);
      button.addEventListener('click', function () { choose(item[1]); });
      actions.appendChild(button);
    });
    row.appendChild(text);
    row.appendChild(actions);
    banner.appendChild(row);
    document.body.appendChild(banner);
    document.documentElement.classList.add('mb-consent-open');
    document.body.classList.add('mb-consent-pad');
    if (window.MutationObserver) {
      stickyObserver = new MutationObserver(function (changes) {
        if (changes.some(function (change) {
          return change.type === 'attributes'
            ? change.target.classList && change.target.classList.contains('sticky-cta')
            : Array.prototype.some.call(change.addedNodes, function (node) {
                return node.nodeType === 1 && (node.matches('.sticky-cta') || node.querySelector('.sticky-cta'));
              }) || Array.prototype.some.call(change.removedNodes, function (node) {
                return node.nodeType === 1 && (node.matches('.sticky-cta') || node.querySelector('.sticky-cta'));
              });
        })) resizeConsent();
      });
      stickyObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    if (window.ResizeObserver) {
      consentResizeObserver = new ResizeObserver(resizeConsent);
      consentResizeObserver.observe(banner);
    }
    resizeConsent();
    if (reopened) actions.querySelector('button').focus({ preventScroll: true });
  }

  function mountConsent() {
    var footer = document.querySelector('footer');
    var wrap = document.createElement('p');
    wrap.style.margin = '12px 0 0';
    var pref = document.createElement('button');
    pref.type = 'button';
    pref.className = 'mbc-preferences';
    pref.lang = english ? 'en' : 'fr';
    pref.textContent = english ? 'Cookie preferences' : 'Préférences cookies';
    pref.style.margin = '0';
    pref.addEventListener('click', function () { showBanner(true); });
    var links = footer ? footer.querySelectorAll('.mbc-privacy') : [];
    if (links.length) {
      var firstLink = links[0];
      var parent = firstLink.parentNode;
      while (parent.firstChild) wrap.appendChild(parent.firstChild);
      parent.parentNode.removeChild(parent);
      wrap.appendChild(document.createTextNode(' · '));
    } else {
      var fallback = document.createElement('a');
      fallback.href = privacyPath;
      fallback.className = 'mbc-privacy';
      fallback.textContent = privacyLabel;
      wrap.appendChild(fallback);
      wrap.appendChild(document.createTextNode(' · '));
    }
    wrap.appendChild(pref);
    if (footer) (footer.querySelector('.wrap') || footer).appendChild(wrap);
    else if (document.body) document.body.appendChild(wrap);
    if (!consent) showBanner(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountConsent);
  else window.setTimeout(mountConsent, 0);
  window.addEventListener('resize', resizeConsent);

  window.addEventListener('storage', function (e) {
    if (e.key !== CONSENT_KEY) return;
    var next = '';
    try {
      var value = JSON.parse(e.newValue || 'null');
      if (value && (value.choice === 'granted' || value.choice === 'denied')) next = value.choice;
    } catch (err) {}
    if (next === consent) return;
    var previous = consent;
    consent = next;
    hideBanner();
    if (next === 'granted') {
      if (!trackingStarted) activate();
    } else {
      stopTracking(previous === 'granted');
      if (!next) showBanner(false);
    }
  });
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    try {
      var v = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || 'null');
      var current = v && v.choice ? v.choice : '';
      if (current !== consent) {
        consent = current;
        if (trackingStarted && current !== 'granted') stopTracking(false);
        window.location.reload();
      }
    } catch (err) {}
  });
})();
