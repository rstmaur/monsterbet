(function () {
  'use strict';

  /* Carry the current visit's campaign parameters to internal demo links. */
  var keys = ['utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ad_id', 'fbclid', 'gclid'];
  var current = new URLSearchParams(window.location.search);
  function carryCampaign(link) {
    var params = new URLSearchParams(window.location.search);
    var next = new URL(link.getAttribute('href'), window.location.href);
    var stored = {};
    try {
      if (window.mbFunnel && window.mbFunnel.granted()) {
        stored = JSON.parse(window.mbFunnel.campaignStorage('sessionStorage').getItem('mb_campaign') || '{}') || {};
      }
    } catch (e) { stored = {}; }
    keys.forEach(function (key) {
      var value = params.get(key) || current.get(key) || (typeof stored[key] === 'string' ? stored[key] : '');
      if (value && !next.searchParams.has(key)) next.searchParams.set(key, value);
    });
    link.setAttribute('href', next.pathname + next.search + next.hash);
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-demo-link]'), function (link) {
    carryCampaign(link);
    ['click', 'auxclick', 'contextmenu'].forEach(function (type) {
      link.addEventListener(type, function (e) {
        carryCampaign(link);
        if (type === 'contextmenu' || (type === 'auxclick' && e.button !== 1)) return;
        if (!link.hasAttribute('data-demo-product') || !window.mbFunnel) return;
        try {
          window.mbFunnel.send('demos_cta_click', {
            product: link.getAttribute('data-demo-product'),
            plan_id: link.getAttribute('data-plan-id'),
            billing_period: link.getAttribute('data-billing-period'),
            price: Number(link.getAttribute('data-price')),
            currency: link.getAttribute('data-currency'),
            cta_label: link.textContent.replace(/\s+/g, ' ').trim().slice(0, 100),
            cta_location: link.getAttribute('data-cta-location'),
            destination_path: '/b/#pricing'
          });
        } catch (err) { /* Tracking must not prevent navigation. */ }
      });
    });
  });

  var videos = Array.prototype.slice.call(document.querySelectorAll('video[data-demo-video]'));
  if (!videos.length) return;
  var motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var allPaused = !!(motion && motion.matches);
  var state = new Map();
  var allButton = document.getElementById('demoPauseAll');
  var lightbox = document.getElementById('demoLightbox');
  var lightboxOpen = false;

  function load(v) {
    if (v.getAttribute('src')) return;
    var source = v.querySelector('source[data-src]');
    if (source) {
      source.src = source.getAttribute('data-src');
      source.removeAttribute('data-src');
      v.load();
    }
  }

  function sync(v) {
    var s = state.get(v);
    if (!s.button) return;
    s.button.textContent = v.paused ? 'Play video' : 'Pause video';
    s.button.setAttribute('aria-label', (v.paused ? 'Play' : 'Pause') + ' ' + s.title);
  }

  function update(v) {
    var s = state.get(v);
    if (s.visible && !document.hidden && !allPaused && !s.paused && !lightboxOpen) {
      load(v);
      v.muted = true;
      if (v.paused && !s.pending) {
        s.pending = true;
        try {
          var p = v.play();
          if (p && p.then) {
            p.then(function () {
              s.pending = false;
              if (!s.visible || document.hidden || allPaused || s.paused) v.pause();
              sync(v);
            }).catch(function () {
              s.pending = false;
              sync(v);
            });
          } else {
            s.pending = false;
          }
        } catch (e) {
          s.pending = false;
        }
      }
    } else if (!v.paused || s.pending) {
      v.pause();
    }
    sync(v);
  }

  function updateAll() {
    videos.forEach(update);
    if (allButton) allButton.textContent = allPaused ? 'Play visible videos' : 'Pause all videos';
  }

  videos.forEach(function (v) {
    var card = v.closest('.demo-card');
    var button = card.querySelector('.demo-toggle');
    v.defaultMuted = true;
    v.muted = true;
    state.set(v, { visible: false, paused: false, pending: false, button: button, title: card.querySelector('h3').textContent });
    if (button) button.hidden = false;
    v.addEventListener('play', function () {
      var s = state.get(v);
      if (!s.visible || document.hidden || allPaused || s.paused || lightboxOpen) v.pause();
      sync(v);
    });
    v.addEventListener('pause', function () { sync(v); });
    if (button) {
      button.addEventListener('click', function () {
        var s = state.get(v);
        if (!v.paused) {
          s.paused = true;
        } else {
          if (allPaused) {
            allPaused = false;
            videos.forEach(function (other) { state.get(other).paused = other !== v; });
          }
          s.paused = false;
        }
        updateAll();
      });
    }
  });

  if (lightbox) {
    var stage = document.getElementById('demoLightboxStage');
    var titleEl = document.getElementById('demoLightboxTitle');
    var closeBtn = document.getElementById('demoLightboxClose');
    var soundBtn = document.getElementById('demoLightboxSound');
    var lightboxCta = document.getElementById('demoLightboxCta');
    var lightboxPrice = document.getElementById('demoLightboxPrice');
    var player = document.createElement('video');
    player.controls = true;
    player.loop = true;
    player.playsInline = true;
    player.setAttribute('playsinline', '');
    player.preload = 'none';
    stage.appendChild(player);
    var opener = null;
    var previousOverflow = '';
    var inertElements = [];
    var session = 0;

    function syncSound() {
      soundBtn.textContent = player.muted || player.volume === 0 ? 'Turn sound on' : 'Mute sound';
    }
    function checkoutOpen() {
      return !!document.getElementById('mb-precheckout');
    }
    function openLightbox(v, trigger) {
      if (lightboxOpen) return;
      var card = v.closest('.demo-card');
      var cta = card.querySelector('.demo-cta');
      var source = v.querySelector('source');
      if (!cta || !source) return;
      opener = trigger;
      lightboxOpen = true;
      session += 1;
      var currentSession = session;
      updateAll();

      var title = state.get(v).title;
      titleEl.textContent = title;
      player.setAttribute('aria-label', title);
      player.poster = v.getAttribute('poster') || '';
      player.src = source.getAttribute('src') || source.getAttribute('data-src');

      lightboxCta.textContent = cta.textContent;
      lightboxCta.setAttribute('href', cta.getAttribute('href'));
      ['data-demo-product', 'data-plan-id', 'data-billing-period', 'data-price', 'data-currency'].forEach(function (name) {
        if (cta.hasAttribute(name)) lightboxCta.setAttribute(name, cta.getAttribute(name));
        else lightboxCta.removeAttribute(name);
      });
      lightboxPrice.textContent = card.querySelector('.demo-price strong').textContent;

      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      lightbox.hidden = false;
      inertElements = Array.prototype.filter.call(document.body.children, function (el) {
        return el !== lightbox && !el.inert && el.tagName !== 'SCRIPT';
      });
      inertElements.forEach(function (el) { el.inert = true; });
      closeBtn.focus({ preventScroll: true });

      // Opening a video is an explicit user action: play it with sound.
      var reduced = !!(motion && motion.matches);
      player.muted = reduced;
      player.volume = 1;
      syncSound();
      if (reduced) return;
      function fallback() {
        if (!lightboxOpen || currentSession !== session) return;
        player.muted = true;
        syncSound();
        var retry = player.play();
        if (retry && retry.catch) retry.catch(function () {});
      }
      try {
        var playing = player.play();
        if (playing && playing.catch) playing.catch(fallback);
      } catch (e) { fallback(); }
    }
    function closeLightbox() {
      if (!lightboxOpen) return;
      lightboxOpen = false;
      session += 1;
      player.pause();
      player.removeAttribute('src');
      player.load();
      lightbox.hidden = true;
      inertElements.forEach(function (el) { el.inert = false; });
      inertElements = [];
      document.body.style.overflow = previousOverflow;
      if (opener) opener.focus({ preventScroll: true });
      opener = null;
      updateAll();
    }

    videos.forEach(function (v) {
      var trigger = v.closest('.demo-card').querySelector('.demo-expand');
      if (trigger) trigger.addEventListener('click', function () { openLightbox(v, trigger); });
    });
    closeBtn.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) closeLightbox();
    });
    soundBtn.addEventListener('click', function () {
      if (player.muted || player.volume === 0) {
        player.muted = false;
        if (player.volume === 0) player.volume = 1;
        if (player.paused && !(motion && motion.matches)) {
          var playing = player.play();
          if (playing && playing.catch) playing.catch(function () {});
        }
      } else {
        player.muted = true;
      }
      syncSound();
    });
    player.addEventListener('volumechange', syncSound);

    document.addEventListener('keydown', function (e) {
      if (!lightboxOpen || checkoutOpen()) return;
      if (document.fullscreenElement) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        closeLightbox();
        return;
      }
      if (e.key !== 'Tab') return;
      var items = [closeBtn, player, soundBtn, lightboxCta];
      var i = items.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (!e.shiftKey && (i === -1 || i === items.length - 1)) {
        e.preventDefault();
        items[0].focus();
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && lightboxOpen) player.pause();
    });
    window.addEventListener('pagehide', function () {
      if (lightboxOpen) player.pause();
    });
    if (motion && motion.addEventListener) {
      motion.addEventListener('change', function () {
        if (motion.matches && lightboxOpen) player.pause();
      });
    }
  }

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        state.get(v).visible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
        update(v);
      });
    }, { threshold: [0, 0.2] });
    videos.forEach(function (v) { observer.observe(v); });
  } else {
    videos.forEach(function (v) { load(v); v.controls = true; });
  }

  if (allButton) {
    allButton.hidden = false;
    allButton.addEventListener('click', function () {
      allPaused = !allPaused;
      if (!allPaused) videos.forEach(function (v) { state.get(v).paused = false; });
      updateAll();
    });
  }
  if (motion && motion.addEventListener) {
    motion.addEventListener('change', function () {
      allPaused = motion.matches;
      updateAll();
    });
  }
  document.addEventListener('visibilitychange', updateAll);
  window.addEventListener('pagehide', function () { videos.forEach(function (v) { v.pause(); }); });
  updateAll();
})();
