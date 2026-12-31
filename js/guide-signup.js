/* Email capture in front of the free PDF guide "How to verify an edge".
   The form POSTs first name, email and consent to https://api.goechoxen.com/subscribe
   (the same endpoint as buyechoxen.com/vsl), adding the contact to CyberImpact group 143.
   The endpoint holds the CyberImpact key server-side.
   The PDF is offered only after the endpoint confirms the contact was saved.
   GA4: fires generate_lead on success; the automatic PDF download clicks a
   real <a href="...pdf"> so the existing guide_pdf_download listener fires. */
(function () {
  'use strict';
  var cfg = window.MONSTERBET_GUIDE_SIGNUP || {};
  var forms = document.querySelectorAll('form.guide-signup');
  if (!forms.length) return;
  var pdfUrl = cfg.pdfUrl || '/guides/how-to-verify-an-edge.pdf';
  var endpoint = String(cfg.endpoint || '').trim();
  var host = location.hostname;
  var production = host === 'monsterbet.ai' || host === 'www.monsterbet.ai';

  function validEmail(value) {
    var v = String(value || '').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254;
  }

  function track(name, params) {
    var payload = Object.assign({ page_path: location.pathname, transport_type: 'beacon' }, params || {});
    if (!production) { (window.mbAnalyticsDebug = window.mbAnalyticsDebug || []).push([name, payload]); return; }
    if (typeof window.gtag === 'function') window.gtag('event', name, payload);
  }

  function setStatus(form, kind, message) {
    var status = form.querySelector('.lead-status');
    if (!status) return;
    status.className = 'lead-status' + (kind ? ' ' + kind : '');
    status.textContent = message || '';
  }

  function startDownload(form) {
    var link = form.parentNode.querySelector('a.guide-pdf-link');
    if (!link) {
      link = document.createElement('a');
      link.href = pdfUrl;
      link.className = 'guide-pdf-link';
      link.setAttribute('download', 'how-to-verify-an-edge.pdf');
      form.parentNode.appendChild(link);
    }
    link.click();
  }

  Array.prototype.forEach.call(forms, function (form) {
    var first = form.querySelector('[name="firstname"]');
    var email = form.querySelector('[name="email"]');
    var consent = form.querySelector('[name="consent"]');
    var honey = form.querySelector('[name="website"]');
    var btn = form.querySelector('[type="submit"]');
    var source = form.getAttribute('data-source') || 'guide';

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var firstVal = first.value.trim();
      var emailVal = email.value.trim();
      first.removeAttribute('aria-invalid');
      email.removeAttribute('aria-invalid');

      if (!firstVal) {
        first.setAttribute('aria-invalid', 'true');
        setStatus(form, 'err', 'Please enter your first name.');
        first.focus();
        return;
      }
      if (!validEmail(emailVal)) {
        email.setAttribute('aria-invalid', 'true');
        setStatus(form, 'err', 'Please enter a valid email address.');
        email.focus();
        return;
      }
      if (!consent.checked) {
        setStatus(form, 'err', 'Please tick the box to agree to receive MonsterBet emails.');
        consent.focus();
        return;
      }
      if (!endpoint) {
        setStatus(form, 'err', 'Signup is not available right now. Please try again later.');
        return;
      }

      /* Honeypot: a filled hidden field sends nothing and releases no PDF. */
      if (honey && honey.value) return;

      btn.disabled = true;
      setStatus(form, '', 'Sending…');
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          email: emailVal,
          firstname: firstVal,
          groupId: '143',
          consent: true,
          source: 'monsterbet-guide',
          submittedAt: new Date().toISOString(),
          page: location.href
        })
      }).then(function (res) {
        return res.json().then(function (b) { return { res: res, body: b }; }, function () { return { res: res, body: {} }; });
      }).then(function (r) {
        btn.disabled = false;
        if (!(r.res.ok && r.body && r.body.ok)) {
          if (window.mbFunnel) window.mbFunnel.send('form_error', { form_id: 'cyberimpact_143', form_location: source, error_type: 'server' });
          setStatus(form, 'err', 'We could not save your email right now. Please try again in a moment.');
          return;
        }
        /* Remember the email only to prefill Whop checkout on this site. */
        try { localStorage.setItem('mb_guide_email', emailVal); } catch (e) {}
        try {
          if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('mb:guide-email', { detail: emailVal }));
          }
        } catch (e) {}
        if (window.mbFunnel) {
          var ctx = window.mbFunnel.context();
          window.mbFunnel.lead({
            lead_source: 'guide_pdf',
            form_id: 'cyberimpact_143',
            form_location: source,
            ad_id: ctx.ad_id,
            landing_variant: ctx.landing_variant
          });
        } else {
          track('generate_lead', { lead_source: 'guide_pdf', form_location: source });
        }
        var thanks = form.parentNode.querySelector('.guide-thanks');
        form.hidden = true;
        if (thanks) {
          thanks.hidden = false;
          var focusTarget = thanks.querySelector('a, [tabindex]');
          if (focusTarget) focusTarget.focus();
        }
        startDownload(form);
      }).catch(function () {
        btn.disabled = false;
        if (window.mbFunnel) window.mbFunnel.send('form_error', { form_id: 'cyberimpact_143', form_location: source, error_type: 'network' });
        setStatus(form, 'err', 'We could not reach the signup service. Please check your connection and try again.');
      });
    });
  });
})();
