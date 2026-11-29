/* Shared Whop CTA decoration + optional GA4, same rules as the landing page. */
(function () {
  'use strict';
  var params = new URLSearchParams(window.location.search);
  var host = window.location.hostname;
  var enabled = host === 'monsterbet.ai' || host === 'www.monsterbet.ai' || params.get('qa_analytics') === '1';
  var GA = 'G-Q0M3Q5M1GZ';
  var campaign = params.get('utm_campaign') || 'direct';
  var context = { page_location: window.location.href, page_title: document.title, utm_campaign: campaign };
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
  var campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  function ctaLocation(a) {
    return a.closest('header') ? 'header'
      : a.closest('.sticky-cta') ? 'mobile_sticky'
      : a.closest('#pricing') ? 'pricing'
      : a.closest('.hero') ? 'hero'
      : a.closest('#demo') ? 'product_demo'
      : a.closest('#tools') ? 'tools'
      : a.closest('#edge-calculator') ? 'edge_calculator'
      : a.closest('#guide-signup') ? 'guide'
      : a.closest('.final') ? 'final_cta'
      : 'other';
  }
  function decorateCta(a) {
    if (!a || a.dataset.ctaBound === '1') return a;
    a.dataset.ctaBound = '1';
    var destination = new URL(a.href);
    campaignKeys.forEach(function (key) {
      if (params.has(key) && params.get(key)) destination.searchParams.set(key, params.get(key));
    });
    a.href = destination.toString();
    a.addEventListener('click', function () {
      if (!enabled || typeof gtag !== 'function') return;
      var p = a.dataset.product;
      gtag('event', 'whop_cta_click', Object.assign({}, context, {
        product: p,
        billing_period: String(p || '').replace('monstergpt_', ''),
        cta_label: a.textContent.replace(/\s+/g, ' ').trim(),
        cta_location: ctaLocation(a),
        destination_path: new URL(a.href).pathname,
        transport_type: 'beacon'
      }));
    });
    return a;
  }
  document.querySelectorAll('a[data-product]').forEach(decorateCta);
})();
