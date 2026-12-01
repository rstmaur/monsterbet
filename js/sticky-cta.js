/* Reveal the bottom CTA only after the hero has scrolled behind the header,
   so the bar never covers the first screen. */
(function () {
  'use strict';
  var bar = document.getElementById('stickyCta');
  var hero = document.getElementById('hero');
  if (!bar || !hero) return;

  function cutoff() {
    var header = document.querySelector('.topbar');
    return (header ? header.getBoundingClientRect().bottom : 60) + 8;
  }
  function update() {
    bar.classList.toggle('show', hero.getBoundingClientRect().bottom <= cutoff());
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
