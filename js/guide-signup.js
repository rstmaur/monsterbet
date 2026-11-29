/* Unreferenced in this version: the guide page is a direct download with no email form. Kept for a later signup option. */
/* Email capture for the "How to verify an edge" guide.
   No email is sent from this static site. If an endpoint is configured
   (see workers/guide-signup), the form POSTs the address there. In every
   case a valid submission also offers the local PDF download, so the
   guide is delivered even before a mail backend is wired.
*/
(function () {
  'use strict';
  var cfg = window.MONSTERBET_GUIDE_SIGNUP || {};
  var form = document.getElementById('guideForm');
  if (!form) return;
  var status = document.getElementById('guideStatus');
  var submitBtn = form.querySelector('[type="submit"]');
  var emailInput = form.querySelector('#guideEmail');
  var consent = form.querySelector('#guideConsent');
  var age = form.querySelector('#guideAge');
  var pdfUrl = cfg.pdfUrl || '/guides/how-to-verify-an-edge.pdf';
  var endpoint = (cfg.endpoint || '').trim();

  function setStatus(kind, message) {
    status.className = 'lead-status' + (kind ? ' ' + kind : '');
    status.textContent = message;
  }

  function validEmail(value) {
    var v = String(value || '').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254;
  }

  function downloadPdf() {
    var a = document.createElement('a');
    a.href = pdfUrl;
    a.setAttribute('download', 'how-to-verify-an-edge.pdf');
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var email = emailInput.value.trim();
    if (!validEmail(email)) {
      setStatus('err', 'Enter a valid email address.');
      emailInput.focus();
      return;
    }
    if (!consent.checked) {
      setStatus('err', 'Please confirm we may use this address to send the guide.');
      return;
    }
    if (!age.checked) {
      setStatus('err', 'Please confirm you are 21 or older.');
      return;
    }

    submitBtn.disabled = true;
    var payload = {
      email: email,
      source: 'verify-an-edge',
      consent: true,
      ageConfirmed: true,
      ts: new Date().toISOString()
    };

    var fallback = function (extra) {
      try { localStorage.setItem('monsterbet_guide_lead', JSON.stringify({ email: email, ts: payload.ts, pending: true })); } catch (e) {}
      downloadPdf();
      setStatus('ok', extra || 'Your guide is downloading now. Email delivery is not connected yet, so nothing was sent to your inbox. We stored this request only in your browser.');
      submitBtn.disabled = false;
    };

    if (!endpoint) {
      fallback();
      return;
    }

    setStatus('', 'Sending…');
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().then(function (body) { return { res: res, body: body }; }, function () { return { res: res, body: {} }; });
    }).then(function (r) {
      if (r.res.ok && r.body && r.body.ok) {
        downloadPdf();
        var mailed = r.body.delivery === 'queued' || r.body.delivery === 'sent';
        setStatus('ok', mailed
          ? 'Thanks. Your guide is downloading, and we will also email a copy to ' + email + '.'
          : 'Thanks. Your guide is downloading now. Email delivery is not fully configured yet, so please keep the downloaded PDF.');
      } else {
        fallback('Your guide is downloading now. We could not store the email on the server yet, so nothing was sent to your inbox.');
      }
      submitBtn.disabled = false;
    }).catch(function () {
      fallback('Your guide is downloading now. The signup service was unreachable, so nothing was sent to your inbox.');
      submitBtn.disabled = false;
    });
  });
})();
