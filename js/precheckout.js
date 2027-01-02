/* Optional, skippable email step before Whop checkout.
   POST to the same subscription service as js/guide-signup.js.
   The email is never sent to GA4. */
(function () {
  'use strict';
  if (window.mbPrecheckoutLoaded) return;
  window.mbPrecheckoutLoaded = true;

  var ENDPOINT = 'https://api.goechoxen.com/subscribe';
  var GROUP = '144'; /* CyberImpact: MonsterBet — Checkout (intention d'achat) */
  var KEY = 'mb_guide_email';
  var TIMEOUT = 3000;
  var memoryEmail = '';
  var active = null;

  function validEmail(value) {
    var v = String(value || '').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254;
  }
  function savedEmail() {
    var v = memoryEmail;
    if (!v) { try { v = String(localStorage.getItem(KEY) || '').trim(); } catch (e) {} }
    return validEmail(v) ? v : '';
  }
  function checkoutUrl(a) {
    if (!a) return null;
    try {
      var u = new URL(a.href, window.location.href);
      if (u.protocol === 'https:' && (u.hostname === 'whop.com' || u.hostname === 'www.whop.com')
          && u.pathname.indexOf('/checkout/') === 0) return u;
    } catch (e) {}
    return null;
  }
  function withEmail(href, email) {
    var u = new URL(href, window.location.href);
    var full = u.toString();
    var hashAt = full.indexOf('#');
    var hash = hashAt < 0 ? '' : full.slice(hashAt);
    var rest = hashAt < 0 ? full : full.slice(0, hashAt);
    var qAt = rest.indexOf('?');
    var path = qAt < 0 ? rest : rest.slice(0, qAt);
    var parts = qAt < 0 ? [] : rest.slice(qAt + 1).split('&').filter(function (p) {
      if (!p) return false;
      var k = p.split('=')[0];
      try { k = decodeURIComponent(k.replace(/\+/g, ' ')); } catch (e) {}
      return k !== 'email';
    });
    parts.push('email=' + encodeURIComponent(email));
    return path + '?' + parts.join('&') + hash;
  }

  var F = window.mbFunnel || null;
  function track(name, a, extra) {
    if (F) F.send(name, Object.assign(F.modalParams(a), extra || {}));
  }
  function targetUrl(href) { return F ? F.decorate(href) : href; }

  /* Returns a function that performs navigation after tracking.
     New tabs open immediately to avoid popup blockers. */
  function recordCheckout(a, path) {
    if (!F) return function (go) { go(); };
    try { return F.checkout(a, path); }
    catch (e) { return function (go) { go(); }; }
  }

  window.addEventListener('mb:guide-email', function (e) {
    if (e && validEmail(e.detail)) memoryEmail = String(e.detail).trim();
  });
  window.addEventListener('storage', function (e) {
    if (!e || !e.key || e.key === KEY) memoryEmail = '';
  });

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text) n.textContent = text;
    return n;
  }
  var CSS =
    '#mb-precheckout{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(23,16,35,.62);overflow:auto;box-sizing:border-box;text-align:left}' +
    '#mb-precheckout *,#mb-precheckout *::before,#mb-precheckout *::after{box-sizing:border-box}' +
    '#mb-precheckout .mbpc-card{position:relative;width:100%;max-width:440px;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:auto;background:linear-gradient(150deg,#faf7ff,#fff);border:1px solid #dfd5f3;border-radius:14px;padding:24px;box-shadow:0 20px 60px rgba(8,21,43,.3);color:#0B1B33;font:400 16px/1.5 "Public Sans","Helvetica Neue",Arial,sans-serif}' +
    '#mb-precheckout h2{margin:0;padding-right:32px;font:800 23px/1.2 "Archivo","Helvetica Neue",Arial,sans-serif;letter-spacing:-.022em;color:#0B1B33}' +
    '#mb-precheckout p{margin:0}' +
    '#mb-precheckout .mbpc-plan{margin:12px 0 0;padding:10px 12px;border-radius:9px;background:#f2edfd;color:#171023;font:800 17px/1.4 "Archivo","Helvetica Neue",Arial,sans-serif}' +
    '#mb-precheckout .mbpc-intro{margin:8px 0 18px;color:#4A5C77;font-size:14px}' +
    '#mb-precheckout .mbpc-close{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;border-radius:8px;background:transparent;color:#4A5C77;font-size:25px;line-height:1;cursor:pointer;padding:0}' +
    '#mb-precheckout form{display:grid;grid-template-columns:minmax(0,1fr);gap:13px;margin:0;padding:0;border:0}' +
    '#mb-precheckout .mbpc-field{display:flex;flex-direction:column;gap:5px;min-width:0;font:700 13px/1.4 "Archivo","Helvetica Neue",Arial,sans-serif;color:#0B1B33}' +
    '#mb-precheckout .mbpc-caption{font-weight:700;color:#0B1B33}' +
    '#mb-precheckout .mbpc-caption span{font-weight:400;color:#4A5C77}' +
    '#mb-precheckout .mbpc-field input{display:block;width:100%;min-height:44px;margin:0;padding:10px 12px;border:1px solid #C7D3E3;border-radius:10px;background:#fff;color:#0B1B33;font:400 16px/1.4 "Public Sans","Helvetica Neue",Arial,sans-serif}' +
    '#mb-precheckout .mbpc-field input[aria-invalid="true"]{border-color:#9B1D3A}' +
    '#mb-precheckout .mbpc-consent{display:flex;align-items:flex-start;gap:10px;margin:0;color:#4A5C77;font-size:14px;line-height:1.4;cursor:pointer}' +
    '#mb-precheckout .mbpc-consent input{margin:1px 0 0;width:18px;height:18px;flex:none;accent-color:#7041dc}' +
    '#mb-precheckout .mbpc-submit{width:100%;min-height:48px;margin:0;padding:12px 18px;border:0;border-radius:10px;background:linear-gradient(180deg,#9164f4,#7041dc);color:#fff;font:800 16px/1.3 "Archivo","Helvetica Neue",Arial,sans-serif;cursor:pointer}' +
    '#mb-precheckout .mbpc-submit:hover:not(:disabled){background:linear-gradient(180deg,#7041dc,#5927bf)}' +
    '#mb-precheckout .mbpc-submit:disabled{opacity:.72;cursor:progress}' +
    '#mb-precheckout .mbpc-status{font-size:13px;line-height:1.4;color:#9B1D3A}' +
    '#mb-precheckout .mbpc-status:empty{display:none}' +
    '#mb-precheckout .mbpc-skip{display:block;width:fit-content;margin:15px auto 0;padding:4px;color:#4A5C77;font-size:13px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
    '#mb-precheckout .mbpc-note{margin-top:8px;text-align:center;color:#6C7E99;font-size:12px}' +
    '#mb-precheckout .mbpc-hp{position:absolute!important;left:-10000px!important;width:1px!important;height:1px!important;overflow:hidden!important;clip-path:inset(50%)!important;pointer-events:none!important}' +
    '#mb-precheckout :focus-visible{outline:3px solid #8751ed;outline-offset:2px}' +
    '@media(max-width:480px){#mb-precheckout{padding:12px}#mb-precheckout .mbpc-card{padding:20px 16px;max-height:calc(100dvh - 24px)}}';

  function selectedPlan(anchor) {
    var names = { monstergpt: 'MonsterGPT', monster_pro: 'Monster Pro', arbitrage_pro: 'Arbitrage Pro' };
    var units = { weekly: '/week', monthly: '/month', yearly: '/year' };
    function attr(n, key) { return n && n.getAttribute ? String(n.getAttribute(key) || '').trim() : ''; }
    function text(n) { return n ? String(n.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
    function fromData(n) {
      var raw = attr(n, 'data-price');
      var product = attr(n, 'data-product');
      var period = attr(n, 'data-billing-period');
      var family = product.replace(/_(weekly|monthly|yearly)$/, '');
      if (!period && family !== product) period = product.slice(family.length + 1);
      var currency = attr(n, 'data-currency') || 'USD';
      if (raw === '' || !isFinite(Number(raw)) || Number(raw) < 0 || !units[period]) return null;
      var parts = String(Number(raw)).split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      var number = parts.join('.');
      return {
        name: names[family] || product,
        price: (currency === 'USD' ? '$' + number : number + ' ' + currency) + units[period]
      };
    }
    function fromVisible(n) {
      var container = n.closest ? n.closest('.tier-card, article.plan') : null;
      if (!container || !container.querySelector) return null;
      var tier = container.querySelector('.tier-name');
      var value = tier ? container.querySelector('.price-val') : container.querySelector('.amt b');
      var unit = tier ? container.querySelector('.price-unit') : container.querySelector('.amt span');
      if (!text(value) || !text(unit)) return null;
      var product = attr(n, 'data-product');
      var family = product.replace(/_(weekly|monthly|yearly)$/, '');
      return { name: text(tier) || names[family] || product, price: text(value) + text(unit).replace(/\s+/g, '') };
    }
    function fromLabel(n) {
      var m = text(n).match(/\$([0-9][0-9,]*(?:\.[0-9]+)?)\s*\/\s*(week|wk|month|mo|year|yr)\b/i);
      if (!m) return null;
      var unit = { week: 'week', wk: 'week', month: 'month', mo: 'month', year: 'year', yr: 'year' }[m[2].toLowerCase()];
      var product = attr(n, 'data-product');
      var family = product.replace(/_(weekly|monthly|yearly)$/, '');
      return { name: names[family] || product, price: '$' + m[1] + '/' + unit };
    }
    try {
      var result = fromVisible(anchor) || fromData(anchor) || fromLabel(anchor);
      if (result) return result;
      var target = checkoutUrl(anchor);
      if (!target || !document.querySelectorAll) return null;
      var links = Array.prototype.filter.call(document.querySelectorAll('a[href]'), function (n) {
        var u = checkoutUrl(n);
        return u && n !== anchor && u.pathname === target.pathname;
      });
      var readers = [fromVisible, fromData, fromLabel];
      for (var i = 0; i < readers.length; i++) {
        for (var j = 0; j < links.length; j++) {
          result = readers[i](links[j]);
          if (result) return result;
        }
      }
    } catch (e) { /* Keep the standard modal if plan details cannot be read. */ }
    return null;
  }

  function open(anchor) {
    if (active) return;
    var original = targetUrl(anchor.href);
    var u = checkoutUrl(anchor);
    if (!u) return;
    var match = u.pathname.match(/\/checkout\/(plan_[^/]+)/);
    var product = String(anchor.getAttribute('data-product') || '');
    var planId = String((match && match[1]) || anchor.getAttribute('data-plan-id') || '');
    var newTab = anchor.getAttribute('target') === '_blank';
    var plan = selectedPlan(anchor);
    var submitLabel = 'Continue to checkout' + (plan ? ' — ' + plan.price : '');

    if (!document.getElementById('mb-precheckout-style')) {
      var style = el('style', { id: 'mb-precheckout-style' });
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    var overlay = el('div', { id: 'mb-precheckout' });
    var card = el('div', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mbpc-title', 'aria-describedby': 'mbpc-intro', class: 'mbpc-card' });
    var closeBtn = el('button', { type: 'button', class: 'mbpc-close', 'aria-label': 'Close' }, '×');
    var title = el('h2', { id: 'mbpc-title' }, 'Continue to checkout');
    var intro = el('p', { id: 'mbpc-intro', class: 'mbpc-intro' }, 'Enter your email to prefill it on the Whop checkout page.');
    var form = el('form', { novalidate: '', class: 'mbpc-form' });

    function field(id, name, type, label, autocomplete, required) {
      var l = el('label', { for: id, class: 'mbpc-field' }, label);
      if (!required) {
        var caption = el('span', { class: 'mbpc-caption' }, label);
        caption.appendChild(el('span', {}, ' (optional)'));
        l.textContent = '';
        l.appendChild(caption);
      }
      var attrs = { id: id, name: name, type: type, autocomplete: autocomplete, maxlength: type === 'email' ? '254' : '255' };
      if (required) attrs.required = '';
      if (type === 'email') attrs.inputmode = 'email';
      var input = el('input', attrs);
      l.appendChild(input);
      form.appendChild(l);
      return input;
    }
    var email = field('mbpc-email', 'email', 'email', 'Email', 'email', true);
    var first = field('mbpc-firstname', 'firstname', 'text', 'First name', 'given-name', false);

    var hp = el('div', { class: 'mbpc-hp', 'aria-hidden': 'true' });
    hp.setAttribute('style', 'position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden;');
    var hpLabel = el('label', { for: 'mbpc-website' }, 'Website');
    var honey = el('input', { id: 'mbpc-website', name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' });
    hpLabel.appendChild(honey);
    hp.appendChild(hpLabel);
    form.appendChild(hp);

    var consentLabel = el('label', { for: 'mbpc-consent', class: 'mbpc-consent' });
    var consent = el('input', { id: 'mbpc-consent', name: 'consent', type: 'checkbox', value: 'true', required: '', checked: '' });
    consentLabel.appendChild(consent);
    consentLabel.appendChild(el('span', {}, 'I agree to receive MonsterBet emails and can unsubscribe at any time.'));
    form.appendChild(consentLabel);

    var status = el('p', { class: 'mbpc-status', role: 'alert', 'aria-live': 'polite' });
    var submit = el('button', { type: 'submit', class: 'mbpc-submit' }, submitLabel);
    form.appendChild(status);
    form.appendChild(submit);

    var skipAttrs = { class: 'mbpc-skip', href: original, 'data-precheckout-skip': '' };
    if (newTab) { skipAttrs.target = '_blank'; skipAttrs.rel = 'noopener'; }
    var skip = el('a', skipAttrs, 'Skip, go to checkout');

    card.appendChild(closeBtn);
    card.appendChild(title);
    if (plan) {
      card.appendChild(el('p', { id: 'mbpc-plan', class: 'mbpc-plan' }, plan.name ? plan.name + ' — ' + plan.price : plan.price));
      card.setAttribute('aria-describedby', 'mbpc-plan mbpc-intro');
    }
    card.appendChild(intro);
    card.appendChild(form);
    card.appendChild(skip);
    card.appendChild(el('p', { class: 'mbpc-note' }, 'Checkout is handled by Whop. 21+ only.'));
    overlay.appendChild(card);

    var previousOverflow = document.body.style.overflow;
    var pending = false, done = false, timer = null, controller = null, popup = null;
    var chosenEmail = '';

    function cleanup(restoreFocus) {
      if (active !== overlay) return;
      active = null;
      document.removeEventListener('keydown', onKey, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.body.style.overflow = previousOverflow;
      if (restoreFocus && anchor.focus) { try { anchor.focus({ preventScroll: true }); } catch (e) { anchor.focus(); } }
    }
    function navigate(url, afterTracking) {
      var schedule = afterTracking || function (go) { go(); };
      var target = null;
      try { if (popup && !popup.closed) target = popup; } catch (e) {}
      if (target) {
        try { target.location.replace(url); cleanup(true); return; } catch (e) {}
      } else if (popup) {
        /* The visitor closed the checkout tab while waiting. */
        cleanup(true);
        return;
      }
      cleanup(false);
      schedule(function () { window.location.assign(url); });
    }
    function finish(url, checkoutPath) {
      if (done) return;
      done = true;
      if (timer !== null) clearTimeout(timer);
      var afterTracking = null;
      if (!(popup && popup.closed)) afterTracking = recordCheckout(anchor, checkoutPath || 'submit');
      navigate(url, afterTracking);
    }
    function cancel(reason) {
      if (done) return;
      done = true;
      if (timer !== null) clearTimeout(timer);
      track('precheckout_close', anchor, { close_method: typeof reason === 'string' ? reason : 'close' });
      cleanup(true);
    }
    function error(input, message) {
      input.setAttribute('aria-invalid', 'true');
      status.textContent = message;
      input.focus();
      if (F) track('form_error', anchor, {
        form_id: 'cyberimpact_144',
        error_type: input === email ? 'invalid_email' : 'consent_required'
      });
    }
    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!pending) cancel('escape');
        return;
      }
      if (e.key !== 'Tab') return;
      var items = [closeBtn, email, first, consent, submit, skip].filter(function (n) { return !n.disabled; });
      var i = items.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === items.length - 1)) { e.preventDefault(); items[0].focus(); }
    }

    closeBtn.addEventListener('click', function () { if (!pending) cancel('button'); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay && !pending) cancel('backdrop'); });

    skip.addEventListener('click', onSkip);
    skip.addEventListener('auxclick', function (e) { if (e.button === 1) onSkip(e); });
    function onSkip(e) {
      if (pending && !done) {
        e.preventDefault();
        track('precheckout_skip', anchor);
        finish(withEmail(original, chosenEmail), 'skip');
        return;
      }
      if (done) { e.preventDefault(); return; }
      done = true;
      /* Let the anchor itself open checkout; skipping stores and sends no email. */
      track('precheckout_skip', anchor);
      var afterTracking = recordCheckout(anchor, 'skip');
      if (F && !newTab && e.type === 'click' && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        cleanup(true);
        var destination = skip.href;
        if (typeof destination !== 'string' || !destination) destination = original;
        afterTracking(function () { window.location.assign(destination); });
        return;
      }
      cleanup(true);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (pending || done) return;
      email.removeAttribute('aria-invalid');
      consent.removeAttribute('aria-invalid');
      status.textContent = '';
      var emailVal = String(email.value || '').trim();
      if (!validEmail(emailVal)) { error(email, 'Please enter a valid email address.'); return; }
      if (!consent.checked) { error(consent, 'Please tick the box to agree to receive MonsterBet emails, or skip to checkout.'); return; }

      if (newTab) {
        try {
          popup = window.open('', '_blank');
          if (popup) {
            try {
              popup.opener = null;
              popup.document.title = 'Opening checkout…';
              popup.document.body.textContent = 'Opening Whop checkout…';
            } catch (err) {}
          }
        } catch (err) { popup = null; }
      }

      if (honey.value) {
        /* Honeypot: send and store nothing. */
        finish(original);
        return;
      }

      chosenEmail = emailVal;
      pending = true;
      submit.disabled = true;
      closeBtn.disabled = true;
      submit.textContent = 'Opening checkout…';
      memoryEmail = emailVal;
      try { localStorage.setItem(KEY, emailVal); } catch (err) {}
      try { window.dispatchEvent(new CustomEvent('mb:guide-email', { detail: emailVal })); } catch (err) {}

      var destination = withEmail(original, emailVal);
      timer = setTimeout(function () {
        if (done) return;
        track('form_error', anchor, { form_id: 'cyberimpact_144', error_type: 'timeout' });
        finish(destination);
        try { if (controller) controller.abort(); } catch (err) {}
      }, TIMEOUT);

      try {
        controller = typeof AbortController === 'function' ? new AbortController() : null;
        var init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          keepalive: true,
          body: JSON.stringify({
            email: emailVal,
            firstname: String(first.value || '').trim(),
            groupId: GROUP,
            consent: true,
            source: 'monsterbet-checkout',
            product: product,
            plan_id: planId,
            submittedAt: new Date().toISOString(),
            page: window.location.href
          })
        };
        if (controller) init.signal = controller.signal;
        var request = Promise.resolve(window.fetch(ENDPOINT, init));
        if (!F) {
          request.then(function () { finish(destination); }, function () { finish(destination); });
        } else {
          request.then(function (res) {
            if (done) return;
            var parsed;
            try { parsed = res && typeof res.json === 'function' ? res.json() : null; }
            catch (err) { parsed = null; }
            return Promise.resolve(parsed).then(function (body) {
              if (done) return;
              if (res && res.ok && body && body.ok) {
                F.lead(Object.assign(F.modalParams(anchor), {
                  lead_source: 'precheckout',
                  form_id: 'cyberimpact_144'
                }));
              } else {
                track('form_error', anchor, { form_id: 'cyberimpact_144', error_type: 'server' });
              }
              finish(destination);
            }, function () {
              if (done) return;
              track('form_error', anchor, { form_id: 'cyberimpact_144', error_type: 'server' });
              finish(destination);
            });
          }, function () {
            if (done) return;
            track('form_error', anchor, { form_id: 'cyberimpact_144', error_type: 'network' });
            finish(destination);
          });
        }
      } catch (err) {
        track('form_error', anchor, { form_id: 'cyberimpact_144', error_type: 'network' });
        finish(destination);
      }
    });

    active = overlay;
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey, true);
    email.focus();
    if (!F) return;
    track('precheckout_modal_view', anchor);
  }

  function onClick(e) {
    if (e.type === 'auxclick' ? e.button !== 1 : (e.button !== undefined && e.button !== 0)) return;
    var t = e.target;
    if (t && t.nodeType !== 1) t = t.parentElement;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a || a.getAttribute('data-precheckout-skip') !== null) return;
    if (active && (a === active || (active.contains && active.contains(a)))) return;
    var u = checkoutUrl(a);
    if (!u) return;
    function direct() {
      if (!F) return;
      var destination = targetUrl(a.href);
      if (destination !== a.href) a.href = destination;
      var afterTracking = recordCheckout(a, 'direct');
      var modified = e.type === 'auxclick' || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      var target = a.getAttribute('target');
      if (!modified && (!target || target === '_self') && !e.defaultPrevented) {
        e.preventDefault();
        afterTracking(function () { window.location.assign(destination); });
      }
    }
    if (savedEmail() || validEmail(u.searchParams.get('email'))) { direct(); return; }
    try {
      open(a);
      e.preventDefault();
    } catch (err) {
      /* If the modal cannot open, allow the original link to work. */
      active = null;
      if (!e.defaultPrevented) direct();
    }
  }
  document.addEventListener('click', onClick, false);
  document.addEventListener('auxclick', onClick, false);
})();
