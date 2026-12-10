// ==UserScript==
// @name         티팟 → 채팅 발췌기
// @namespace    https://mok0999.github.io/315/
// @version      1.5.2
// @description  티팟에서 글을 긁으면 '대화 캡처' 대신 [발췌] 버튼이 떠요. (PC) 오른쪽 아래 [관리] 버튼으로 채팅을 발췌기 모양(말풍선·로그·대본, 발췌기 테마 불러오기)으로 보고, 인장·글꼴·배경을 바꿀 수 있어요.
// @match        https://teapotchat.com/*
// @match        https://*.teapotchat.com/*
// @match        https://mok0999.github.io/315/teapot-bridge.html*
// @run-at       document-idle
// @noframes
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// ==/UserScript==
(function () {
  'use strict';
  if (window.__mokoTeapot) return;
  window.__mokoTeapot = true;

  /* ---------- 발췌기 쪽 다리 페이지: 발췌기에 저장된 테마를 티팟 쪽으로 넘긴다 ----------
     티팟 관리자 창에서 '발췌기에서 가져오기'를 누르면 이 페이지가 작은 창으로 열린다.
     같은 사이트(github.io)라 발췌기 저장 공간을 읽을 수 있고, 탬퍼몽키 저장소에 담아 두면 티팟에서 꺼내 쓴다. */
  if (location.hostname === 'mok0999.github.io') {
    var say = function (t) { var el = document.getElementById('st'); if (el) el.textContent = t; };
    if (typeof GM_setValue !== 'function') { say('스크립트가 옛 버전이에요. 탬퍼몽키에서 업데이트해 주세요.'); return; }
    var get = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
    var slim = function (o) {
      if (!o || typeof o !== 'object') return null;
      var out = {};
      ['mode', 'shape', 'bubbleTheme', 'parenOn', 'quoteOn', 'transparentBg', 'colors', 'layout'].forEach(function (k) { if (o[k] != null) out[k] = o[k]; });
      if (Array.isArray(o.members)) out.members = o.members.map(function (m) { return { name: m && m.name, image: m && m.image, color: m && m.color }; });
      return out;
    };
    var session = new Promise(function (res) {
      try {
        var r = indexedDB.open('chatExtractorStore', 1);
        r.onupgradeneeded = function () { try { r.result.createObjectStore('kv'); } catch (_) {} };
        r.onsuccess = function () {
          try { var q = r.result.transaction('kv').objectStore('kv').get('session'); q.onsuccess = function () { res(q.result || get('chatExtractorSession_v1')); }; q.onerror = function () { res(get('chatExtractorSession_v1')); }; }
          catch (_) { res(get('chatExtractorSession_v1')); }
        };
        r.onerror = function () { res(get('chatExtractorSession_v1')); };
      } catch (_) { res(get('chatExtractorSession_v1')); }
    });
    session.then(function (ss) {
      var modes = {}, md = get('chatExtractorModeDefaults_v1') || {};
      Object.keys(md).forEach(function (k) { var v = slim(md[k]); if (v) modes[k] = v; });
      var data = {
        at: Date.now(),
        session: slim(ss),
        modes: modes,
        themes: (get('chatEditorThemes_v1') || []).map(function (t) { return t && { name: t.name, shape: t.shape, parenOn: t.parenOn, transparentBg: t.transparentBg, colors: t.colors, layout: t.layout }; }).filter(Boolean),
        presets: (get('chatEditorMemberPresets_v1') || []).map(function (m) { return m && { name: m.name, image: m.image, color: m.color }; }).filter(Boolean)
      };
      try { GM_setValue('mokoLooks', JSON.stringify(data)); }
      catch (_) { say('저장 공간이 부족해서 못 가져왔어요.'); return; }
      say('발췌기 테마 ' + data.themes.length + '개를 가져왔어요. 이 창은 곧 닫혀요.');
      setTimeout(function () { try { window.close(); } catch (_) {} }, 900);
    });
    return;
  }

  var APP = 'https://mok0999.github.io/315/chat.html';
  /* ---------- 긁은 글 기억 (아이폰은 버튼을 누르는 순간 선택이 풀릴 수 있어서 미리 잡아 둔다) ---------- */
  var lastSel = '';
  function readSel() {
    try { var s = window.getSelection(); if (!s) return ''; var m = mokoSelText(s); return m != null ? m : String(s); } catch (_) { return ''; }
  }
  /* (PC) 채팅을 발췌기 모양으로 보고 있을 때: 긁은 글을 티팟 원래 글 모양(이름｜대사)으로 되돌린다.
     이름이 따로 떨어져 그려져 있어서, 그대로 가져가면 발췌기가 누가 말했는지 모른다. */
  function mokoSelText(sel) {
    if (!sel.rangeCount || sel.isCollapsed) return null;
    var root = document.querySelector('.chat-viewer-scrollbar-autohide');
    if (!root || !root.querySelector('.moko-r')) return null;
    var rng = sel.getRangeAt(0);
    if (!rng.intersectsNode(root)) return null;
    var list = Array.prototype.filter.call(root.querySelectorAll('.moko-r'), function (r) { return rng.intersectsNode(r); });
    if (!list.length) return null;
    var out = [];
    list.forEach(function (row) {
      var body = row.querySelector('.moko-bub,.moko-plain,.moko-sd,.moko-narr');
      if (!body) return;
      var r2 = document.createRange();
      r2.selectNodeContents(body);
      if (rng.compareBoundaryPoints(Range.START_TO_START, r2) > 0) r2.setStart(rng.startContainer, rng.startOffset);
      if (rng.compareBoundaryPoints(Range.END_TO_END, r2) < 0) r2.setEnd(rng.endContainer, rng.endOffset);
      var frag = r2.cloneContents();
      Array.prototype.forEach.call(frag.querySelectorAll('br'), function (b) { b.replaceWith('\n'); });
      var t = frag.textContent.replace(/\u00A0/g, ' ').replace(/[ \t]*\n[ \t]*/g, '\n').trim();
      if (!t) return;
      var name = row.getAttribute('data-name');
      out.push(name ? name + '｜' + t : t);
    });
    return out.length ? out.join('\n\n') : null;
  }
  document.addEventListener('copy', function (e) {
    try {
      var s = window.getSelection(), t = s && mokoSelText(s);
      if (t && e.clipboardData) { e.clipboardData.setData('text/plain', t); e.preventDefault(); }
    } catch (_) {}
  }, true);
  document.addEventListener('selectionchange', function () {
    var t = readSel();
    if (t.trim()) { lastSel = t; preload(); }
  });

  function clean(t) {
    return String(t || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ---------- 발췌기 창 (티팟 화면 위에 전체로) ---------- */
  var host = null, root = null, frame = null, lastSent = '', frameReady = false, pending = '';
  /* 글을 처음 긁는 순간 발췌기를 화면 뒤에서 미리 불러 둔다 → [발췌]를 누르면 바로 뜬다 */
  function preload() {
    build();
    if (!frame.getAttribute('src')) frame.src = APP;
  }
  function sendUrl(text) {
    return APP + '#moko-send=' + Date.now() + '&q=1&auto=1&text=' + encodeURIComponent(text);
  }
  function build() {
    if (host) return;
    host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;display:none';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>'
      + ':host{all:initial}'
      + '.wrap{position:fixed;inset:0;display:flex;flex-direction:column;background:#F4F4F2;font:600 14px/1.2 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif;color:#222}'
      + '.bar{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:#fff;border-bottom:1px solid #E5E5E5}'
      + '.bar b{flex:1;font-size:15px;letter-spacing:-.01em}'
      + 'button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 12px;border-radius:17px;background:#F1F1F1;font:inherit;font-size:13px;color:inherit}'
      + 'button.x{width:34px;padding:0;font-size:20px;font-weight:400}'
      + 'iframe{flex:1 1 auto;width:100%;border:0;background:#fff}'
      + '</style>'
      + '<div class="wrap"><div class="bar"><button class="x" type="button" aria-label="닫기">×</button><b>채팅 발췌기</b>'
      + '<button class="nt" type="button">새 탭에서 열기</button></div>'
      + '<iframe allow="clipboard-read; clipboard-write; web-share; fullscreen" title="채팅 발췌기"></iframe></div>';
    frame = root.querySelector('iframe');
    frame.addEventListener('load', function () {
      frameReady = true;
      if (pending) { var t = pending; pending = ''; frame.src = sendUrl(t); }
    });
    root.querySelector('.x').addEventListener('click', close);
    root.querySelector('.nt').addEventListener('click', function () {
      window.open(lastSent ? sendUrl(lastSent) : APP, '_blank', 'noopener');
    });
    document.documentElement.appendChild(host);

  }
  var prevOverflow = '';
  function open(text) {
    build();
    text = clean(text);
    if (text) {
      lastSent = text;
      if (!frame.getAttribute('src')) frame.src = sendUrl(text);   /* 아직 안 불러왔으면 글과 함께 불러온다 */
      else if (!frameReady) pending = text;                         /* 미리 불러오는 중이면 다 뜬 다음에 넣는다 */
      else frame.src = sendUrl(text);                               /* 이미 떠 있으면 주소 뒤쪽만 바뀌어 이어서 들어간다 */
    } else if (!frame.getAttribute('src')) {
      frame.src = APP;
    }
    if (host.style.display !== 'block') {
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
    host.style.display = 'block';
  }
  function close() {
    if (!host) return;
    host.style.display = 'none';
    document.documentElement.style.overflow = prevOverflow;
  }

  /* ---------- 1) 글 긁으면 뜨는 '대화 캡처' 버튼을 숨기고 그 자리에 [발췌] 버튼 ---------- */
  var pill = null, mine = null, mineRoot = null, raf = 0;
  function findPill() {
    var list = document.querySelectorAll('button,[role="button"]');
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.closest('[role="dialog"]')) continue;
      if ((b.textContent || '').replace(/\s+/g, ' ').trim() === '대화 캡처' && b.offsetParent !== null) return b;
    }
    return null;
  }
  function makeMine() {
    mine = document.createElement('div');
    mine.style.cssText = 'all:initial;position:fixed;z-index:2147483640;left:0;top:0;display:none';
    mineRoot = mine.attachShadow({ mode: 'open' });
    mineRoot.innerHTML = '<style>button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;display:inline-flex;align-items:center;justify-content:center;'
      + 'min-height:40px;padding:0 20px;border-radius:999px;background:#424448;color:#fff;font:700 15px/1 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif;'
      + 'box-shadow:0 2px 10px rgba(0,0,0,.18);white-space:nowrap}</style>'
      + '<button type="button">발췌</button>';
    var b = mineRoot.querySelector('button');
    /* 누르는 순간 선택이 풀리기 전에 글을 잡는다 */
    var grabbed = '';
    function grab() { var t = readSel(); grabbed = t.trim() ? t : lastSel; }
    b.addEventListener('touchstart', grab, { passive: true });
    b.addEventListener('mousedown', function (e) { e.preventDefault(); grab(); });
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var t = grabbed || readSel() || lastSel;
      grabbed = '';
      open(t);
    });
    document.documentElement.appendChild(mine);
  }
  /* 티팟의 '대화 캡처' 알약은 자리만 남기고 안 보이게 숨긴다 → 그 자리에 [발췌]만 뜬다 */
  var hideStyle = null;
  function hidePill(el) {
    if (!hideStyle) {
      hideStyle = document.createElement('style');
      hideStyle.textContent = '[data-moko-hidepill]{visibility:hidden!important;pointer-events:none!important}';
      (document.head || document.documentElement).appendChild(hideStyle);
    }
    if (!el.hasAttribute('data-moko-hidepill')) el.setAttribute('data-moko-hidepill', '');
  }
  function place() {
    raf = 0;
    if (!pill || !pill.isConnected || pill.offsetParent === null) { pill = findPill(); }
    if (!pill) { if (mine) mine.style.display = 'none'; return; }
    if (!mine) makeMine();
    /* 눈에 보이는 하얀 알약은 버튼을 감싼 상자일 수 있어서, 버튼에 딱 맞게 감싼 부모가 있으면 그 크기로 맞춘다 */
    var target = pill, r = pill.getBoundingClientRect(), par = pill.parentElement;
    if (par && par !== document.body) {
      var pr = par.getBoundingClientRect();
      if (pr.width >= r.width && pr.width - r.width < 64 && pr.height >= r.height && pr.height - r.height < 40) { r = pr; target = par; }
    }
    hidePill(target);
    var btn = mineRoot.querySelector('button');
    var hh = Math.max(40, Math.round(r.height));
    btn.style.height = hh + 'px';
    mine.style.display = 'block';
    var w = btn.offsetWidth || 80;
    var x = r.left + r.width / 2 - w / 2;   /* 원래 알약 자리 한가운데 */
    x = Math.max(8, Math.min(window.innerWidth - 8 - w, x));
    mine.style.left = Math.round(x) + 'px';
    mine.style.top = Math.round(r.top + r.height / 2 - hh / 2) + 'px';
    loop();
  }
  function loop() { if (!raf) raf = requestAnimationFrame(place); }

  /* ---------- 2) '대화 캡처 편집' 창 위쪽(공유 옆)에도 발췌기 버튼 ---------- */
  function hookDialog() {
    var dlg = document.querySelectorAll('[role="dialog"]');
    for (var i = 0; i < dlg.length; i++) {
      var d = dlg[i];
      var h = d.querySelector('h2');
      if (!h || !/대화\s*캡처/.test(h.textContent || '')) continue;
      if (d.querySelector('[data-moko-teapot]')) continue;
      var box = h.nextElementSibling;
      var share = box && Array.prototype.find.call(box.querySelectorAll('button'), function (x) { return (x.textContent || '').trim() === '공유'; });
      if (!box) continue;
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-moko-teapot', '1');
      b.setAttribute('data-capture-ignore', 'true');
      if (share) b.className = share.className;
      else b.style.cssText = 'height:32px;padding:0 10px;border-radius:6px;border:1px solid rgba(0,0,0,.15);background:#fff;font-size:14px';
      b.style.display = 'inline-flex'; b.style.alignItems = 'center'; b.style.gap = '6px';
      b.textContent = '발췌';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var dd = e.currentTarget.closest('[role="dialog"]');
        var src = dd && (dd.querySelector('[data-capture-section-id="excerpt"] .whitespace-pre-wrap') || dd.querySelector('[data-capture-section-id="excerpt"]'));
        open(src ? (src.innerText || src.textContent) : lastSel);
      });
      if (share) box.insertBefore(b, share); else box.insertBefore(b, box.firstChild);
    }
  }

  /* ---------- (PC) 관리자 창: 배경 · 글꼴 · 말풍선 · 인장 ----------
     · 오른쪽 아래 [관리] 버튼, 또는 탬퍼몽키 메뉴 → '관리자 창'
     · 말풍선: 티팟 문단을 발췌기처럼 다시 그려서 그 자리에 보여 준다 (티팟 원문은 숨기기만, 끄면 원래대로)
     · 발췌기에 저장한 테마·모드별 기본값·멤버 프리셋을 불러올 수 있다 (teapot-bridge.html 을 잠깐 열어 가져옴)
     · 설정은 이 브라우저의 티팟에만 저장 (배경 사진은 IndexedDB) */
  var SKIN_KEY = 'moko.teapotSkin.v1';
  var AV_KEY = 'moko.teapotAvatars.v1';
  var LOOKS_KEY = 'mokoLooks';
  var BRIDGE = 'https://mok0999.github.io/315/teapot-bridge.html';
  var FONTS = [
    { id: '', name: '티팟 기본' },
    { id: 'pretendard', name: '프리텐다드', fam: "'Pretendard Variable','Pretendard'", css: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css' },
    { id: 'nanumgothic', name: '나눔고딕', fam: "'Nanum Gothic'", css: 'https://fonts.googleapis.com/css2?family=Nanum+Gothic:wght@400;700;800&display=swap' },
    { id: 'nanummyeongjo', name: '나눔명조', fam: "'Nanum Myeongjo'", css: 'https://fonts.googleapis.com/css2?family=Nanum+Myeongjo:wght@400;700;800&display=swap' },
    { id: 'gowundodum', name: '고운돋움', fam: "'Gowun Dodum'", css: 'https://fonts.googleapis.com/css2?family=Gowun+Dodum&display=swap' },
    { id: 'gowunbatang', name: '고운바탕', fam: "'Gowun Batang'", css: 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&display=swap' },
    { id: 'maruburi', name: '마루부리', fam: "'MaruBuri'", css: 'https://hangeul.pstatic.net/hangeul_static/css/maru-buri.css' },
    { id: 'custom', name: '직접 입력 (PC에 깔린 글꼴)' }
  ];
  function jload(k) { try { var o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } }
  function jsave(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); return true; } catch (_) { return false; } }
  var DEF = {
    op: 30, bgColor: '', fab: true, font: '', custom: '',
    quote: false, mode: 'normal', btheme: 'default', tail: true, shape: 'circle',
    bubble: '#F2F2F3', text: '#424448', narr: '#727272', cardLine: '#E6E6E6',
    parenOn: false, paren: '#8A8F98', dqOn: false, dq: '#5B7FA8',
    typoOn: false, fs: 16, lh: 1.7, ls: 0, radius: 14, bpy: 9, bpx: 13, nameSize: 13, indent: false,
    names: {}
  };
  var skinCfg = jload(SKIN_KEY);
  Object.keys(DEF).forEach(function (k) { if (skinCfg[k] == null) skinCfg[k] = (k === 'names' ? {} : DEF[k]); });
  if (skinCfg.bubble === '#FFFFFF' && !skinCfg.__v15) skinCfg.bubble = DEF.bubble;   /* 1.4 기본값(흰색)이었으면 발췌기 기본으로 */
  skinCfg.__v15 = 1;
  function skinSave() { jsave(SKIN_KEY, skinCfg); }
  var avatars = jload(AV_KEY);   /* { 이름: dataURL } */
  var HEX = /^#[0-9a-f]{6}$/i;
  function hex(v, d) { return HEX.test(v || '') ? v : d; }
  function num(v, d, lo, hi) { v = Number(v); if (!isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); }

  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('mokoTeapotSkin', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function bgGet() { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('kv').objectStore('kv').get('bg'); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function bgSet(blob) { return idb().then(function (db) { return new Promise(function (res) { var t = db.transaction('kv', 'readwrite'); if (blob) t.objectStore('kv').put(blob, 'bg'); else t.objectStore('kv').delete('bg'); t.oncomplete = function () { res(); }; t.onerror = function () { res(); }; }); }).catch(function () {}); }

  /* --- 배경: 채팅 스크롤 영역을 감싸는 흰 판 안쪽 맨 뒤에 색 + 사진 --- */
  var bgLayer = null, bgImg = null, bgUrl = '';
  function chatBoard() {
    var sc = document.querySelector('.chat-viewer-scrollbar-autohide');
    var e = sc && sc.parentElement;
    while (e && e !== document.body) {
      var c = getComputedStyle(e).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return e;
      e = e.parentElement;
    }
    return null;
  }
  function applyBg() {
    if (!bgLayer) {
      bgLayer = document.createElement('div');
      bgLayer.setAttribute('aria-hidden', 'true');
      bgLayer.setAttribute('data-moko-bg', '');
      bgLayer.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none';
      bgImg = document.createElement('div');
      bgImg.style.cssText = 'position:absolute;inset:0;background:center/cover no-repeat';
      bgLayer.appendChild(bgImg);
    }
    var col = HEX.test(skinCfg.bgColor || '') ? skinCfg.bgColor : '';
    bgLayer.style.backgroundColor = col || 'transparent';
    bgImg.style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : 'none';
    bgImg.style.opacity = String(num(skinCfg.op, 30, 0, 100) / 100);
    if (!bgUrl && !col) { if (bgLayer.parentNode) bgLayer.parentNode.removeChild(bgLayer); return; }
    var board = chatBoard();
    if (!board) return;
    if (bgLayer.parentNode !== board || board.firstChild !== bgLayer) board.insertBefore(bgLayer, board.firstChild);
    if (getComputedStyle(board).position === 'static') board.style.position = 'relative';
  }

  /* --- 글꼴 --- */
  var fontStyle = null, fontLinks = {};
  function fontFamily() {
    var f = FONTS.find(function (x) { return x.id === skinCfg.font; });
    if (!f || !f.id) return '';
    if (f.id === 'custom') { var c = String(skinCfg.custom || '').trim(); return c ? '"' + c.replace(/["\\]/g, '') + '"' : ''; }
    if (f.css && !fontLinks[f.id]) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f.css;
      (document.head || document.documentElement).appendChild(l); fontLinks[f.id] = l;
    }
    return f.fam;
  }
  function applyFont() {
    if (!fontStyle) { fontStyle = document.createElement('style'); fontStyle.id = 'moko-teapot-font'; (document.head || document.documentElement).appendChild(fontStyle); }
    var fam = fontFamily(), css = '';
    if (fam) css += 'body,body *:not(svg):not(svg *):not(i):not([class*="icon"]):not(code):not(pre){font-family:' + fam + ',sans-serif!important}';
    if (skinCfg.typoOn) {
      css += '.chat-viewer-scrollbar-autohide div[class*="chat-md-image"] p{font-size:' + num(skinCfg.fs, 16, 10, 30) + 'px!important;line-height:' + num(skinCfg.lh, 1.7, 1, 3) + '!important;letter-spacing:' + num(skinCfg.ls, 0, -3, 5) + 'px!important}';
    }
    fontStyle.textContent = css;
  }

  /* --- 말풍선: 티팟 문단을 발췌기 모양으로 다시 그린다 ---
     티팟 대사 문단: <p><strong>이름</strong>｜<span>"…"</span><br>(번역)</p>
     지문 문단:     <p><span>…</span></p>
     원래 문단은 숨기고(속성 하나) 바로 뒤에 그린 줄을 넣는다. 티팟 글 자체는 바꾸지 않는다. */
  var SEP = /^\s*[｜|:：]\s*/;
  var OK_TAGS = { STRONG: 1, B: 1, EM: 1, I: 1, SPAN: 1, BR: 1, S: 1, DEL: 1, U: 1, A: 1, CODE: 1, MARK: 1, SMALL: 1, SUB: 1, SUP: 1 };
  var quoteStyle = null, quoteTimer = 0, renderVer = 1, rows = new WeakMap();
  function simpleP(p) {
    var all = p.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) if (!OK_TAGS[all[i].tagName]) return false;
    return true;
  }
  function lineName(p) {
    var s = p.firstElementChild;
    if (!s || (s.tagName !== 'STRONG' && s.tagName !== 'B')) return '';
    var f = p.firstChild; while (f && f.nodeType === 3 && !f.nodeValue.trim()) f = f.nextSibling;
    if (f !== s) return '';
    var name = (s.textContent || '').trim().replace(/[｜|:：]\s*$/, '');
    if (!name || name.length > 24) return '';
    var n = s.nextSibling;
    if (n && n.nodeType === 3 && SEP.test(n.nodeValue)) return name;
    var nx = s.nextElementSibling;
    if (nx && /^\s*["“「『]/.test(nx.textContent || '')) return name;
    if (/[｜|:：]\s*$/.test(s.textContent || '')) return name;
    return '';
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  /* 문단 → html. 괄호·따옴표 구간은 글자 단위로 따라가며 색을 입힌다 (태그를 넘어가도 이어짐) */
  function paraHTML(p, skipName) {
    var st = { par: 0, q: false }, out = [], first = true;
    var pc = hex(skinCfg.paren, DEF.paren), qc = hex(skinCfg.dq, DEF.dq);
    function text(t) {
      var buf = '', cur = '';
      function flush() { if (!buf) return; out.push(cur ? '<span style="color:' + cur + '">' + esc(buf) + '</span>' : esc(buf)); buf = ''; }
      for (var i = 0; i < t.length; i++) {
        var ch = t[i], col;
        if (ch === '\n') { flush(); out.push('<br>'); continue; }
        var openP = ch === '(' || ch === '（', closeP = ch === ')' || ch === '）';
        var isQ = ch === '"' || ch === '“' || ch === '”' || ch === '「' || ch === '」' || ch === '『' || ch === '』';
        if (openP) st.par++;
        var quoteOpening = false;
        if (isQ && !st.par) {
          if (ch === '"') { if (!st.q) { st.q = true; quoteOpening = true; } }
          else if (ch === '“' || ch === '「' || ch === '『') { st.q = true; quoteOpening = true; }
        }
        col = (skinCfg.parenOn && st.par > 0) ? pc : (skinCfg.dqOn && st.q) ? qc : '';
        if (col !== cur) { flush(); cur = col; }
        buf += ch;
        if (closeP && st.par > 0) st.par--;
        if (isQ && !st.par && !quoteOpening && st.q && (ch === '"' || ch === '”' || ch === '」' || ch === '』')) st.q = false;
      }
      flush();
    }
    function walk(n) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (skipName && first) {
          if (c.nodeType === 3 && !c.nodeValue.trim()) continue;
          if (c.nodeType === 1) { first = false; continue; }   /* 이름(strong) */
        }
        if (c.nodeType === 3) {
          var v = c.nodeValue;
          if (skipName && out.length === 0 && SEP.test(v)) v = v.replace(SEP, '');
          v = v.replace(/\n/g, ' ');
          text(v);
        } else if (c.nodeType === 1) {
          var tg = c.tagName;
          if (tg === 'BR') { out.push('<br>'); continue; }
          var wrap = (tg === 'STRONG' || tg === 'B') ? 'b' : (tg === 'EM' || tg === 'I') ? 'i' : (tg === 'S' || tg === 'DEL') ? 's' : tg === 'U' ? 'u' : '';
          if (wrap) out.push('<' + wrap + '>');
          walk(c);
          if (wrap) out.push('</' + wrap + '>');
        }
      }
    }
    walk(p);
    return out.join('').replace(/^(\s|<br>)+|(\s|<br>)+$/g, '');
  }
  function initial(name) { var c = Array.from(String(name).replace(/[^\p{L}\p{N}]/gu, ''))[0] || String(name)[0] || '?'; return c.toUpperCase(); }
  function nameColor(n) { var o = skinCfg.names[n]; return o && HEX.test(o.color || '') ? o.color : ''; }
  function avatarHTML(n) {
    var a = avatars[n];
    if (a) return '<span class="moko-av" style="background-image:url(' + esc(a) + ')"></span>';
    return '<span class="moko-av" style="background-color:' + (nameColor(n) || '#C7C7CC') + '">' + esc(initial(n)) + '</span>';
  }
  var nameCol = 96;
  function measureNames(names) {
    var max = 44;
    try {
      var ctx = measureNames.c || (measureNames.c = document.createElement('canvas').getContext('2d'));
      var fam = getComputedStyle(document.querySelector('.chat-viewer-scrollbar-autohide p') || document.body).fontFamily;
      ctx.font = '700 ' + num(skinCfg.fs, 16, 10, 30) + 'px ' + fam;
      names.forEach(function (n) { max = Math.max(max, Math.ceil(ctx.measureText(n).width) + 2); });
    } catch (_) {}
    return Math.min(180, max);
  }
  function rowHTML(info, cont) {
    var mode = skinCfg.mode;
    if (!info.name) return '<div class="moko-narr">' + info.html + '</div>';
    var nc = nameColor(info.name) || hex(skinCfg.text, DEF.text);
    if (mode === 'script') {
      return '<div class="moko-s' + (cont ? ' cont' : '') + '"><div class="moko-sn" style="color:' + nc + '">' + (cont ? '' : esc(info.name)) + '</div><div class="moko-sd">' + info.html + '</div></div>';
    }
    var name = cont ? '' : '<div class="moko-name" style="color:' + nc + '">' + esc(info.name) + '</div>';
    var av = cont ? '<span class="moko-sp"></span>' : avatarHTML(info.name);
    var body = mode === 'log' ? '<div class="moko-plain">' + info.html + '</div>' : '<div class="moko-bub">' + info.html + '</div>';
    return '<div class="moko-n' + (cont ? ' cont' : '') + '">' + av + '<div class="moko-body">' + name + body + '</div></div>';
  }
  function quoteCss() {
    if (!quoteStyle) { quoteStyle = document.createElement('style'); quoteStyle.id = 'moko-teapot-quote'; (document.head || document.documentElement).appendChild(quoteStyle); }
    if (!skinCfg.quote) { quoteStyle.textContent = ''; return; }
    var C = skinCfg, r = num(C.radius, 14, 0, 40), bub = hex(C.bubble, DEF.bubble), txt = hex(C.text, DEF.text);
    var fs = num(C.fs, 16, 10, 30), lh = num(C.lh, 1.7, 1, 3), ls = num(C.ls, 0, -3, 5);
    var avr = C.shape === 'rounded' ? '12px' : C.shape === 'square' ? '0' : '50%';
    var tb = Math.max(15, r), td = Math.max(0, r - 15), ti = Math.max(0, r - 22);
    var css = ''
      + '[data-moko-src]{display:none!important}'
      + '.moko-r{display:block;font-size:' + fs + 'px;line-height:' + lh + ';letter-spacing:' + ls + 'px;word-break:keep-all;overflow-wrap:break-word;text-align:left;margin:0 0 14px}'
      + '.moko-r:last-child{margin-bottom:0}'
      + '.moko-r.cont{margin-top:-8px}'
      + '.moko-r b{font-weight:700}'
      + '.moko-narr{color:' + hex(C.narr, DEF.narr) + ';' + (C.indent ? 'text-indent:1em;' : '') + '}'
      + '.moko-n{display:flex;gap:12px;align-items:flex-start}'
      + '.moko-av{flex:0 0 auto;width:40px;height:40px;border-radius:' + avr + ';background:#C7C7CC center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:16px;line-height:1;letter-spacing:0;overflow:hidden}'
      + '.moko-sp{flex:0 0 40px;width:40px}'
      + '.moko-body{flex:1;min-width:0}'
      + '.moko-name{font-size:' + num(C.nameSize, 13, 9, 24) + 'px;font-weight:700;margin-bottom:5px;line-height:1.25}'
      + '.moko-bub{display:inline-block;vertical-align:top;max-width:100%;box-sizing:border-box;position:relative;z-index:0;background:' + bub + ';color:' + txt + ';padding:' + num(C.bpy, 9, 0, 40) + 'px ' + num(C.bpx, 13, 0, 40) + 'px;border-radius:' + r + 'px}'
      + '.moko-plain{color:' + txt + '}'
      + '.moko-s{display:grid;grid-template-columns:var(--moko-ncol,96px) minmax(0,1fr);column-gap:14px;align-items:first baseline}'
      + '.moko-sn{font-weight:700;white-space:nowrap;min-width:0}'
      + '.moko-sd{min-width:0;color:' + txt + '}';
    if (C.mode === 'normal') {
      if (C.btheme === 'corner') {
        css += '.moko-bub{border-top-left-radius:' + (r * .25) + 'px}.moko-n.cont .moko-bub{border-radius:' + r + 'px}';
      } else if (C.btheme === 'card') {
        css += '.moko-bub{border-radius:' + (r * .25) + 'px;box-shadow:inset 0 0 0 1px ' + hex(C.cardLine, DEF.cardLine) + '}';
      } else if (C.tail) {
        /* 발췌기 기본 말풍선 꼬리와 같은 계산 (꼬리 크기 10) */
        css += '.moko-n:not(.cont) .moko-bub:before{content:"";position:absolute;z-index:-1;width:0;height:0;pointer-events:none;'
          + 'top:' + (7.6 - td * .02) + 'px;left:' + (10 * -.9 + ti * .55 + 1) + 'px;'
          + 'border-top:' + (10 * .08 + .6 - td * .01) + 'px solid transparent;'
          + 'border-bottom:' + (10 * 1.48 + 3.6 + td * .31) + 'px solid transparent;'
          + 'border-right:' + (10 * 1.28 + tb - ti * .45) + 'px solid ' + bub + '}';
      }
    }
    quoteStyle.textContent = css;
  }
  function chatRoot() { return document.querySelector('.chat-viewer-scrollbar-autohide'); }
  function unrenderAll() {
    document.querySelectorAll('.moko-r').forEach(function (r) { r.remove(); });
    document.querySelectorAll('[data-moko-src]').forEach(function (p) { p.removeAttribute('data-moko-src'); });
  }
  function scanQuotes() {
    quoteTimer = 0;
    if (!skinCfg.quote) { unrenderAll(); return; }
    var root = chatRoot(); if (!root) return;
    var names = {};
    root.querySelectorAll('div[class*="chat-md-image"]').forEach(function (md) {
      var prev = '';
      Array.prototype.forEach.call(md.children, function (p) {
        if (p.classList.contains('moko-r')) return;
        if (p.tagName !== 'P' || !simpleP(p)) { prev = ''; return; }
        var name = lineName(p), cont = !!name && name === prev;
        if (name) names[name] = 1;
        var sig = renderVer + '|' + (cont ? 1 : 0) + '|' + name + '|' + p.innerHTML;
        var row = rows.get(p);
        if (!row || row.parentNode !== md || p.nextSibling !== row) {
          if (row && row.parentNode) row.parentNode.removeChild(row);
          row = document.createElement('div');
          row.__src = p; rows.set(p, row);
          md.insertBefore(row, p.nextSibling);
        }
        if (row.__sig !== sig) {
          row.__sig = sig;
          row.className = 'moko-r' + (cont ? ' cont' : '');
          if (name) row.setAttribute('data-name', name); else row.removeAttribute('data-name');
          row.innerHTML = rowHTML({ name: name, html: paraHTML(p, !!name) }, cont);
        }
        if (!p.hasAttribute('data-moko-src')) p.setAttribute('data-moko-src', '');
        prev = name;
      });
    });
    /* 원래 문단이 사라진 줄은 치운다 */
    root.querySelectorAll('.moko-r').forEach(function (r) {
      var s = r.__src;
      if (!s || !s.isConnected || s.nextSibling !== r) r.remove();
    });
    if (skinCfg.mode === 'script') {
      var w = measureNames(Object.keys(names));
      if (w !== nameCol) { nameCol = w; }
      root.style.setProperty('--moko-ncol', nameCol + 'px');
    }
  }
  function rerender() { renderVer++; quoteCss(); scanQuotes(); }
  function queueScan() { if (!quoteTimer) quoteTimer = setTimeout(scanQuotes, 120); }
  function speakers() {
    var seen = {}, out = [];
    document.querySelectorAll('.chat-viewer-scrollbar-autohide div[class*="chat-md-image"] > p').forEach(function (p) {
      var n = lineName(p);
      if (n && !seen[n]) { seen[n] = 1; out.push(n); }
    });
    Object.keys(avatars).concat(Object.keys(skinCfg.names)).forEach(function (n) { if (!seen[n]) { seen[n] = 1; out.push(n); } });
    return out;
  }

  /* --- 발췌기 테마 불러오기 --- */
  function gmGet(k) { try { return typeof GM_getValue === 'function' ? GM_getValue(k, '') : ''; } catch (_) { return ''; } }
  function looks() { try { var o = JSON.parse(gmGet(LOOKS_KEY) || 'null'); return o && typeof o === 'object' ? o : null; } catch (_) { return null; } }
  function lookList() {
    var L = looks(), out = [];
    if (!L) return out;
    if (L.session) out.push({ id: 's', name: '지금 발췌기 화면', d: L.session });
    var MN = { normal: '일반', log: '로그', script: '대본', messenger: '메신저' };
    Object.keys(L.modes || {}).forEach(function (m) { if (L.modes[m]) out.push({ id: 'm:' + m, name: '모드별 기본값 · ' + (MN[m] || m), d: Object.assign({ mode: m }, L.modes[m]) }); });
    (L.themes || []).forEach(function (t, i) { if (t && t.name) out.push({ id: 't:' + i, name: '테마 · ' + t.name, d: t }); });
    return out;
  }
  function fontFromStack(stack) {
    stack = String(stack || '');
    var hit = FONTS.find(function (f) { return f.fam && f.fam.split(',').some(function (x) { var n = x.replace(/['"]/g, '').trim(); return n && stack.indexOf(n) >= 0; }); });
    return hit ? hit.id : null;
  }
  function applyLook(d) {
    var c = d.colors || {}, L = d.layout || {}, C = skinCfg;
    if (d.mode) C.mode = d.mode === 'log' || d.mode === 'script' ? d.mode : 'normal';
    if (d.bubbleTheme) C.btheme = (d.bubbleTheme === 'corner' || d.bubbleTheme === 'card') ? d.bubbleTheme : 'default';
    if (d.shape) C.shape = d.shape === 'rounded' || d.shape === 'square' ? d.shape : 'circle';
    if (HEX.test(c.nBubble || '')) C.bubble = c.nBubble.toUpperCase();
    if (HEX.test(c.nText || '')) { C.text = c.nText.toUpperCase(); C.narr = c.nText.toUpperCase(); }
    if (HEX.test(c.paren || '')) C.paren = c.paren.toUpperCase();
    if (HEX.test(c.dquote || '')) C.dq = c.dquote.toUpperCase();
    if (HEX.test(c.cardLine || '')) C.cardLine = c.cardLine.toUpperCase();
    if (HEX.test(c.bg || '') && !d.transparentBg) C.bgColor = c.bg.toUpperCase();
    if (typeof d.parenOn === 'boolean') C.parenOn = d.parenOn;
    if (typeof d.quoteOn === 'boolean') C.dqOn = d.quoteOn;
    if (L.bubbleFs || L.fs) C.fs = num(L.bubbleFs || L.fs, 16, 10, 30);
    if (L.lh) C.lh = num(L.lh, 1.7, 1, 3);
    if (L.letterSpacing != null) C.ls = num(L.letterSpacing, 0, -3, 5);
    if (L.radius != null) C.radius = num(L.radius, 14, 0, 40);
    if (L.bpy != null) C.bpy = num(L.bpy, 9, 0, 40);
    if (L.bpx != null) C.bpx = num(L.bpx, 13, 0, 40);
    if (L.nameSize != null) C.nameSize = num(L.nameSize, 13, 9, 24);
    if (typeof L.textIndent === 'boolean') C.indent = L.textIndent;
    if (typeof L.tailOn === 'boolean') C.tail = L.tailOn;
    var f = fontFromStack(L.font); if (f) C.font = f;
    C.typoOn = true; C.quote = true;
    /* 멤버·프리셋의 인장과 이름 색: 이름이 같으면(대소문자 무시) 비어 있는 것만 채운다 */
    var pool = [].concat(d.members || [], (looks() || {}).presets || []);
    speakers().forEach(function (n) {
      var key = n.toLowerCase();
      var m = pool.find(function (x) { return x && String(x.name || '').trim().toLowerCase() === key; });
      if (!m) return;
      if (!avatars[n] && typeof m.image === 'string' && /^data:image\//.test(m.image)) avatars[n] = m.image;
      if (!nameColor(n) && HEX.test(m.color || '')) { C.names[n] = Object.assign({}, C.names[n], { color: m.color.toUpperCase() }); }
    });
    jsave(AV_KEY, avatars);
    skinSave(); applyBg(); applyFont(); rerender();
  }
  function fetchLooks() {
    var w = window.open(BRIDGE, 'mokoBridge', 'width=420,height=260');
    if (!w) alert('팝업이 막혀 있어요. 주소창 오른쪽에서 이 사이트의 팝업을 허용해 주세요.');
  }

  /* --- 인장 자르기 (발췌기와 같은 방식: 끌어서 위치, 슬라이더·휠로 크기) --- */
  function openCrop(file, done) {
    var BOX = 260, host2 = document.createElement('div');
    host2.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647';
    var r = host2.attachShadow({ mode: 'open' });
    var round = skinCfg.shape === 'rounded' ? '40px' : skinCfg.shape === 'square' ? '0' : '50%';
    r.innerHTML = '<style>'
      + '.ov{position:fixed;inset:0;background:rgba(20,20,22,.45);display:flex;align-items:center;justify-content:center;font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif;color:#222}'
      + '.m{width:300px;background:#fff;border-radius:16px;padding:16px 20px 18px;box-shadow:0 12px 40px rgba(0,0,0,.25)}'
      + '.t{font-size:15px;font-weight:700}.s{color:#888;font-size:12px;margin-top:2px}'
      + '.box{width:' + BOX + 'px;height:' + BOX + 'px;margin:12px auto;border-radius:14px;overflow:hidden;position:relative;background:#F0F0F1;touch-action:none;cursor:grab}'
      + '.box.g{cursor:grabbing}.box img{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;user-select:none;max-width:none}'
      + '.ring{position:absolute;inset:0;border-radius:' + round + ';box-shadow:0 0 0 999px rgba(255,255,255,.6);pointer-events:none}'
      + 'input[type=range]{width:100%;accent-color:#424448}'
      + '.f{display:flex;gap:8px;margin-top:14px}.f button{all:unset;box-sizing:border-box;cursor:pointer;flex:1;height:38px;border-radius:10px;background:#F1F1F1;text-align:center;line-height:38px;font-weight:700}'
      + '.f .ok{background:#424448;color:#fff}'
      + '</style><div class="ov"><div class="m"><div class="t">인장 자르기</div><div class="s">드래그로 위치, 슬라이더나 휠로 크기를 맞춰요</div>'
      + '<div class="box"><div class="ring"></div></div><input type="range" min="1" max="4" step="0.01" value="1">'
      + '<div class="f"><button type="button" class="no">취소</button><button type="button" class="ok">이걸로 사용</button></div></div></div>';
    var box = r.querySelector('.box'), zoom = r.querySelector('input'), url = URL.createObjectURL(file);
    var img = new Image(), c = { s: 1, base: 1, x: 0, y: 0, w: 0, h: 0 }, drag = null;
    function apply() { img.style.width = c.w + 'px'; img.style.height = c.h + 'px'; img.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px) scale(' + (c.base * c.s) + ')'; }
    function clamp() { var w = c.w * c.base * c.s, h = c.h * c.base * c.s; c.x = Math.min(0, Math.max(BOX - w, c.x)); c.y = Math.min(0, Math.max(BOX - h, c.y)); }
    function scaleTo(n, cx, cy) { n = Math.max(1, Math.min(4, n)); var k = n / c.s; c.x = cx - (cx - c.x) * k; c.y = cy - (cy - c.y) * k; c.s = n; zoom.value = String(n); clamp(); apply(); }
    function close() { URL.revokeObjectURL(url); host2.remove(); }
    img.onload = function () {
      c.w = img.naturalWidth; c.h = img.naturalHeight; c.base = Math.max(BOX / c.w, BOX / c.h);
      c.x = (BOX - c.w * c.base) / 2; c.y = (BOX - c.h * c.base) / 2;
      box.insertBefore(img, box.firstChild); apply();
    };
    img.onerror = function () { close(); alert('이미지를 불러오지 못했어요.'); };
    img.src = url;
    zoom.addEventListener('input', function () { scaleTo(parseFloat(zoom.value), BOX / 2, BOX / 2); });
    box.addEventListener('pointerdown', function (e) { drag = { sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y }; box.classList.add('g'); try { box.setPointerCapture(e.pointerId); } catch (_) {} });
    box.addEventListener('pointermove', function (e) { if (!drag) return; c.x = drag.ox + e.clientX - drag.sx; c.y = drag.oy + e.clientY - drag.sy; clamp(); apply(); });
    function up() { drag = null; box.classList.remove('g'); }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('wheel', function (e) { e.preventDefault(); var b = box.getBoundingClientRect(); scaleTo(c.s * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022)), e.clientX - b.left, e.clientY - b.top); }, { passive: false });
    r.querySelector('.no').addEventListener('click', close);
    r.querySelector('.ov').addEventListener('click', function (e) { if (e.target === e.currentTarget) close(); });
    r.querySelector('.ok').addEventListener('click', function () {
      var out = document.createElement('canvas'); out.width = out.height = 192;
      var s = c.base * c.s;
      out.getContext('2d').drawImage(img, -c.x / s, -c.y / s, BOX / s, BOX / s, 0, 0, 192, 192);
      var d = out.toDataURL('image/webp', 0.88);
      if (d.indexOf('data:image/webp') !== 0) d = out.toDataURL('image/png');
      close(); done(d);
    });
    document.documentElement.appendChild(host2);
  }

  function applySkin() { applyBg(); applyFont(); quoteCss(); scanQuotes(); }

  /* --- 관리자 창 --- */
  var pane = null, fab = null, tab = 'bubble';
  function makeFab() {
    if (fab) { fab.style.display = skinCfg.fab ? 'block' : 'none'; return; }
    fab = document.createElement('div');
    fab.style.cssText = 'all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483645';
    var r = fab.attachShadow({ mode: 'open' });
    r.innerHTML = '<style>button{all:unset;box-sizing:border-box;cursor:pointer;height:36px;padding:0 14px;border-radius:18px;background:#fff;color:#222;font:700 13px/36px -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.14),0 0 0 1px rgba(0,0,0,.06)}button:hover{background:#F4F4F2}</style><button type="button">관리</button>';
    r.querySelector('button').addEventListener('click', function () { if (pane && pane.style.display !== 'none') pane.style.display = 'none'; else openPane(); });
    document.documentElement.appendChild(fab);
    fab.style.display = skinCfg.fab ? 'block' : 'none';
  }
  function colorBox(id, label) { return '<label class="box"><input type="color" id="' + id + '"><span>' + label + '</span><em id="' + id + 'V"></em></label>'; }
  function rangeRow(id, label, min, max, step) { return '<div class="lb">' + label + '</div><div class="row"><input id="' + id + '" type="range" min="' + min + '" max="' + max + '" step="' + step + '"><span class="v" id="' + id + 'V"></span></div>'; }
  function seg(id, items) { return '<div class="seg" id="' + id + '">' + items.map(function (x) { return '<button type="button" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function openPane() {
    if (pane) { pane.style.display = 'block'; syncPane(); return; }
    pane = document.createElement('div');
    pane.style.cssText = 'all:initial;position:fixed;right:18px;bottom:64px;z-index:2147483645';
    var r = pane.attachShadow({ mode: 'open' });
    r.innerHTML = '<style>'
      + '.p{width:330px;max-height:calc(100vh - 100px);overflow:auto;box-sizing:border-box;padding:14px 16px 16px;border-radius:16px;background:#fff;color:#222;box-shadow:0 12px 40px rgba(0,0,0,.2);font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif}'
      + '.hd{display:flex;align-items:center;margin-bottom:10px}.hd b{flex:1;font-size:15px}'
      + 'button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 12px;border-radius:9px;background:#F1F1F1;font:inherit;font-weight:700}'
      + 'button:hover{background:#E8E8E8}button.x{width:30px;padding:0;font-size:18px;font-weight:400;background:transparent}'
      + '.tabs{display:flex;gap:4px;padding:3px;border-radius:10px;background:#F1F1F1;margin-bottom:4px}'
      + '.tabs button{flex:1;height:28px;border-radius:8px;background:transparent;color:#777}'
      + '.tabs button.on{background:#fff;color:#222;box-shadow:0 1px 2px rgba(0,0,0,.08)}'
      + '.sec{display:none}.sec.on{display:block}'
      + '.lb{margin:14px 0 6px;font-weight:700;color:#555}'
      + '.row{display:flex;align-items:center;gap:8px}'
      + '.th{width:100%;height:84px;border-radius:10px;background:#F4F4F2 center/cover no-repeat;border:1px solid #E5E5E5;display:flex;align-items:center;justify-content:center;color:#999;font-size:12px}'
      + 'input[type=range]{flex:1;accent-color:#424448}'
      + 'select,input[type=text]{width:100%;box-sizing:border-box;height:34px;border:1px solid #DDD;border-radius:9px;padding:0 10px;font:inherit;background:#fff}'
      + '.v{width:44px;text-align:right;font-variant-numeric:tabular-nums;color:#666}'
      + '.hint{margin-top:8px;font-size:11px;color:#888}'
      + '.sw{display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:700;margin-top:8px}.sw input{width:16px;height:16px;accent-color:#424448;margin:0}'
      + '.seg{display:flex;gap:4px;padding:3px;border-radius:10px;background:#F1F1F1}.seg button{flex:1;height:28px;border-radius:8px;background:transparent;color:#777;padding:0 4px}.seg button.on{background:#fff;color:#222;box-shadow:0 1px 2px rgba(0,0,0,.08)}'
      + '.grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}'
      + '.box{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:10px;background:#F1F1F1;cursor:pointer;min-width:0}'
      + '.box input[type=color]{flex:0 0 auto;width:24px;height:24px;padding:0;border:0;border-radius:7px;background:none;cursor:pointer}'
      + '.box span{flex:1;min-width:0;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.box em{font-style:normal;color:#999;font-size:10.5px}'
      + '.grid .box em{display:none}'
      + '.pair{display:flex;align-items:center;gap:6px}.pair .box{flex:1}.pair .sw{margin:0;flex:0 0 auto}'
      + '.sp{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #F0F0F0}.sp:last-child{border-bottom:0}'
      + '.av{flex:0 0 auto;width:38px;height:38px;border-radius:50%;background:#C7C7CC center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;cursor:pointer}'
      + '.sp .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}'
      + '.sp input[type=color]{width:26px;height:26px;padding:0;border:0;border-radius:7px;background:none;cursor:pointer}'
      + '.sp button{height:28px;padding:0 10px;font-size:12px}'
      + '.empty{color:#999;font-size:12px;padding:6px 0}'
      + '.looks{display:flex;gap:6px}.looks select{flex:1;min-width:0}'
      + '.dis{opacity:.4;pointer-events:none}'
      + '</style>'
      + '<div class="p"><div class="hd"><b>관리자 창</b><button class="x" type="button" aria-label="닫기">\u00D7</button></div>'
      + '<div class="tabs"><button type="button" data-t="bubble">말풍선</button><button type="button" data-t="av">인장</button><button type="button" data-t="font">글꼴</button><button type="button" data-t="bg">배경</button></div>'
      /* 말풍선 */
      + '<div class="sec" data-s="bubble">'
      + '<label class="sw"><input type="checkbox" id="qon">채팅을 발췌기 모양으로 보기</label>'
      + '<div id="qbody">'
      + '<div class="lb">발췌기 테마 불러오기</div><div class="looks"><select id="looks"></select><button type="button" id="lookApply">적용</button></div>'
      + '<div class="hint" id="lookInfo"></div>'
      + '<div class="lb">모드</div>' + seg('mode', [['normal', '일반'], ['log', '로그'], ['script', '대본']])
      + '<div id="themeWrap"><div class="lb">말풍선 테마</div>' + seg('btheme', [['default', '기본'], ['corner', '모서리'], ['card', '카드']])
      + '<label class="sw" id="tailWrap"><input type="checkbox" id="tail">말풍선 꼬리</label></div>'
      + '<div class="lb">색</div><div class="grid">' + colorBox('bubble', '말풍선') + colorBox('text', '대사 글자') + colorBox('narr', '지문 글자') + '<span id="cardWrap">' + colorBox('cardLine', '카드 테두리') + '</span></div>'
      + '<div class="lb">( ) · " " 안 글자 색</div>'
      + '<div class="pair"><label class="sw"><input type="checkbox" id="parenOn"></label>' + colorBox('paren', '( ) 안') + '</div>'
      + '<div class="pair" style="margin-top:6px"><label class="sw"><input type="checkbox" id="dqOn"></label>' + colorBox('dq', '" " 안') + '</div>'
      + '<label class="sw" style="margin-top:12px"><input type="checkbox" id="indent">지문 들여쓰기</label>'
      + rangeRow('radius', '모서리 둥글기', 0, 30, 1) + rangeRow('bpx', '말풍선 안쪽 여백 (좌우)', 4, 30, 1) + rangeRow('bpy', '말풍선 안쪽 여백 (위아래)', 2, 24, 1)
      + '</div></div>'
      /* 인장 */
      + '<div class="sec" data-s="av"><div class="lb">인장 모양</div>' + seg('shape', [['circle', '동그라미'], ['rounded', '둥근 네모'], ['square', '네모']])
      + '<div class="lb">이름별 인장 · 이름 색 <span style="font-weight:500;color:#999">(동그라미를 눌러 사진 넣기)</span></div><div id="sps"></div>'
      + '<input id="avfile" type="file" accept="image/*" hidden></div>'
      /* 글꼴 */
      + '<div class="sec" data-s="font"><div class="lb">글꼴</div><select id="font">' + FONTS.map(function (f) { return '<option value="' + f.id + '">' + f.name + '</option>'; }).join('') + '</select>'
      + '<input id="custom" type="text" placeholder="예) 나눔스퀘어, KoPub돋움체" style="margin-top:6px;display:none">'
      + rangeRow('fs', '글자 크기', 12, 24, 0.5) + rangeRow('lh', '줄 간격', 1.2, 2.4, 0.05) + rangeRow('ls', '자간', -2, 3, 0.1) + rangeRow('nameSize', '이름 크기', 10, 20, 0.5)
      + '<div class="row" style="margin-top:10px"><button type="button" id="typoReset">티팟 기본으로</button></div></div>'
      /* 배경 */
      + '<div class="sec" data-s="bg"><div class="lb">배경 색</div><div class="row">' + '<label class="box" style="flex:1"><input type="color" id="bgColor"><span id="bgColorV">티팟 기본</span></label><button type="button" id="bgColorClr">기본</button></div>'
      + '<div class="lb">배경 이미지</div><div class="th" id="th">이미지 없음</div>'
      + '<div class="row" style="margin-top:8px"><button type="button" id="pick">이미지 고르기</button><button type="button" id="clr">지우기</button><input id="file" type="file" accept="image/*" hidden></div>'
      + rangeRow('op', '이미지 진하기', 0, 100, 1)
      + '<div class="hint">채팅 글 뒤에 깔려요. 글자와 버튼은 그대로예요.</div></div>'
      + '<label class="sw" style="margin-top:16px;font-weight:500;color:#777"><input type="checkbox" id="fab">오른쪽 아래 [관리] 버튼 보이기</label>'
      + '</div>';
    document.documentElement.appendChild(pane);
    var $ = function (id) { return r.getElementById(id); };
    function set(k, v, kind) {
      skinCfg[k] = v; skinSave();
      if (kind === 'bg') applyBg();
      else if (kind === 'font') { applyFont(); rerender(); }
      else rerender();
      syncPane();
    }
    r.querySelector('.x').addEventListener('click', function () { pane.style.display = 'none'; });
    r.querySelectorAll('.tabs button').forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-t'); syncPane(); }); });
    /* 말풍선 */
    $('qon').addEventListener('change', function (e) { set('quote', e.target.checked); });
    $('lookApply').addEventListener('click', function () {
      var v = $('looks').value;
      if (v === '__fetch') { fetchLooks(); return; }
      var it = lookList().find(function (x) { return x.id === v; });
      if (it) { applyLook(it.d); syncPane(); }
    });
    $('looks').addEventListener('change', function () { if ($('looks').value === '__fetch') fetchLooks(); });
    ['mode', 'btheme', 'shape'].forEach(function (k) {
      $(k).addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) set(k, b.getAttribute('data-v')); });
    });
    ['tail', 'parenOn', 'dqOn', 'indent'].forEach(function (k) { $(k).addEventListener('change', function (e) { set(k, e.target.checked); }); });
    ['bubble', 'text', 'narr', 'cardLine', 'paren', 'dq'].forEach(function (k) {
      $(k).addEventListener('input', function (e) { skinCfg[k] = e.target.value.toUpperCase(); skinSave(); $(k + 'V').textContent = skinCfg[k]; rerender(); });
    });
    ['radius', 'bpx', 'bpy'].forEach(function (k) {
      $(k).addEventListener('input', function (e) { skinCfg[k] = Number(e.target.value); skinSave(); $(k + 'V').textContent = skinCfg[k] + 'px'; quoteCss(); });
    });
    /* 인장 */
    var avFor = '';
    $('sps').addEventListener('click', function (e) {
      var t = e.target.closest('[data-n]'); if (!t || t.tagName === 'INPUT') return;
      var n = t.getAttribute('data-n');
      if (t.hasAttribute('data-del')) { delete avatars[n]; jsave(AV_KEY, avatars); rerender(); syncPane(); return; }
      avFor = n; $('avfile').click();
    });
    $('sps').addEventListener('input', function (e) {
      var t = e.target; if (t.type !== 'color') return;
      var n = t.getAttribute('data-n');
      skinCfg.names[n] = Object.assign({}, skinCfg.names[n], { color: t.value.toUpperCase() }); skinSave(); rerender();
      var av = t.closest('.sp').querySelector('.av'); if (av && !avatars[n]) av.style.backgroundColor = t.value;
    });
    $('avfile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !avFor) return;
      var n = avFor; avFor = '';
      openCrop(f, function (url) {
        avatars[n] = url;
        if (!jsave(AV_KEY, avatars)) { delete avatars[n]; alert('저장 공간이 부족해요. 다른 인장을 빼고 다시 넣어 주세요.'); return; }
        rerender(); syncPane();
      });
    });
    /* 글꼴 */
    $('font').addEventListener('change', function (e) { set('font', e.target.value, 'font'); });
    $('custom').addEventListener('input', function (e) { skinCfg.custom = e.target.value; skinSave(); applyFont(); });
    [['fs', 'px'], ['lh', ''], ['ls', 'px'], ['nameSize', 'px']].forEach(function (x) {
      var k = x[0];
      $(k).addEventListener('input', function (e) {
        skinCfg[k] = Number(e.target.value); if (k !== 'nameSize') skinCfg.typoOn = true; skinSave();
        $(k + 'V').textContent = skinCfg[k] + x[1]; applyFont(); quoteCss();
      });
    });
    $('typoReset').addEventListener('click', function () { skinCfg.typoOn = false; skinCfg.fs = DEF.fs; skinCfg.lh = DEF.lh; skinCfg.ls = DEF.ls; skinCfg.nameSize = DEF.nameSize; skinSave(); applyFont(); rerender(); syncPane(); });
    /* 배경 */
    $('bgColor').addEventListener('input', function (e) { skinCfg.bgColor = e.target.value.toUpperCase(); skinSave(); applyBg(); $('bgColorV').textContent = skinCfg.bgColor; });
    $('bgColorClr').addEventListener('click', function () { set('bgColor', '', 'bg'); });
    $('pick').addEventListener('click', function () { $('file').click(); });
    $('file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      bgSet(f).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = URL.createObjectURL(f); applyBg(); syncPane(); });
    });
    $('clr').addEventListener('click', function () { bgSet(null).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = ''; applyBg(); syncPane(); }); });
    $('op').addEventListener('input', function (e) { skinCfg.op = Number(e.target.value); skinSave(); applyBg(); $('opV').textContent = skinCfg.op + '%'; });
    $('fab').addEventListener('change', function (e) { skinCfg.fab = e.target.checked; skinSave(); makeFab(); });
    pane.__r = r;
    syncPane();
  }
  function syncPane() {
    if (!pane) return; var r = pane.__r, $ = function (id) { return r.getElementById(id); }, C = skinCfg;
    r.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tab); });
    r.querySelectorAll('.sec').forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-s') === tab); });
    /* 말풍선 */
    $('qon').checked = !!C.quote;
    $('qbody').classList.toggle('dis', !C.quote);
    var list = lookList(), L = looks(), keep = $('looks').value;
    $('looks').innerHTML = list.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('')
      + '<option value="__fetch">' + (list.length ? '↻ 발췌기에서 다시 가져오기' : '발췌기에서 가져오기…') + '</option>';
    if (keep && list.some(function (x) { return x.id === keep; })) $('looks').value = keep;
    $('lookInfo').textContent = L && L.at ? '가져온 시각: ' + new Date(L.at).toLocaleString() : '처음엔 [발췌기에서 가져오기]를 골라 주세요. 작은 창이 잠깐 열렸다 닫혀요.';
    ['mode', 'btheme', 'shape'].forEach(function (k) { r.querySelectorAll('#' + k + ' button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === C[k]); }); });
    $('themeWrap').style.display = C.mode === 'normal' ? '' : 'none';
    $('tailWrap').style.display = C.btheme === 'default' ? '' : 'none';
    $('cardWrap').style.display = C.mode === 'normal' && C.btheme === 'card' ? '' : 'none';
    $('bubble').closest('.box').style.display = C.mode === 'normal' ? '' : 'none';
    ['tail', 'parenOn', 'dqOn', 'indent'].forEach(function (k) { $(k).checked = !!C[k]; });
    ['bubble', 'text', 'narr', 'cardLine', 'paren', 'dq'].forEach(function (k) { var v = hex(C[k], DEF[k]); $(k).value = v.toLowerCase(); $(k + 'V').textContent = v.toUpperCase(); });
    ['radius', 'bpx', 'bpy'].forEach(function (k) { $(k).value = String(C[k]); $(k + 'V').textContent = C[k] + 'px'; });
    /* 인장 */
    var sp = speakers(), avr = C.shape === 'rounded' ? '11px' : C.shape === 'square' ? '0' : '50%';
    $('sps').innerHTML = sp.length ? sp.map(function (n) {
      var a = avatars[n], col = nameColor(n);
      return '<div class="sp"><div class="av" data-n="' + esc(n) + '" title="인장 넣기" style="border-radius:' + avr + ';' + (a ? 'background-image:url(' + esc(a) + ')' : 'background-color:' + (col || '#C7C7CC')) + '">' + (a ? '' : esc(initial(n))) + '</div>'
        + '<span class="nm">' + esc(n) + '</span><input type="color" data-n="' + esc(n) + '" title="이름 색" value="' + (col || hex(C.text, DEF.text)).toLowerCase() + '">'
        + (a ? '<button type="button" data-n="' + esc(n) + '" data-del>빼기</button>' : '') + '</div>';
    }).join('') : '<div class="empty">이 채팅에서 찾은 이름이 아직 없어요.</div>';
    /* 글꼴 */
    $('font').value = C.font || '';
    $('custom').style.display = C.font === 'custom' ? 'block' : 'none';
    if (r.activeElement !== $('custom')) $('custom').value = C.custom || '';
    [['fs', 'px'], ['lh', ''], ['ls', 'px'], ['nameSize', 'px']].forEach(function (x) { $(x[0]).value = String(C[x[0]]); $(x[0] + 'V').textContent = C[x[0]] + x[1]; });
    /* 배경 */
    $('bgColor').value = (hex(C.bgColor, '#FFFFFF')).toLowerCase(); $('bgColorV').textContent = HEX.test(C.bgColor || '') ? C.bgColor : '티팟 기본';
    $('th').style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : 'none';
    $('th').textContent = bgUrl ? '' : '이미지 없음';
    $('op').value = String(C.op); $('opV').textContent = C.op + '%';
    $('fab').checked = !!C.fab;
  }

  var isPC = window.matchMedia && window.matchMedia('(pointer:fine)').matches;
  if (isPC) {
    bgGet().then(function (b) { if (b) bgUrl = URL.createObjectURL(b); applySkin(); });
    makeFab();
    try { if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('관리자 창 (말풍선·인장·글꼴·배경)', openPane); } catch (_) {}
    try { if (typeof GM_addValueChangeListener === 'function') GM_addValueChangeListener(LOOKS_KEY, function () { syncPane(); }); } catch (_) {}
    window.addEventListener('focus', function () { if (pane && pane.style.display !== 'none') syncPane(); });
    window.__mokoTeapotSkin = openPane;
    var skinTimer = 0;
    new MutationObserver(function (list) {
      /* 내가 그린 줄만 바뀐 거면 무시 */
      var mine = list.every(function (m) { var t = m.target.nodeType === 1 ? m.target : m.target.parentNode; return t && t.closest && t.closest('.moko-r,[data-moko-bg]'); });
      if (mine || skinTimer) return;
      skinTimer = setTimeout(function () {
        skinTimer = 0;
        applyBg();
        if (skinCfg.quote) queueScan();
      }, 150);
    }).observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  var mo = new MutationObserver(function () { hookDialog(); loop(); });
  mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
  document.addEventListener('selectionchange', loop);
  window.addEventListener('scroll', loop, true);
  window.addEventListener('resize', loop);
  hookDialog(); loop();
})();
