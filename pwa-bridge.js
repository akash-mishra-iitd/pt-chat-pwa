/**
 * pwa-bridge.js: Standalone Chat + Jarvis PWA runtime + google.script.run / google.script.url shim.
 * Connects the top-level installable Chat PWA to your authenticated Project Tracker Apps Script
 * deployment (?mode=pwa-bridge) using strict origin-allowlisted postMessage (CHAT_PWA_ORIGINS).
 */
(function () {
  'use strict';
  var DEFAULT_WEBAPP_URL = 'https://script.google.com/a/antifilms.in/macros/s/AKfycbwELebMO2yFGLUhW61I1LkcuvWBO6OLNczn0YWn3uvTyTblOxHtkzkcRrnB1gGzm5mw/exec';
  var STORE_KEY = 'pt_chat_pwa_cfg_v1';
  function loadCfg() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveCfg() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(CFG)); } catch (e) {}
  }
  var CFG = loadCfg();
  var B = {
    webAppUrl: CFG.webAppUrl || DEFAULT_WEBAPP_URL,
    connected: false,
    connecting: true,
    everConnected: false,
    statusState: 'wait',
    statusLabel: 'Connecting',
    user: '',
    source: null,
    origin: '',
    popupWin: null,
    popupPoll: null,
    connTimer: null,
    seq: 0,
    queue: [],
    inflight: {},
    deferredInstall: null
  };
  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function isTrustedGoogleBridgeOrigin(origin) {
    return /^https:\/\/[a-z0-9._-]+script\.googleusercontent\.com$/i.test(origin) ||
      /^https:\/\/script\.google\.com$/i.test(origin);
  }
  function bridgeUrl(popup) {
    var base = String(B.webAppUrl || '').trim().split('?')[0];
    if (!base) return '';
    return base + '?mode=pwa-bridge' + (popup ? '&popup=1' : '');
  }
  function renderSlot() {
    var slot = el('jcInstallSlot');
    if (!slot) return;
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    var isStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    var showInstall = !!B.deferredInstall || (isIOS && !isStandalone);
    var dotCls = 'pwa-dot' + (B.statusState === 'ok' ? ' ok' : (B.statusState === 'err' ? ' err' : ''));
    slot.innerHTML =
      (showInstall ? '<button class="btn sm jc-send" style="height:30px;padding:0 10px" id="pwaInstallBtn">Install App</button>' : '') +
      '<button class="pwa-pill" id="pwaConnBtn" title="Apps Script bridge connection &amp; Chat PWA setup">' +
      '<span class="' + dotCls + '"></span><span class="jc-hide-sm">' + esc(B.statusLabel) + '</span></button>';
    var ib = el('pwaInstallBtn');
    if (ib) {
      ib.onclick = async function () {
        if (B.deferredInstall) {
          B.deferredInstall.prompt();
          try { await B.deferredInstall.userChoice; } catch (e) {}
          B.deferredInstall = null;
          renderSlot();
        } else {
          openSetupModal();
        }
      };
    }
    var cb = el('pwaConnBtn');
    if (cb) cb.onclick = openSetupModal;
  }
  window.PT_CHAT_ON_RENDER = renderSlot;
  function setStatus(state, label) {
    B.statusState = state;
    B.statusLabel = label;
    var ban = el('pwaBanner');
    if (ban) ban.classList.toggle('show', state === 'err');
    renderSlot();
  }
  function dispatchReq(item) {
    var id = 'req_' + (++B.seq) + '_' + Date.now();
    var timer = setTimeout(function () {
      delete B.inflight[id];
      B.timeouts = (B.timeouts || 0) + 1;
      if (B.timeouts >= 2) {
        B.connected = false;
        B.hadDisconnect = true;
        setStatus('err', 'Session expired');
        var bt = el('pwaBannerText');
        if (bt) bt.textContent = 'Google session timed out. Click "Connect Google Session" or Retry to reconnect.';
      }
      if (item.onFail) item.onFail(new Error('Request timed out. Check your bridge connection and try again.'));
    }, 40000);
    B.inflight[id] = { onOk: item.onOk, onFail: item.onFail, timer: timer };
    try {
      B.source.postMessage({
        type: 'PT_VOICE_BRIDGE_REQ',
        id: id,
        action: item.action,
        payload: item.payload || {}
      }, B.origin);
    } catch (err) {
      clearTimeout(timer);
      delete B.inflight[id];
      B.connected = false;
      setStatus('err', 'Disconnected');
      if (item.onFail) item.onFail(new Error('Apps Script bridge closed. Click Retry or Connect Google Session.'));
    }
  }
  function flushQueue() {
    while (B.queue.length && B.connected && B.source) {
      dispatchReq(B.queue.shift());
    }
  }
  function failQueue(msg) {
    while (B.queue.length) {
      var it = B.queue.shift();
      if (it.onFail) it.onFail(new Error(msg));
    }
  }
  function connectIframe() {
    clearTimeout(B.connTimer);
    clearInterval(B.popupPoll);
    B.connected = false;
    B.connecting = true;
    B.source = null;
    B.origin = '';
    setStatus('wait', 'Connecting');
    var url = bridgeUrl(false);
    var frame = el('pwaBridgeFrame');
    if (!url || !frame) { B.connecting = false; setStatus('err', 'Set URL'); return; }
    frame.src = url;
    B.connTimer = setTimeout(function () {
      if (!B.connected) {
        B.connecting = false;
        setStatus('err', 'Connect needed');
        var bt = el('pwaBannerText');
        if (bt) {
          bt.textContent = 'Could not auto-connect (not signed in, cookies blocked, or ' +
            window.location.origin + ' is not in CHAT_PWA_ORIGINS).';
        }
        failQueue('Bridge did not connect automatically. Click "Connect Google Session" above, then retry.');
      }
    }, 8000);
  }
  function connectPopup() {
    var url = bridgeUrl(true);
    if (!url) { openSetupModal(); return; }
    clearTimeout(B.connTimer);
    clearInterval(B.popupPoll);
    setStatus('wait', 'Connecting...');
    B.popupWin = window.open(url, 'pt_chat_pwa_bridge_popup', 'width=460,height=520');
    if (!B.popupWin) {
      setStatus('err', 'Popup blocked');
      var bt = el('pwaBannerText');
      if (bt) bt.textContent = 'Popup was blocked by your browser. Allow popups and click Connect Google Session again.';
      return;
    }
    B.popupPoll = setInterval(function () {
      if (B.connected) { clearInterval(B.popupPoll); return; }
      try {
        if (!B.popupWin || B.popupWin.closed) {
          clearInterval(B.popupPoll);
          B.popupWin = null;
          if (!B.connected) {
            connectIframe();
            if (typeof window.PT_RETRY_BOOT === 'function') window.PT_RETRY_BOOT();
          }
        }
      } catch (e) {}
    }, 600);
  }
  window.addEventListener('message', function (ev) {
    if (!isTrustedGoogleBridgeOrigin(ev.origin)) return;
    var d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'PT_VOICE_BRIDGE_READY') {
      var appEl = el('chatApp');
      var appErr = appEl && appEl.textContent.indexOf('Could not connect') > -1;
      var needsReboot = (B.queue.length === 0) && ((!B.everConnected && appErr) || B.hadDisconnect || appErr);
      B.connected = true;
      B.connecting = false;
      B.everConnected = true;
      B.hadDisconnect = false;
      B.timeouts = 0;
      B.source = ev.source;
      B.origin = ev.origin;
      B.user = d.user || '';
      clearTimeout(B.connTimer);
      clearInterval(B.popupPoll);
      setStatus('ok', B.user ? String(B.user).split('@')[0] : 'Connected');
      flushQueue();
      if (needsReboot && typeof window.PT_RETRY_BOOT === 'function') {
        window.PT_RETRY_BOOT();
      }
      return;
    }
    if (d.type === 'PT_VOICE_BRIDGE_RES' && d.id && B.inflight[d.id]) {
      B.timeouts = 0;
      var rec = B.inflight[d.id];
      delete B.inflight[d.id];
      clearTimeout(rec.timer);
      if (d.ok) { if (rec.onOk) rec.onOk(d.data); }
      else { if (rec.onFail) rec.onFail(new Error(d.error || 'Request failed')); }
    }
  });
  /* ==================== google.script Shim ==================== */
  function makeRunner(onOk, onFail) {
    return {
      withSuccessHandler: function (fn) { return makeRunner(fn, onFail); },
      withFailureHandler: function (fn) { return makeRunner(onOk, fn); },
      api: function (action, payload) {
        var item = { action: action, payload: payload || {}, onOk: onOk, onFail: onFail };
        if (B.connected && B.source) {
          dispatchReq(item);
        } else if (B.connecting) {
          B.queue.push(item);
        } else {
          if (onFail) onFail(new Error('Not connected to Project Tracker. Click "Connect Google Session" or Retry.'));
        }
      }
    };
  }
  if (!window.google || !window.google.script || !window.google.script.run) {
    window.google = window.google || {};
    window.google.script = {
      run: makeRunner(null, null),
      url: {
        getLocation: function (cb) {
          var parameter = {}, parameters = {};
          try {
            var sp = new URLSearchParams(window.location.search);
            sp.forEach(function (val, key) {
              if (parameter[key] === undefined) parameter[key] = val;
              parameters[key] = parameters[key] || [];
              parameters[key].push(val);
            });
          } catch (e) {}
          if (typeof cb === 'function') cb({ parameter: parameter, parameters: parameters, hash: window.location.hash.replace(/^#/, '') });
        }
      }
    };
  }
  function openSetupModal() {
    var bg = el('pwaModalBg'), body = el('pwaModalBody');
    if (!bg || !body) return;
    var hasSR = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    var micOk = true;
    try {
      var fp = document.featurePolicy || document.permissionsPolicy;
      if (fp && fp.allowsFeature) micOk = !!fp.allowsFeature('microphone');
    } catch (e) {}
    var isStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    body.innerHTML =
      '<h3>Project Tracker Chat + Jarvis PWA</h3>' +
      '<p class="xs muted" style="margin:0 0 12px">Dedicated installable Chat app integrated with your Project Tracker spreadsheet. Mention <b>@jarvis</b> (by text or 1-tap voice mic) to propose task/bug edits routed to the Reporter or Project Creator for confirmation.</p>' +
      '<div class="row" style="margin-bottom:12px">' +
        '<span class="pill ' + (B.connected ? 'st-Done' : 'st-Backlog') + '">' + (B.connected ? ('Connected as ' + esc(B.user || 'user')) : 'Not connected') + '</span>' +
        '<span class="pill ' + (window.isSecureContext && micOk && hasSR ? 'st-Done' : 'st-Backlog') + '">Voice Mic: ' + (window.isSecureContext && micOk && hasSR ? 'Ready (1-tap)' : 'Needs HTTPS / localhost') + '</span>' +
        '<span class="pill st-To-Do">' + (isStandalone ? 'Installed App' : 'Browser Mode') + '</span>' +
      '</div>' +
      '<div class="field"><label>This Chat PWA Origin (must be listed in CHAT_PWA_ORIGINS in Config)</label>' +
        '<div class="row"><input id="pwaCurOrigin" readonly value="' + esc(window.location.origin) + '" class="grow">' +
        '<button class="btn sm" data-pwa="copyOrigin">Copy</button></div></div>' +
      '<div class="field"><label>Project Tracker Apps Script Web App URL</label>' +
        '<input id="pwaUrlInput" value="' + esc(B.webAppUrl) + '" placeholder="https://script.google.com/.../exec"></div>' +
      '<div class="row" style="margin-bottom:12px">' +
        '<button class="btn sm jc-send" style="height:32px;padding:0 12px" data-pwa="saveUrl">Save &amp; Reconnect</button>' +
        '<button class="btn sm" data-pwa="popup">Connect via Popup</button>' +
      '</div>' +
      '<div class="row" style="margin-top:10px"><span class="grow"></span><button class="btn sm" data-pwa="close">Close</button></div>';
    bg.classList.add('show');
  }
  function closeSetupModal() {
    var bg = el('pwaModalBg');
    if (bg) bg.classList.remove('show');
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    B.deferredInstall = e;
    renderSlot();
  });
  window.addEventListener('appinstalled', function () {
    B.deferredInstall = null;
    renderSlot();
  });
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (el('pwaOpenSetupBtn')) el('pwaOpenSetupBtn').addEventListener('click', openSetupModal);
    if (el('pwaPopupBtn')) el('pwaPopupBtn').addEventListener('click', connectPopup);
    if (el('pwaRetryBtn')) el('pwaRetryBtn').addEventListener('click', function () {
      connectIframe();
      if (typeof window.PT_RETRY_BOOT === 'function') window.PT_RETRY_BOOT();
    });
    if (el('pwaModalBg')) {
      el('pwaModalBg').addEventListener('click', function (e) {
        if (e.target === el('pwaModalBg')) { closeSetupModal(); return; }
        var a = e.target.closest('[data-pwa]');
        if (!a) return;
        var act = a.dataset.pwa;
        if (act === 'close') closeSetupModal();
        else if (act === 'copyOrigin') {
          try { navigator.clipboard.writeText(window.location.origin); a.textContent = 'Copied!'; } catch (err) {}
        } else if (act === 'saveUrl') {
          var u = el('pwaUrlInput').value.trim();
          if (u) { B.webAppUrl = u; CFG.webAppUrl = u; saveCfg(); }
          closeSetupModal();
          connectIframe();
          if (typeof window.PT_RETRY_BOOT === 'function') window.PT_RETRY_BOOT();
        } else if (act === 'popup') {
          closeSetupModal();
          connectPopup();
        }
      });
    }
    connectIframe();
  });
  window.PTChatPwa = { connectIframe: connectIframe, connectPopup: connectPopup, openSetup: openSetupModal };
})();
