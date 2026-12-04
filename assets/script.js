// Плавный скролл к якорям
document.querySelectorAll('a[href^="#"]').forEach(link => {
  link.addEventListener('click', function (e) {
    const hash = this.getAttribute('href');
    if (hash.length < 2) return;
    const target = document.querySelector(hash);
    if (!target) return;
    e.preventDefault();
    const headerH = document.getElementById('header')?.offsetHeight || 0;
    const y = target.getBoundingClientRect().top + window.pageYOffset - (hash === '#top' ? 0 : headerH);
    window.scrollTo({ top: y, behavior: 'smooth' });
    history.replaceState(null, '', hash);
  });
});

// Появление при скролле
const revealObserver = ('IntersectionObserver' in window)
  ? new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 })
  : null;

window.observeReveals = function () {
  const els = document.querySelectorAll('.reveal:not(.is-visible)');
  if (!revealObserver) { els.forEach(el => el.classList.add('is-visible')); return; }
  els.forEach(el => revealObserver.observe(el));
};

// Параллакс слоёв фона + тень у шапки
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const header = document.getElementById('header');
function onScroll() {
  const y = window.scrollY;
  if (header) header.classList.toggle('header--solid', y > 40);
  if (reduceMotion) return;
  document.querySelectorAll('.scene [data-depth]').forEach(layer => {
    layer.style.setProperty('--py', (-y * parseFloat(layer.dataset.depth)) + 'px');
  });
}
window.addEventListener('scroll', onScroll, { passive: true });

document.addEventListener('DOMContentLoaded', () => {
  window.observeReveals();
  onScroll();
});
