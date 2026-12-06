(function () {
  'use strict';
  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/>',
    vol: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/>',
    volOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
    theme: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 9v12"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>'
  };
  function ico(n) {
    return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function errText(e) { return String((e && e.message) || e).replace(/^(Exception|Error):\s*/, ''); }
  function parseW(s) {
    return String(s || '').split(/[\s,;]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
  }
  function shortU(u) { return String(u || '').split('@')[0]; }
  function localIso() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function ago(iso) {
    if (!iso) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(iso));
    var d = m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : new Date(iso);
    var s = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  }
  function avColor(str) {
    var h = 0, s = String(str || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return 'hsl(' + h + ',58%,44%)';
  }
  function avatar(who, cls) {
    if (String(who).toLowerCase() === 'jarvis') {
      return '<span class="avatar av-bot' + (cls ? ' ' + cls : '') + '" title="Jarvis AI Task Assistant">J</span>';
    }
    var n = shortU(who) || '?';
    var ini = n.slice(0, 2).toUpperCase();
    return '<span class="avatar' + (cls ? ' ' + cls : '') + '" style="background:' + avColor(who) + '" title="' + esc(who) + '">' + esc(ini) + '</span>';
  }
  function run(action, payload) {
    return new Promise(function (res, rej) {
      if (!window.google || !google.script || !google.script.run) {
        rej(new Error('App bridge not ready yet'));
        return;
      }
      google.script.run.withSuccessHandler(res).withFailureHandler(rej).api(action, payload || {});
    });
  }
  function micAllowed() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return false;
    try {
      var fp = document.featurePolicy || document.permissionsPolicy;
      if (fp && typeof fp.allowsFeature === 'function' && !fp.allowsFeature('microphone')) return false;
    } catch (e) { /* ignore */ }
    return true;
  }
  function mount(root, opts) {
    opts = opts || {};
    var PREFS = {};
    var CPREFS = {};
    try { PREFS = JSON.parse(localStorage.getItem('pt:prefs') || '{}'); } catch (e) { PREFS = {}; }
    try { CPREFS = JSON.parse(localStorage.getItem('pt:chatPrefs') || '{}'); } catch (e) { CPREFS = {}; }
    function savePrefs() { try { localStorage.setItem('pt:prefs', JSON.stringify(PREFS)); } catch (e) {} }
    function saveCPrefs() { try { localStorage.setItem('pt:chatPrefs', JSON.stringify(CPREFS)); } catch (e) {} }
    var S = {
      user: '', role: '', projects: [], users: [], webAppUrl: '', sheetUrl: '', jarvisEnabled: true,
      project: opts.projectKey || PREFS.project || '',
      tab: opts.tab === 'reviews' ? 'reviews' : 'chats',
      search: '',
      convs: [],
      selConv: opts.convId || '',
      highlightReq: opts.reviewId || '',
      msgs: {},
      reqs: {},
      since: {},
      syncVer: '',
      pendingReqs: [],
      tts: CPREFS.tts !== false,
      lang: 'en-US',
      listening: false,
      armed: false,
      interim: '',
      rec: null,
      armTimer: null,
      mobileThread: !!opts.convId,
      mention: { open: false, items: [], idx: 0, start: 0, el: null },
      lastHtml: { side: '', head: '', feed: '' }
    };
    var POLL_STEPS = [6000, 10000, 16000, 26000, 42000];
    var pollStep = 0;
    var pollTimer = null;
    var polling = false;
    var syncChan = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        syncChan = new BroadcastChannel('pt_chat_sync_v1');
        syncChan.onmessage = function (ev) {
          var d = ev && ev.data;
          if (!d || d.project !== S.project) return;
          if (d.ver && d.ver === S.syncVer) return;
          if (d.convs) S.convs = d.convs;
          if (d.requests) {
            S.pendingReqs = d.requests;
            S.pendingReqs.forEach(function (r) { if (r.ConvId) storeReqs(r.ConvId, [r]); });
          }
          if (d.convId && d.convId === S.selConv && d.messages) {
            mergeMsgs(d.convId, d.messages);
            if (d.now) S.since[d.convId] = d.now;
          }
          if (d.ver) S.syncVer = d.ver;
          refreshParts();
        };
      }
    } catch (e) { syncChan = null; }
    function broadcastSync(payload) {
      if (!syncChan) return;
      try { syncChan.postMessage(payload); } catch (e) {}
    }
    function schedulePoll(reset) {
      if (reset) pollStep = 0;
      if (pollTimer) clearTimeout(pollTimer);
      var base = POLL_STEPS[Math.min(pollStep, POLL_STEPS.length - 1)];
      var jitter = Math.round(base * (0.85 + Math.random() * 0.30));
      pollTimer = setTimeout(poll, jitter);
    }
    function applyTheme(t) {
      var eff = t || ((window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', eff);
    }
    applyTheme(PREFS.theme);
    function toast(msg, err) {
      var wrap = root.querySelector('.jc-toast-wrap');
      if (!wrap) return;
      var el = document.createElement('div');
      el.className = 'jc-toast' + (err ? ' err' : '');
      el.textContent = msg;
      wrap.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, err ? 5200 : 3200);
    }
    function speak(text) {
      if (!S.tts || !text || !window.speechSynthesis) return;
      try {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(String(text));
        u.lang = S.lang || 'en-US';
        window.speechSynthesis.speak(u);
      } catch (e) { /* ignore */ }
    }
    function trackerIssueUrl(key) {
      var base = window.PT_TRACKER_URL || S.webAppUrl || '';
      if (!base) return '#';
      return base + (base.indexOf('?') > -1 ? '&' : '?') + 'issue=' + encodeURIComponent(key);
    }
    function markSeen(id, ts) {
      if (!id || !ts) return;
      CPREFS.seen = CPREFS.seen || {};
      CPREFS.seen[id] = ts;
      saveCPrefs();
    }
    function isUnread(c) {
      if (!c || !c.LastMessageAt) return false;
      var s = (CPREFS.seen || {})[c.ConvId] || '';
      return String(c.LastMessageAt) > String(s) && String(c.LastAuthor || '').toLowerCase() !== String(S.user).toLowerCase();
    }
    function upsertConv(c) {
      if (!c || !c.ConvId) return;
      var idx = S.convs.findIndex(function (x) { return x.ConvId === c.ConvId; });
      if (idx > -1) S.convs[idx] = c; else S.convs.unshift(c);
      S.convs.sort(function (a, b) { return String(b.LastMessageAt || b.CreatedAt) < String(a.LastMessageAt || a.CreatedAt) ? -1 : 1; });
    }
    function msgOrderNum(id) {
      var m = /^CM-(\d+)$/i.exec(String(id || ''));
      return m ? Number(m[1]) : 9e15;
    }
    function mergeMsgs(id, list) {
      var map = {};
      (S.msgs[id] || []).forEach(function (m) { map[m.MsgId] = m; });
      (list || []).forEach(function (m) { map[m.MsgId] = m; });
      S.msgs[id] = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
        if (!!a.pending !== !!b.pending) return a.pending ? 1 : -1;
        var cmp = String(a.CreatedAt || '').localeCompare(String(b.CreatedAt || ''));
        if (cmp !== 0) return cmp;
        return msgOrderNum(a.MsgId) - msgOrderNum(b.MsgId);
      });
    }
    function storeReqs(id, list) {
      S.reqs[id] = S.reqs[id] || {};
      (list || []).forEach(function (r) { if (r && r.RequestId) S.reqs[id][r.RequestId] = r; });
    }
    function upsertReq(r) {
      if (!r || !r.RequestId) return;
      if (r.ConvId) {
        S.reqs[r.ConvId] = S.reqs[r.ConvId] || {};
        S.reqs[r.ConvId][r.RequestId] = r;
      }
      var i = S.pendingReqs.findIndex(function (x) { return x.RequestId === r.RequestId; });
      if (i > -1) S.pendingReqs[i] = r; else S.pendingReqs.unshift(r);
    }
    function renderMsgBody(s) {
      var me = String(S.user).toLowerCase(), meLocal = shortU(me);
      return esc(s)
        .replace(/(^|[\s(,;])@([A-Za-z0-9._%+-]+(?:@[A-Za-z0-9.-]+\.[A-Za-z]{2,})?)/g, function (all, pre, h) {
          var hh = h.replace(/[.]+$/, ''), lc = hh.toLowerCase();
          var cls = lc === 'jarvis' ? ' bot' : ((lc === me || lc === meLocal) ? ' me' : '');
          return pre + '<span class="mention' + cls + '">@' + hh + '</span>' + h.slice(hh.length);
        })
        .replace(/\b(?!CV-|CM-|JR-)([A-Z][A-Z0-9]{1,9}-\d+)\b(?![^<]*>)/g, function (k) {
          return '<a href="' + esc(trackerIssueUrl(k)) + '" target="_blank" rel="noopener">' + k + '</a>';
        })
        .replace(/\n/g, '<br>');
    }
    function reviewCardHtml(req) {
      if (!req) return '';
      var stCls = req.State === 'Approved' ? 'st-Done' : (req.State === 'Pending' ? 'st-In-Review' : 'st-Backlog');
      var diffRows = (req.changes || []).map(function (c) {
        return '<tr><td style="width:110px;color:var(--text-2)"><b>' + esc(c.field) + '</b></td><td>' +
          (c.from ? '<span class="old">' + esc(c.from) + '</span> &rarr; ' : '') +
          '<b>' + esc(c.to) + '</b></td></tr>';
      }).join('');
      var pulse = S.highlightReq && S.highlightReq === req.RequestId ? ' pulse' : '';
      var footer = '';
      if (req.State === 'Pending') {
        if (req.canReview) {
          footer = '<div class="jcard-act">' +
            '<input type="text" data-rnote="' + esc(req.RequestId) + '" placeholder="Optional review note...">' +
            '<button class="btn sm j-ok" data-jc="review" data-req="' + esc(req.RequestId) + '" data-dec="Approved">' + ico('check') + 'Approve &amp; Apply</button>' +
            '<button class="btn sm j-no" data-jc="review" data-req="' + esc(req.RequestId) + '" data-dec="Rejected">' + ico('close') + 'Reject</button>' +
            '</div><div class="xs faint" style="margin-top:5px">Tip: you can also say or type <code>@jarvis approve ' + esc(req.RequestId) + '</code>.</div>';
        } else {
          footer = '<div class="xs muted" style="margin-top:6px">Awaiting final confirmation from <b>' + esc(req.Reviewer) + '</b> (or Project Lead / Admin).</div>';
        }
      } else {
        footer = '<div class="xs muted" style="margin-top:6px"><b>' + esc(req.State) + '</b>' +
          (req.DecisionBy ? ' by ' + esc(shortU(req.DecisionBy)) + ' (' + ago(req.DecisionAt) + ')' : '') +
          (req.DecisionNote ? ' - "' + esc(req.DecisionNote) + '"' : '') +
          (req.Result ? '<div style="margin-top:3px">' + esc(req.Result) + '</div>' : '') + '</div>';
      }
      return '<div class="jcard st-' + esc(req.State) + pulse + '" data-reqcard="' + esc(req.RequestId) + '">' +
        '<div class="jcard-head"><span class="jc-pill">' + esc(req.RequestId) + '</span>' +
        '<span class="pill ' + stCls + '">' + esc(req.State) + '</span>' +
        (req.IssueKey ? '<a class="badge" href="' + esc(trackerIssueUrl(req.IssueKey)) + '" target="_blank" rel="noopener">' + esc(req.IssueKey) + '</a>' : '<span class="badge">New issue</span>') +
        '</div>' +
        '<div class="jcard-sum">' + esc(req.Summary) + '</div>' +
        '<div class="jcard-meta">Requested by <b>' + esc(shortU(req.RequestedBy)) + '</b> | Reviewer: <b>' + esc(shortU(req.Reviewer)) + '</b> (' + esc(req.ReviewerRole) + ')</div>' +
        (diffRows ? '<table class="jcard-diff">' + diffRows + '</table>' : '') +
        footer + '</div>';
    }
    function msgHtml(m, convId) {
      if (m.Source === 'system') return '<div class="msg-sys">' + esc(m.Body) + ' | ' + ago(m.CreatedAt) + '</div>';
      var isJarvis = String(m.Author).toLowerCase() === 'jarvis';
      var mine = !isJarvis && String(m.Author).toLowerCase() === String(S.user).toLowerCase();
      var req = (isJarvis && m.RequestId && S.reqs[convId]) ? S.reqs[convId][m.RequestId] : null;
      // Show the interactive card on the original proposal message (MsgId matches req.MsgId), or if not matched, on the first message with RequestId.
      var showCard = req && (!req.MsgId || req.MsgId === m.MsgId);
      return '<div class="msg' + (mine ? ' mine' : '') + (isJarvis ? ' jarvis' : '') + (m.pending ? ' pending' : '') + '">' +
        avatar(m.Author) +
        '<div class="msg-b"><div class="xs row" style="gap:6px"><b>' + (isJarvis ? 'Jarvis' : esc(shortU(m.Author))) + '</b>' +
        (isJarvis ? '<span class="jc-pill">AI</span>' : '') +
        '<span class="faint">' + (m.pending ? 'sending...' : ago(m.CreatedAt)) + (m.Source === 'email' ? ' | via email' : '') + '</span>' +
        (isJarvis && window.speechSynthesis ? '<button class="jc-speak-btn" data-jc="speakMsg" data-txt="' + esc(m.Body) + '" title="Read aloud">' + ico('vol') + '</button>' : '') +
        '</div><div class="msg-t">' + renderMsgBody(m.Body) + '</div>' +
        (showCard ? reviewCardHtml(req) : '') +
        '</div></div>';
    }
    function sideHtml() {
      var q = S.search.trim().toLowerCase();
      if (S.tab === 'reviews') {
        var list = S.pendingReqs.filter(function (r) {
          if (!q) return true;
          return [r.RequestId, r.IssueKey, r.Summary, r.RequestedBy, r.Reviewer].join(' ').toLowerCase().indexOf(q) > -1;
        });
        if (!list.length) {
          return '<div class="xs faint" style="padding:20px;text-align:center">No Jarvis change requests in ' + esc(S.project || 'this project') + ' yet.<br><br>Mention <b>@jarvis</b> in any chat to propose a task or bug update.</div>';
        }
        return list.map(function (r) {
          var badge = r.State === 'Pending' && r.canReview ? '<span class="jc-badge">Action needed</span>' : '<span class="badge">' + esc(r.State) + '</span>';
          return '<div class="jc-rev-item st-' + esc(r.State) + '" data-jc="openReview" data-conv="' + esc(r.ConvId) + '" data-req="' + esc(r.RequestId) + '">' +
            '<div class="row" style="gap:6px"><b>' + esc(r.RequestId) + '</b>' + (r.IssueKey ? '<span class="badge">' + esc(r.IssueKey) + '</span>' : '') + '<span class="grow"></span>' + badge + '</div>' +
            '<div style="font-size:13px;font-weight:600;margin:5px 0 3px">' + esc(r.Summary) + '</div>' +
            '<div class="xs muted">By ' + esc(shortU(r.RequestedBy)) + ' &rarr; ' + esc(shortU(r.Reviewer)) + ' (' + esc(r.ReviewerRole) + ')</div>' +
            '<div class="xs faint" style="margin-top:2px">' + ago(r.CreatedAt) + '</div></div>';
        }).join('');
      }
      var convs = S.convs.filter(function (c) {
        if (!q) return true;
        return [c.Title, c.IssueKey, c.LastSnippet, c.Members].join(' ').toLowerCase().indexOf(q) > -1;
      });
      if (!convs.length) {
        return '<div class="xs faint" style="padding:20px;text-align:center">No conversations found.<br>Click <b>+ New</b> to start a chat.</div>';
      }
      return convs.map(function (c) {
        var pendCount = S.pendingReqs.filter(function (r) { return r.ConvId === c.ConvId && r.State === 'Pending'; }).length;
        return '<div class="jc-conv' + (c.ConvId === S.selConv ? ' on' : '') + '" data-jc="openConv" data-id="' + esc(c.ConvId) + '">' +
          '<div class="row" style="flex-wrap:nowrap;gap:6px"><b class="jc-conv-t">' + esc(c.Title) + '</b>' +
          (pendCount ? '<span class="jc-badge" title="Pending Jarvis reviews">' + pendCount + '</span>' : '') +
          '<span class="grow"></span>' + (isUnread(c) ? '<span class="dot"></span>' : '') +
          '<span class="xs faint" style="white-space:nowrap">' + ago(c.LastMessageAt || c.CreatedAt) + '</span></div>' +
          '<div class="jc-conv-s">' + (c.IssueKey ? '<span class="badge" style="margin-right:4px">' + esc(c.IssueKey) + '</span>' : '') +
          (c.LastAuthor ? esc(shortU(c.LastAuthor)) + ': ' : '') + esc(c.LastSnippet || 'No messages yet') + '</div></div>';
      }).join('');
    }
    function headHtml(conv) {
      var members = parseW(conv.Members);
      return '<div class="jc-head" id="jcHead">' +
        '<button class="btn sm ghost jc-back" data-jc="backList">' + ico('back') + 'Chats</button>' +
        '<div style="min-width:0;flex:1"><div class="row" style="gap:7px"><b style="font-size:15px">' + esc(conv.Title) + '</b>' +
        (conv.IssueKey ? '<a class="badge" href="' + esc(trackerIssueUrl(conv.IssueKey)) + '" target="_blank" rel="noopener">' + esc(conv.IssueKey) + '</a>' : '') +
        (conv.ThreadId ? '<span class="pill st-Done jc-hide-sm">Email synced</span>' : '') + '</div>' +
        '<div class="row xs muted" style="gap:3px;margin-top:4px" title="' + esc(members.join(', ')) + '">' +
        members.slice(0, 10).map(function (m) { return avatar(m); }).join('') +
        '<span style="margin-left:5px">' + members.length + ' member' + (members.length === 1 ? '' : 's') + '</span></div></div>' +
        '<button class="btn sm ghost" data-jc="toggleTts" title="Speak Jarvis replies aloud">' + ico(S.tts ? 'vol' : 'volOff') + '<span class="jc-hide-sm">' + (S.tts ? 'Voice On' : 'Voice Off') + '</span></button>' +
        (S.role === 'Viewer' ? '' :
          '<button class="btn sm" data-jc="addPeople">' + ico('plus') + '<span class="jc-hide-sm">People</span></button>' +
          '<button class="btn sm ghost" data-jc="leaveConv">Leave</button>') + '</div>';
    }
    function feedHtml(conv) {
      var list = S.msgs[conv.ConvId] || [];
      if (!list.length) {
        return '<div class="jc-empty"><h3>Ready to chat</h3><p>Type a message, mention teammates with <b>@name</b>, or mention <b>@jarvis</b> (by text or the voice mic) to ask questions or request task changes for review.</p></div>';
      }
      return list.map(function (m) { return msgHtml(m, conv.ConvId); }).join('');
    }
    function pendingActionCount() {
      return S.pendingReqs.filter(function (r) { return r.State === 'Pending' && r.canReview; }).length;
    }
    function renderShell() {
      var projOpts = S.projects.map(function (p) {
        return '<option value="' + esc(p.ProjectKey) + '"' + (p.ProjectKey === S.project ? ' selected' : '') + '>' + esc(p.ProjectKey + ' - ' + p.Name) + '</option>';
      }).join('');
      var pCount = pendingActionCount();
      var conv = S.convs.filter(function (c) { return c.ConvId === S.selConv; })[0];
      var mainHtml = '';
      if (conv) {
        var exIssue = conv.IssueKey || (S.project ? S.project + '-4' : 'DEMO-4');
        mainHtml = headHtml(conv) +
          '<div class="jc-feed" id="jcFeed">' + feedHtml(conv) + '</div>' +
          (S.role === 'Viewer' ? '<div class="jc-compose" style="justify-content:center;color:var(--muted);font-size:13px">Viewer access: read-only mode (ask an admin for Member role to post or invoke @jarvis).</div>' :
          '<div class="jc-interim" id="jcInterim" style="display:' + (S.listening || S.armed ? 'flex' : 'none') + '">' +
          '<span>' + esc(S.interim || (S.listening ? 'Listening... speak your @jarvis command or question' : 'Dictation armed - use OS Dictation (Fn-Fn / Win+H / Search+D)')) + '</span>' +
          '<span class="grow"></span><button class="btn sm ghost" data-jc="stopVoice">Stop</button></div>' +
          '<div class="jc-quick">' +
          '<button class="jc-qchip bot" data-jc="insertJarvis">@jarvis</button>' +
          '<button class="jc-qchip" data-jc="quickAsk" data-q="@jarvis summarize this chat">Recap chat</button>' +
          '<button class="jc-qchip" data-jc="quickAsk" data-q="@jarvis what is overdue?">What is overdue?</button>' +
          '<button class="jc-qchip" data-jc="prefill" data-q="@jarvis create a bug for this">Log bug from chat</button>' +
          '<button class="jc-qchip" data-jc="prefill" data-q="@jarvis move it to In Progress">Move it</button>' +
          '</div>' +
          '<div class="jc-compose"><div class="mention-pop"></div>' +
          '<button class="jc-mic' + (S.listening ? ' live' : (S.armed ? ' armed' : '')) + '" id="jcMicBtn" data-jc="voiceMic" title="Speak a command or question to @jarvis">' + ico('mic') + '<span>' + (S.listening ? 'Listening...' : 'Ask Jarvis') + '</span></button>' +
          '<textarea id="jcInput" data-jc-mention="msg" rows="2" placeholder="Message ' + esc(conv.Title) + ' or type @jarvis to edit tasks for review..."></textarea>' +
          '<button class="btn jc-send" data-jc="send">' + ico('send') + '<span>Send</span></button></div>');
      } else {
        mainHtml = '<div class="jc-empty"><div class="jc-mark" style="width:52px;height:52px;font-size:22px;margin:0 auto">J</div>' +
          '<h2>Project Tracker Chat &amp; Jarvis</h2>' +
          '<p>Discuss tasks with your team and mention <b>@jarvis</b> (by typing or tapping the voice mic) to propose task or bug changes. Jarvis automatically sends edits back to the person who raised the task (or the Project Creator if you raised it) for final confirmation.</p>' +
          (S.role === 'Viewer' ? '<p class="xs muted">Viewer access: read-only mode.</p>' : '<button class="btn jc-send" data-jc="newChat">' + ico('plus') + 'Start a conversation</button>') + '</div>';
      }
      root.innerHTML = '<div class="jc-shell">' +
        '<header class="jc-top">' +
        '<div class="jc-brand"><span class="jc-mark">J</span><span class="jc-brand-txt">Tracker Chat</span><span class="jc-pill">@jarvis</span></div>' +
        '<select class="jc-proj" id="jcProj" aria-label="Project">' + projOpts + '</select>' +
        '<div class="jc-links">' +
        '<span id="jcInstallSlot"></span>' +
        (S.webAppUrl ? '<a class="btn sm ghost jc-hide-sm" href="' + esc(window.PT_TRACKER_URL || S.webAppUrl) + '" target="_blank" rel="noopener">' + ico('board') + 'Tracker</a>' : '') +
        (S.sheetUrl ? '<a class="btn sm ghost jc-hide-sm" href="' + esc(S.sheetUrl) + '" target="_blank" rel="noopener">' + ico('sheet') + 'Sheet</a>' : '') +
        '<button class="btn sm ghost" data-jc="theme" title="Toggle light/dark theme">' + ico('theme') + '</button>' +
        (S.user ? avatar(S.user) : '') +
        '</div></header>' +
        '<div class="jc-body' + (S.mobileThread && conv ? ' in-thread' : '') + '" id="jcBody">' +
        '<aside class="jc-side">' +
        '<div class="jc-tabs">' +
        '<button class="jc-tab' + (S.tab === 'chats' ? ' on' : '') + '" data-jc="tab" data-tab="chats">Chats (' + S.convs.length + ')</button>' +
        '<button class="jc-tab' + (S.tab === 'reviews' ? ' on' : '') + '" data-jc="tab" data-tab="reviews">Reviews' + (pCount ? ' <span class="jc-badge">' + pCount + '</span>' : '') + '</button>' +
        '</div>' +
        '<div class="jc-side-bar"><input id="jcSearch" placeholder="' + (S.tab === 'reviews' ? 'Filter reviews...' : 'Search chats...') + '" value="' + esc(S.search) + '">' +
        (S.role === 'Viewer' ? '' : '<button class="btn sm jc-send" style="height:34px;padding:0 10px" data-jc="newChat">' + ico('plus') + 'New</button>') + '</div>' +
        '<div class="jc-list" id="jcList">' + sideHtml() + '</div></aside>' +
        '<section class="jc-main" id="jcMain">' + mainHtml + '</section>' +
        '</div>' +
        '<div class="jc-modal-bg" id="jcModalBg"><div class="jc-modal" id="jcModal"></div></div>' +
        '<div class="jc-toast-wrap"></div></div>';
      S.lastHtml.side = sideHtml();
      S.lastHtml.head = conv ? headHtml(conv) : '';
      S.lastHtml.feed = conv ? feedHtml(conv) : '';
      if (window.PT_CHAT_ON_RENDER) { try { window.PT_CHAT_ON_RENDER(); } catch (e) {} }
    }
    function refreshParts(forceFeed) {
      var listEl = root.querySelector('#jcList');
      var sh = sideHtml();
      if (listEl && S.lastHtml.side !== sh) {
        listEl.innerHTML = sh;
        S.lastHtml.side = sh;
      }
      var tabBtns = root.querySelectorAll('.jc-tab');
      if (tabBtns.length === 2) {
        tabBtns[0].innerHTML = 'Chats (' + S.convs.length + ')';
        var pc = pendingActionCount();
        tabBtns[1].innerHTML = 'Reviews' + (pc ? ' <span class="jc-badge">' + pc + '</span>' : '');
      }
      var conv = S.convs.filter(function (c) { return c.ConvId === S.selConv; })[0];
      if (!conv) return;
      var headEl = root.querySelector('#jcHead');
      var hh = headHtml(conv);
      if (headEl && S.lastHtml.head !== hh) {
        headEl.outerHTML = hh;
        S.lastHtml.head = hh;
      }
      var feedEl = root.querySelector('#jcFeed');
      if (feedEl) {
        if (!forceFeed && document.activeElement && feedEl.contains(document.activeElement)) return;
        var atBottom = feedEl.scrollHeight - feedEl.scrollTop - feedEl.clientHeight < 90;
        var fh = feedHtml(conv);
        if (S.lastHtml.feed !== fh) {
          var notes = {};
          feedEl.querySelectorAll('[data-rnote]').forEach(function (inp) {
            if (inp.value) notes[inp.getAttribute('data-rnote')] = inp.value;
          });
          feedEl.innerHTML = fh;
          Object.keys(notes).forEach(function (k) {
            var ni = feedEl.querySelector('[data-rnote="' + k + '"]');
            if (ni) ni.value = notes[k];
          });
          S.lastHtml.feed = fh;
          if (atBottom) feedEl.scrollTop = feedEl.scrollHeight;
        }
      }
    }
    function scrollBottom() {
      var f = root.querySelector('#jcFeed');
      if (f) {
        f.scrollTop = f.scrollHeight;
        if (window.requestAnimationFrame) requestAnimationFrame(function () {
          var f2 = root.querySelector('#jcFeed');
          if (f2) f2.scrollTop = f2.scrollHeight;
        });
      }
    }
    function focusHighlightedReq() {
      if (!S.highlightReq) return;
      var card = root.querySelector('[data-reqcard="' + S.highlightReq + '"]');
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(function () { S.highlightReq = ''; }, 3200);
      }
    }
    async function loadProjectData(preserveConv) {
      if (!S.project) return;
      S.syncVer = '';
      var p = S.project;
      var targetConv = preserveConv ? S.selConv : ((CPREFS.selBy || {})[p] || '');
      // Single-RPC initial load (convs + change requests + active conversation messages).
      var r = await run('syncChat', { ProjectKey: p, ConvId: targetConv, autoSelect: true });
      if (S.project !== p) return;
      S.convs = r.convs || [];
      S.pendingReqs = r.requests || [];
      S.pendingReqs.forEach(function (rq) { if (rq.ConvId) storeReqs(rq.ConvId, [rq]); });
      if (r.ver) S.syncVer = r.ver;
      if (r.conv && r.conv.ConvId) {
        S.selConv = r.conv.ConvId;
        upsertConv(r.conv);
        S.msgs[S.selConv] = r.messages || [];
        S.since[S.selConv] = r.now || '';
        markSeen(S.selConv, r.conv.LastMessageAt);
        CPREFS.selBy = CPREFS.selBy || {};
        CPREFS.selBy[p] = S.selConv;
        saveCPrefs();
      } else if (!preserveConv) {
        S.selConv = S.convs[0] ? S.convs[0].ConvId : '';
      }
      renderShell();
      if (S.highlightReq) focusHighlightedReq(); else scrollBottom();
      // If a deep-linked conversation belongs to another project or wasn't returned, fall back to openConv().
      if (preserveConv && S.selConv && (!r.conv || r.conv.ConvId !== S.selConv)) {
        await openConv(S.selConv, true);
      }
    }
    async function openConv(id, keepMobile) {
      if (!id) return;
      S.selConv = id;
      if (!keepMobile) S.mobileThread = true;
      CPREFS.selBy = CPREFS.selBy || {};
      CPREFS.selBy[S.project] = id;
      saveCPrefs();
      renderShell();
      scrollBottom();
      try {
        var r = await run('getConversation', { ConvId: id });
        if (r.conv.ProjectKey && r.conv.ProjectKey !== S.project && S.projects.some(function (p) { return p.ProjectKey === r.conv.ProjectKey; })) {
          S.project = r.conv.ProjectKey;
          PREFS.project = S.project; savePrefs();
          S.convs = await run('listConversations', { ProjectKey: S.project });
          S.pendingReqs = await run('listChangeRequests', { ProjectKey: S.project }).catch(function () { return []; });
        }
        S.msgs[id] = r.messages || [];
        storeReqs(id, r.requests || []);
        S.since[id] = r.now || '';
        if (r.ver) S.syncVer = r.ver;
        upsertConv(r.conv);
        markSeen(id, r.conv.LastMessageAt);
        var draft = root.querySelector('#jcInput') ? root.querySelector('#jcInput').value : '';
        renderShell();
        if (root.querySelector('#jcInput')) root.querySelector('#jcInput').value = draft;
        if (S.highlightReq) focusHighlightedReq(); else scrollBottom();
        schedulePoll(true);
      } catch (e) {
        toast(errText(e), true);
      }
    }
    async function poll() {
      if (document.hidden || !S.project) { schedulePoll(false); return; }
      if (polling) return;
      polling = true;
      try {
        var p = S.project;
        var id = S.selConv || '';
        var r = await run('syncChat', {
          ProjectKey: p,
          ConvId: id,
          since: id ? (S.since[id] || '') : '',
          ver: S.syncVer || ''
        });
        if (S.project !== p) { schedulePoll(true); return; }
        if (r && r.unchanged) {
          if (r.ver) S.syncVer = r.ver;
          pollStep = Math.min(pollStep + 1, POLL_STEPS.length - 1);
          schedulePoll(false);
          return;
        }
        if (r) {
          S.syncVer = r.ver || '';
          S.convs = r.convs || [];
          S.pendingReqs = r.requests || [];
          S.pendingReqs.forEach(function (rq) { if (rq.ConvId) storeReqs(rq.ConvId, [rq]); });
          if (id && r.conv && r.conv.ConvId === id) {
            mergeMsgs(id, r.messages);
            S.since[id] = r.now || '';
            upsertConv(r.conv);
            markSeen(id, r.conv.LastMessageAt);
          }
          refreshParts();
          broadcastSync({ project: p, convId: id, ver: S.syncVer, convs: S.convs, requests: S.pendingReqs, messages: r.messages || [], now: r.now || '' });
          schedulePoll(true);
        } else {
          schedulePoll(false);
        }
      } catch (e) {
        pollStep = Math.min(pollStep + 1, POLL_STEPS.length - 1);
        schedulePoll(false);
      } finally {
        polling = false;
      }
    }
    async function send(overrideBody) {
      var ta = root.querySelector('#jcInput');
      var id = S.selConv;
      if (!id) return;
      var body = (overrideBody !== undefined ? String(overrideBody) : (ta ? ta.value : '')).trim();
      if (!body) return;
      if (ta && overrideBody === undefined) ta.value = '';
      closeMention();
      stopVoice(true);
      var tmpId = 'tmp' + Date.now();
      mergeMsgs(id, [{ MsgId: tmpId, ConvId: id, Author: String(S.user).toLowerCase(), Body: body, CreatedAt: localIso(), Source: 'app', pending: true }]);
      refreshParts(true); scrollBottom();
      try {
        var r = await run('postMessage', { ConvId: id, Body: body });
        S.msgs[id] = (S.msgs[id] || []).filter(function (m) { return m.MsgId !== tmpId; });
        mergeMsgs(id, [r.message]);
        if (r.jarvis) {
          if (r.jarvis.messages && r.jarvis.messages.length) mergeMsgs(id, r.jarvis.messages);
          if (r.jarvis.request) upsertReq(r.jarvis.request);
          if (r.jarvis.speakText) speak(r.jarvis.speakText);
        }
        upsertConv(r.conv);
        markSeen(id, r.conv.LastMessageAt);
        S.syncVer = '';
        refreshParts(true); scrollBottom();
        schedulePoll(true);
        if (r.jarvis && r.jarvis.request && r.jarvis.request.State === 'Pending') {
          toast('Jarvis created review ' + r.jarvis.request.RequestId + ' for ' + shortU(r.jarvis.request.Reviewer));
        }
      } catch (e) {
        S.msgs[id] = (S.msgs[id] || []).filter(function (m) { return m.MsgId !== tmpId; });
        refreshParts(true);
        if (ta && overrideBody === undefined) ta.value = body;
        toast(errText(e), true);
      }
    }
    async function reviewReq(reqId, decision, btn) {
      var noteEl = root.querySelector('[data-rnote="' + reqId + '"]');
      var note = noteEl ? noteEl.value.trim() : '';
      if (btn) btn.disabled = true;
      try {
        var r = await run('reviewJarvisRequest', { RequestId: reqId, decision: decision, note: note });
        if (r.request) upsertReq(r.request);
        if (r.message && r.request && r.request.ConvId) mergeMsgs(r.request.ConvId, [r.message]);
        if (r.conv) upsertConv(r.conv);
        S.syncVer = '';
        refreshParts(true); scrollBottom();
        schedulePoll(true);
        if (r.speakText) speak(r.speakText);
        toast(decision === 'Approved' ? ('Approved ' + reqId) : ('Rejected ' + reqId));
      } catch (e) {
        if (btn) btn.disabled = false;
        toast(errText(e), true);
      }
    }
    /* ----- Voice Mic (native top-level SpeechRecognition + Apps Script OS Dictation fallback) ----- */
    function updateMicUi() {
      var btn = root.querySelector('#jcMicBtn');
      var bar = root.querySelector('#jcInterim');
      if (btn) {
        btn.className = 'jc-mic' + (S.listening ? ' live' : (S.armed ? ' armed' : ''));
        btn.innerHTML = ico('mic') + '<span>' + (S.listening ? 'Listening...' : 'Ask Jarvis') + '</span>';
      }
      if (bar) {
        bar.style.display = (S.listening || S.armed) ? 'flex' : 'none';
        var sp = bar.querySelector('span');
        if (sp) sp.textContent = S.interim || (S.listening ? 'Listening... speak your @jarvis command or question' : 'Dictation armed - use OS Dictation (Fn-Fn / Win+H / Search+D)');
      }
    }
    function stopVoice(silent) {
      if (S.armTimer) { clearTimeout(S.armTimer); S.armTimer = null; }
      S.armed = false;
      if (S.rec) {
        try { S.rec.onresult = null; S.rec.onerror = null; S.rec.onend = null; S.rec.stop(); } catch (e) {}
        S.rec = null;
      }
      S.listening = false;
      S.interim = '';
      if (!silent) updateMicUi();
    }
    function formatSpokenForJarvis(transcript) {
      var t = String(transcript || '').trim();
      if (!t) return '';
      if (/^@jarvis\b/i.test(t)) return t;
      if (/^(?:hey\s+|hi\s+|ok\s+|okay\s+)?jarvis\b[\s,:-]*/i.test(t)) {
        return '@jarvis ' + t.replace(/^(?:hey\s+|hi\s+|ok\s+|okay\s+)?jarvis\b[\s,:-]*/i, '').trim();
      }
      return '@jarvis ' + t;
    }
    function toggleVoiceMic() {
      if (S.listening || S.armed) { stopVoice(); return; }
      if (micAllowed()) {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        var rec = new SR();
        rec.lang = S.lang || 'en-US';
        rec.interimResults = true;
        rec.continuous = false;
        S.rec = rec;
        S.listening = true;
        S.interim = 'Listening... speak your @jarvis command or question';
        updateMicUi();
        rec.onresult = function (ev) {
          var fin = '', inter = '';
          for (var i = ev.resultIndex; i < ev.results.length; i++) {
            if (ev.results[i].isFinal) fin += ev.results[i][0].transcript;
            else inter += ev.results[i][0].transcript;
          }
          if (inter) { S.interim = 'Hearing: "' + inter.trim() + '"'; updateMicUi(); }
          if (fin.trim()) {
            var formatted = formatSpokenForJarvis(fin);
            stopVoice();
            send(formatted);
          }
        };
        rec.onerror = function (ev) {
          var code = (ev && ev.error) || 'unknown';
          stopVoice();
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            armOsDictation();
          } else if (code !== 'no-speech' && code !== 'aborted') {
            toast('Voice error: ' + code, true);
          }
        };
        rec.onend = function () {
          if (S.listening) { S.listening = false; S.rec = null; S.interim = ''; updateMicUi(); }
        };
        try { rec.start(); } catch (e) { stopVoice(); armOsDictation(); }
      } else {
        armOsDictation();
      }
    }
    function armOsDictation() {
      var ta = root.querySelector('#jcInput');
      if (!ta) return;
      if (!ta.value.trim()) ta.value = '@jarvis ';
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
      S.armed = true;
      S.interim = 'Apps Script blocks iframe mic. Press Fn-Fn / Win+H / Search+D to dictate (auto-sends on pause), or open the Chat PWA for 1-tap mic.';
      updateMicUi();
    }
    /* ----- @mention autocomplete (includes @jarvis in messages, excludes in member fields) ----- */
    function handleFor(email) {
      if (email === 'jarvis') return 'jarvis';
      var dom = String(S.user).split('@')[1];
      return String(email).split('@')[1] === dom ? shortU(email) : email;
    }
    function mentionList(allowJarvis) {
      var seen = {}, out = [];
      if (allowJarvis && S.jarvisEnabled) { out.push('jarvis'); seen.jarvis = true; }
      (S.users || []).forEach(function (u) {
        var e = String(u.Email || '').toLowerCase();
        if (e && !seen[e]) { seen[e] = true; out.push(e); }
      });
      var me = String(S.user || '').toLowerCase();
      if (me && !seen[me]) out.push(me);
      return out;
    }
    function onMentionInput(el) {
      var pos = el.selectionStart, before = el.value.slice(0, pos);
      var m = /(^|[\s(,;])@([A-Za-z0-9._%+-]*)$/.exec(before);
      if (!m) { closeMention(); return; }
      var q = m[2].toLowerCase();
      var allowJarvis = el.getAttribute('data-jc-mention') === 'msg';
      var items = mentionList(allowJarvis).filter(function (u) {
        return !q || u.indexOf(q) === 0 || shortU(u).indexOf(q) > -1;
      }).slice(0, 8);
      if (!items.length) { closeMention(); return; }
      S.mention = { open: true, items: items, idx: 0, start: pos - m[2].length - 1, el: el };
      renderMention();
    }
    function renderMention() {
      var pop = S.mention.el && S.mention.el.parentNode.querySelector('.mention-pop');
      if (!pop) return;
      pop.innerHTML = S.mention.items.map(function (u, i) {
        var sub = u === 'jarvis' ? 'AI Task Assistant (ask or propose edits)' : u;
        return '<div class="mi' + (i === S.mention.idx ? ' on' : '') + '" data-jc="pickMention" data-idx="' + i + '">' +
          avatar(u) + '<span><b>@' + esc(handleFor(u)) + '</b> <span class="xs faint">' + esc(sub) + '</span></span></div>';
      }).join('');
      pop.classList.add('show');
    }
    function closeMention() {
      root.querySelectorAll('.mention-pop.show').forEach(function (p) { p.classList.remove('show'); p.innerHTML = ''; });
      S.mention.open = false;
    }
    function pickMention(i) {
      var u = S.mention.items[i], el = S.mention.el;
      if (!u || !el) return;
      var h = handleFor(u), pos = el.selectionStart;
      el.value = el.value.slice(0, S.mention.start) + '@' + h + ' ' + el.value.slice(pos);
      var np = S.mention.start + h.length + 2;
      closeMention(); el.focus(); el.setSelectionRange(np, np);
    }
    /* ----- Modals ----- */
    function openModal(html) {
      root.querySelector('#jcModal').innerHTML = html;
      root.querySelector('#jcModalBg').classList.add('show');
    }
    function closeModal() {
      root.querySelector('#jcModalBg').classList.remove('show');
      root.querySelector('#jcModal').innerHTML = '';
    }
    function openNewChatModal() {
      openModal('<h3 style="margin:0 0 12px">New conversation in ' + esc(S.project) + '</h3>' +
        '<div class="stack">' +
        '<div class="field"><label>Title (optional)</label><input id="jcNcTitle" placeholder="e.g. Bug triage or Launch plan"></div>' +
        '<div class="field"><label>Link to Issue Key (optional)</label><input id="jcNcIssue" placeholder="e.g. ' + esc(S.project || 'DEMO') + '-4"></div>' +
        '<div class="field" style="position:relative"><label>People (type @ to search)</label><div class="mention-pop"></div><input id="jcNcMembers" data-jc-mention="people" autocomplete="off" placeholder="@alice @bob or leave blank for solo/Jarvis chat"></div>' +
        '<div class="field" style="position:relative"><label>First message (optional - mention @jarvis anytime)</label><div class="mention-pop"></div><textarea id="jcNcBody" data-jc-mention="msg" rows="3" placeholder="@jarvis what is overdue?"></textarea></div>' +
        '</div><div class="row" style="margin-top:14px"><button class="btn jc-send" data-jc="createChat">Create</button><button class="btn ghost" data-jc="closeModal">Cancel</button></div>');
    }
    function openAddPeopleModal() {
      openModal('<h3 style="margin:0 0 12px">Add people</h3>' +
        '<div class="field" style="position:relative"><label>People (type @ to search)</label><div class="mention-pop"></div><input id="jcApMembers" data-jc-mention="people" autocomplete="off" placeholder="@alice @bob or email"></div>' +
        '<div class="xs muted" style="margin-top:6px">Note: @jarvis is always available in any chat without being added as a member.</div>' +
        '<div class="row" style="margin-top:14px"><button class="btn jc-send" data-jc="savePeople">Add</button><button class="btn ghost" data-jc="closeModal">Cancel</button></div>');
    }
    async function createChat() {
      var title = (root.querySelector('#jcNcTitle') || {}).value || '';
      var issueKey = ((root.querySelector('#jcNcIssue') || {}).value || '').trim().toUpperCase();
      var members = (root.querySelector('#jcNcMembers') || {}).value || '';
      var body = (root.querySelector('#jcNcBody') || {}).value || '';
      try {
        var r = await run('createConversation', { ProjectKey: S.project, Title: title, IssueKey: issueKey, Members: members, Body: body });
        closeModal();
        upsertConv(r.conv);
        if (r.message) mergeMsgs(r.conv.ConvId, [r.message]);
        if (r.jarvis) {
          if (r.jarvis.messages) mergeMsgs(r.conv.ConvId, r.jarvis.messages);
          if (r.jarvis.request) upsertReq(r.jarvis.request);
          if (r.jarvis.speakText) speak(r.jarvis.speakText);
        }
        toast('Conversation created');
        await openConv(r.conv.ConvId);
      } catch (e) { toast(errText(e), true); }
    }
    /* ----- Events ----- */
    root.addEventListener('click', async function (e) {
      if (S.mention.open && !e.target.closest('.mention-pop')) closeMention();
      if (e.target.id === 'jcModalBg') { closeModal(); return; }
      var el = e.target.closest('[data-jc]');
      if (!el) return;
      var act = el.getAttribute('data-jc');
      if (act === 'tab') {
        S.tab = el.getAttribute('data-tab');
        renderShell();
      } else if (act === 'openConv') {
        openConv(el.getAttribute('data-id'));
      } else if (act === 'openReview') {
        S.highlightReq = el.getAttribute('data-req');
        S.tab = 'chats';
        openConv(el.getAttribute('data-conv'));
      } else if (act === 'backList') {
        S.mobileThread = false;
        var body = root.querySelector('#jcBody');
        if (body) body.classList.remove('in-thread');
      } else if (act === 'send') {
        send();
      } else if (act === 'voiceMic') {
        toggleVoiceMic();
      } else if (act === 'stopVoice') {
        stopVoice();
      } else if (act === 'insertJarvis') {
        var ta = root.querySelector('#jcInput');
        if (ta) {
          if (!/^@jarvis\b/i.test(ta.value.trim())) ta.value = '@jarvis ' + ta.value.replace(/^\s+/, '');
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      } else if (act === 'quickAsk') {
        send(el.getAttribute('data-q'));
      } else if (act === 'prefill') {
        var ta2 = root.querySelector('#jcInput');
        if (ta2) { ta2.value = el.getAttribute('data-q'); ta2.focus(); }
      } else if (act === 'review') {
        reviewReq(el.getAttribute('data-req'), el.getAttribute('data-dec'), el);
      } else if (act === 'speakMsg') {
        var prev = S.tts; S.tts = true; speak(el.getAttribute('data-txt')); S.tts = prev;
      } else if (act === 'toggleTts') {
        S.tts = !S.tts; CPREFS.tts = S.tts; saveCPrefs();
        if (!S.tts && window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch (err) {}
        refreshParts();
      } else if (act === 'theme') {
        var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        PREFS.theme = cur; savePrefs(); applyTheme(cur);
      } else if (act === 'newChat') {
        openNewChatModal();
      } else if (act === 'createChat') {
        createChat();
      } else if (act === 'addPeople') {
        openAddPeopleModal();
      } else if (act === 'savePeople') {
        try {
          var c = await run('addMembers', { ConvId: S.selConv, Members: (root.querySelector('#jcApMembers') || {}).value || '' });
          upsertConv(c); closeModal(); toast('People added'); openConv(S.selConv);
        } catch (err) { toast(errText(err), true); }
      } else if (act === 'leaveConv') {
        if (!confirm('Leave this conversation?')) return;
        try {
          await run('leaveConversation', { ConvId: S.selConv });
          S.convs = S.convs.filter(function (c) { return c.ConvId !== S.selConv; });
          S.selConv = S.convs[0] ? S.convs[0].ConvId : '';
          S.mobileThread = false;
          renderShell();
          if (S.selConv) openConv(S.selConv, true);
        } catch (err) { toast(errText(err), true); }
      } else if (act === 'closeModal') {
        closeModal();
      } else if (act === 'pickMention') {
        pickMention(Number(el.getAttribute('data-idx')));
      } else if (act === 'retry') {
        boot();
      }
    });
    root.addEventListener('change', function (e) {
      if (e.target.id === 'jcProj') {
        S.project = e.target.value;
        PREFS.project = S.project; savePrefs();
        S.mobileThread = false;
        loadProjectData(false);
      }
    });
    root.addEventListener('input', function (e) {
      if (e.target.id === 'jcSearch') {
        S.search = e.target.value;
        refreshParts();
        return;
      }
      if (e.target.getAttribute('data-jc-mention')) {
        onMentionInput(e.target);
      }
      if (e.target.id === 'jcInput' && S.armed) {
        if (S.armTimer) clearTimeout(S.armTimer);
        if (e.target.value.trim().length > 8) {
          S.armTimer = setTimeout(function () {
            if (S.armed && e.target.value.trim()) send();
          }, 1800);
        }
      }
    });
    root.addEventListener('keydown', function (e) {
      if (S.mention.open && e.target === S.mention.el) {
        if (e.key === 'ArrowDown') { e.preventDefault(); S.mention.idx = Math.min(S.mention.idx + 1, S.mention.items.length - 1); renderMention(); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); S.mention.idx = Math.max(S.mention.idx - 1, 0); renderMention(); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(S.mention.idx); return; }
        if (e.key === 'Escape') { e.preventDefault(); closeMention(); return; }
      }
      if (e.target.id === 'jcInput' && e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault(); send();
      }
      if (e.key === 'Escape' && root.querySelector('#jcModalBg.show')) closeModal();
    });
    // Register visibility listener once per mount (never duplicated on retry boots).
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && S.project && document.contains(root)) { pollStep = 0; poll(); }
    });
    async function boot() {
      root.innerHTML = '<div class="jc-shell"><div class="jc-empty"><div class="jc-mark" style="width:44px;height:44px;font-size:18px;margin:0 auto">J</div><p style="margin-top:12px">Connecting to Project Tracker Chat...</p></div></div>';
      try {
        var b = await run('bootstrap');
        S.user = b.user || '';
        S.role = b.role || '';
        S.projects = b.projects || [];
        S.users = b.users || [];
        S.webAppUrl = b.webAppUrl || '';
        S.sheetUrl = b.sheetUrl || '';
        S.jarvisEnabled = b.jarvisEnabled !== false;
        if (b.voiceLang) S.lang = b.voiceLang;
        if (!S.project || !S.projects.some(function (p) { return p.ProjectKey === S.project; })) {
          S.project = S.projects[0] ? S.projects[0].ProjectKey : '';
        }
        await loadProjectData(!!S.selConv);
        schedulePoll(true);
      } catch (e) {
        root.innerHTML = '<div class="jc-shell"><div class="jc-empty"><h2>Could not connect</h2><p>' + esc(errText(e)) + '</p><button class="btn jc-send" data-jc="retry">Retry</button></div></div>';
      }
    }
    window.PT_RETRY_BOOT = boot;
    boot();
  }
  window.PTChatApp = { mount: mount };
})();
