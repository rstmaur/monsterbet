(function () {
  'use strict';
  var video = document.getElementById('mgptVideo');
  var sound = document.getElementById('mgptVideoSound');
  var toggle = document.getElementById('mgptVideoToggle');
  if (!video || !sound || !toggle) return;

  var motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var loaded = false, visible = false, userPaused = false;
  var trackedPlay = false, trackedUnmute = false, wasMuted = true;

  function reduced() { return !!(motion && motion.matches); }
  function isMuted() { return video.muted || video.volume === 0; }

  function track(name) {
    try {
      var f = window.mbFunnel;
      if (!f || typeof f.granted !== 'function' || !f.granted() || typeof f.send !== 'function') return false;
      f.send(name, {
        video_title: 'MonsterGPT overview',
        video_provider: 'monsterbet.ai',
        video_location: 'home_video'
      });
      return true;
    } catch (e) { return false; }
  }

  function load() {
    if (loaded) return;
    loaded = true;
    Array.prototype.forEach.call(video.querySelectorAll('source[data-src]'), function (source) {
      source.src = source.getAttribute('data-src');
      source.removeAttribute('data-src');
    });
    video.load();
  }

  function sync() {
    var muted = isMuted();
    sound.textContent = muted ? 'Turn sound on' : 'Mute sound';
    sound.setAttribute('aria-pressed', muted ? 'false' : 'true');
    toggle.textContent = video.paused ? 'Play video' : 'Pause video';
  }

  function play() {
    load();
    try {
      var p = video.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function (err) {
          if (err && err.name === 'AbortError') return;
          video.controls = true;
          sync();
        });
      }
    } catch (e) {
      video.controls = true;
    }
    sync();
  }

  function disableAutoplay() {
    video.autoplay = false;
    video.removeAttribute('autoplay');
    video.controls = true;
  }

  video.defaultMuted = true;
  video.muted = true;
  if (reduced()) disableAutoplay();

  video.addEventListener('play', function () {
    if (!loaded) load();
    sync();
  });
  video.addEventListener('playing', function () {
    if (!trackedPlay) trackedPlay = track('video_play');
    sync();
  });
  video.addEventListener('pause', sync);
  video.addEventListener('volumechange', function () {
    var muted = isMuted();
    if (wasMuted && !muted) {
      video.controls = true;
      if (!trackedUnmute) trackedUnmute = track('video_unmute');
    }
    wasMuted = muted;
    sync();
  });

  sound.addEventListener('click', function () {
    if (isMuted()) {
      video.muted = false;
      if (video.volume === 0) video.volume = 1;
      video.controls = true;
      userPaused = false;
      if (video.paused) play();
    } else {
      video.muted = true;
    }
    sync();
  });

  toggle.addEventListener('click', function () {
    if (video.paused) {
      userPaused = false;
      play();
    } else {
      userPaused = true;
      video.autoplay = false;
      video.removeAttribute('autoplay');
      video.pause();
    }
    sync();
  });

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      var entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      if (visible) {
        /* Native controls need a source; preload=none keeps it unloaded
           until the visitor presses play when reduced motion is preferred. */
        if (reduced()) load();
        else if (!userPaused && video.paused) play();
      } else if (!video.paused) {
        video.autoplay = false;
        video.removeAttribute('autoplay');
        video.pause();
      }
    }, { threshold: [0, 0.25] });
    observer.observe(video);
  } else {
    /* Older browsers: leave the poster and let the visitor start playback. */
    load();
    disableAutoplay();
  }

  if (motion) {
    var changed = function () {
      if (reduced()) {
        disableAutoplay();
        video.pause();
        if (visible) load();
      } else if (visible && !userPaused) {
        play();
      }
      sync();
    };
    if (motion.addEventListener) motion.addEventListener('change', changed);
    else if (motion.addListener) motion.addListener(changed);
  }

  var actions = document.getElementById('mgptVideoActions');
  if (actions) actions.hidden = false;
  sync();
})();
