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

/* sonidos-ejercicios v1 */
  var SON_CLAVE = 'verbos:sonido', sonCtx = null;
  function sonidoActivo() { try { return localStorage.getItem(SON_CLAVE) !== 'off'; } catch (e) { return true; } }
  // correcto: arpegio ascendente suave (do–mi–sol–do); incorrecto: dos notas graves y cortas, sin estridencia
  function sonido(ok) {
    if (!sonidoActivo()) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      sonCtx = sonCtx || new AC();
      if (sonCtx.state === 'suspended' && sonCtx.resume) sonCtx.resume();
      var t0 = sonCtx.currentTime + 0.02, sal = sonCtx.createGain();
      sal.gain.value = ok ? 0.20 : 0.16; sal.connect(sonCtx.destination);
      var notas = ok ? [[523.25, 0, 0.32], [659.25, 0.07, 0.32], [783.99, 0.14, 0.34], [1046.5, 0.21, 0.5]]
                     : [[246.94, 0, 0.2], [196.00, 0.13, 0.34]];
      notas.forEach(function (n) {
        [['sine', 1], ['triangle', ok ? 0.25 : 0.35]].forEach(function (capa) {
          var o = sonCtx.createOscillator(), g = sonCtx.createGain(), t = t0 + n[1];
          o.type = capa[0]; o.frequency.setValueAtTime(n[0], t);
          if (!ok) o.frequency.exponentialRampToValueAtTime(n[0] * 0.94, t + n[2]);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(capa[1], t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + n[2]);
          o.connect(g); g.connect(sal); o.start(t); o.stop(t + n[2] + 0.05);
        });
      });
    } catch (e) {}
  }
  function cambiarSonido(b) {
    var on = !sonidoActivo();
    try { localStorage.setItem(SON_CLAVE, on ? 'on' : 'off'); } catch (e) {}
    b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '🔊' : '🔇';
    b.title = on ? 'Sound effects: on (tap to mute)' : 'Sound effects: off (tap to turn on)';
    if (on) sonido(true);
  }
  // botón 🔊/🔇 junto al título de los ejercicios (se pone cuando aparecen los ejercicios, también tras el login)
  function crearBotonSonido() {
    var on = sonidoActivo();
    var b = document.createElement('button'); b.type = 'button'; b.className = 'son-efectos';
    b.style.cssText = 'font:inherit;font-size:1.15rem;line-height:1;background:none;border:0;cursor:pointer;min-width:44px;min-height:44px;border-radius:50%;vertical-align:middle;margin-left:.4rem';
    b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', 'Sound effects');
    b.title = on ? 'Sound effects: on (tap to mute)' : 'Sound effects: off (tap to turn on)'; b.textContent = on ? '🔊' : '🔇';
    b.addEventListener('click', function () { cambiarSonido(b); });
    return b;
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

  /* ---------- registro de errores para «Progreso web» (máx. 10000 chars, JSON válido) ---------- */
  function limpiarTxtErr(s, max) {
    var t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return max && t.length > max ? t.slice(0, Math.max(1, max - 1)) + '…' : t;
  }
  function formatearErrores(lista, prefijo) {
    try {
      var MAX = 10000;
      var pre = prefijo ? limpiarTxtErr(prefijo) : '';
      var arr = Array.isArray(lista) ? lista.filter(Boolean) : [];
      function obj(it, lim) {
        return {
          n: typeof it.n === 'number' ? it.n : (+it.n || 0),
          pregunta: limpiarTxtErr(it.pregunta, lim[0]) || '(sin enunciado)',
          respuesta: limpiarTxtErr(it.respuesta, lim[1]) || '(sin respuesta)',
          correcta: limpiarTxtErr(it.correcta, lim[2]) || '(sin dato)'
        };
      }
      if (!arr.length) {
        var sin = pre ? (pre + ' | sin errores') : 'sin errores';
        return sin.length <= MAX ? sin : limpiarTxtErr(pre, MAX - 14) + ' | sin errores';
      }
      var sep = pre ? ' | errores: ' : 'errores: ';
      var reserva = 150;
      if (pre && pre.length + sep.length + reserva > MAX) pre = limpiarTxtErr(pre, Math.max(24, MAX - sep.length - reserva));
      var base = pre + sep;
      var niveles = [[200, 120, 120], [120, 80, 80]];
      for (var k = 0; k < niveles.length; k++) {
        var todo = arr.map(function (it) { return obj(it, niveles[k]); });
        var cand = base + JSON.stringify(todo);
        if (cand.length <= MAX) return cand;
      }
      var packed = [];
      for (var i = 0; i < arr.length; i++) {
        var next = packed.concat([obj(arr[i], niveles[1])]);
        if ((base + JSON.stringify(next)).length <= MAX) packed = next;
        else break;
      }
      if (!packed.length) {
        var uno = [obj(arr[0], [48, 28, 28])];
        if ((base + JSON.stringify(uno)).length <= MAX) packed = uno;
        else packed = [obj(arr[0], [28, 18, 18])];
      }
      return base + JSON.stringify(packed);
    } catch (e) { return null; }
  }

  function textoPregVerbo(q) {
    if (q.antes !== undefined) return (q.texto ? '[audio] ' : '') + q.antes + '___' + q.despues + (q.pista ? ' (' + q.pista + ')' : '');
    return (q.l ? q.l + ' ' : '') + '(' + (q.v || '') + ') · ' + (q.h || DATOS.tiempo_en || '');
  }

  /* ---------- corredor de ejercicios ---------- */
  var TITULOS = {
    elegir: 'Choose the form', emparejar: 'Match person and form', escribir: 'Write the form', escuchar: 'Listen and write',
    completar: 'Complete the sentence', reto: 'Modo reto'
  };
  function correr(art, cfg) {
    var cuerpo = $('.ej-cuerpo', art), st;
    function empezar() {
      st = { qs: cfg.preguntas(), i: 0, ac: 0, max: 0, fallos: [], errores: [] };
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
        listo: function (puntos, max, ms, fallo, errs) {
          if (hecho) return; hecho = true; st.ac += puntos; st.max += max; if (fallo) st.fallos = st.fallos.concat(fallo); if (errs) st.errores = st.errores.concat(errs);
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
        ejercicio: cfg.id, titulo: cfg.titulo, numero: cfg.num, aciertos: st.ac, total: st.max, detalles: (function () { try { if (typeof formatearErrores !== 'function') return st.fallos.length ? 'missed: ' + st.fallos.join(', ') : ''; var s = formatearErrores(st.errores); return s == null ? (st.fallos.length ? 'missed: ' + st.fallos.join(', ') : '') : s; } catch (e) { return st.fallos.length ? 'missed: ' + st.fallos.join(', ') : ''; } })() } }));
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
    var intentos = 0, primero = true, primerFallo = null;
    function dire(cls, txt) { fb.className = 'fb ' + cls; fb.innerHTML = txt; fb.hidden = false; if (txt !== 'Type your answer first.' && (cls === 'ok' || cls === 'mal' || cls === 'casi')) sonido(cls === 'ok'); }
    function comprobar() {
      var r = evaluar(input.value, q);
      if (r === 'vacio') { dire('casi', 'Type your answer first.'); input.focus(); return; }
      intentos++;
      if (r === 'ok') {
        input.disabled = true; ok.disabled = true; fila.classList.add('ok');
        dire('ok', '✓ <b>¡Muy bien!</b>' + (op.alAcertar ? ' ' + op.alAcertar(q) : ''));
        if (op.hablar) hablar(op.hablar(q));
        ctl.listo(primero ? 1 : 0, 1, op.ms || 1300, primero ? null : [q.etiqueta], primero ? null : [{ n: q._n || (ctl.indice + 1), pregunta: textoPregVerbo(q), respuesta: primerFallo, correcta: q.resp }]);
        return;
      }
      if (primerFallo === null) primerFallo = input.value.trim();
      primero = false; fila.classList.add('mal');
      if (intentos >= 3) {
        input.disabled = true; ok.disabled = true;
        dire('mal', 'The answer is <b lang="es">' + esc(q.resp) + '</b>.' + (op.alFallar ? ' ' + op.alFallar(q) : ''));
        if (op.hablar) hablar(op.hablar(q));
        ctl.listo(0, 1, 'boton', [q.etiqueta], [{ n: q._n || (ctl.indice + 1), pregunta: textoPregVerbo(q), respuesta: primerFallo !== null ? primerFallo : input.value.trim(), correcta: q.resp }]); return;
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
  function qsItems() { (DATOS.items || []).forEach(function (it, idx) { if (!it._n) it._n = idx + 1; }); return muestraItems(DATOS.items, PREG_N).map(conEtiqueta); }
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
        var cont = h('div', { class: 'opciones', role: 'group', 'aria-label': 'Options', lang: 'es' }), fb = h('p', { class: 'fb', 'aria-live': 'polite', lang: 'en', hidden: '' }), primero = true, primerFallo = null;
        ops.forEach(function (f) {
          var b = h('button', { type: 'button', class: 'op', text: f });
          b.addEventListener('click', function () {
            if (f === q.r) {
              $$('.op', cont).forEach(function (x) { x.disabled = true; }); b.classList.add('correcta'); b.disabled = true; hablar(f);
              fb.className = 'fb ok'; sonido(true); fb.innerHTML = '✓ <b>¡Muy bien!</b>'; fb.hidden = false; ctl.listo(primero ? 1 : 0, 1, 1100, primero ? null : [q.etiqueta], primero ? null : [{ n: q._n || (ctl.indice + 1), pregunta: textoPregVerbo(q), respuesta: primerFallo, correcta: q.r }]);
            } else { if (primerFallo === null) primerFallo = f; primero = false; b.classList.add('incorrecta'); b.disabled = true; fb.className = 'fb mal'; sonido(false); fb.textContent = 'Not that one. Try again.'; fb.hidden = false; }
          });
          cont.appendChild(b);
        });
        caja.appendChild(cont); caja.appendChild(fb);
      } });
  }
  function ejEmparejar(art) {
    correr(art, { id: 'emparejar', num: numero(art, 2), titulo: TITULOS.emparejar, unidad: 'Verb',
      preguntas: function () {
        (DATOS.pares || []).forEach(function (v, idx) { if (!v._n) v._n = idx + 1; });
        return mezclar(DATOS.pares).slice(0, 2).map(function (v) {
          var g = {}, orden = [];
          v.it.forEach(function (x) { if (!g[x.f]) { g[x.f] = { forma: x.f, ls: [] }; orden.push(x.f); } g[x.f].ls.push(x.l); });
          return { _n: v._n, verbo: v.v, grupos: orden.map(function (f) { return { forma: f, label: g[f].ls.join(' / ') }; }) };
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
              fb.className = 'fb ok'; sonido(true); fb.textContent = '✓'; fb.hidden = false;
              if (hechos === grupos.length) {
                var fallos = Object.keys(malos); fb.textContent = '✓ ¡Muy bien!';
                ctl.listo(grupos.length - fallos.length, grupos.length, 1200, fallos.map(function (k) { return q.verbo + ': ' + k; }), fallos.map(function (k) { return malos[k]; }));
              }
            } else {
              if (!malos[sel.textContent]) malos[sel.textContent] = { n: q._n || (ctl.indice + 1), pregunta: q.verbo + ': ' + sel.textContent, respuesta: g.forma, correcta: sel.__f }; b.classList.add('mal'); setTimeout(function () { b.classList.remove('mal'); }, 600);
              fb.className = 'fb mal'; sonido(false); fb.textContent = 'Not a match. Try another form.'; fb.hidden = false;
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
      preguntas: function () { (DATOS.escuchar || []).forEach(function (f, idx) { if (!f._n) f._n = idx + 1; }); return mezclar(DATOS.escuchar).map(function (f) { var c = {}; Object.keys(f).forEach(function (k) { c[k] = f[k]; }); c.etiqueta = f.resp; return c; }); },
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
      preguntas: function () { (DATOS.completar || []).forEach(function (f, idx) { if (!f._n) f._n = idx + 1; }); return mezclar(DATOS.completar).map(function (f) { var c = {}; Object.keys(f).forEach(function (k) { c[k] = f[k]; }); c.etiqueta = f.resp; return c; }); },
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

  /* ---------- conjugador compacto: elige un verbo (clic o arrastrar a la zona) y conjuga las 7 personas ahí mismo ---------- */
  function conjugador() {
    var raiz = $('[data-conjugador]'), V = DATOS.conj; if (!raiz || !V || !V.length) return;
    var cur = 0, modo = 'practica', soloTerm = true, ultimo = null, uid = (DATOS.slug || 'l').replace(/[^a-z0-9]/g, '');
    raiz.innerHTML = '';
    var det = $('details.todas-tablas'); if (det) det.removeAttribute('open');
    var top = h('div', { class: 'cj-top' }), chips = h('div', { class: 'cj-chips', role: 'group', 'aria-label': 'Verbs in this lesson', lang: 'en' });
    var zona = h('div', { class: 'cj-zona', 'aria-live': 'polite' });
    var barra = h('div', { class: 'cj-barra', lang: 'en' }), grid = h('div', { class: 'cj-grid' }), estado = h('p', { class: 'cj-estado', role: 'status', lang: 'en' });
    var nota = h('p', { class: 'conj-nota cj-nota', lang: 'en', hidden: '' }), tecl = h('div', { class: 'cj-tecl' });
    var chipEls = [];
    if (V.length > 1) {
      chips.appendChild(h('span', { class: 'lbl', text: 'Pick a verb or drag it →' }));
      V.forEach(function (v, i) {
        var b = h('button', { type: 'button', class: 'cj-chip' + (v.aux ? ' aux' : ''), lang: 'es', style: '--c:' + v.c, 'aria-pressed': 'false' });
        b.appendChild(document.createTextNode(v.v)); if (v.u) b.appendChild(h('small', { class: 'cj-uso', text: v.u }));
        b.setAttribute('data-i', i); chipEls.push(b); chips.appendChild(b); arrastrable(b, i);
      });
      top.appendChild(chips);
    }
    top.appendChild(zona); raiz.appendChild(top);
    var bPr = h('button', { type: 'button', class: 'cj-tab', text: '✍ Practice', 'aria-pressed': 'true' }), bMo = h('button', { type: 'button', class: 'cj-tab', text: '👁 Model', 'aria-pressed': 'false' });
    var lbT = h('label', { class: 'cj-sw' }), cbT = h('input', { type: 'checkbox' }); cbT.checked = true; lbT.appendChild(cbT); var txT = h('span', { text: ' Ending only' }); lbT.appendChild(txT);
    var bCh = h('button', { type: 'button', class: 'btn cj-ch', text: 'Check' }), bLi = h('button', { type: 'button', class: 'btn sec cj-ch', text: 'Clear' }), bOi = h('button', { type: 'button', class: 'btn sec cj-ch', text: '▶ Listen to all' });
    var seg = h('div', { class: 'cj-seg', role: 'group', 'aria-label': 'Mode' }, [bPr, bMo]);
    [seg, lbT, bCh, bLi, bOi].forEach(function (e) { barra.appendChild(e); });
    raiz.appendChild(barra); raiz.appendChild(grid); raiz.appendChild(estado); raiz.appendChild(nota); raiz.appendChild(tecl);

    /* teclado de tildes que escribe en el último campo usado */
    var dk = h('div', { class: 'teclado', role: 'group', 'aria-label': 'Accent keys', lang: 'en' }); dk.appendChild(h('span', { class: 'lbl', text: 'Accents:' }));
    'á é í ó ú ñ ü'.split(' ').forEach(function (c) {
      var b = h('button', { type: 'button', text: c, 'aria-label': 'Insert ' + c });
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        var inp = ultimo || $('.cj-fila input', grid); if (!inp) return;
        var i = inp.selectionStart == null ? inp.value.length : inp.selectionStart, f = inp.selectionEnd == null ? i : inp.selectionEnd;
        inp.value = inp.value.slice(0, i) + c + inp.value.slice(f); inp.focus(); inp.setSelectionRange(i + 1, i + 1); limpiarFila(inp.closest('.cj-fila'));
      });
      dk.appendChild(b);
    });
    tecl.appendChild(dk);

    function verbo() { return V[cur]; }
    function elegir(i, foco) {
      cur = i; chipEls.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); b.classList.toggle('sel', k === i); });
      raiz.style.setProperty('--c', V[i].c); pintar(); if (foco) { var f = $('.cj-fila input', grid); if (f) f.focus({ preventScroll: true }); }
    }
    function pintarZona() {
      var v = verbo(); zona.innerHTML = '';
      zona.appendChild(h('span', { class: 'cj-zv', lang: 'es', text: v.v })); if (v.u) zona.appendChild(h('span', { class: 'cj-zu', lang: 'es', text: v.u })); zona.appendChild(h('small', { lang: 'en', text: v.en + (v.aux ? ' · reference only' : '') }));
    }
    function pintar() {
      parar(); var v = verbo(), practica = modo === 'practica'; pintarZona(); grid.innerHTML = ''; ultimo = null;
      var usaTerm = practica && v.term && soloTerm;
      lbT.hidden = !(practica && v.term); txT.textContent = ' ' + (v.tl || 'Ending only'); bCh.hidden = bLi.hidden = !practica; bOi.hidden = practica; tecl.hidden = !practica;
      v.r.forEach(function (r, k) {
        var fila = h('div', { class: 'cj-fila', 'data-k': k }), id = 'cj-' + uid + '-' + k;
        fila.appendChild(h('label', { class: 'cj-pers', lang: 'es', 'for': id, text: r.l }));
        if (practica) {
          var campo = h('span', { class: 'cj-campo' });
          if (usaTerm && r.x) campo.appendChild(h('span', { class: 'cj-pre', lang: 'es', text: r.x }));
          var inp = h('input', { type: 'text', id: id, lang: 'es', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', 'aria-label': r.l + ' · ' + v.v });
          inp.setAttribute('data-x', usaTerm && r.x ? r.x : '');
          inp.addEventListener('focus', function () { ultimo = inp; });
          inp.addEventListener('input', function () { limpiarFila(fila); });
          inp.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return; e.preventDefault(); comprobarFila(fila, true);
            var sig = grid.querySelectorAll('.cj-fila')[k + 1]; if (sig) { var n = $('input', sig); if (n && !n.value) n.focus(); }
          });
          campo.appendChild(inp); fila.appendChild(campo);
          fila.appendChild(h('span', { class: 'cj-est', 'aria-hidden': 'true' }));
          var o = h('button', { type: 'button', class: 'cj-oir', hidden: '', 'aria-label': 'Listen', text: '🔊' }); o.addEventListener('click', function () { conBoton(o, o.getAttribute('data-tts')); }); fila.appendChild(o);
        } else {
          r.f.forEach(function (t) {
            var cont = (v.term && r.x && r.f.length === 1 && t.indexOf(r.x) === 0) ? '<span class="raiz">' + esc(r.x) + '</span><span class="term">' + esc(t.slice(r.x.length)) + '</span>' : '<span class="raiz">' + esc(t) + '</span>';
            var b = h('button', { type: 'button', class: 'forma-btn' + (v.pat ? ' irreg' : ''), lang: 'es', 'aria-label': 'Listen: ' + t, html: cont + '<span class="ico" aria-hidden="true">🔊</span>' });
            b.addEventListener('click', function () { conBoton(b, t); }); b.setAttribute('data-t', t); fila.appendChild(b);
          });
          (r.s || []).forEach(function (t) {
            var b = h('button', { type: 'button', class: 'forma-btn se', lang: 'es', 'aria-label': 'Listen: ' + t + ' (-se form)', html: '<span class="raiz">' + esc(t) + '</span><span class="etq" aria-hidden="true">-se</span><span class="ico" aria-hidden="true">🔊</span>' });
            b.addEventListener('click', function () { conBoton(b, t); }); b.setAttribute('data-t', t); fila.appendChild(b);
          });
        }
        grid.appendChild(fila);
      });
      estado.textContent = ''; estado.className = 'cj-estado';
      nota.hidden = !(v.pat && !practica); nota.innerHTML = v.pat ? '<span lang="en">Pattern:</span> <span lang="es">' + esc(v.pat) + '</span>' : '';
    }
    function limpiarFila(f) { f.classList.remove('ok', 'casi', 'mal'); var e = $('.cj-est', f); if (e) e.textContent = ''; var o = $('.cj-oir', f); if (o) o.hidden = true; }
    function comprobarFila(f, sonar) {
      var v = verbo(), r = v.r[+f.getAttribute('data-k')], inp = $('input', f), t = inp.value.trim(); limpiarFila(f);
      if (!t) return 'vacio';
      var x = inp.getAttribute('data-x'), q = { resp: r.f[0], aceptar: r.f.slice(1).concat(r.s || []) }, res = evaluar(x + t, q), est = $('.cj-est', f);
      f.classList.add(res); est.textContent = res === 'ok' ? '✓' : res === 'casi' ? '≈' : '✗'; est.setAttribute('title', res === 'casi' ? 'Almost! Check the accent' : '');
      if (res === 'casi') { est.textContent = '≈ accent'; est.setAttribute('lang', 'en'); }
      if (sonar) sonido(res === 'ok');
      if (res === 'ok') {
        var buena = r.f.concat(r.s || []).filter(function (b) { return norm(b) === norm(x + t); })[0] || r.f[0], o = $('.cj-oir', f);
        o.setAttribute('data-tts', buena); o.hidden = false; if (sonar) conBoton(o, buena);
      }
      return res;
    }
    function comprobarTodo() {
      var n = 0, ok = 0, vac = 0, casi = 0;
      $$('.cj-fila', grid).forEach(function (f) { var r = comprobarFila(f, false); n++; if (r === 'ok') ok++; else if (r === 'vacio') vac++; else if (r === 'casi') casi++; });
      estado.className = 'cj-estado ' + (ok === n ? 'ok' : 'mix');
      if (!(vac === n)) sonido(ok === n);
      estado.textContent = ok === n ? '🎉 All ' + n + ' correct!' : ok + ' of ' + n + ' correct' + (casi ? ' · ' + casi + ' with an accent to fix' : '') + (vac ? ' · ' + vac + ' empty' : '') + '. Fix the red ones and check again.';
      var mal = $('.cj-fila.mal input, .cj-fila.casi input', grid) || $('.cj-fila:not(.ok) input', grid); if (mal && ok !== n) mal.focus({ preventScroll: true });
    }
    bCh.addEventListener('click', comprobarTodo);
    bLi.addEventListener('click', function () { pintar(); var f = $('.cj-fila input', grid); if (f) f.focus({ preventScroll: true }); });
    function modoA(m) { modo = m; bPr.setAttribute('aria-pressed', m === 'practica' ? 'true' : 'false'); bMo.setAttribute('aria-pressed', m === 'modelo' ? 'true' : 'false'); pintar(); }
    bPr.addEventListener('click', function () { modoA('practica'); }); bMo.addEventListener('click', function () { modoA('modelo'); });
    cbT.addEventListener('change', function () { soloTerm = cbT.checked; pintar(); });
    bOi.addEventListener('click', function () {
      var lista = $$('.forma-btn', grid);
      (function sig(i) { if (i >= lista.length) return; var b = lista[i]; b.classList.add('sonando'); hablar(b.getAttribute('data-t'), function () { b.classList.remove('sonando'); setTimeout(function () { sig(i + 1); }, 250); }); })(0);
    });

    /* clic = elegir; arrastrar (puntero: ratón, dedo o lápiz) hasta la zona = elegir */
    function arrastrable(b, i) {
      var d = null, fantasma = null, sobre = false, cerrando = false;
      function dentro(x, y) { var r = zona.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8; }
      function quitarFantasma() {
        if (fantasma) { try { fantasma.remove(); } catch (e) {} fantasma = null; }
        document.querySelectorAll('body > .cj-fantasma').forEach(function (n) { n.remove(); });
        zona.classList.remove('sobre'); b.classList.remove('arrastrando');
      }
      function fin() { quitarFantasma(); }
      function soltar(e, cancel) {
        if (cerrando) return;
        if (!d) { quitarFantasma(); return; }
        if (e && e.pointerId != null && d.id != null && e.pointerId !== d.id) return;
        cerrando = true;
        var mov = d.mov, pid = d.id, ok = !cancel && mov && e && dentro(e.clientX, e.clientY);
        d = null; quitarFantasma();
        try { if (pid != null) b.releasePointerCapture(pid); } catch (x) {}
        try {
          if (mov) { b.setAttribute('data-nc', '1'); setTimeout(function () { b.removeAttribute('data-nc'); }, 50); if (ok) elegir(i, true); }
        } finally { cerrando = false; }
      }
      b.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return;
        if (d) soltar(e, true);
        d = { id: e.pointerId, x: e.clientX, y: e.clientY, mov: false }; sobre = false;
      });
      b.addEventListener('pointermove', function (e) {
        if (!d || e.pointerId !== d.id) return;
        if (!d.mov) { if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 8) return; d.mov = true; try { b.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
          document.querySelectorAll('body > .cj-fantasma').forEach(function (n) { n.remove(); });
          fantasma = b.cloneNode(true); fantasma.classList.add('cj-fantasma'); fantasma.removeAttribute('id'); document.body.appendChild(fantasma); b.classList.add('arrastrando'); }
        if (fantasma) { fantasma.style.left = e.clientX + 'px'; fantasma.style.top = e.clientY + 'px'; sobre = dentro(e.clientX, e.clientY); zona.classList.toggle('sobre', sobre); }
      });
      b.addEventListener('pointerup', function (e) { soltar(e, false); });
      b.addEventListener('pointercancel', function (e) { soltar(e, true); });
      b.addEventListener('lostpointercapture', function (e) { soltar(e, true); });
      b.addEventListener('click', function () { if (b.getAttribute('data-nc')) return; elegir(i, true); });
      b.addEventListener('dragstart', function (e) { e.preventDefault(); });
      window.addEventListener('blur', function () { soltar({ pointerId: d && d.id }, true); });
      document.addEventListener('visibilitychange', function () { if (document.hidden) soltar({ pointerId: d && d.id }, true); });
      window.addEventListener('pagehide', function () { soltar({ pointerId: d && d.id }, true); });
    }
    elegir(0, false);
  }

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
    conjugador();
    var f = { elegir: ejElegir, emparejar: ejEmparejar, escribir: ejEscribir, escuchar: ejEscuchar, completar: ejCompletar, reto: ejReto };
    $$('article.ejercicio').forEach(function (a) { var k = a.getAttribute('data-ej'); if (f[k]) f[k](a); });
    ['#h-ej', '#h-conj'].forEach(function (s) { var hh = $(s); if (hh && !hh.querySelector('.son-efectos')) hh.appendChild(crearBotonSonido()); });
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
