/* avance-alumnos.js v1 — «Your progress by area»: cuántos temas lleva el alumno en cada área (lecturas, gramática, vocabulario, verbos, medical)
   y nivel. Se pinta dentro de /mi-progreso/ (contenedor [data-avance]) y solo con sesión por correo/Google.
   Datos: (1) catálogo público de cada sitio (/avance-catalogo.json: temas por nivel + nº de ejercicios), generado al construir el sitio;
          (2) las filas del alumno en «Progreso web», vía EdisonAcceso.avance() (resumen del servidor) o, si no existe, EdisonAcceso.historial().
   Regla: un tema está «empezado» con ≥ 1 ejercicio exigido terminado y «hecho» con ≥ UMBRAL de sus ejercicios exigidos.
   No cuentan: «Más práctica» ni los de hablar / «Dilo tú» / Mini role-play (siguen en el historial de puntajes). */
(function () {
  'use strict';
  var UMBRAL = 1;                          // fracción de ejercicios del tema para darlo por hecho (1 = todos)
  var ORDEN = ['lecturas', 'gramatica', 'vocabulario', 'verbos', 'medical'];
  var URLS = { lecturas: 'https://lecturas.edisonspanish.com/', gramatica: 'https://gramatica.edisonspanish.com/', vocabulario: 'https://vocabulario.edisonspanish.com/',
               verbos: 'https://verbos.edisonspanish.com/', medical: 'https://medical.edisonspanish.com/' };
  var BASE = window.AVANCE_BASE || URLS;   // las pruebas locales sustituyen las URL por localhost
  var COSA = { readings: ['reading', 'readings'], topics: ['topic', 'topics'], lessons: ['lesson', 'lessons'], units: ['unit', 'units'] };
  var corriendo = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function enlace(sitio, slug) { return (BASE[sitio] || URLS[sitio]) + slug + (sitio === 'medical' ? '.html' : '/'); }

  /* filas sueltas de «Progreso web» → { 'sitio|tema': { numero: mejor % } } */
  function resumirFilas(filas) {
    var r = {};
    (filas || []).forEach(function (f) {
      var n = +f.numero; if (!(n >= 1)) return;
      var k = f.sitio + '|' + f.tema, t = r[k] || (r[k] = {});
      t[n] = Math.max(t[n] || 0, +f.porcentaje || 0);
    });
    return r;
  }
  /* respuesta del servidor {temas:[{sitio,tema,ej:{numero:%}}]} → el mismo formato */
  function resumirServidor(temas) {
    var r = {};
    (temas || []).forEach(function (t) { r[t.sitio + '|' + t.tema] = t.ej || {}; });
    return r;
  }

  /* estado de un tema: solo cuentan los números «requeridos» del catálogo (sin hablar). Si no vienen, 1..n como antes. */
  function requeridosDe(t) {      // t = [slug, n, título, requeridos?]
    if (t && t[3] && t[3].length) return t[3].map(Number);
    var n = t && t[1] ? +t[1] : 0, r = [];
    for (var i = 1; i <= n; i++) r.push(i);
    return r;
  }
  function estadoTema(reg, n, req) {
    var need = (req && req.length) ? req.map(Number) : [];
    if (!need.length) { for (var i = 1; i <= n; i++) need.push(i); }
    var h = 0;
    need.forEach(function (num) { if (reg && (reg[num] != null || reg[String(num)] != null)) h++; });
    var min = Math.max(1, Math.ceil(UMBRAL * need.length - 1e-9));
    return { hechos: h, n: need.length, estado: h >= min ? 'hecho' : h > 0 ? 'ini' : 'nuevo' };
  }

  function pct(a, b) { return b ? Math.round(100 * a / b * 10) / 10 : 0; }

  function pintarSitio(cat, resumen, actual) {
    var cosa = COSA[cat.cosa] || COSA.topics, totH = 0, totI = 0, tot = 0, filas = '';
    cat.grupos.forEach(function (g) {
      var h = 0, ini = 0, lista = '';
      g.temas.forEach(function (t) {
        var e = estadoTema(resumen[cat.sitio + '|' + t[0]], t[1], t[3]);
        if (e.estado === 'hecho') h++; else if (e.estado === 'ini') ini++;
        var marca = e.estado === 'hecho' ? '✓' : e.estado === 'ini' ? e.hechos + '/' + e.n : '';
        var txt = e.estado === 'hecho' ? 'done' : e.estado === 'ini' ? 'started: ' + e.hechos + ' of ' + e.n + ' exercises' : 'not started';
        lista += '<li class="av-' + e.estado + '"><a href="' + esc(enlace(cat.sitio, t[0])) + '" lang="es">' + esc(t[2]) + '</a><span class="av-marca" title="' + txt + '"><span class="av-sr">' + txt + '</span><span aria-hidden="true">' + marca + '</span></span></li>';
      });
      totH += h; totI += ini; tot += g.temas.length;
      var nivel = /^[AB][12]$/.test(g.id);
      var etiqueta = nivel ? '<span class="av-nv">' + g.id + '</span>' : '<span class="av-nv av-largo" lang="es">' + esc(g.id) + (g.en ? ' <small lang="en">' + esc(g.en) + '</small>' : '') + '</span>';
      var aria = g.id + ': ' + h + ' of ' + g.temas.length + ' done' + (ini ? ', ' + ini + ' started' : '');
      filas += '<li' + (nivel ? ' data-nv="' + g.id + '"' : '') + '><details><summary>' + etiqueta +
        '<span class="av-barra" role="img" aria-label="' + esc(aria) + '"><i class="av-h" style="width:' + pct(h, g.temas.length) + '%"></i><i class="av-i" style="width:' + pct(ini, g.temas.length) + '%"></i></span>' +
        '<span class="av-cifra"><b>' + h + '</b> of ' + g.temas.length + '</span></summary><ul class="av-temas">' + lista + '</ul></details></li>';
    });
    return '<article class="av-card' + (actual ? ' av-actual' : '') + '" data-sitio="' + cat.sitio + '">' +
      '<header><h3><a href="' + esc(BASE[cat.sitio] || URLS[cat.sitio]) + '">' + esc(cat.nombre) + '</a></h3>' + (actual ? '<span class="av-tag">You are here</span>' : '') + '</header>' +
      '<p class="av-total"><b>' + totH + '</b> of ' + tot + ' ' + cosa[1] + ' done' + (totI ? ' <span>· ' + totI + ' started</span>' : '') + '</p>' +
      '<span class="av-barra av-grande" role="img" aria-label="' + totH + ' of ' + tot + ' ' + cosa[1] + ' done"><i class="av-h" style="width:' + pct(totH, tot) + '%"></i><i class="av-i" style="width:' + pct(totI, tot) + '%"></i></span>' +
      '<ul class="av-niveles">' + filas + '</ul></article>';
  }

  function pintarTodo(caja, cats, resumen) {
    var actual = caja.getAttribute('data-sitio') || '';
    var orden = ORDEN.filter(function (s) { return cats[s]; });
    if (actual && orden.indexOf(actual) > 0) { orden.splice(orden.indexOf(actual), 1); orden.unshift(actual); }
    var solo = caja.getAttribute('data-avance') === 'solo';   // variante compacta: solo el área actual
    if (solo) orden = orden.filter(function (s) { return s === actual; });
    var perdidos = ORDEN.filter(function (s) { return !cats[s]; });
    caja.innerHTML = '<h2>Your progress by area</h2>' +
      '<p class="progreso-nota">A topic is <b class="av-leyenda-h">done</b> when you finish ' + (UMBRAL >= 1 ? 'all' : 'most') + ' of its exercises' + (UMBRAL >= 1 ? '' : ' (' + Math.round(UMBRAL * 100) + ' %)') + ' and <b class="av-leyenda-i">started</b> after the first one. Speaking exercises (Dilo tú, Mini role-play) don\'t count. Tap a level to see its topics.</p>' +
      '<div class="av-grid">' + orden.map(function (s) { return pintarSitio(cats[s], resumen, s === actual); }).join('') + '</div>' +
      (perdidos.length && !solo ? '<p class="progreso-nota">Some areas could not be loaded right now. Please try again later.</p>' : '');
  }

  function cargarCatalogo(sitio) {
    return fetch((BASE[sitio] || URLS[sitio]) + 'avance-catalogo.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (c) { return c && c.grupos ? c : null; }, function () { return null; });
  }

  function arrancar() {
    var E = window.EdisonAcceso, cajas = document.querySelectorAll('[data-avance]');
    if (corriendo || !cajas.length || !E || !E.alumno || !E.alumno()) return;
    corriendo = true;
    Array.prototype.forEach.call(cajas, function (c) { c.hidden = false; c.innerHTML = '<p class="progreso-nota">Loading your progress by area…</p>'; });
    var viaHistorial = function () { return E.historial().then(resumirFilas); };      // Apps Script sin la acción «avance» (anterior a v6): últimas 500 filas
    var filas = E.avance ? E.avance().then(resumirServidor, viaHistorial) : viaHistorial();
    Promise.all([filas].concat(ORDEN.map(cargarCatalogo))).then(function (r) {
      var cats = {}; ORDEN.forEach(function (s, i) { if (r[i + 1]) cats[s] = r[i + 1]; });
      Array.prototype.forEach.call(cajas, function (c) { pintarTodo(c, cats, r[0]); });
    }).catch(function () {
      Array.prototype.forEach.call(cajas, function (c) { c.innerHTML = '<p class="progreso-nota">Your progress by area could not be loaded right now.</p>'; });
    }).then(function () { corriendo = false; });
  }

  document.addEventListener('acceso:entrada', arrancar);
  function iniciar() { if (window.EdisonAcceso && window.EdisonAcceso.listo) window.EdisonAcceso.listo.then(arrancar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.AvanceAlumnos = { estadoTema: estadoTema, requeridosDe: requeridosDe, resumirFilas: resumirFilas, resumirServidor: resumirServidor, UMBRAL: UMBRAL };
})();
