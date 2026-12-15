/* portada-ingles.js — BORRADOR. Evento GA4 trial_class_click. No toca el acceso de alumnos. */
(function () {
  'use strict';
  var sitio = (document.currentScript && document.currentScript.getAttribute('data-sitio')) || location.hostname.split('.')[0];
  var BOOK = 'section-5b0a4ba521825';
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href*="' + BOOK + '"]');
    if (!a) return;
    var donde = a.getAttribute('data-trial') ||
      (a.closest('.barra') ? 'nav' : a.closest('.acceso-nota,.acceso-gate') ? 'bloqueo-tema' : a.closest('.pie') ? 'pie' : 'otro');
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'trial_class_click', { site: sitio, location: donde, page_path: location.pathname, transport_type: 'beacon' });
    }
  }, true);
})();
