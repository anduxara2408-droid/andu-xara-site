/* XA IA — page de discussion : menu +, recherche web, recherche approfondie, image, réponses en flux. */
(function () {
  'use strict';

  var WA = String(window.XA_IA_WA || '22249037697');
  var ENDPOINT = String(window.XA_IA_ENDPOINT || '').trim().replace(/\/+$/, '');
  var turn = 0, failures = 0, deadUntil = 0;
  var FACE = 'xa-ia/img/xa-ia-visage.jpg';
  var engine = null;
  var busy = false;
  var modes = { web: false, deep: false };
  var image = null; // { dataUrl, media_type, data }
  var history = [];  // { role, content } pour le serveur

  function $(id) { return document.getElementById(id); }
  function h(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function waLink(msg) { return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(msg); }

  var scroller = $('scroll'), log = $('log'), chipsBox = $('chips'), input = $('input'), sendBtn = $('send');

  /* ---------- Texte riche minimal (gras, listes), sans HTML injecté ---------- */
  function inline(el, text) {
    var parts = String(text).split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g);
    parts.forEach(function (p) {
      if (/^\*\*[^*]+\*\*$/.test(p)) { var b = h('strong'); b.textContent = p.slice(2, -2); el.appendChild(b); }
      else if (/^\*[^*\s][^*]*\*$/.test(p)) { var i = h('em'); i.textContent = p.slice(1, -1); el.appendChild(i); }
      else if (/^`[^`]+`$/.test(p)) { var c = h('code'); c.textContent = p.slice(1, -1); el.appendChild(c); }
      else if (p) el.appendChild(document.createTextNode(p));
    });
  }
  function renderRich(el, text) {
    el.textContent = '';
    var lines = String(text).replace(/\r/g, '').split('\n'), list = null, para = null;
    function flush() { para = null; list = null; }
    lines.forEach(function (ln) {
      var m;
      if (!ln.trim()) { para = null; return; }
      if (/^\s*([-*_])\1{2,}\s*$/.test(ln)) { flush(); return; }
      if ((m = ln.match(/^\s*#{1,4}\s+(.*)$/))) { flush(); var hd = h('h4', 'hd'); inline(hd, m[1].replace(/\*\*/g, '')); el.appendChild(hd); return; }
      if ((m = ln.match(/^\s*>\s?(.*)$/))) { flush(); var qq = h('p', 'qt'); inline(qq, m[1]); el.appendChild(qq); return; }
      if ((m = ln.match(/^\s*[-*•]\s+(.*)$/))) {
        if (!list || list.tagName !== 'UL') { list = h('ul'); el.appendChild(list); para = null; }
        var li = h('li'); inline(li, m[1]); list.appendChild(li);
      } else if ((m = ln.match(/^\s*\d+[.)]\s+(.*)$/))) {
        if (!list || list.tagName !== 'OL') { list = h('ol'); el.appendChild(list); para = null; }
        var li2 = h('li'); li2.value = parseInt(ln, 10) || 1; inline(li2, m[1]); list.appendChild(li2);
      } else if ((m = ln.match(/^\s*\*\*([^*]+)\*\*\s*$/))) {
        flush(); var so = h('p', 'so'); so.textContent = m[1]; el.appendChild(so);
      } else if ((m = ln.match(/^\s*(?:Se lit|Lecture|Prononciation)\s*:\s*(.*)$/i))) {
        flush(); var rd = h('p', 'rd'); rd.appendChild(h('span', 'k', 'Se lit : ')); rd.appendChild(document.createTextNode(m[1].replace(/^[«"\s]+|[»"\s]+$/g, ''))); el.appendChild(rd);
      } else if ((m = ln.match(/^\s*(?:→|->|=>)\s*(.*)$/))) {
        flush(); var tr = h('p', 'tr'); inline(tr, m[1]); el.appendChild(tr);
      } else {
        list = null;
        if (!para) { para = h('p'); el.appendChild(para); } else para.appendChild(document.createElement('br'));
        inline(para, ln);
      }
    });
  }


  /* ---------- Garde-fou : aucun soninké non vérifié n'est affiché ---------- */
  var GUARD = null;
  function gnorm(t) { return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ɲñŋ]/g, 'n').replace(/q/g, 'x'); }
  function gtok(t) { return gnorm(t).split(/[^a-z0-9]+/).filter(Boolean); }
  var PRON = { n: 1, an: 1, a: 1, o: 1, xa: 1, i: 1, wa: 1, do: 1, su: 1, ya: 1 };
  function buildGuard(corpus) {
    var g = { vocab: {}, big: {}, exact: {} };
    ((corpus && corpus.entries) || []).forEach(function (e) {
      [e.son, e.ton].forEach(function (v) {
        if (!v) return;
        var t = gtok(v); if (!t.length) return;
        g.exact[t.join(' ')] = 1;
        t.forEach(function (w, i) { g.vocab[w] = 1; if (i < t.length - 1) g.big[w + ' ' + t[i + 1]] = 1; });
      });
    });
    Object.keys(PRON).forEach(function (w) { g.vocab[w] = 1; });
    GUARD = g;
  }
  function sonEvidence(line) {
    if (!GUARD) return 'composed';
    var t = gtok(line); if (!t.length) return 'none';
    if (t.length === 1) return GUARD.vocab[t[0]] ? 'lexical' : 'composed';
    return GUARD.exact[t.join(' ')] ? 'documented' : 'composed';
  }
  var BOLD = /^\s*\*\*(.+?)\*\*\s*$/;
  var guardHasUnverifiedSoninke = false;
  var guardHasDocumentedSoninke = false;
  var guardHasLexicalSoninke = false;
  function guard(text, final) {
    guardHasUnverifiedSoninke = false;
    guardHasDocumentedSoninke = false;
    guardHasLexicalSoninke = false;
    if (!GUARD) return final ? text : text.replace(/(^|\n)\s*\*\*[^\n]*$/, '$1');
    var lines = String(text).replace(/\r/g, '').split('\n'), out = [], i = 0;
    while (i < lines.length) {
      var m = lines[i].match(BOLD);
      if (!m) { out.push(lines[i]); i++; continue; }
      var j = i + 1;
      while (j < lines.length && lines[j].trim() && !BOLD.test(lines[j])) j++;
      if (j >= lines.length && !final) break; // bloc encore en cours d'écriture
      // A novel form is provisional, not automatically false: keep it visible
      // and mark it for speaker review instead of silently deleting it.
      var evidence = sonEvidence(m[1]);
      if (evidence === 'composed') guardHasUnverifiedSoninke = true;
      else if (evidence === 'documented') guardHasDocumentedSoninke = true;
      else if (evidence === 'lexical') guardHasLexicalSoninke = true;
      out.push.apply(out, lines.slice(i, j));
      i = j;
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }
  function addLanguageCaution(bubble) {
    if (!bubble) return;
    if (guardHasDocumentedSoninke) bubble.appendChild(h('p', 'disc', 'Phrase retrouvée dans une source documentaire : sa variante locale et son naturel restent à confirmer par un locuteur.'));
    if (guardHasLexicalSoninke) bubble.appendChild(h('p', 'disc', 'Mot issu du lexique documentaire : son usage dans cette situation doit être confirmé.'));
    if (guardHasUnverifiedSoninke) bubble.appendChild(h('p', 'disc', 'Phrase composée par XA·IA : sa grammaire et son naturel doivent encore être confirmés par un locuteur.'));
  }
  var DEBUG_ON = /[?&]debug\b/.test(location.search);

  /* ---------- Fiches de mots (sans mention de source) ---------- */
  function entryNode(it) {
    var d = h('div', 'entry');
    d.appendChild(h('div', 'son', it.son));
    if (it.ton && it.ton !== it.son) d.appendChild(h('div', 'ton', it.ton));
    d.appendChild(h('div', 'fr', it.fr));
    if (it.audio) { var au = h('audio'); au.controls = true; au.preload = 'none'; au.src = it.audio; au.setAttribute('aria-label', 'Écouter ' + it.son); d.appendChild(au); }
    return d;
  }

  /* ---------- Fil de discussion ---------- */
  function hideWelcome() { $('welcome').hidden = true; }
  function addMsg(role, nodes) {
    hideWelcome();
    var m = h('div', 'msg ' + role);
    if (role === 'bot') { var f = h('img', 'face'); f.src = FACE; f.alt = ''; f.width = 32; f.height = 32; m.appendChild(f); }
    var b = h('div', 'bubble');
    (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (n) { b.appendChild(typeof n === 'string' ? h('p', '', n) : n); });
    m.appendChild(b);
    log.appendChild(m);
    scroller.scrollTop = scroller.scrollHeight;
    return { row: m, bubble: b };
  }
  function setChips(list) {
    chipsBox.textContent = '';
    (list || []).forEach(function (label) {
      var c = h('button', 'chip', label); c.type = 'button';
      c.addEventListener('click', function () { send(label); });
      chipsBox.appendChild(c);
    });
  }
  function quizNode(q) {
    var box = h('div'); box.appendChild(h('p', '', q.prompt));
    var opts = h('div', 'opts'), done = false, btns = [];
    q.options.forEach(function (o) {
      var b = h('button', 'opt', o.label); b.type = 'button';
      b.addEventListener('click', function () {
        if (done) return; done = true;
        btns.forEach(function (x) { x.btn.disabled = true; if (x.o.correct) x.btn.classList.add('ok'); });
        if (!o.correct) b.classList.add('no');
        box.appendChild(h('p', '', o.correct ? 'Bravo, c’est ça.' : 'Pas tout à fait. La bonne réponse :'));
        if (q.answer) box.appendChild(entryNode(q.answer));
        setChips(['Encore un quiz', 'Salutations', 'Les nombres']);
        scroller.scrollTop = scroller.scrollHeight;
      });
      btns.push({ btn: b, o: o }); opts.appendChild(b);
    });
    box.appendChild(opts);
    return box;
  }
  var lastUser = '';
  function renderLocal(r) {
    var nodes = [], MAX = 8, items = r.items || []; if (r.text) nodes.push(r.text);
    items.slice(0, MAX).forEach(function (it) { nodes.push(entryNode(it)); });
    if (items.length > MAX) {
      var more = h('div', 'entry more');
      var btn = h('button', 'chip', 'Voir les ' + items.length + ' entrées du thème'); btn.type = 'button';
      btn.addEventListener('click', function () { location.href = 'xa-ia-savoir.html#dico=' + r.cat; });
      more.appendChild(btn); nodes.push(more);
    }
    if (r.quiz) nodes.push(quizNode(r.quiz));
    if (turn === 0 && r.type !== 'converse') { var dn = h('p', 'disc', 'XA IA est une IA conçue pour parler et enseigner le soninké. Elle peut faire des erreurs.'); nodes.push(dn); }
    addMsg('bot', nodes);
    remember(lastUser, summary(r));
    setChips(Array.isArray(r.chips) ? r.chips : (r.quiz ? [] : ['Salutations', 'Faire un quiz']));
  }

  /* ---------- Serveur (flux) ---------- */
  /* Lit une réponse du Worker quel que soit son format : flux SSE, lignes JSON, JSON simple, texte brut. */
  function pick(o) {
    if (o == null) return null;
    if (typeof o === 'string') return o;
    var t = o.type;
    if (t === 'status' && o.text) return { status: o.text };
    if (t === 'source' && o.url) return { source: o };
    if (t === 'error' || (o.error && typeof o.error === 'string')) return { error: String(o.error || o.text || o.message || 'error') };
    if (t === 'done') return null;
    if (o.choices && o.choices[0]) {
      var c = o.choices[0], d = c.delta && c.delta.content;
      if (typeof d === 'string') return d;
      if (c.message && typeof c.message.content === 'string') return c.message.content;
      if (typeof c.text === 'string') return c.text;
    }
    if (o.content && Array.isArray(o.content)) { return o.content.map(function (x) { return x && x.text ? x.text : ''; }).join(''); }
    if (o.delta && typeof o.delta === 'object' && typeof o.delta.text === 'string') return o.delta.text;
    var keys = ['text', 'delta', 'reply', 'response', 'answer', 'output', 'message', 'content', 'result'];
    for (var i = 0; i < keys.length; i++) { var v = o[keys[i]]; if (typeof v === 'string' && v) return v; }
    if (o.data && typeof o.data === 'object') return pick(o.data);
    return null;
  }
  function feed(o, on) {
    var r = pick(o);
    if (r == null) return;
    if (typeof r === 'string') on({ type: 'text', text: r });
    else if (r.status) on({ type: 'status', text: r.status });
    else if (r.source) on({ type: 'source', url: r.source.url, title: r.source.title });
    else if (r.error) { var e = new Error('server ' + r.error); e.fromServer = true; throw e; }
  }
  function readStream(res, on) {
    var ct = String(res.headers.get('content-type') || '');
    if (!res.body || !res.body.getReader || (/json|text\/plain/i.test(ct) && !/event-stream|x-ndjson/i.test(ct))) {
      return res.text().then(function (txt) {
        var o = null; try { o = JSON.parse(txt); } catch (e) { o = txt; }
        if (typeof o === 'string' && /^\s*(data:|\{)/m.test(o)) { o.split(/\r?\n/).forEach(function (ln) { lineIn(ln, on); }); }
        else feed(o, on);
      });
    }
    var reader = res.body.getReader(), dec = new TextDecoder(), buf = '';
    function pump() {
      return reader.read().then(function (x) {
        if (x.done) { if (buf.trim()) lineIn(buf, on); return; }
        buf += dec.decode(x.value, { stream: true });
        var cut;
        while ((cut = buf.search(/\r?\n/)) >= 0) {
          var m = buf.slice(cut).match(/^\r?\n/)[0].length;
          var line = buf.slice(0, cut); buf = buf.slice(cut + m);
          lineIn(line, on);
        }
        return pump();
      });
    }
    return pump();
  }
  function lineIn(line, on) {
    line = String(line).trim();
    if (!line || line === 'data: [DONE]' || line === 'data:[DONE]' || /^(event|id|retry):/.test(line)) return;
    if (line.indexOf('data:') === 0) line = line.slice(5).trim();
    if (!line || line === '[DONE]') return;
    var o; try { o = JSON.parse(line); } catch (e) { return; }
    feed(o, on);
  }
  var DEBUG = /[?&]debug\b/.test(location.search);
  function why(msg) { try { console.warn('[XA IA] serveur indisponible :', msg); } catch (e) {} window.XA_IA_LAST = msg; if (DEBUG) showToast('Serveur : ' + msg); }
  function askServer(payload, handlers) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, payload.deep ? 120000 : 60000);
    payload.question = payload.message;
    return fetch(ENDPOINT + (/\/chat$/.test(ENDPOINT) ? '' : '/chat'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined
    }).then(function (res) {
      if (!res.ok) return res.text().then(function (t) { throw new Error('http ' + res.status + ' ' + String(t).slice(0, 120)); });
      return readStream(res, function (ev) { clearTimeout(timer); timer = setTimeout(function () { if (ctl) ctl.abort(); }, 60000); handlers(ev); });
    }).then(function () { clearTimeout(timer); }, function (e) { clearTimeout(timer); why(String(e && e.message || e)); throw e; });
  }

  function serverUsable() { return !!ENDPOINT && Date.now() > deadUntil; }
  function wantsServer(r) { return serverUsable() && r.type !== 'quiz' && r.type !== 'category' && r.type !== 'dialogue' && r.type !== 'greeting' && !(r.type === 'result' && r.items && r.items.length && r.items[0].score >= 100); }
  function noteFail() { if (++failures >= 2) { deadUntil = Date.now() + 60000; failures = 0; } }

  function summary(r) {
    var t = r.text || '';
    (r.items || []).slice(0, 4).forEach(function (it) { t += '\n' + it.son + ' = ' + it.fr; });
    return t;
  }
  function remember(user, assistant) {
    history.push({ role: 'user', content: user }, { role: 'assistant', content: assistant });
    if (history.length > 16) history = history.slice(-16);
    turn++;
  }
  function done() { busy = false; sendBtn.disabled = !input.value.trim() && !image; }

  function extractsFor(text) {
    var out = [], seen = {};
    function add(list) {
      list.forEach(function (r) {
        if (r.fuzzy || out.length >= 10) return;
        var k = r.son + '|' + r.fr; if (seen[k]) return; seen[k] = 1; out.push(r.son + ' = ' + r.fr);
      });
    }
    try {
      add(engine.search(text));
      if (out.length < 10) {
        String(text).split(/[\s,;:.!?'’"«»()]+/).filter(function (w) { return w.length > 2; }).forEach(function (w) { add(engine.search(w)); });
      }
    } catch (e) {}
    return out;
  }

  function streamReply(text, shot, fallback, language) {
    var mode = { web: modes.web || modes.deep, deep: modes.deep };
    var msgs = history.slice(-10).concat([{ role: 'user', content: text }]);
    var out = addMsg('bot', typingNode());
    var bubble = out.bubble, acc = '', sources = [], statusEl = null, raf = 0, got = false;
    function paint() {
      raf = 0;
      var keep = statusEl;
      renderRich(bubble, guard(acc, false));
      if (keep && !got) bubble.insertBefore(keep, bubble.firstChild);
      scroller.scrollTop = scroller.scrollHeight;
    }
    return askServer({ messages: msgs, message: text, extracts: extractsFor(text), turn: turn, web: mode.web, deep: mode.deep, language: language || '', image: shot ? { media_type: shot.media_type, data: shot.data } : null }, function (ev) {
      if (ev.type === 'text') { got = true; acc += ev.text; if (!raf) raf = requestAnimationFrame(paint); }
      else if (ev.type === 'status') {
        if (!got) { bubble.textContent = ''; statusEl = h('div', 'status', ev.text); bubble.appendChild(statusEl); }
      } else if (ev.type === 'source') { sources.push(ev); }
    }).then(function () {
      if (raf) cancelAnimationFrame(raf);
      if (!acc.trim()) { why('réponse vide ou format non reconnu'); throw new Error('empty'); }
      acc = guard(acc, true);
      if (!acc.trim()) { why('soninké non vérifié retiré'); throw new Error('guarded'); }
      failures = 0;
      renderRich(bubble, acc);
      addLanguageCaution(bubble);
      if (sources.length) {
        var d = h('details', 'web'); d.appendChild(h('summary', '', 'Pages consultées sur le web'));
        var seen = {};
        sources.forEach(function (s) {
          if (!/^https?:\/\//.test(s.url) || seen[s.url]) return; seen[s.url] = 1;
          var a = h('a', '', s.title || s.url); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; d.appendChild(a);
        });
        if (d.children.length > 1) bubble.appendChild(d);
      }
      remember(text, acc);
      setChips(language ? [] : ['Comment dit-on « merci » ?', 'Apprends-moi à compter', 'Faire un quiz']);
      done();
      return acc;
    }).catch(function () {
      if (raf) cancelAnimationFrame(raf);
      if (acc.trim()) { acc = guard(acc, true); renderRich(bubble, acc); addLanguageCaution(bubble); remember(text, acc); done(); return acc; }
      if (language) { addMsg('bot', language === 'snk' ? 'N ga seeda. An toxo?' : 'Je n’ai pas réussi à te répondre. Réessaie, je t’écoute.'); done(); return ''; }
      noteFail();
      out.row.remove();
      if (shot) {
        addMsg('bot', 'Je n’arrive pas à regarder cette image pour le moment. Réessaie dans un instant, ou écris-moi ce que tu vois et je te donne le nom en soninké.');
        setChips(['Comment dit-on « eau » ?', 'Les salutations']);
        turn++;
      } else renderLocal(fallback);
      done();
    });
  }
  function typingNode() {
    var t = h('span', 'typing'); t.setAttribute('aria-label', 'XA IA écrit');
    t.appendChild(h('i')); t.appendChild(h('i')); t.appendChild(h('i')); return t;
  }

  function send(text, voiceOptions) {
    text = (text || '').trim();
    var shot = image;
    if ((!text && !shot) || busy || !engine) return;
    if (!text && shot) text = 'Qu’est-ce que c’est ? Donne-moi son nom.';
    busy = true; sendBtn.disabled = true;
    var userNodes = [];
    if (shot) { var fig = h('div', 'photo'); var im = h('img'); im.src = shot.dataUrl; im.alt = 'Image envoyée'; fig.appendChild(im); userNodes.push(fig); }
    userNodes.push(voiceOptions && voiceOptions.voice ? '🎙️ Message vocal' : text);
    addMsg('user', userNodes);
    clearImage();

    lastUser = text;
    var r = engine.reply(text, { hour: new Date().getHours(), first: turn === 0, n: turn });
    if (voiceOptions && voiceOptions.voice) { setChips([]); return streamReply(text, null, null, voiceOptions.language || 'snk'); }
    if (shot || wantsServer(r)) { setChips([]); return streamReply(text, shot, r); }
    var wait = addMsg('bot', typingNode());
    setTimeout(function () { wait.row.remove(); renderLocal(r); done(); }, 300);
  }

  /* ---------- Menu + : modes et image ---------- */
  var menu = $('menu'), plus = $('plus'), toast = $('toast');
  function showToast(t) { toast.textContent = t; toast.hidden = false; clearTimeout(showToast.t); showToast.t = setTimeout(function () { toast.hidden = true; }, 3200); }
  function toggleMenu(open) {
    var o = typeof open === 'boolean' ? open : menu.hidden;
    menu.hidden = !o; plus.setAttribute('aria-expanded', String(o));
    if (o) { var f = menu.querySelector('button'); if (f) f.focus(); }
  }
  function paintModes() {
    var box = $('modes'); box.textContent = '';
    [['deep', 'Recherche approfondie'], ['web', 'Recherche sur le web']].forEach(function (m) {
      if (!modes[m[0]]) return;
      var c = h('span', 'mode', m[1]);
      var x = h('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Retirer ' + m[1]);
      x.addEventListener('click', function () { modes[m[0]] = false; paintModes(); });
      c.appendChild(x); box.appendChild(c);
    });
    Array.prototype.forEach.call(menu.querySelectorAll('[data-act="web"],[data-act="deep"]'), function (b) {
      var on = !!modes[b.dataset.act]; b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on);
    });
  }
  var IMAGE_ON = window.XA_IA_IMAGE === true;
  if (!IMAGE_ON) {
    var imBtn = menu.querySelector('[data-act="image"]'); if (imBtn) imBtn.remove();
    var imFile = $('file'); if (imFile) imFile.remove();
    plus.setAttribute('aria-label', 'Ajouter une recherche');
  }
  function clearImage() { image = null; $('attach').textContent = ''; if ($('file')) $('file').value = ''; }
  function setImage(file) {
    if (!IMAGE_ON) return;
    if (!file || !/^image\//.test(file.type)) { showToast('Choisis une photo (JPEG, PNG ou WebP).'); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var max = 1568, w = img.naturalWidth, hgt = img.naturalHeight, k = Math.min(1, max / Math.max(w, hgt));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(hgt * k);
      var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      var data = c.toDataURL('image/jpeg', 0.85); URL.revokeObjectURL(url);
      image = { dataUrl: data, media_type: 'image/jpeg', data: data.split(',')[1] };
      var box = $('attach'); box.textContent = '';
      var t = h('div', 'thumb'); var im = h('img'); im.src = data; im.alt = 'Image à envoyer';
      var x = h('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Retirer l’image'); x.addEventListener('click', function () { clearImage(); sendBtn.disabled = !input.value.trim(); });
      t.appendChild(im); t.appendChild(x); box.appendChild(t);
      sendBtn.disabled = false; input.focus();
    };
    img.onerror = function () { URL.revokeObjectURL(url); showToast('Cette image ne peut pas être lue. Essaie une photo JPEG ou PNG.'); };
    img.src = url;
  }
  plus.addEventListener('click', function (e) { e.stopPropagation(); toggleMenu(); });
  document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target)) toggleMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { toggleMenu(false); plus.focus(); } });
  Array.prototype.forEach.call(menu.querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () {
      var act = b.dataset.act;
      toggleMenu(false);
      if (act === 'image' && $('file')) $('file').click();
      else { modes[act] = !modes[act]; if (act === 'deep' && modes.deep) modes.web = false; if (act === 'web' && modes.web) modes.deep = false; paintModes(); input.focus(); }
    });
  });
  if ($('file')) $('file').addEventListener('change', function (e) { setImage(e.target.files && e.target.files[0]); });

  /* ---------- Conversation vocale bidirectionnelle ---------- */
  (function () {
    var mic = $('mic');
    if (!mic) return;
    var recorder = null, stream = null, chunks = [], recording = false, voiceSession = false, voiceLang = 'snk';
    function state(active, label) {
      recording = active;
      mic.classList.toggle('rec', active);
      mic.classList.toggle('voice-session', voiceSession);
      mic.setAttribute('aria-pressed', active || voiceSession ? 'true' : 'false');
      mic.setAttribute('aria-label', label || (recording ? 'Terminer mon message vocal' : voiceSession ? 'Arrêter la conversation vocale' : 'Démarrer la conversation vocale'));
    }
    function release() {
      if (stream) stream.getTracks().forEach(function(t){t.stop();});
      stream = null; recorder = null;
    }
    function startListening() {
      if (!voiceSession) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        showToast('Le microphone vocal n’est pas pris en charge sur ce navigateur.'); voiceSession = false; state(false); return;
      }
      navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}).then(function(s){
        if (!voiceSession) { s.getTracks().forEach(function(t){t.stop();}); return; }
        stream = s; chunks = [];
        var types = ['audio/webm;codecs=opus','audio/webm','audio/mp4'];
        var mime = types.find(function(t){return MediaRecorder.isTypeSupported(t);}) || '';
        recorder = new MediaRecorder(stream, mime ? {mimeType:mime} : undefined);
        recorder.ondataavailable = function(e){if(e.data && e.data.size) chunks.push(e.data);};
        recorder.onstop = function(){
          var blob = new Blob(chunks,{type:recorder.mimeType || 'audio/webm'});
          release(); state(false);
          if (blob.size) processVoice(blob);
          else if (voiceSession) startListening();
        };
        recorder.start(); state(true,'Terminer mon message vocal');
        showToast('Je t’écoute. Appuie sur le micro quand tu as terminé.');
      }).catch(function(){
        release(); voiceSession = false; state(false);
        showToast('Autorise le microphone dans les paramètres du navigateur.');
      });
    }
    function latinTranscript(text) {
      var value = String(text || '').trim();
      if (!value || !/[A-Za-zÀ-ÖØ-öø-ÿɲŋ]/.test(value)) return false;
      // Le Soninké de XA·IA s'écrit en alphabet latin. Une sortie en arabe,
      // ourdou, devanagari ou autre écriture déclenche un second moteur.
      return !/[^\u0020-\u024F\u0250-\u02AF\u1E00-\u1EFF\u2000-\u206F0-9]/.test(value);
    }
    function transcribeWith(route, blob) {
      return fetch(ENDPOINT + route, {
        method:'POST',
        headers:{'Accept':'application/json','Content-Type':(blob.type || 'audio/webm').split(';')[0]},
        body:blob
      }).then(function(res){
        return res.json().catch(function(){return {};}).then(function(data){
          if(!res.ok) {
            var code=Number(data.provider_status||res.status);
            if(code===402) throw new Error('Le crédit gratuit de reconnaissance Sonex est épuisé.');
            if(code===401) throw new Error('La clé du service Sonex est invalide.');
            throw new Error(data.message || 'transcription_'+res.status);
          }
          if(!data.text) throw new Error('Aucune phrase reconnue.');
          return data;
        });
      });
    }
    function whisperFallback(blob) {
      showToast('Deuxième moteur de reconnaissance…');
      return transcribeWith('/transcribe/whisper', blob).then(function(data){
        if(!latinTranscript(data.text)) throw new Error('Les moteurs n’ont pas reconnu une phrase en alphabet soninké. Répète lentement, s’il te plaît.');
        data.engine = data.engine || 'Whisper — secours';
        data.used_fallback = true;
        return data;
      });
    }
    function processVoice(blob) {
      if (!voiceSession || !ENDPOINT) return;
      showToast('Je t’écoute…');
      transcribeWith('/transcribe', blob).then(function(data){
        if (latinTranscript(data.text)) return data;
        return whisperFallback(blob);
      }, function(){
        return whisperFallback(blob);
      }).then(function(data){
        if(!voiceSession) return;
        return send(data.text,{voice:true,language:voiceLang}).then(function(reply){
          if(!voiceSession) return;
          if(!reply) { startListening(); return; }
          return window.XAVoice.speak(reply,voiceLang).then(function(){ if(voiceSession) startListening(); });
        });
      }).catch(function(err){
        if(!voiceSession) return;
        showToast(err && err.message ? err.message : 'Une erreur vocale est survenue. Réessaie.');
        startListening();
      });
    }
    function greeting(language) {
      return language === 'fr'
        ? 'Bonjour, je suis XA IA, l’assistant vocal d’Andu-Xara. Tu peux me parler naturellement. Je t’écoute.'
        : 'Salaamu aleykum! N toxo XA IA. An moxo?';
    }
    mic.addEventListener('click',function(){
      if (voiceSession) {
        if (recording && recorder && recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          voiceSession = false;
          if (window.XAVoice) window.XAVoice.stop();
          state(false);
          showToast('Conversation vocale terminée.');
        }
        return;
      }
      var selectedVoiceLanguage = ($('voice-language') && $('voice-language').value) || 'snk';
      voiceLang = /^fr(?:-|$)/i.test(selectedVoiceLanguage) ? 'fr' : 'snk';
      voiceSession = true; state(false,'Arrêter la conversation vocale');
      showToast('XA IA se présente…');
      if (!window.XAVoice || typeof window.XAVoice.speak !== 'function') {
        voiceSession = false; state(false); showToast('Le lecteur vocal XA IA ne s’est pas chargé.'); return;
      }
      window.XAVoice.speak(greeting(voiceLang),voiceLang).then(function(){
        if (voiceSession) startListening();
      }).catch(function(){
        voiceSession = false; state(false);
        showToast(voiceLang === 'snk' ? 'La voix soninké ne peut pas démarrer. Vérifie la connexion.' : 'La voix française ne peut pas démarrer sur cet appareil.');
      });
    });
  })();

  /* ---------- Saisie ---------- */
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 160) + 'px'; sendBtn.disabled = busy || (!input.value.trim() && !image); }
  input.addEventListener('input', grow);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit(); }
  });
  $('form').addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; grow(); send(v); });
  Array.prototype.forEach.call(document.querySelectorAll('.starter'), function (b) { b.addEventListener('click', function () { send(b.dataset.q); }); });

  /* ---------- Démarrage ---------- */
  paintModes();
  XAData.ready.then(function (d) {
    engine = d.engine; buildGuard(d.corpus);
    sendBtn.disabled = !input.value.trim();
    var q = (location.search.match(/[?&]q=([^&]+)/) || [])[1];
    if (q) { try { send(decodeURIComponent(q.replace(/\+/g, ' '))); } catch (e) {} }
  }).catch(function () {
    addMsg('bot', 'Je n’arrive pas à me charger pour le moment. Vérifie ta connexion puis recharge la page.');
  });
})();
