(function () {
  'use strict';
  var video = document.getElementById('mgptVideo');
  var sound = document.getElementById('mgptVideoSound');
  if (!video || !sound) return;

  var motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var loaded = false, userPaused = false, visible = false, seen = false, autoPausePending = false;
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
    sound.textContent = isMuted() ? 'Unmute' : 'Mute';
  }

  function play(withSound) {
    if (!withSound) {
      video.defaultMuted = true;
      video.muted = true;
    }
    load();
    if (!withSound) video.muted = true;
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

  function pause() {
    userPaused = true;
    video.autoplay = false;
    video.removeAttribute('autoplay');
    video.controls = true;
    video.pause();
  }

  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  if (reduced()) {
    video.autoplay = false;
    video.removeAttribute('autoplay');
    video.controls = true;
    load();
  }

  video.addEventListener('play', function () {
    userPaused = false;
    if (!loaded) load();
    sync();
  });
  video.addEventListener('playing', function () {
    if (!trackedPlay) trackedPlay = track('video_play');
    sync();
  });
  video.addEventListener('pause', function () {
    if (autoPausePending) {
      autoPausePending = false;
    } else {
      userPaused = true;
      video.autoplay = false;
      video.removeAttribute('autoplay');
    }
    sync();
  });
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
      if (video.paused) play(true);
    } else {
      video.muted = true;
    }
    sync();
  });

  /* Tap or click the video, or focus it and press Enter or Space, to pause.
     Native controls remain available after pausing. */
  video.addEventListener('click', function () {
    if (!video.controls) {
      if (video.paused) play(false);
      else pause();
    }
  });
  video.addEventListener('keydown', function (e) {
    if (video.controls || e.target !== video) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (video.paused) play(false);
      else pause();
    }
  });

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      var entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      if (visible) {
        seen = true;
        if (reduced()) load();
        else if (!userPaused && video.paused) play(false);
      } else if (seen && !video.paused) {
        /* Playback starts on page load, even below the fold.
           Preserve pausing off screen after the visitor has seen the video. */
        autoPausePending = true;
        video.autoplay = false;
        video.removeAttribute('autoplay');
        video.pause();
      }
    }, { threshold: [0, 0.25] });
    observer.observe(video);
  }

  if (motion) {
    var changed = function () {
      if (reduced()) {
        if (!video.paused) autoPausePending = true;
        pause();
        load();
        userPaused = false;
      } else if (!userPaused && video.paused && (visible || !seen)) {
        play(false);
      }
      sync();
    };
    if (motion.addEventListener) motion.addEventListener('change', changed);
    else if (motion.addListener) motion.addListener(changed);
  }

  var actions = document.getElementById('mgptVideoActions');
  if (actions) actions.hidden = false;
  sync();
  if (!reduced()) play(false);
})();
