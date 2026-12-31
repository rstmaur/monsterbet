/* Shared Whop CTA decoration + GA4 for the tool pages (/edge-calculator/, /verify-an-edge/).
   Same measurement ID, event names and parameters as the landing page (index.html). */
(function () {
  'use strict';
  var GA = 'G-5VBBKZWLYL'; /* Monsterbet.ai web stream, same ID as index.html */
  var query = new URLSearchParams(window.location.search);
  /* Real GA4 only on the production hosts. Local copies, previews and tests
     never load gtag.js and never send: events go to window.mbAnalyticsDebug. */
  var host = window.location.hostname;
  var production = host === 'monsterbet.ai' || host === 'www.monsterbet.ai';
  var enabled = production && /^G-[A-Z0-9]+$/i.test(GA);
  var campaignKeys = ['utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var linkKeys = campaignKeys.concat(['ad_id']); /* appended to every Whop link */
  var STORE = 'mb_campaign';
  var HANDOFF = 'mb_campaign_handoff';
  var HANDOFF_MAX_AGE = 1800000; /* 30 min */

  /* Keep the ad's UTMs for the whole visit, so a visitor who lands on the
     homepage and then opens a tool page still carries them to Whop. */
  var campaign = {};
  var handoffTs = null;
  try { campaign = JSON.parse((window.mbFunnel?window.mbFunnel.campaignStorage('sessionStorage'):sessionStorage).getItem(STORE) || '{}') || {}; } catch (e) { campaign = {}; }
  var fromUrl = {};
  linkKeys.forEach(function (k) { var v = query.get(k); if (v) fromUrl[k] = v.slice(0, 100); });
  /* Relais de 30 min : sessionStorage ne survit pas au saut navigateur in-app -> navigateur systeme
     que fait la caisse Whop. Fenetre fixe a la capture initiale : une visite directe ne la prolonge jamais. */
  try {
    var h = JSON.parse((window.mbFunnel?window.mbFunnel.campaignStorage('localStorage'):localStorage).getItem(HANDOFF) || 'null');
    if (h && h.t && (Date.now() - h.t) < HANDOFF_MAX_AGE && h.c) {
      /* Multi-onglets : localStorage est partage entre onglets. On ne reprend l horodatage du
         relais que si la session de CET onglet est vide ou porte la meme campagne que le relais.
         Sinon un autre onglet a ecrit une autre campagne : cet onglet ne doit ni heriter de son
         horodatage ni reecrire son relais lors d une navigation ad_id seul. */
      var sessionEmpty = !Object.keys(campaign).length;
      var sameAsHandoff = linkKeys.every(function (k) { return (campaign[k] || undefined) === (h.c[k] || undefined); });
      if (sessionEmpty || sameAsHandoff) handoffTs = h.t;
      if (sessionEmpty) campaign = Object.assign({}, h.c);
    } else if (h) {
      (window.mbFunnel?window.mbFunnel.campaignStorage('localStorage'):localStorage).removeItem(HANDOFF);
    }
  } catch (e) {}
  /* Nouveau contact de campagne -> remplace. URL qui ne porte qu une cle annexe -> complete. */
  var hasUrl = Object.keys(fromUrl).length > 0;
  var nouveauContact = false;
  if (hasUrl) {
    nouveauContact = ('utm_id' in fromUrl) || ('utm_campaign' in fromUrl) || ('utm_source' in fromUrl);
    campaign = nouveauContact ? fromUrl : Object.assign({}, campaign, fromUrl);
  }
  if (window.mbFunnel) {
    var cleanedCampaign = window.mbFunnel.clean(campaign);
    if (nouveauContact && !Object.keys(cleanedCampaign).length) {
      try { (window.mbFunnel?window.mbFunnel.campaignStorage('sessionStorage'):sessionStorage).removeItem(STORE); (window.mbFunnel?window.mbFunnel.campaignStorage('localStorage'):localStorage).removeItem(HANDOFF); } catch (e) {}
    }
    campaign = cleanedCampaign;
    window.mbFunnel.setCampaign(campaign);
  }
  if (Object.keys(campaign).length) {
    try { (window.mbFunnel?window.mbFunnel.campaignStorage('sessionStorage'):sessionStorage).setItem(STORE, JSON.stringify(campaign)); } catch (e) {}
    /* Une URL rejouée ne doit ni remplacer ni prolonger le relais partagé. */
    var perf = window.performance;
    var nav = perf && perf.getEntriesByType && perf.getEntriesByType('navigation')[0];
    var replay = nav && (nav.type === 'reload' || nav.type === 'back_forward');
    if (hasUrl && !replay) {
      /* Un nouveau contact de campagne ouvre une nouvelle fenetre de 30 min.
         Une cle annexe (ad_id seul) ne met a jour le relais que s il est encore actif,
         en gardant son horodatage initial ; elle ne ressuscite jamais un relais expire. */
      if (nouveauContact) {
        try { (window.mbFunnel?window.mbFunnel.campaignStorage('localStorage'):localStorage).setItem(HANDOFF, JSON.stringify({ t: Date.now(), c: campaign })); } catch (e) {}
      } else if (handoffTs) {
        try { (window.mbFunnel?window.mbFunnel.campaignStorage('localStorage'):localStorage).setItem(HANDOFF, JSON.stringify({ t: handoffTs, c: campaign })); } catch (e) {}
      }
    }
  }

  var PLAN_PRICES = {
    plan_zRyg7Gq4PH7X6: 27,
    plan_chjd7TzIFvcQA: 77,
    plan_8eY2DlEFfTFnW: 770,
    plan_quUMZmvJYh8Zu: 90,
    plan_kzlFQg0cGQdWn: 300,
    plan_1q8i0KM5ieJQ1: 3000,
    plan_doi8pWTmGnEFr: 34,
    plan_W6g9YbKpUMMMA: 27,
    plan_Ry7eiiyN731pS: 77,
    plan_H6s6AeCBGTVY1: 770
  };
  function resolveLandingVariant() {
    var pth = String(window.location.pathname || '').replace(/^\/+|\/+$/g, '');
    if (pth === 'edge-calculator') return 'tool_edge_calculator';
    if (pth === 'verify-an-edge') return 'tool_verify_an_edge';
    return pth ? 'tool_' + pth.replace(/[^a-z0-9]+/gi, '_').toLowerCase() : 'tool';
  }
  var LANDING_VARIANT = resolveLandingVariant();

  var ref = '(direct)';
  try { if (document.referrer) ref = new URL(document.referrer).origin; } catch (e) {}
  var context = {
    page_path: window.location.pathname,
    landing_variant: LANDING_VARIANT,
    utm_id: campaign.utm_id || '(not set)',
    utm_source: campaign.utm_source || '(direct)',
    utm_medium: campaign.utm_medium || '(none)',
    utm_campaign: campaign.utm_campaign || '(not set)',
    utm_content: campaign.utm_content || '(not set)',
    utm_term: campaign.utm_term || '(not set)',
    ad_id: campaign.ad_id || '(not set)',
    referrer: ref
  };

  if(enabled){var startConsentedGA=function(){
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    window.mbFunnel && window.mbFunnel.prepareConsentMode();
    gtag('js', new Date());
    gtag('config', GA);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA);
    document.head.appendChild(s);
  };if(window.mbFunnel)window.mbFunnel.whenGranted(startConsentedGA);}

  function ctaLocation(a) {
    return a.closest('header') ? 'header'
      : a.closest('.sticky-cta') ? 'mobile_sticky'
      : a.closest('#pricing') ? 'pricing'
      : a.closest('.hero') ? 'hero'
      : a.closest('#demo') ? 'product_demo'
      : a.closest('#tools') ? 'tools'
      : a.closest('#edge-calculator') ? 'edge_calculator'
      : a.closest('#guide-download') ? 'guide_download'
      : a.closest('.final') ? 'final_cta'
      : 'other';
  }
  function label(a) { return a.textContent.replace(/\s+/g, ' ').trim().slice(0, 100); }
  function send(name, params) {
    var payload = Object.assign({}, context, params, { transport_type: 'beacon' });
    if (!enabled) { (window.mbAnalyticsDebug = window.mbAnalyticsDebug || []).push([name, payload]); return; }
    if (typeof gtag === 'function') gtag('event', name, payload);
  }

  /* Checkout email prefill. Saved by js/guide-signup.js only after a successful
     guide signup. The email is editable at checkout and is never sent to GA4. */
  var signupEmail = '';
  function validPrefillEmail(value) {
    var v = String(value || '').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254;
  }
  function savedEmail() {
    var stored = '';
    try { stored = String(localStorage.getItem('mb_guide_email') || '').trim(); } catch (e) {}
    var v = signupEmail || stored;
    return validPrefillEmail(v) ? v : '';
  }
  function prefillEmail(href) {
    var email = savedEmail();
    if (!email) return href;
    try {
      var u = new URL(href, window.location.href);
      if (u.protocol !== 'https:' || (u.hostname !== 'whop.com' && u.hostname !== 'www.whop.com')
          || u.pathname.indexOf('/checkout/') !== 0) return href;
      var full = u.toString();
      var hashAt = full.indexOf('#');
      var hash = hashAt === -1 ? '' : full.slice(hashAt);
      var rest = hashAt === -1 ? full : full.slice(0, hashAt);
      var qAt = rest.indexOf('?');
      var pathPart = qAt === -1 ? rest : rest.slice(0, qAt);
      var queryPart = qAt === -1 ? '' : rest.slice(qAt + 1);
      var kept = queryPart ? queryPart.split('&').filter(function (part) {
        if (!part) return false;
        var key = part.split('=')[0];
        try { key = decodeURIComponent(key.replace(/\+/g, ' ')); } catch (e) {}
        return key !== 'email';
      }) : [];
      kept.push('email=' + encodeURIComponent(email));
      return pathPart + '?' + kept.join('&') + hash;
    } catch (e) { return href; }
  }
  var prefillLinks = [];
  function refreshPrefill() {
    prefillLinks.forEach(function (a) {
      var next = prefillEmail(a.href);
      if (next !== a.href) a.href = next;
    });
  }
  function bindPrefill(a) {
    prefillLinks.push(a);
    var next = prefillEmail(a.href);
    if (next !== a.href) a.href = next;
    ['click', 'auxclick', 'contextmenu'].forEach(function (type) {
      a.addEventListener(type, function () {
        var updated = prefillEmail(a.href);
        if (updated !== a.href) a.href = updated;
      });
    });
  }
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('mb:guide-email', function (ev) {
      var value = ev && typeof ev.detail === 'string' ? ev.detail.trim() : '';
      if (validPrefillEmail(value)) signupEmail = value;
      refreshPrefill();
    });
    window.addEventListener('storage', function (ev) {
      if (!ev || !ev.key || ev.key === 'mb_guide_email') {
        signupEmail = '';
        refreshPrefill();
      }
    });
    window.addEventListener('pageshow', refreshPrefill);
  }

  /* data-product is e.g. monstergpt_weekly or arbitrage_pro_weekly. */
  function bindCheckout(a, getPayload) {
    if (window.mbFunnel) window.mbFunnel.bind(a, getPayload, send);
    else a.addEventListener('click', function () { send('whop_cta_click', getPayload()); });
  }

  function decorateCta(a) {
    if (!a || a.dataset.ctaBound === '1') return a;
    a.dataset.ctaBound = '1';
    var destination = new URL(a.href);
    linkKeys.forEach(function (key) { if (campaign[key]) destination.searchParams.set(key, campaign[key]); });
    a.href = window.mbFunnel ? window.mbFunnel.decorate(destination.toString()) : destination.toString();
    bindPrefill(a);
    bindCheckout(a, function () {
      var p = String(a.dataset.product || '');
      var cut = p.lastIndexOf('_');
      var destPath = new URL(a.href).pathname;
      var m = destPath.match(/\/checkout\/(plan_[^/]+)/);
      var planId = String(a.dataset.planId || (m ? m[1] : '(not set)'));
      var rawPrice = a.dataset.price !== undefined && a.dataset.price !== '' ? parseFloat(a.dataset.price) : PLAN_PRICES[planId];
      var priceNum = (typeof rawPrice === 'number' && !isNaN(rawPrice)) ? rawPrice : 0;
      return {
        product: p,
        product_family: cut > 0 ? p.slice(0, cut) : p,
        plan_id: planId,
        billing_period: String(a.dataset.billingPeriod || (cut > 0 ? p.slice(cut + 1) : '(not set)')),
        price: priceNum,
        currency: String(a.dataset.currency || 'USD'),
        cta_label: label(a),
        cta_location: ctaLocation(a),
        landing_variant: LANDING_VARIANT,
        destination_path: destPath
      };
    });
    return a;
  }
  document.querySelectorAll('a[data-product]').forEach(decorateCta);

  /* One listener per link, so a second pass of this script cannot double-count a click. */
  document.querySelectorAll('a[href$=".pdf"]').forEach(function (a) {
    if (a.dataset.pdfBound === '1') return;
    a.dataset.pdfBound = '1';
    a.addEventListener('click', function () {
      var url = new URL(a.href, window.location.href);
      send('guide_pdf_download', {
        file_name: url.pathname.split('/').pop(),
        link_url: url.pathname,
        cta_label: label(a),
        cta_location: ctaLocation(a)
      });
    });
  });

  document.querySelectorAll('a[href^="/edge-calculator/"],a[href^="/verify-an-edge/"]').forEach(function (a) {
    if (a.dataset.toolBound === '1') return;
    a.dataset.toolBound = '1';
    a.addEventListener('click', function () {
      var href = a.getAttribute('href') || '';
      send('tool_link_click', {
        tool: href.indexOf('/edge-calculator/') === 0 ? 'edge_calculator' : 'verify_an_edge_guide',
        cta_label: label(a),
        cta_location: ctaLocation(a)
      });
    });
  });
})();
