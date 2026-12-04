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
      var k = f.sitio + '|' + f.tema, t = r[k] || (r[k] = { nums: {}, ids: {} });
      var n = +f.numero, pct = +f.porcentaje || 0;
      if (n >= 1) t.nums[n] = Math.max(t.nums[n] || 0, pct);
      if (f.ejercicio) t.ids[String(f.ejercicio)] = Math.max(t.ids[String(f.ejercicio)] || 0, pct);
    });
    return r;
  }
  /* respuesta del servidor {temas:[{sitio,tema,ej:{numero:%}}]} → el mismo formato (sin ids) */
  function resumirServidor(temas) {
    var r = {};
    (temas || []).forEach(function (t) { r[t.sitio + '|' + t.tema] = { nums: t.ej || {}, ids: {} }; });
    return r;
  }

  /* estado de un tema: solo cuentan los números «requeridos» del catálogo (sin hablar). Si no vienen, 1..n como antes. */
  function requeridosDe(t) {      // t = [slug, n, título, requeridos?]
    if (t && t[3] && t[3].length) return t[3].map(Number);
    var n = t && t[1] ? +t[1] : 0, r = [];
    for (var i = 1; i <= n; i++) r.push(i);
    return r;
  }
  function numsDe(reg) { return (reg && (reg.nums || (!reg.ids ? reg : {}))) || {}; }
  function estadoTema(reg, n, req, reqIds) {
    var h = 0, needN = 0;
    if (reqIds && reqIds.length && reg && reg.ids) {
      needN = reqIds.length;
      reqIds.forEach(function (id) { if (reg.ids[id] != null) h++; });
    } else {
      var nums = numsDe(reg), need = (req && req.length) ? req.map(Number) : [];
      if (!need.length) { for (var i = 1; i <= n; i++) need.push(i); }
      needN = need.length;
      need.forEach(function (num) { if (nums[num] != null || nums[String(num)] != null) h++; });
    }
    var min = Math.max(1, Math.ceil(UMBRAL * needN - 1e-9));
    return { hechos: h, n: needN, estado: h >= min ? 'hecho' : h > 0 ? 'ini' : 'nuevo' };
  }

  function pct(a, b) { return b ? Math.round(100 * a / b * 10) / 10 : 0; }

  function pintarSitio(cat, resumen, actual) {
    var cosa = COSA[cat.cosa] || COSA.topics, totH = 0, totI = 0, tot = 0, filas = '';
    cat.grupos.forEach(function (g) {
      var h = 0, ini = 0, lista = '';
      g.temas.forEach(function (t) {
        var e = estadoTema(resumen[cat.sitio + '|' + t[0]], t[1], t[3], t[4]);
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
    var perdidos = permitidos().filter(function (s) { return !cats[s]; });
    caja.innerHTML = '<h2>Your progress by area</h2>' +
      '<p class="progreso-nota">A topic is <b class="av-leyenda-h">done</b> when you finish ' + (UMBRAL >= 1 ? 'all' : 'most') + ' of its exercises' + (UMBRAL >= 1 ? '' : ' (' + Math.round(UMBRAL * 100) + ' %)') + ' and <b class="av-leyenda-i">started</b> after the first one. Speaking exercises (Dilo tú, Mini role-play) don\'t count. Tap a level to see its topics.</p>' +
      '<div class="av-grid">' + orden.map(function (s) { return pintarSitio(cats[s], resumen, s === actual); }).join('') + '</div>' +
      (perdidos.length && !solo ? '<p class="progreso-nota">Some areas could not be loaded right now. Please try again later.</p>' : '');
  }

  /* Acceso por sitio (módulo v3.7-sitios): solo se muestran las áreas a las que el alumno tiene acceso (medical solo si lo tiene en «Sitios»).
     Con un módulo anterior (sin sitiosListos) se muestran todas, como hasta ahora. PERMITIDOS se fija al cargar los datos. */
  var PERMITIDOS = null;
  function permitidos() { return PERMITIDOS || ORDEN; }
  function sitiosPermitidos() {
    var E = window.EdisonAcceso;
    if (!E || !E.sitiosListos) return Promise.resolve(ORDEN.slice());
    return E.sitiosListos().then(function (l) { return ORDEN.filter(function (s) { return l.indexOf(s) >= 0; }); });
  }
  function cargarCatalogo(sitio) {
    return fetch((BASE[sitio] || URLS[sitio]) + 'avance-catalogo.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (c) { return c && c.grupos ? c : null; }, function () { return null; });
  }

  var CACHE = 'es-avance-historial';
  function historialFilas() {
    var E = window.EdisonAcceso, a = E && E.alumno && E.alumno();
    if (!a || !E.historial) return Promise.reject(new Error('sin-sesion'));
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE) || 'null');
      if (c && c.correo === a.correo && Array.isArray(c.filas)) return Promise.resolve(c.filas);
    } catch (e) {}
    return E.historial().then(function (filas) {
      try { sessionStorage.setItem(CACHE, JSON.stringify({ correo: a.correo, filas: filas, ts: Date.now() })); } catch (e) {}
      return filas;
    });
  }
  document.addEventListener('ejercicio:terminado', function () { try { sessionStorage.removeItem(CACHE); } catch (e) {} });

  function sitioActual() {
    if (window.AVANCE_SITIO) return window.AVANCE_SITIO;
    var h = (location.hostname || '').split('.')[0], p = +location.port;
    if (/^(lecturas|gramatica|vocabulario|verbos|medical)$/.test(h)) return h;
    return ({ 8841: 'lecturas', 8842: 'gramatica', 8843: 'vocabulario', 8844: 'verbos', 8845: 'medical' })[p] || '';
  }

  /* Selectores del índice de cada sitio. Medical: las tarjetas viven en el bloque cifrado y aparecen tras 'acceso:contenido'. */
  var LISTA = {
    lecturas: { item: 'li[data-carpeta]', slug: function (el) { return el.getAttribute('data-carpeta'); }, ancla: 'strong' },
    gramatica: { item: 'li[data-tema]', slug: function (el) { return el.getAttribute('data-tema'); }, ancla: 'strong' },
    vocabulario: { item: 'li[data-tema]', slug: function (el) { return el.getAttribute('data-tema'); }, ancla: 'strong' },
    verbos: { item: 'li[data-tema]', slug: function (el) { return el.getAttribute('data-tema'); }, ancla: 'strong' },
    medical: { item: 'a.tarjeta-u[href*="unidad-"], .nav-lista a[href*="unidad-"]', slug: function (el) { var m = /unidad-(\d+)/.exec(el.getAttribute('href') || ''); return m ? 'unidad-' + m[1] : ''; }, ancla: 'h3' }
  };

  function hayListaTemas() {
    var s = sitioActual(), L = LISTA[s];
    return !!(L && document.querySelector(L.item));
  }
  function mapaTemas(cat) {
    var m = {};
    if (cat && cat.grupos) cat.grupos.forEach(function (g) { g.temas.forEach(function (t) { m[t[0]] = t; }); });
    return m;
  }
  function textoPct(e) {
    if (!e || !e.n || e.hechos <= 0) return '';
    var p = Math.round(100 * e.hechos / e.n);
    if (p <= 0) return '';
    return (p >= 100 || e.estado === 'hecho') ? '✓ 100 %' : (p + ' %');
  }
  function ponerPct(ancla, txt, e) {
    if (!ancla) return;
    var s = ancla.querySelector(':scope > .av-pct');
    if (!txt) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement('span'); s.className = 'av-pct'; ancla.appendChild(s); }
    s.classList.toggle('av-ok', e.estado === 'hecho' || (e.n && e.hechos >= e.n));
    s.setAttribute('lang', 'en');
    s.setAttribute('title', e.hechos + ' of ' + e.n + ' exercises');
    s.textContent = txt;
  }
  function pintarIndice(cat, resumen) {
    var s = sitioActual(), L = LISTA[s];
    if (!L || !cat) return;
    var mapa = mapaTemas(cat), nPintados = 0;
    document.querySelectorAll(L.item).forEach(function (el) {
      var slug = L.slug(el), t = mapa[slug]; if (!t) return;
      var e = estadoTema(resumen[cat.sitio + '|' + slug], t[1], t[3], t[4]);
      var ancla = el.querySelector(L.ancla) || (el.tagName === 'A' && !el.querySelector('h3') ? el : el.querySelector('a'));
      if (ancla && ancla.tagName === 'A' && ancla.querySelector('strong')) ancla = ancla.querySelector('strong');
      ponerPct(ancla, textoPct(e), e);
      nPintados++;
    });
    if (nPintados) document.documentElement.classList.add('av-indice-listo');
  }

  var datosP = null;
  function cargarDatos() {
    var E = window.EdisonAcceso;
    if (datosP) return datosP;
    var viaHistorial = function () { return historialFilas().then(resumirFilas); };
    var filas = (E.avance ? E.avance().then(resumirServidor, viaHistorial) : viaHistorial());
    datosP = sitiosPermitidos().then(function (perm) {
      PERMITIDOS = perm;
      return Promise.all([filas].concat(perm.map(cargarCatalogo))).then(function (r) {
        var cats = {}; perm.forEach(function (s, i) { if (r[i + 1]) cats[s] = r[i + 1]; });
        return { resumen: r[0], cats: cats };
      });
    });
    return datosP;
  }

  function arrancar() {
    var E = window.EdisonAcceso, cajas = document.querySelectorAll('[data-avance]');
    if (!E || !E.alumno || !E.alumno()) return;
    if (!cajas.length && !hayListaTemas() && !LISTA[sitioActual()]) return;
    Array.prototype.forEach.call(cajas, function (c) { if (!c.dataset.avCargando) { c.dataset.avCargando = '1'; c.hidden = false; c.innerHTML = '<p class="progreso-nota">Loading your progress by area…</p>'; } });
    cargarDatos().then(function (d) {
      Array.prototype.forEach.call(cajas, function (c) { pintarTodo(c, d.cats, d.resumen); });
      pintarIndice(d.cats[sitioActual()], d.resumen);
    }).catch(function () {
      Array.prototype.forEach.call(cajas, function (c) { c.innerHTML = '<p class="progreso-nota">Your progress by area could not be loaded right now.</p>'; });
    });
  }

  document.addEventListener('acceso:entrada', arrancar);
  document.addEventListener('acceso:contenido', arrancar);   // medical: las tarjetas del índice se descifran después
  function iniciar() { if (window.EdisonAcceso && window.EdisonAcceso.listo) window.EdisonAcceso.listo.then(arrancar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.AvanceAlumnos = { estadoTema: estadoTema, requeridosDe: requeridosDe, resumirFilas: resumirFilas, resumirServidor: resumirServidor, historialFilas: historialFilas, UMBRAL: UMBRAL };
})();
