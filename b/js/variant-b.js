/* MonsterBet Variant B (v2 Catalog) — Enriched GA4 Tracking + Interactive 2-Tier Comparator + Mini Edge Check */
(function () {
  'use strict';

  /* ── 1. GA4 + UTM + ad_id + Whop CTA tracking ── */
  var GA = 'G-5VBBKZWLYL';
  var LANDING_VARIANT = 'variant_b';
  var host = location.hostname;
  var production = host === 'monsterbet.ai' || host === 'www.monsterbet.ai';
  var enabled = production && /^G-[A-Z0-9]+$/i.test(GA);
  var query = new URLSearchParams(location.search);
  var ref = '(direct)';
  try { if (document.referrer) ref = new URL(document.referrer).origin; } catch (e) {}

  var campaignKeys = ['utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var linkKeys = campaignKeys.concat(['ad_id']);
  var STORE = 'mb_campaign';
  var HANDOFF = 'mb_campaign_handoff';
  var HANDOFF_MAX_AGE = 1800000; /* 30 min */
  var campaign = {};
  var fromUrl = {};
  var handoffTs = null;
  try { campaign = JSON.parse((window.mbFunnel?window.mbFunnel.campaignStorage('sessionStorage'):sessionStorage).getItem(STORE) || '{}') || {}; } catch (e) { campaign = {}; }
  linkKeys.forEach(function (k) {
    var v = query.get(k);
    if (v) fromUrl[k] = v.slice(0, 100);
  });
  /* Relais de 30 min : sessionStorage ne survit pas au saut navigateur in-app -> navigateur systeme.
     Horodatage fixe a la capture initiale : une visite directe ne prolonge jamais la fenetre. */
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

  var context = {
    page_path: location.pathname,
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

  function send(name, params) {
    var payload = Object.assign({}, context, params, { transport_type: 'beacon' });
    if (!enabled) {
      (window.mbAnalyticsDebug = window.mbAnalyticsDebug || []).push([name, payload]);
      return;
    }
    if (typeof gtag === 'function') gtag('event', name, payload);
  }

  function label(a) {
    return (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  }

  function ctaLocation(a) {
    if (a.dataset.ctaLocation) return a.dataset.ctaLocation;
    return a.closest('header') ? 'header'
      : a.closest('.sticky-cta') ? 'mobile_sticky'
      : a.closest('#pricing') ? 'pricing'
      : a.closest('.hero') ? 'hero'
      : a.closest('#workflow') ? 'product_demo'
      : a.closest('#proof') ? 'edge_calculator'
      : a.closest('#tools') ? 'tools'
      : a.closest('.final') ? 'final_cta'
      : 'other';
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

  function decorateUrl(href) {
    var destination = new URL(href, location.href);
    /* Always ensure affiliate attribution is intact */
    if (!destination.searchParams.get('a')) destination.searchParams.set('a', 'xentraffic');
    linkKeys.forEach(function (key) {
      if (campaign[key]) destination.searchParams.set(key, campaign[key]);
    });
    if (window.mbFunnel) destination = new URL(window.mbFunnel.decorate(destination.toString()));
    return prefillEmail(destination.toString());
  }

  function bindCheckout(a, getPayload) {
    if (window.mbFunnel) window.mbFunnel.bind(a, getPayload, send);
    else a.addEventListener('click', function () { send('whop_cta_click', getPayload()); });
  }

  function decorateCta(a) {
    if (!a || a.dataset.ctaBound === '1') return a;
    a.dataset.ctaBound = '1';
    a.href = decorateUrl(a.href);
    bindPrefill(a);
    bindCheckout(a, function () {
      var priceNum = parseFloat(a.dataset.price || '0');
      return {
        product: String(a.dataset.product || '(not set)'),
        plan_id: String(a.dataset.planId || '(not set)'),
        billing_period: String(a.dataset.billingPeriod || '(not set)'),
        price: isNaN(priceNum) ? 0 : priceNum,
        currency: String(a.dataset.currency || 'USD'),
        cta_label: label(a),
        cta_location: ctaLocation(a),
        landing_variant: LANDING_VARIANT,
        destination_path: new URL(a.href).pathname
      };
    });
    return a;
  }

  document.querySelectorAll('a[data-plan-id]').forEach(decorateCta);

  document.querySelectorAll('a[href$=".pdf"]').forEach(function (a) {
    if (a.dataset.pdfBound === '1') return;
    a.dataset.pdfBound = '1';
    a.addEventListener('click', function () {
      var url = new URL(a.href, location.href);
      send('guide_pdf_download', {
        file_name: url.pathname.split('/').pop(),
        link_url: url.pathname,
        cta_label: label(a),
        cta_location: ctaLocation(a),
        landing_variant: LANDING_VARIANT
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
        cta_location: ctaLocation(a),
        landing_variant: LANDING_VARIANT
      });
    });
  });

  /* ── 2. Interactive 2-Tier Comparator (MonsterGPT vs Monster Pro across Weekly / Monthly / Yearly) ── */
  var catalog = {
    weekly: {
      mgpt: {
        planId: 'plan_zRyg7Gq4PH7X6',
        price: 27,
        priceText: '$27',
        unit: '/ week',
        strike: '',
        savings: 'Lowest upfront commitment',
        credits: '100 credits / week',
        equiv: 'Billed $27 USD weekly · resets every renewal',
        cta: 'Continue to Whop — $27/wk',
        href: 'https://whop.com/checkout/plan_zRyg7Gq4PH7X6/?a=xentraffic'
      },
      mpro: {
        planId: 'plan_quUMZmvJYh8Zu',
        price: 90,
        priceText: '$90',
        unit: '/ week',
        strike: '',
        savings: '5× credits + Prop Firm access',
        credits: '500 credits / week',
        equiv: 'Billed $90 USD weekly · resets every renewal',
        cta: 'Continue to Whop — $90/wk',
        href: 'https://whop.com/checkout/plan_quUMZmvJYh8Zu/?a=xentraffic'
      }
    },
    monthly: {
      mgpt: {
        planId: 'plan_chjd7TzIFvcQA',
        price: 77,
        priceText: '$77',
        unit: '/ month',
        strike: '$116',
        savings: 'Save 34% vs. weekly (~$17.77/wk)',
        credits: '400 credits / month',
        equiv: 'Billed $77 USD monthly · resets every renewal',
        cta: 'Continue to Whop — $77/mo',
        href: 'https://whop.com/checkout/plan_chjd7TzIFvcQA/?a=xentraffic'
      },
      mpro: {
        planId: 'plan_kzlFQg0cGQdWn',
        price: 300,
        priceText: '$300',
        unit: '/ month',
        strike: '$386',
        savings: 'Save 22% vs. weekly (~$69.23/wk)',
        credits: '2,000 credits / month',
        equiv: 'Billed $300 USD monthly · resets every renewal',
        cta: 'Continue to Whop — $300/mo',
        href: 'https://whop.com/checkout/plan_kzlFQg0cGQdWn/?a=xentraffic'
      }
    },
    yearly: {
      mgpt: {
        planId: 'plan_8eY2DlEFfTFnW',
        price: 770,
        priceText: '$770',
        unit: '/ year',
        strike: '$1,408',
        savings: 'Save 45% vs. weekly (~$14.81/wk)',
        credits: '4,800 credits / year',
        equiv: 'Billed $770 USD yearly · $154 less than 12× monthly',
        cta: 'Continue to Whop — $770/yr',
        href: 'https://whop.com/checkout/plan_8eY2DlEFfTFnW/?a=xentraffic'
      },
      mpro: {
        planId: 'plan_1q8i0KM5ieJQ1',
        price: 3000,
        priceText: '$3,000',
        unit: '/ year',
        strike: '$4,693',
        savings: 'Save 36% vs. weekly (~$57.69/wk)',
        credits: '24,000 credits / year',
        equiv: 'Billed $3,000 USD yearly · $600 less than 12× monthly',
        cta: 'Continue to Whop — $3,000/yr',
        href: 'https://whop.com/checkout/plan_1q8i0KM5ieJQ1/?a=xentraffic'
      }
    }
  };

  var tabs = document.querySelectorAll('.bill-tab');
  function applyPeriod(period) {
    var row = catalog[period];
    if (!row) return;
    tabs.forEach(function (t) {
      var active = t.dataset.period === period;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    ['mgpt', 'mpro'].forEach(function (tier) {
      var d = row[tier];
      var elPrice = document.getElementById(tier + 'Price');
      var elUnit = document.getElementById(tier + 'Unit');
      var elStrike = document.getElementById(tier + 'Strike');
      var elSave = document.getElementById(tier + 'Save');
      var elCredits = document.getElementById(tier + 'Credits');
      var elEquiv = document.getElementById(tier + 'Equiv');
      var elCta = document.getElementById(tier + 'Cta');
      if (!elCta) return;
      elPrice.textContent = d.priceText;
      elUnit.textContent = d.unit;
      elStrike.textContent = d.strike;
      elStrike.style.display = d.strike ? 'inline' : 'none';
      elSave.textContent = d.savings;
      elCredits.textContent = d.credits;
      elEquiv.textContent = d.equiv;
      elCta.textContent = d.cta;
      elCta.dataset.planId = d.planId;
      elCta.dataset.billingPeriod = period;
      elCta.dataset.price = String(d.price);
      elCta.href = decorateUrl(d.href);
    });
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      applyPeriod(t.dataset.period);
    });
  });

  /* ── 3. Interactive 15-Second Mini Edge Check (exact formula from js/edge-calculator.js) ── */
  var inA = document.getElementById('mcSideA');
  var inB = document.getElementById('mcSideB');
  var inFee = document.getElementById('mcFee');
  var outCost = document.getElementById('mcCost');
  var outGross = document.getElementById('mcGross');
  var outNet = document.getElementById('mcNet');
  var outProfit = document.getElementById('mcProfit');
  var outStatus = document.getElementById('mcStatus');

  function updateMiniCalc() {
    if (!inA || !inB || !inFee) return;
    var a = parseFloat(inA.value);
    var b = parseFloat(inB.value);
    var feePct = parseFloat(inFee.value);
    if (!(a > 0 && a < 100 && b > 0 && b < 100 && feePct >= 0 && feePct < 50)) {
      outCost.textContent = '—';
      outGross.textContent = '—';
      outNet.textContent = '—';
      outProfit.textContent = '—';
      outStatus.textContent = 'Enter prices between 1¢ and 99¢ and a valid fee %.';
      outStatus.className = 'mc-status warn';
      return;
    }
    var pA = a / 100, pB = b / 100, f = feePct / 100;
    var grossCost = pA + pB;
    var netCost = pA * (1 + f) + pB * (1 + f);
    var grossEdge = ((1 - grossCost) / grossCost) * 100;
    var netEdge = ((1 - netCost) / netCost) * 100;
    var profitOn100 = 100 * (netEdge / 100);

    outCost.textContent = '$' + netCost.toFixed(4);
    outGross.textContent = (grossEdge >= 0 ? '+' : '') + grossEdge.toFixed(2) + '%';
    outNet.textContent = (netEdge >= 0 ? '+' : '') + netEdge.toFixed(2) + '%';
    outProfit.textContent = (profitOn100 >= 0 ? '+$' : '-$') + Math.abs(profitOn100).toFixed(2);

    if (netEdge > 0) {
      outStatus.textContent = 'Theoretical net edge after fees — only if both sides fill at these exact prices.';
      outStatus.className = 'mc-status good';
    } else {
      outStatus.textContent = 'No net edge after fees. Fees or combined price erase the quoted gap.';
      outStatus.className = 'mc-status warn';
    }
  }
  [inA, inB, inFee].forEach(function (el) { if (el) el.addEventListener('input', updateMiniCalc); });
  updateMiniCalc();

  /* ── 4. Smart Mobile Sticky Bar: hide over Hero AND over Pricing ── */
  var bar = document.getElementById('stickyCta');
  var hero = document.getElementById('hero');
  var pricing = document.getElementById('pricing');
  if (bar && hero && 'IntersectionObserver' in window) {
    var heroVisible = true;
    var pricingVisible = false;
    function syncBar() { bar.classList.toggle('show', !heroVisible && !pricingVisible); }
    new IntersectionObserver(function (es) { heroVisible = es[0].isIntersecting; syncBar(); }, { rootMargin: '-56px 0px 0px 0px' }).observe(hero);
    if (pricing) {
      new IntersectionObserver(function (es) { pricingVisible = es[0].isIntersecting; syncBar(); }, { threshold: 0.12 }).observe(pricing);
    }
  }

  /* ── 5. Interactive Product Preview Tabs (each tab selection measured once per page load) ── */
  var demoTabs = document.querySelectorAll('.demo-tab');
  var demoPanels = document.querySelectorAll('.demo-panel');
  var reportedTabs = {};
  demoTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.dataset.demo;
      demoTabs.forEach(function (t) {
        var on = t.dataset.demo === target;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      demoPanels.forEach(function (p) {
        p.classList.toggle('active', p.dataset.demoPanel === target);
      });
      /* Only a user selection is measured; the default tab shown on load is not.
         Repeat selections of the same tab in the same page load are not re-sent. */
      if (target && !reportedTabs[target]) {
        reportedTabs[target] = true;
        send('demo_tab_select', {
          tab_id: String(target),
          tab_label: (btn.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
          cta_location: 'product_preview'
        });
      }
    });
  });

  /* ── 6. Tap-to-enlarge preview screenshots (lightbox) ── */
  var lightbox = document.getElementById('demoLightbox');
  var lightboxImg = document.getElementById('demoLightboxImg');
  var lightboxClose = document.getElementById('demoLightboxClose');
  var lastZoomTrigger = null;
  function openLightbox(trigger) {
    var img = trigger.querySelector('img');
    if (!lightbox || !lightboxImg || !img) return;
    lastZoomTrigger = trigger;
    lightboxImg.src = img.currentSrc || img.src;
    lightboxImg.alt = img.alt || '';
    lightbox.classList.remove('zoomed');
    lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    if (lightboxClose) lightboxClose.focus();
  }
  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    lightbox.classList.remove('zoomed');
    document.body.classList.remove('lightbox-open');
    if (lightboxImg) lightboxImg.removeAttribute('src');
    if (lastZoomTrigger && lastZoomTrigger.focus) lastZoomTrigger.focus();
  }
  document.querySelectorAll('[data-zoom]').forEach(function (trigger) {
    trigger.addEventListener('click', function () { openLightbox(trigger); });
  });
  if (lightbox) {
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) closeLightbox();
    });
    if (lightboxImg) {
      lightboxImg.addEventListener('click', function () { lightbox.classList.toggle('zoomed'); });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') closeLightbox();
    });
  }
})();
