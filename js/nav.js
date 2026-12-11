/* PDFChum: mobile/tablet drop-down menu for the tool navigation bar. Loaded on every page. */
(function () {
  var btn = document.querySelector('.menu-btn'), nav = document.getElementById('site-nav');
  if (!btn || !nav) return;
  function setOpen(open) {
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  function isOpen() { return btn.getAttribute('aria-expanded') === 'true'; }
  btn.addEventListener('click', function () {
    setOpen(!isOpen());
    if (isOpen()) { var first = nav.querySelector('a'); if (first) first.focus({ preventScroll: true }); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) { setOpen(false); btn.focus(); }
  });
  document.addEventListener('click', function (e) {
    if (isOpen() && !nav.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  });
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
  // close it if the screen grows to desktop width, where the links show in the bar
  var mq = window.matchMedia('(min-width: 1200px)');
  (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(function (m) { if (m.matches) setOpen(false); });
})();
