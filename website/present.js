// Presentation mode for the product page: P (or the button, or ?present in the address) turns every section into
// a full-screen slide; arrow keys, Page Up/Down and Space move between slides; Esc or P leaves.
(function () {
  const body = document.body;
  const main = document.querySelector('main');
  const toggle = document.querySelector('.present-toggle');
  const slides = () => [...document.querySelectorAll('.slide')];

  function current() {
    const top = main.scrollTop;
    let index = 0;
    slides().forEach((s, i) => {
      if (s.offsetTop - main.offsetTop <= top + 10) index = i;
    });
    return index;
  }

  function go(delta) {
    const list = slides();
    const next = list[Math.min(list.length - 1, Math.max(0, current() + delta))];
    main.scrollTo({ top: next.offsetTop - main.offsetTop, behavior: 'smooth' });
  }

  function set(on) {
    body.classList.toggle('presenting', on);
    toggle.textContent = on ? 'Exit (Esc)' : 'Present';
    if (on && document.documentElement.requestFullscreen)
      document.documentElement.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  toggle.addEventListener('click', () => set(!body.classList.contains('presenting')));
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const presenting = body.classList.contains('presenting');
    if (e.key === 'p' || e.key === 'P') set(!presenting);
    else if (presenting && e.key === 'Escape') set(false);
    else if (presenting && ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) {
      e.preventDefault();
      go(1);
    } else if (presenting && ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) {
      e.preventDefault();
      go(-1);
    }
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && body.classList.contains('presenting')) set(false);
  });
  if (new URLSearchParams(location.search).has('present')) set(true);
})();
