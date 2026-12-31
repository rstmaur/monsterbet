/* Post-checkout thank-you page. A page view is not a verified payment:
   Whop remains the source of truth, so this is not a GA4 purchase event. */
(function () {
  'use strict';
  if (document.documentElement.dataset.thankYouTracked === '1') return;
  document.documentElement.dataset.thankYouTracked = '1';
  var GA = 'G-5VBBKZWLYL'; /* Monsterbet.ai web stream, same ID as index.html */
  var host = window.location.hostname;
  var production = host === 'monsterbet.ai' || host === 'www.monsterbet.ai';
  var enabled = production && /^G-[A-Z0-9]+$/i.test(GA);
  /* Whop may append checkout details to the redirect. Keep them out of GA4. */
  var cleanUrl = window.location.origin + window.location.pathname;
  var ref = '(direct)';
  try { if (document.referrer) ref = new URL(document.referrer).origin; } catch (e) {}

  if(enabled){var startConsentedGA=function(){
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    window.mbFunnel && window.mbFunnel.prepareConsentMode();
    gtag('js', new Date());
    gtag('config', GA, { page_location: cleanUrl, page_referrer: ref === '(direct)' ? '' : ref });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA);
    document.head.appendChild(s);
  };if(window.mbFunnel)window.mbFunnel.whenGranted(startConsentedGA);}

  var payload = {
    page_path: window.location.pathname,
    landing_variant: 'thank_you',
    referrer: ref,
    transport_type: 'beacon'
  };
  if (!enabled) { (window.mbAnalyticsDebug = window.mbAnalyticsDebug || []).push(['whop_thank_you_view', payload]); return; }
  if (window.mbFunnel) window.mbFunnel.send('whop_thank_you_view', payload);
})();
