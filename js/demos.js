(function () {
  'use strict';

  /* Carry the current visit's campaign parameters to internal demo links. */
  var keys = ['utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ad_id', 'fbclid', 'gclid'];
  var current = new URLSearchParams(window.location.search);
  Array.prototype.forEach.call(document.querySelectorAll('[data-demo-link]'), function (link) {
    link.addEventListener('click', function () {
      var params = new URLSearchParams(window.location.search);
      var next = new URL(link.getAttribute('href'), window.location.href);
      keys.forEach(function (key) {
        var value = params.get(key) || current.get(key);
        if (value && !next.searchParams.has(key)) next.searchParams.set(key, value);
      });
      link.href = next.pathname + next.search + next.hash;
    });
  });

  var videos = Array.prototype.slice.call(document.querySelectorAll('video[data-demo-video]'));
  if (!videos.length) return;
  var motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var allPaused = !!(motion && motion.matches);
  var state = new Map();
  var allButton = document.getElementById('demoPauseAll');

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
    s.button.textContent = v.paused ? 'Play video' : 'Pause video';
    s.button.setAttribute('aria-label', (v.paused ? 'Play' : 'Pause') + ' ' + s.title);
  }

  function update(v) {
    var s = state.get(v);
    if (s.visible && !document.hidden && !allPaused && !s.paused) {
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
    button.hidden = false;
    v.addEventListener('play', function () {
      var s = state.get(v);
      if (!s.visible || document.hidden) v.pause();
      sync(v);
    });
    v.addEventListener('pause', function () { sync(v); });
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
  });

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
