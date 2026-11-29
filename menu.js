// Меню в шапке на телефоне и планшете (до 1024 px): кнопка открывает и закрывает список разделов
(function () {
  var sh = document.querySelector('.shapka');
  var kn = sh && sh.querySelector('.menu-knopka');
  var nav = sh && sh.querySelector('nav');
  if (!kn || !nav) return;
  function postavit(otkr) {
    sh.classList.toggle('otkryto', otkr);
    kn.setAttribute('aria-expanded', String(otkr));
    kn.setAttribute('aria-label', otkr ? 'Закрыть меню' : 'Открыть меню');
  }
  kn.addEventListener('click', function () { postavit(!sh.classList.contains('otkryto')); });
  // нажали на раздел: меню закрывается, страница едет к разделу
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) postavit(false); });
  // нажали мимо меню или Esc: закрыть
  document.addEventListener('click', function (e) { if (!sh.contains(e.target)) postavit(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sh.classList.contains('otkryto')) { postavit(false); kn.focus(); }
  });
  // экран стал широким (меню и так видно): закрыть выпадающее
  var shiroko = window.matchMedia('(min-width:1024px)');
  if (shiroko.addEventListener) shiroko.addEventListener('change', function () { postavit(false); });
})();
