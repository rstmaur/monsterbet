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
  try { campaign = JSON.parse(sessionStorage.getItem(STORE) || '{}') || {}; } catch (e) { campaign = {}; }
  var fromUrl = {};
  linkKeys.forEach(function (k) { var v = query.get(k); if (v) fromUrl[k] = v.slice(0, 100); });
  /* Relais de 30 min : sessionStorage ne survit pas au saut navigateur in-app -> navigateur systeme
     que fait la caisse Whop. Fenetre courte expres : au-dela, une visite n appartient plus a l annonce. */
  if (!Object.keys(campaign).length) {
    try {
      var h = JSON.parse(localStorage.getItem(HANDOFF) || 'null');
      if (h && h.t && (Date.now() - h.t) < HANDOFF_MAX_AGE && h.c) campaign = h.c;
    } catch (e) {}
  }
  /* Nouveau contact de campagne -> remplace. URL qui ne porte qu une cle annexe -> complete. */
  if (Object.keys(fromUrl).length) {
    var nouveauContact = ('utm_id' in fromUrl) || ('utm_campaign' in fromUrl) || ('utm_source' in fromUrl);
    campaign = nouveauContact ? fromUrl : Object.assign(campaign, fromUrl);
  }
  if (Object.keys(campaign).length) {
    try { sessionStorage.setItem(STORE, JSON.stringify(campaign)); } catch (e) {}
    try { localStorage.setItem(HANDOFF, JSON.stringify({ t: Date.now(), c: campaign })); } catch (e) {}
  }

  var ref = '(direct)';
  try { if (document.referrer) ref = new URL(document.referrer).origin; } catch (e) {}
  var context = {
    page_path: window.location.pathname,
    utm_id: campaign.utm_id || '(not set)',
    utm_source: campaign.utm_source || '(direct)',
    utm_medium: campaign.utm_medium || '(none)',
    utm_campaign: campaign.utm_campaign || '(not set)',
    utm_content: campaign.utm_content || '(not set)',
    utm_term: campaign.utm_term || '(not set)',
    ad_id: campaign.ad_id || '(not set)',
    referrer: ref
  };

  if (enabled) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', GA);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA);
    document.head.appendChild(s);
  }

  function ctaLocation(a) {
    return a.closest('header') ? 'header'
      : a.closest('.sticky-cta') ? 'mobile_sticky'
      : a.closest('#pricing') ? 'pricing'
      : a.closest('.hero') ? 'hero'
      : a.closest('#demo') ? 'product_demo'
      : a.closest('#tools') ? 'tools'
      : a.closest('#edge-calculator') ? 'edge_calculator'
      : a.closest('#guide-download') ? 'guide_download'
      /* /playoffs/ has sections the homepage does not; without these the
         cta_location custom dimension would read 'other' for half its CTAs. */
      : a.closest('#playoff-board') ? 'playoff_board'
      : a.closest('#what') ? 'what_you_get'
      : a.closest('.final') ? 'final_cta'
      : 'other';
  }
  function label(a) { return a.textContent.replace(/\s+/g, ' ').trim().slice(0, 100); }
  function send(name, params) {
    var payload = Object.assign({}, context, params, { transport_type: 'beacon' });
    if (!enabled) { (window.mbAnalyticsDebug = window.mbAnalyticsDebug || []).push([name, payload]); return; }
    if (typeof gtag === 'function') gtag('event', name, payload);
  }

  /* data-product is e.g. monstergpt_weekly or arbitrage_pro_weekly. */
  function decorateCta(a) {
    if (!a || a.dataset.ctaBound === '1') return a;
    a.dataset.ctaBound = '1';
    var destination = new URL(a.href);
    linkKeys.forEach(function (key) { if (campaign[key]) destination.searchParams.set(key, campaign[key]); });
    a.href = destination.toString();
    a.addEventListener('click', function () {
      var p = String(a.dataset.product || '');
      var cut = p.lastIndexOf('_');
      send('whop_cta_click', {
        product: p,
        product_family: cut > 0 ? p.slice(0, cut) : p,
        billing_period: cut > 0 ? p.slice(cut + 1) : '(not set)',
        cta_label: label(a),
        cta_location: ctaLocation(a),
        destination_path: new URL(a.href).pathname
      });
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
