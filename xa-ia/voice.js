/* XA IA — lecture et conversation vocale en soninké / français. */
(function () {
  'use strict';
  var LANG = 'snk';
  var VOICE_ENABLED = false; // Réactivation après validation native de la reconnaissance et de la synthèse.
  var voices = [];
  var toast = document.getElementById('toast');
  function notice(message) {
    if (!toast) { window.alert(message); return; }
    toast.textContent = message; toast.hidden = false;
    clearTimeout(notice.timer);
    notice.timer = setTimeout(function () { toast.hidden = true; }, 5200);
  }
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    voices = window.speechSynthesis.getVoices() || [];
  }
  function soninkeVoice() {
    loadVoices();
    return voices.find(function (v) {
      var l = String(v.lang || '').toLowerCase();
      return l === 'snk' || l.indexOf('snk-') === 0;
    }) || null;
  }
  function speak(text, language) {
    var clean = String(text || '').trim();
    if (!clean) return Promise.resolve(false);
    language = language || 'snk';
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null; }
    if (language === 'fr') {
      if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) {
        notice('La lecture vocale française n’est pas disponible sur cet appareil.');
        return Promise.reject(new Error('French speech unavailable'));
      }
      window.speechSynthesis.cancel();
      var utterance = new SpeechSynthesisUtterance(clean);
      var french = (window.speechSynthesis.getVoices() || []).find(function(v){ return /^fr([_-]|$)/i.test(v.lang || ''); });
      if (french) utterance.voice = french;
      utterance.lang = french ? french.lang : 'fr-FR';
      utterance.rate = 0.96;
      return new Promise(function(resolve,reject){
        utterance.onend = function(){resolve(true);};
        utterance.onerror = function(){reject(new Error('French speech failed'));};
        window.speechSynthesis.speak(utterance);
      });
    }
    if (!endpoint) return Promise.reject(new Error('Soninke voice service unavailable'));
    return fetch(endpoint + '/speech', { method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'}, body:JSON.stringify({text:clean}) })
      .then(function(res){ if(!res.ok) return res.json().catch(function(){return {};}).then(function(d){throw new Error(d.error||'speech_'+res.status);}); return res.blob(); })
      .then(function(blob){
        currentUrl=URL.createObjectURL(blob); currentAudio=new Audio(currentUrl);
        return new Promise(function(resolve,reject){
          currentAudio.onended=function(){ if(currentUrl){URL.revokeObjectURL(currentUrl);currentUrl=null;} currentAudio=null; resolve(true); };
          currentAudio.onerror=function(){reject(new Error('Audio playback failed'));};
          currentAudio.play().catch(reject);
        });
      });
  }
  function stop() {
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null; }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }
  window.XAVoice = { speak: speak, stop: stop };
  function addButtons(root) {
    if (!VOICE_ENABLED) return;
    (root || document).querySelectorAll('.entry .son').forEach(function (node) {
      if (node.dataset.voiceReady) return;
      node.dataset.voiceReady = '1';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'soninke-speak';
      btn.textContent = 'Voix bientôt disponible';
      btn.disabled = true;
      btn.setAttribute('aria-label', 'Voix bientôt disponible : lecture soninké en préparation');
      if (!VOICE_ENABLED) { node.insertAdjacentElement('afterend', btn); return; }
      btn.addEventListener('click', function () {
        speak(node.textContent).catch(function (err) {
          notice(err && err.message === 'voice_fallback'
            ? 'La voix demandée n’est pas disponible : aucune voix de remplacement ne sera utilisée.'
            : 'Lecture vocale indisponible : ' + String(err && err.message || 'erreur serveur'));
        });
      });
      node.insertAdjacentElement('afterend', btn);
    });
  }
  if ('speechSynthesis' in window) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
  /* ---------- Lecture audio serveur : voix configurée côté Worker ---------- */
  var endpoint = String(window.XA_IA_ENDPOINT || '').trim().replace(/\/+$/, '');
  var currentAudio = null, currentUrl = null;
  function replySpeechText(bubble) {
    var nativeLines = Array.prototype.slice.call(bubble.querySelectorAll('.entry .son, .so'))
      .map(function (n) { return String(n.textContent || '').trim(); }).filter(Boolean);
    if (nativeLines.length) return nativeLines.join('. ');
    var clone = bubble.cloneNode(true);
    clone.querySelectorAll('button,audio,details,.disc,.status,.entry .fr,.entry .ton').forEach(function (n) { n.remove(); });
    return String(clone.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function addReplyButtons(root) {
    if (!VOICE_ENABLED) return;
    (root || document).querySelectorAll('.msg.bot .bubble').forEach(function (bubble) {
      if (bubble.dataset.replyVoiceReady) return;
      bubble.dataset.replyVoiceReady = '1';
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'soninke-speak'; btn.textContent = 'Voix bientôt disponible';
      btn.disabled = true;
      if (!VOICE_ENABLED) { bubble.appendChild(btn); return; }
      btn.textContent = '▶ Écouter la réponse';
      btn.addEventListener('click', function () {
        if (!endpoint) { notice('La voix XA IA n’est pas encore configurée sur le serveur.'); return; }
        var text = replySpeechText(bubble);
        if (!text) return;
        btn.disabled = true; btn.textContent = 'Préparation audio…';
        fetch(endpoint + '/speech', { method:'POST', headers:{'Content-Type':'text/plain;charset=UTF-8'}, body:JSON.stringify({text:text}) })
          .then(function(res){
            if(!res.ok) return res.json().catch(function(){return {};}).then(function(d){throw new Error(d.error||'speech_'+res.status);});
            return res.blob();
          }).then(function(blob){
            if(currentAudio) currentAudio.pause();
            if(currentUrl) URL.revokeObjectURL(currentUrl);
            currentUrl=URL.createObjectURL(blob);currentAudio=new Audio(currentUrl);
            btn.textContent='Ⅱ Lecture en cours';
            currentAudio.onended=function(){btn.textContent='▶ Écouter la réponse';btn.disabled=false;};
            currentAudio.onerror=function(){btn.textContent='▶ Écouter la réponse';btn.disabled=false;notice('Impossible de lire cet audio.');};
            return currentAudio.play();
          }).catch(function(err){
            btn.textContent='▶ Écouter la réponse';notice(err&&err.message==='voice_fallback'?'La voix demandée n’est pas disponible : aucune voix de remplacement ne sera utilisée.':(err&&err.message==='voice_not_configured'?'Ajoute la clé Sonex dans les secrets Cloudflare.':'Synthèse vocale indisponible : '+String(err&&err.message||'erreur serveur')));
          }).finally(function(){btn.disabled=false;});
      });
      bubble.appendChild(btn);
    });
  }
  var chatLog = document.getElementById('log');
  if (chatLog && window.MutationObserver) {
    new MutationObserver(function(records){
      records.forEach(function(r){r.addedNodes.forEach(function(n){if(n.nodeType===1)addReplyButtons(n);});});
    }).observe(chatLog,{childList:true,subtree:true});
    addReplyButtons(chatLog);
  }

  var log = document.getElementById('log');
  if (log && window.MutationObserver) {
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        r.addedNodes.forEach(function (n) { if (n.nodeType === 1) addButtons(n); });
      });
    }).observe(log, { childList: true, subtree: true });
    addButtons(log);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  });
})();