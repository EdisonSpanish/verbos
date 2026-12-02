/* Verbos del español — entrenador de conjugación (sin dependencias).
   Una lección = HTML estático (cuadro, frases) + <script type="application/json" id="datos-leccion"> con los ejercicios.
   Si la lección está cifrada (acceso de alumnos), el módulo de acceso la descifra y lanza 'acceso:contenido'.
   Al terminar cada ejercicio se lanza 'ejercicio:terminado' {ejercicio, titulo, numero, aciertos, total, detalles}
   (lo recoge acceso-alumnos-v3.js → «My progress»; cada intento se guarda, el progreso usa el mejor). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { e.appendChild(c); });
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mezclar(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var LS = 'verbos-progreso-v1';
  function leerProg() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
  function guardarProg(slug, ej, pct) {
    try { var p = leerProg(); p[slug] = p[slug] || {}; p[slug][ej] = Math.max(p[slug][ej] || 0, pct); localStorage.setItem(LS, JSON.stringify(p)); } catch (e) { /* modo privado */ }
  }

  /* ---------- voz: MP3 de Kokoro con respaldo a speechSynthesis (una sola vez, sin duplicar) ---------- */
  var haySintesis = 'speechSynthesis' in window, voz = null, actual = null, seq = 0;
  function elegirVoz() {
    if (!haySintesis) return; var vs = speechSynthesis.getVoices(); voz = null;
    ['es-MX', 'es-US', 'es-419', 'es-CO', 'es-AR', 'es'].some(function (p) {
      var v = vs.filter(function (x) { return x.lang.replace('_', '-').indexOf(p) === 0; })[0]; if (v) { voz = v; return true; }
    });
  }
  if (haySintesis) { elegirVoz(); speechSynthesis.onvoiceschanged = elegirVoz; } else document.documentElement.classList.add('sin-voz');
  var DATOS = null, RAIZ = '';
  function parar() { seq++; if (actual) { actual.onended = null; actual.pause(); actual = null; } if (haySintesis) speechSynthesis.cancel(); }
  function hablar(texto, fin) {
    var mi = ++seq, cerrado = false;
    if (actual) { actual.onended = null; actual.pause(); actual = null; } if (haySintesis) speechSynthesis.cancel();
    function terminar() { if (cerrado) return; cerrado = true; if (fin && mi === seq) fin(); }
    function tts() {
      if (mi !== seq) return;
      if (!haySintesis) { terminar(); return; }
      var u = new SpeechSynthesisUtterance(texto); u.lang = voz ? voz.lang : 'es-MX'; if (voz) u.voice = voz; u.rate = 0.9;
      u.onend = terminar; u.onerror = terminar; speechSynthesis.speak(u);
    }
    var src = DATOS && DATOS.audio && DATOS.audio[texto];
    if (!src) { tts(); return; }
    var a = new Audio(RAIZ + src), cayo = false; actual = a;
    function caer() { if (cayo || mi !== seq) return; cayo = true; actual = null; tts(); }
    a.addEventListener('error', caer); a.onended = function () { actual = null; terminar(); };
    var p = a.play(); if (p && p.catch) p.catch(caer);
  }
  function conBoton(btn, texto) {
    btn.classList.add('sonando'); hablar(texto, function () { btn.classList.remove('sonando'); });
    setTimeout(function () { btn.classList.remove('sonando'); }, 6000);
  }

  /* ---------- texto ---------- */
  function norm(s) { return String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase().replace(/[.,;:!?¿¡]+$/, ''); }
  function sinTilde(s) { return norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function evaluar(valor, q) {
    var v = norm(valor); if (!v) return 'vacio';
    var buenas = [q.resp].concat(q.aceptar || []);
    if (buenas.some(function (b) { return norm(b) === v; })) return 'ok';
    if (buenas.some(function (b) { return sinTilde(b) === sinTilde(v); })) return 'casi';
    return 'mal';
  }

  /* ---------- teclado de tildes ---------- */
  function teclado(input) {
    var d = h('div', { class: 'teclado', role: 'group', 'aria-label': 'Accent keys', lang: 'en' });
    d.appendChild(h('span', { class: 'lbl', text: 'Accents:' }));
    'á é í ó ú ñ ü ¿ ¡'.split(' ').forEach(function (c) {
      var b = h('button', { type: 'button', text: c, 'aria-label': 'Insert ' + c });
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        var i = input.selectionStart == null ? input.value.length : input.selectionStart, f = input.selectionEnd == null ? i : input.selectionEnd;
        input.value = input.value.slice(0, i) + c + input.value.slice(f); input.focus(); input.setSelectionRange(i + 1, i + 1);
      });
      d.appendChild(b);
    });
    return d;
  }

  /* ---------- corredor de ejercicios ---------- */
  var TITULOS = {
    elegir: 'Choose the form', emparejar: 'Match person and form', escribir: 'Write the form', escuchar: 'Listen and write',
    completar: 'Complete the sentence', reto: 'Modo reto'
  };
  function correr(art, cfg) {
    var cuerpo = $('.ej-cuerpo', art), st;
    function empezar() {
      st = { qs: cfg.preguntas(), i: 0, ac: 0, max: 0, fallos: [] };
      cuerpo.innerHTML = ''; mostrar();
    }
    function mostrar() {
      parar(); cuerpo.innerHTML = '';
      var q = st.qs[st.i], n = st.qs.length;
      var cab = h('div', { class: 'ej-cab', lang: 'en' });
      if (n > 1) {
        cab.appendChild(h('p', { class: 'contador marcador', text: (cfg.unidad || 'Question') + ' ' + (st.i + 1) + ' ' + (cfg.de || 'of') + ' ' + n }));
        cab.appendChild(h('div', { class: 'barra-prog', 'aria-hidden': 'true' }, [h('i', { style: 'width:' + Math.round(100 * st.i / n) + '%' })]));
      }
      cuerpo.appendChild(cab);
      var caja = h('div', { class: 'ej-q' }); cuerpo.appendChild(caja);
      var hecho = false;
      cfg.pintar(q, caja, {
        indice: st.i, primera: st.i === 0,
        listo: function (puntos, max, ms, fallo) {
          if (hecho) return; hecho = true; st.ac += puntos; st.max += max; if (fallo) st.fallos = st.fallos.concat(fallo);
          var sig = function () { st.i++; if (st.i >= n) fin(); else mostrar(); };
          if (ms === 'boton') {
            var b = h('button', { type: 'button', class: 'btn', lang: 'en', text: st.i + 1 >= n ? 'See my score' : 'Next →' }); b.addEventListener('click', sig); caja.appendChild(h('p', { class: 'sig' }, [b])); b.focus();
          } else setTimeout(sig, ms || 900);
        }
      });
    }
    function fin() {
      parar(); cuerpo.innerHTML = '';
      var pct = st.max ? Math.round(100 * st.ac / st.max) : 0;
      var perfecto = st.ac === st.max;
      var r = h('div', { class: 'resultado', role: 'status', lang: cfg.reto ? 'es' : 'en' });
      r.appendChild(h('p', { class: 'res-titulo', text: cfg.reto ? (perfecto ? '¡Reto perfecto!' : '¡Reto terminado!') : (perfecto ? 'Perfect!' : 'Done!') }));
      r.appendChild(h('p', { class: 'marcador', text: cfg.reto ? (st.ac + ' de ' + st.max + ' a la primera (' + pct + ' %)') : ('First-try score: ' + st.ac + ' of ' + st.max + ' (' + pct + ' %)') }));
      if (st.fallos.length) r.appendChild(h('p', { class: 'repasa', text: (cfg.reto ? 'Para repasar: ' : 'To review: ') + st.fallos.join(', ') }));
      var b = h('button', { type: 'button', class: 'btn sec otra', text: cfg.reto ? 'Jugar otra vez' : '↻ Otra vez' });
      b.addEventListener('click', function () { empezar(); cuerpo.scrollIntoView({ block: 'nearest' }); });
      r.appendChild(b); cuerpo.appendChild(r); b.focus({ preventScroll: true });
      guardarProg(DATOS.slug, cfg.id, pct);
      document.dispatchEvent(new CustomEvent('ejercicio:terminado', { detail: {
        ejercicio: cfg.id, titulo: cfg.titulo, numero: cfg.num, aciertos: st.ac, total: st.max, detalles: st.fallos.length ? 'missed: ' + st.fallos.join(', ') : '' } }));
    }
    empezar();
  }

  /* ---------- pregunta escrita (compartida por «escribir», «escuchar», «completar» y el Modo reto) ---------- */
  function escrita(q, caja, ctl, op) {
    var prompt = op.prompt(q); caja.appendChild(prompt);
    var fila = h('div', { class: 'escribir' }), input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', lang: 'es', 'aria-label': op.aria || 'Your answer' });
    if (op.dentro) op.dentro(input); else fila.appendChild(input);
    var ok = h('button', { type: 'button', class: 'btn', lang: 'en', text: 'Check' }); fila.appendChild(ok);
    caja.appendChild(fila); caja.appendChild(teclado(input));
    var fb = h('p', { class: 'fb', 'aria-live': 'polite', lang: 'en', hidden: '' }); caja.appendChild(fb);
    var intentos = 0, primero = true;
    function dire(cls, txt) { fb.className = 'fb ' + cls; fb.innerHTML = txt; fb.hidden = false; }
    function comprobar() {
      var r = evaluar(input.value, q);
      if (r === 'vacio') { dire('casi', 'Type your answer first.'); input.focus(); return; }
      intentos++;
      if (r === 'ok') {
        input.disabled = true; ok.disabled = true; fila.classList.add('ok');
        dire('ok', '✓ <b>¡Muy bien!</b>' + (op.alAcertar ? ' ' + op.alAcertar(q) : ''));
        if (op.hablar) hablar(op.hablar(q));
        ctl.listo(primero ? 1 : 0, 1, op.ms || 1300, primero ? null : [q.etiqueta]);
        return;
      }
      primero = false; fila.classList.add('mal');
      if (intentos >= 3) {
        input.disabled = true; ok.disabled = true;
        dire('mal', 'The answer is <b lang="es">' + esc(q.resp) + '</b>.' + (op.alFallar ? ' ' + op.alFallar(q) : ''));
        if (op.hablar) hablar(op.hablar(q));
        ctl.listo(0, 1, 'boton', [q.etiqueta]); return;
      }
      dire(r === 'casi' ? 'casi' : 'mal', r === 'casi' ? 'Almost! Check the <b>accent</b>.' : 'Not quite. Try again' + (intentos === 2 ? ' (one more try, then I show the answer).' : '.'));
      input.focus(); input.select();
    }
    ok.addEventListener('click', comprobar);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) comprobar(); } });
    input.addEventListener('input', function () { fila.classList.remove('mal'); });
    if (op.autoenfocar !== false && !ctl.primera) input.focus();
    return { input: input, fila: fila };
  }
  var PREG_N = 10;           // preguntas por ejercicio cuando la lección trae muchas formas (varios verbos)
  /* muestra de n preguntas: no repite (verbo, respuesta) y reparte entre los verbos de la lección */
  function muestraItems(items, n) {
    if (items.length <= n) return mezclar(items);
    var grupos = {}, orden = [], vistos = {};
    mezclar(items).forEach(function (it) {
      var k = it.v + '|' + it.r; if (vistos[k]) return; vistos[k] = 1;
      if (!grupos[it.v]) { grupos[it.v] = []; orden.push(it.v); } grupos[it.v].push(it);
    });
    orden = mezclar(orden); var out = [];
    for (var ronda = 0; out.length < n; ronda++) {
      var hubo = false;
      orden.forEach(function (v) { if (out.length < n && grupos[v][ronda]) { out.push(grupos[v][ronda]); hubo = true; } });
      if (!hubo) break;
    }
    return mezclar(out);
  }
  function conEtiqueta(it) { var c = {}; Object.keys(it).forEach(function (k) { c[k] = it[k]; }); c.resp = it.r; c.etiqueta = (it.v ? it.v + ': ' : '') + (it.l ? it.l + ' ' : '') + it.r; return c; }
  function qsItems() { return muestraItems(DATOS.items, PREG_N).map(conEtiqueta); }
  /* persona + verbo → forma, o (si la lección no tiene tabla por personas, p. ej. «hay») la frase con hueco */
  function promptItem(q) {
    if (q.antes !== undefined) {
      var d = h('div', { class: 'preg' });
      d.appendChild(sentenciaConHueco(q)); d.appendChild(h('p', { class: 'en trad', lang: 'en', text: '“' + q.en + '”' })); return d;
    }
    return h('p', { class: 'preg' }, [
      h('span', { class: 'pers', lang: 'es', text: q.l }), document.createTextNode(' '),
      h('span', { class: 'inf', lang: 'es', text: '(' + q.v + ')' }), document.createTextNode(' → ?'),
      h('span', { class: 'sub', lang: 'en', text: ' ' + (q.h || DATOS.tiempo_en) })]);
  }
  function sentenciaConHueco(it, input) {
    var p = h('p', { class: 'frase-hueco', lang: 'es' });
    p.appendChild(document.createTextNode(it.antes));
    if (input) { p.appendChild(input); } else p.appendChild(h('span', { class: 'hueco-txt', text: '_____' }));
    p.appendChild(document.createTextNode(it.despues)); return p;
  }
  function numero(art, d) { return +art.getAttribute('data-num') || d; }

  /* ---------- los seis ejercicios ---------- */
  function ejElegir(art) {
    correr(art, { id: 'elegir', num: numero(art, 1), titulo: TITULOS.elegir, preguntas: qsItems,
      pintar: function (q, caja, ctl) {
        caja.appendChild(promptItem(q));
        var ops = mezclar([q.r].concat(mezclar(q.o).slice(0, 3)));
        var cont = h('div', { class: 'opciones', role: 'group', 'aria-label': 'Options', lang: 'es' }), fb = h('p', { class: 'fb', 'aria-live': 'polite', lang: 'en', hidden: '' }), primero = true;
        ops.forEach(function (f) {
          var b = h('button', { type: 'button', class: 'op', text: f });
          b.addEventListener('click', function () {
            if (f === q.r) {
              $$('.op', cont).forEach(function (x) { x.disabled = true; }); b.classList.add('correcta'); b.disabled = true; hablar(f);
              fb.className = 'fb ok'; fb.innerHTML = '✓ <b>¡Muy bien!</b>'; fb.hidden = false; ctl.listo(primero ? 1 : 0, 1, 1100, primero ? null : [q.etiqueta]);
            } else { primero = false; b.classList.add('incorrecta'); b.disabled = true; fb.className = 'fb mal'; fb.textContent = 'Not that one. Try again.'; fb.hidden = false; }
          });
          cont.appendChild(b);
        });
        caja.appendChild(cont); caja.appendChild(fb);
      } });
  }
  function ejEmparejar(art) {
    correr(art, { id: 'emparejar', num: numero(art, 2), titulo: TITULOS.emparejar, unidad: 'Verb',
      preguntas: function () {
        return mezclar(DATOS.pares).slice(0, 2).map(function (v) {
          var g = {}, orden = [];
          v.it.forEach(function (x) { if (!g[x.f]) { g[x.f] = { forma: x.f, ls: [] }; orden.push(x.f); } g[x.f].ls.push(x.l); });
          return { verbo: v.v, grupos: orden.map(function (f) { return { forma: f, label: g[f].ls.join(' / ') }; }) };
        });
      },
      pintar: function (q, caja, ctl) {
        var grupos = q.grupos;
        caja.appendChild(h('p', { class: 'consigna', lang: 'en' }, [document.createTextNode('Verb: '), h('b', { lang: 'es', text: q.verbo }), document.createTextNode(' — tap a person, then tap its verb form.')]));
        var izq = h('ul', { class: 'par-col' }), der = h('ul', { class: 'par-col', lang: 'es' }), sel = null, hechos = 0, malos = {}, fb = h('p', { class: 'fb', 'aria-live': 'polite', lang: 'en', hidden: '' });
        grupos.forEach(function (g) {
          var b = h('button', { type: 'button', class: 'par', 'aria-pressed': 'false', text: g.label });
          b.addEventListener('click', function () { if (b.disabled) return; if (sel) sel.setAttribute('aria-pressed', 'false'); sel = b; b.setAttribute('aria-pressed', 'true'); sel.__f = g.forma; });
          izq.appendChild(h('li', {}, [b]));
        });
        mezclar(grupos).forEach(function (g) {
          var b = h('button', { type: 'button', class: 'par', text: g.forma });
          b.addEventListener('click', function () {
            if (b.disabled) return;
            if (!sel) { fb.className = 'fb casi'; fb.textContent = 'First tap a person on the left.'; fb.hidden = false; return; }
            if (sel.__f === g.forma) {
              sel.disabled = true; b.disabled = true; sel.classList.add('hecho'); b.classList.add('hecho'); sel.setAttribute('aria-pressed', 'false'); sel = null; hechos++; hablar(g.forma);
              fb.className = 'fb ok'; fb.textContent = '✓'; fb.hidden = false;
              if (hechos === grupos.length) {
                var fallos = Object.keys(malos); fb.textContent = '✓ ¡Muy bien!';
                ctl.listo(grupos.length - fallos.length, grupos.length, 1200, fallos.map(function (k) { return q.verbo + ': ' + k; }));
              }
            } else {
              malos[sel.textContent] = 1; b.classList.add('mal'); setTimeout(function () { b.classList.remove('mal'); }, 600);
              fb.className = 'fb mal'; fb.textContent = 'Not a match. Try another form.'; fb.hidden = false;
            }
          });
          der.appendChild(h('li', {}, [b]));
        });
        caja.appendChild(h('div', { class: 'pares' }, [izq, der])); caja.appendChild(fb);
      } });
  }
  function ejEscribir(art) {
    correr(art, { id: 'escribir', num: numero(art, 3), titulo: TITULOS.escribir, preguntas: qsItems,
      pintar: function (q, caja, ctl) { escrita(q, caja, ctl, { prompt: promptItem, hablar: function (q) { return q.r; }, aria: 'Verb form' }); } });
  }
  function ejEscuchar(art) {
    correr(art, { id: 'escuchar', num: numero(art, 4), titulo: TITULOS.escuchar,
      preguntas: function () { return mezclar(DATOS.escuchar).map(function (f) { var c = {}; Object.keys(f).forEach(function (k) { c[k] = f[k]; }); c.etiqueta = f.resp; return c; }); },
      pintar: function (q, caja, ctl) {
        var oir = h('button', { type: 'button', class: 'btn oir', lang: 'en', text: '🔊 Listen' }); oir.addEventListener('click', function () { conBoton(oir, q.texto); });
        caja.appendChild(h('p', { class: 'consigna', lang: 'en', text: 'Listen to the sentence and write the missing verb form.' }));
        caja.appendChild(h('p', {}, [oir]));
        var en = function (q) { return '<span class="en" lang="en">' + esc(q.en) + '</span>'; };
        escrita(q, caja, ctl, { prompt: function (q) { return sentenciaConHueco(q); }, alAcertar: en, alFallar: en, ms: 1800, autoenfocar: false });
        if (!ctl.primera) conBoton(oir, q.texto);
      } });
  }
  function ejCompletar(art) {
    correr(art, { id: 'completar', num: numero(art, 5), titulo: TITULOS.completar,
      preguntas: function () { return mezclar(DATOS.completar).map(function (f) { var c = {}; Object.keys(f).forEach(function (k) { c[k] = f[k]; }); c.etiqueta = f.resp; return c; }); },
      pintar: function (q, caja, ctl) {
        var info = h('p', { class: 'pista', lang: 'en' }); info.appendChild(document.createTextNode('Verb: ')); info.appendChild(h('b', { lang: 'es', text: q.pista })); caja.appendChild(info);
        var e = escrita(q, caja, ctl, {
          prompt: function (q) { return h('p', { class: 'en trad', lang: 'en', text: '“' + q.en + '”' }); },
          dentro: function () { /* el campo se coloca dentro de la frase (abajo) */ },
          alAcertar: function (q) { return '<span lang="es">' + esc(q.antes) + '<b>' + esc(q.resp) + '</b>' + esc(q.despues) + '</span>'; }, ms: 2000, aria: 'Missing verb form' });
        e.input.classList.add('en-frase'); e.input.style.width = Math.max(6, q.resp.length + 3) + 'ch';
        caja.insertBefore(sentenciaConHueco(q, e.input), e.fila);
      } });
  }
  function ejReto(art) {
    correr(art, { id: 'reto', num: numero(art, 6), titulo: TITULOS.reto, reto: true, unidad: 'Forma', de: 'de', preguntas: qsItems,
      pintar: function (q, caja, ctl) {
        caja.appendChild(h('p', { class: 'consigna', lang: 'es', text: 'Cada forma se pregunta una vez. Cuenta solo la primera respuesta.' }));
        escrita(q, caja, ctl, { prompt: promptItem, hablar: function (q) { return q.r; }, aria: 'Forma del verbo' });
      } });
  }

  /* ---------- lección ---------- */
  var HECHO = false;
  function iniciar() {
    var datos = $('#datos-leccion'); if (!datos || HECHO) { portada(); return; }
    HECHO = true;
    DATOS = JSON.parse(datos.textContent); RAIZ = document.body.getAttribute('data-raiz') || '../';
    $$('[data-tts]').forEach(function (b) { b.addEventListener('click', function () { conBoton(b, b.getAttribute('data-tts')); }); });
    $$('.oir-todo').forEach(function (todo) {
      todo.addEventListener('click', function () {
        var lista = $$('[data-tts]', todo.closest('.conj-wrap')), vistos = {};
        lista = lista.filter(function (b) { var t = b.getAttribute('data-tts'); if (vistos[t]) return false; vistos[t] = 1; return true; });
        (function sig(i) {
          if (i >= lista.length) return; var b = lista[i]; b.classList.add('sonando');
          hablar(b.getAttribute('data-tts'), function () { b.classList.remove('sonando'); setTimeout(function () { sig(i + 1); }, 250); });
        })(0);
      });
    });
    var f = { elegir: ejElegir, emparejar: ejEmparejar, escribir: ejEscribir, escuchar: ejEscuchar, completar: ejCompletar, reto: ejReto };
    $$('article.ejercicio').forEach(function (a) { var k = a.getAttribute('data-ej'); if (f[k]) f[k](a); });
  }
  /* ---------- portada: marcas de progreso en este navegador ---------- */
  function portada() {
    var lis = $$('[data-prog][data-slug]'); if (!lis.length) return; var p = leerProg();
    lis.forEach(function (el) {
      var r = p[el.getAttribute('data-slug')]; if (!r) return;
      var n = Object.keys(r).length, tot = +el.getAttribute('data-total') || 6;
      el.textContent = n >= tot ? '✓ ' + n + '/' + tot : n + '/' + tot; el.classList.toggle('completo', n >= tot);
    });
  }
  document.addEventListener('acceso:contenido', iniciar);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
