// ==UserScript==
// @name         티팟 → 채팅 발췌기
// @namespace    https://mok0999.github.io/315/
// @version      1.4
// @description  티팟에서 글을 긁으면 '대화 캡처' 옆에 [발췌] 버튼이 떠요. (PC) 오른쪽 아래 [관리] 버튼으로 관리자 창을 열어 발췌기·채팅방 배경·글꼴·대사 말풍선(인장)을 설정할 수 있어요.
// @match        https://teapotchat.com/*
// @match        https://*.teapotchat.com/*
// @run-at       document-idle
// @noframes
// @grant        GM_registerMenuCommand
// ==/UserScript==
(function () {
  'use strict';
  if (window.__mokoTeapot) return;
  window.__mokoTeapot = true;

  var APP = 'https://mok0999.github.io/315/chat.html';
  /* ---------- 긁은 글 기억 (아이폰은 버튼을 누르는 순간 선택이 풀릴 수 있어서 미리 잡아 둔다) ---------- */
  var lastSel = '';
  function readSel() {
    try { var s = window.getSelection(); return s ? String(s) : ''; } catch (_) { return ''; }
  }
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

  /* ---------- 1) 글 긁으면 뜨는 '대화 캡처' 버튼 옆에 발췌기 버튼 ---------- */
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
  function place() {
    raf = 0;
    if (!pill || !pill.isConnected || pill.offsetParent === null) { pill = findPill(); }
    if (!pill) { if (mine) mine.style.display = 'none'; return; }
    if (!mine) makeMine();
    /* 눈에 보이는 하얀 알약은 버튼을 감싼 상자일 수 있어서, 버튼에 딱 맞게 감싼 부모가 있으면 그 크기로 맞춘다 */
    var r = pill.getBoundingClientRect(), par = pill.parentElement;
    if (par && par !== document.body) {
      var pr = par.getBoundingClientRect();
      if (pr.width >= r.width && pr.width - r.width < 64 && pr.height >= r.height && pr.height - r.height < 40) r = pr;
    }
    var btn = mineRoot.querySelector('button');
    var hh = Math.max(40, Math.round(r.height));
    btn.style.height = hh + 'px';
    mine.style.display = 'block';
    var w = btn.offsetWidth || 80;
    var x = r.right + 8;
    if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - 8 - w);   /* 오른쪽에 자리가 없으면 왼쪽에 */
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

  /* ---------- (PC) 관리자 창: 발췌 · 배경 · 글꼴 · 대사 ----------
     · 오른쪽 아래 [관리] 버튼, 또는 탬퍼몽키 메뉴 → '관리자 창'
     · 배경은 채팅방 안, 글 뒤에 깐다 (글자·클릭은 그대로)
     · 대사: 이름｜"…" 줄을 인장 + 말풍선으로. 인장은 이름마다 기억
     · 설정은 이 브라우저의 티팟에만 저장 (배경 사진은 IndexedDB) */
  var SKIN_KEY = 'moko.teapotSkin.v1';
  var AV_KEY = 'moko.teapotAvatars.v1';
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
  var skinCfg = jload(SKIN_KEY);
  if (skinCfg.op == null) skinCfg.op = 30;
  if (skinCfg.fab == null) skinCfg.fab = true;
  if (!skinCfg.bubble) skinCfg.bubble = '#FFFFFF';
  function skinSave() { jsave(SKIN_KEY, skinCfg); }
  var avatars = jload(AV_KEY);   /* { 이름: dataURL(128px) } */

  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('mokoTeapotSkin', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function bgGet() { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('kv').objectStore('kv').get('bg'); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function bgSet(blob) { return idb().then(function (db) { return new Promise(function (res) { var t = db.transaction('kv', 'readwrite'); if (blob) t.objectStore('kv').put(blob, 'bg'); else t.objectStore('kv').delete('bg'); t.oncomplete = function () { res(); }; t.onerror = function () { res(); }; }); }).catch(function () {}); }

  /* --- 배경: 채팅 스크롤 영역을 감싸는 흰 판 안쪽 맨 뒤에 사진 한 장 --- */
  var bgLayer = null, bgUrl = '';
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
      bgLayer.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none;background:center/cover no-repeat';
    }
    bgLayer.style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : 'none';
    bgLayer.style.opacity = String(Math.max(0, Math.min(100, Number(skinCfg.op) || 0)) / 100);
    if (!bgUrl) { if (bgLayer.parentNode) bgLayer.parentNode.removeChild(bgLayer); return; }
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
    var fam = fontFamily();
    fontStyle.textContent = fam ? 'body,body *:not(svg):not(svg *):not(i):not([class*="icon"]):not(code):not(pre){font-family:' + fam + ',sans-serif!important}' : '';
  }

  /* --- 대사: <p><strong>이름</strong>｜<span>"…"</span><br>(번역)</p> 를 인장 + 말풍선으로 ---
     티팟 글자는 그대로 두고 표시만 바꾼다: p 에 표시용 속성을 달고, 이름 뒤 '｜' 글자만 잠깐 비운다 (끄면 되돌림) */
  var SEP = /^\s*[｜|]\s*/;
  var sepOrig = new WeakMap(), quoteStyle = null, quoteTimer = 0;
  function sepNode(p) {
    var s = p.firstElementChild;
    if (!s || s.tagName !== 'STRONG' || p.firstChild !== s) return null;
    var n = s.nextSibling;
    if (n && n.nodeType === 3 && (SEP.test(n.nodeValue) || sepOrig.has(n))) return n;
    return null;
  }
  function isLine(p) {
    var s = p.firstElementChild;
    if (!s || s.tagName !== 'STRONG' || p.firstChild !== s) return false;
    var name = (s.textContent || '').trim();
    if (!name || name.length > 24) return false;
    if (sepNode(p)) return true;
    var nx = s.nextElementSibling;   /* '이름 "대사"' 처럼 구분자 없이 바로 따옴표가 오는 경우 */
    return !!(nx && /^\s*["“「『]/.test(nx.textContent || ''));
  }
  function initial(name) { var c = Array.from(name.replace(/[^\p{L}\p{N}]/gu, ''))[0] || name[0] || '?'; return c.toUpperCase(); }
  function cssStr(v) { return '"' + String(v).replace(/["\\\n]/g, '\\$&') + '"'; }
  function quoteCss() {
    if (!quoteStyle) { quoteStyle = document.createElement('style'); quoteStyle.id = 'moko-teapot-quote'; (document.head || document.documentElement).appendChild(quoteStyle); }
    if (!skinCfg.quote) { quoteStyle.textContent = ''; return; }
    var bub = /^#[0-9a-f]{6}$/i.test(skinCfg.bubble) ? skinCfg.bubble : '#FFFFFF';
    var css = ''
      + 'p[data-moko-spk]{position:relative;box-sizing:border-box;width:fit-content;max-width:calc(100% - 58px);margin:30px 0 14px 58px!important;padding:10px 14px;border-radius:4px 16px 16px 16px;background:' + bub + ';box-shadow:0 1px 2px rgba(0,0,0,.08),0 0 0 1px rgba(0,0,0,.05)}'
      + 'p[data-moko-spk]>strong:first-child{position:absolute;left:0;top:-22px;white-space:nowrap;font-size:13px;line-height:18px}'
      + 'p[data-moko-spk]::before{content:attr(data-moko-ini);position:absolute;left:-58px;top:-22px;width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#E6E6E3 center/cover no-repeat;background-image:var(--moko-av,none);color:#777;font-weight:700;font-size:17px;line-height:1;box-shadow:0 0 0 1px rgba(0,0,0,.06)}'
      + 'p[data-moko-spk][data-moko-hasav]::before{content:""}';
    Object.keys(avatars).forEach(function (n) {
      css += 'p[data-moko-spk=' + cssStr(n) + ']{--moko-av:url(' + cssStr(avatars[n]) + ')}';
    });
    quoteStyle.textContent = css;
  }
  function scanQuotes() {
    quoteTimer = 0;
    var on = !!skinCfg.quote;
    var root = document.querySelector('.chat-viewer-scrollbar-autohide') || document.body;
    if (on) {
      root.querySelectorAll('p').forEach(function (p) {
        if (!isLine(p)) { if (p.hasAttribute('data-moko-spk')) unmark(p); return; }
        var name = p.firstElementChild.textContent.trim();
        if (p.getAttribute('data-moko-spk') !== name) {
          p.setAttribute('data-moko-spk', name);
          p.setAttribute('data-moko-ini', initial(name));
        }
        if (avatars[name]) p.setAttribute('data-moko-hasav', ''); else p.removeAttribute('data-moko-hasav');
        var n = sepNode(p);
        if (n && n.nodeValue !== '') { sepOrig.set(n, n.nodeValue); n.nodeValue = ''; }
      });
    } else {
      document.querySelectorAll('p[data-moko-spk]').forEach(unmark);
    }
  }
  function unmark(p) {
    var n = sepNode(p);
    if (n && n.nodeValue === '' && sepOrig.has(n)) n.nodeValue = sepOrig.get(n);
    p.removeAttribute('data-moko-spk'); p.removeAttribute('data-moko-ini'); p.removeAttribute('data-moko-hasav');
  }
  function queueScan() { if (!quoteTimer) quoteTimer = setTimeout(scanQuotes, 120); }
  function speakers() {
    var seen = {}, out = [];
    document.querySelectorAll('.chat-viewer-scrollbar-autohide p').forEach(function (p) {
      if (!isLine(p)) return;
      var n = p.firstElementChild.textContent.trim();
      if (!seen[n]) { seen[n] = 1; out.push(n); }
    });
    Object.keys(avatars).forEach(function (n) { if (!seen[n]) { seen[n] = 1; out.push(n); } });
    return out;
  }
  function shrinkImage(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var S = 160, c = document.createElement('canvas'); c.width = c.height = S;
        var k = Math.max(S / im.naturalWidth, S / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
        c.getContext('2d').drawImage(im, (S - w) / 2, (S - h) / 2, w, h);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/webp', 0.85));
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(); };
      im.src = url;
    });
  }

  function applySkin() { applyBg(); applyFont(); quoteCss(); scanQuotes(); }

  /* --- 관리자 창 --- */
  var pane = null, fab = null, tab = 'cut';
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
  function openPane() {
    if (pane) { pane.style.display = 'block'; syncPane(); return; }
    pane = document.createElement('div');
    pane.style.cssText = 'all:initial;position:fixed;right:18px;bottom:64px;z-index:2147483645';
    var r = pane.attachShadow({ mode: 'open' });
    r.innerHTML = '<style>'
      + '.p{width:320px;max-height:calc(100vh - 100px);overflow:auto;box-sizing:border-box;padding:14px 16px 16px;border-radius:16px;background:#fff;color:#222;box-shadow:0 12px 40px rgba(0,0,0,.2);font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif}'
      + '.hd{display:flex;align-items:center;margin-bottom:10px}.hd b{flex:1;font-size:15px}'
      + 'button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 12px;border-radius:9px;background:#F1F1F1;font:inherit;font-weight:700}'
      + 'button:hover{background:#E8E8E8}button.x{width:30px;padding:0;font-size:18px;font-weight:400;background:transparent}'
      + 'button.wide{width:100%;height:38px}'
      + '.tabs{display:flex;gap:4px;padding:3px;border-radius:10px;background:#F1F1F1;margin-bottom:6px}'
      + '.tabs button{flex:1;height:28px;border-radius:8px;background:transparent;color:#777}'
      + '.tabs button.on{background:#fff;color:#222;box-shadow:0 1px 2px rgba(0,0,0,.08)}'
      + '.sec{display:none}.sec.on{display:block}'
      + '.lb{margin:12px 0 6px;font-weight:700;color:#555}'
      + '.row{display:flex;align-items:center;gap:8px}.col{display:flex;flex-direction:column;gap:8px;margin-top:10px}'
      + '.th{width:100%;height:84px;border-radius:10px;background:#F4F4F2 center/cover no-repeat;border:1px solid #E5E5E5;display:flex;align-items:center;justify-content:center;color:#999;font-size:12px}'
      + 'input[type=range]{flex:1;accent-color:#424448}'
      + 'select,input[type=text]{width:100%;box-sizing:border-box;height:34px;border:1px solid #DDD;border-radius:9px;padding:0 10px;font:inherit;background:#fff}'
      + '.v{width:40px;text-align:right;font-variant-numeric:tabular-nums}'
      + '.hint{margin-top:10px;font-size:11px;color:#888}'
      + '.sw{display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:700;margin-top:4px}.sw input{width:16px;height:16px;accent-color:#424448;margin:0}'
      + '.box{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#F1F1F1}'
      + '.box input[type=color]{width:28px;height:28px;padding:0;border:0;border-radius:8px;background:none;cursor:pointer}'
      + '.sp{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #F0F0F0}.sp:last-child{border-bottom:0}'
      + '.av{flex:0 0 auto;width:36px;height:36px;border-radius:50%;background:#E6E6E3 center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#777;font-weight:700;cursor:pointer}'
      + '.sp span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}'
      + '.sp button{height:28px;padding:0 10px;font-size:12px}'
      + '.empty{color:#999;font-size:12px;padding:6px 0}'
      + '</style>'
      + '<div class="p"><div class="hd"><b>관리자 창</b><button class="x" type="button" aria-label="닫기">\u00D7</button></div>'
      + '<div class="tabs"><button type="button" data-t="cut">발췌</button><button type="button" data-t="bg">배경</button><button type="button" data-t="font">글꼴</button><button type="button" data-t="quote">대사</button></div>'
      /* 발췌 */
      + '<div class="sec" data-s="cut"><div class="col">'
      + '<button type="button" class="wide" id="send">긁은 글 발췌기로 보내기</button>'
      + '<button type="button" class="wide" id="openapp">발췌기 열기</button></div>'
      + '<div class="hint" id="selinfo"></div></div>'
      /* 배경 */
      + '<div class="sec" data-s="bg"><div class="lb">채팅방 배경</div><div class="th" id="th">이미지 없음</div>'
      + '<div class="row" style="margin-top:8px"><button type="button" id="pick">이미지 고르기</button><button type="button" id="clr">지우기</button><input id="file" type="file" accept="image/*" hidden></div>'
      + '<div class="lb">진하기</div><div class="row"><input id="op" type="range" min="0" max="100" step="1"><span class="v" id="opv"></span></div>'
      + '<div class="hint">채팅 글 뒤에 깔려요. 글자와 버튼은 그대로예요.</div></div>'
      /* 글꼴 */
      + '<div class="sec" data-s="font"><div class="lb">글꼴</div><select id="font">' + FONTS.map(function (f) { return '<option value="' + f.id + '">' + f.name + '</option>'; }).join('') + '</select>'
      + '<input id="custom" type="text" placeholder="예) 나눔스퀘어, KoPub돋움체" style="margin-top:6px;display:none"></div>'
      /* 대사 */
      + '<div class="sec" data-s="quote">'
      + '<label class="sw"><input type="checkbox" id="qon">이름｜"대사" 줄을 인장 + 말풍선으로</label>'
      + '<div class="lb">말풍선 색</div><div class="box"><input type="color" id="bub"><span id="bubv"></span></div>'
      + '<div class="lb">인장 <span style="font-weight:500;color:#999">(동그라미를 눌러 사진 넣기)</span></div><div id="sps"></div>'
      + '<input id="avfile" type="file" accept="image/*" hidden></div>'
      + '<label class="sw" style="margin-top:14px;font-weight:500;color:#777"><input type="checkbox" id="fab">오른쪽 아래 [관리] 버튼 보이기</label>'
      + '</div>';
    document.documentElement.appendChild(pane);
    var $ = function (id) { return r.getElementById(id); };
    r.querySelector('.x').addEventListener('click', function () { pane.style.display = 'none'; });
    r.querySelectorAll('.tabs button').forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-t'); syncPane(); }); });
    /* 발췌 */
    $('send').addEventListener('mousedown', function (e) { e.preventDefault(); });
    $('send').addEventListener('click', function () { var t = readSel(); t = t.trim() ? t : lastSel; if (t.trim()) open(t); else syncPane(); });
    $('openapp').addEventListener('click', function () { open(''); });
    /* 배경 */
    $('pick').addEventListener('click', function () { $('file').click(); });
    $('file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      bgSet(f).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = URL.createObjectURL(f); applyBg(); syncPane(); });
    });
    $('clr').addEventListener('click', function () { bgSet(null).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = ''; applyBg(); syncPane(); }); });
    $('op').addEventListener('input', function (e) { skinCfg.op = Number(e.target.value); skinSave(); applyBg(); $('opv').textContent = skinCfg.op + '%'; });
    /* 글꼴 */
    $('font').addEventListener('change', function (e) { skinCfg.font = e.target.value; skinSave(); applyFont(); syncPane(); });
    $('custom').addEventListener('input', function (e) { skinCfg.custom = e.target.value; skinSave(); applyFont(); });
    /* 대사 */
    $('qon').addEventListener('change', function (e) { skinCfg.quote = e.target.checked; skinSave(); quoteCss(); scanQuotes(); });
    $('bub').addEventListener('input', function (e) { skinCfg.bubble = e.target.value.toUpperCase(); skinSave(); quoteCss(); $('bubv').textContent = skinCfg.bubble; });
    var avFor = '';
    $('sps').addEventListener('click', function (e) {
      var t = e.target.closest('[data-n]'); if (!t) return;
      var n = t.getAttribute('data-n');
      if (t.hasAttribute('data-del')) { delete avatars[n]; jsave(AV_KEY, avatars); quoteCss(); scanQuotes(); syncPane(); return; }
      avFor = n; $('avfile').click();
    });
    $('avfile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !avFor) return;
      var n = avFor; avFor = '';
      shrinkImage(f).then(function (url) {
        avatars[n] = url;
        if (!jsave(AV_KEY, avatars)) { delete avatars[n]; return; }
        quoteCss(); scanQuotes(); syncPane();
      }).catch(function () {});
    });
    $('fab').addEventListener('change', function (e) { skinCfg.fab = e.target.checked; skinSave(); makeFab(); });
    pane.__r = r;
    syncPane();
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function syncPane() {
    if (!pane) return; var r = pane.__r, $ = function (id) { return r.getElementById(id); };
    r.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tab); });
    r.querySelectorAll('.sec').forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-s') === tab); });
    var sel = (readSel().trim() ? readSel() : lastSel).trim();
    $('selinfo').textContent = sel ? '긁어 둔 글: ' + sel.replace(/\s+/g, ' ').slice(0, 40) + (sel.length > 40 ? '…' : '') : '채팅에서 글을 먼저 긁어 주세요. 긁은 글은 [대화 캡처] 옆 [발췌] 버튼으로도 보낼 수 있어요.';
    $('th').style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : 'none';
    $('th').textContent = bgUrl ? '' : '이미지 없음';
    $('op').value = String(skinCfg.op); $('opv').textContent = skinCfg.op + '%';
    $('font').value = skinCfg.font || '';
    $('custom').style.display = skinCfg.font === 'custom' ? 'block' : 'none';
    if (r.activeElement !== $('custom')) $('custom').value = skinCfg.custom || '';
    $('qon').checked = !!skinCfg.quote;
    $('bub').value = skinCfg.bubble.toLowerCase(); $('bubv').textContent = skinCfg.bubble;
    var list = speakers();
    $('sps').innerHTML = list.length ? list.map(function (n) {
      var a = avatars[n];
      return '<div class="sp"><div class="av" data-n="' + esc(n) + '" title="인장 넣기" style="' + (a ? 'background-image:url(' + esc(a) + ')' : '') + '">' + (a ? '' : esc(initial(n))) + '</div>'
        + '<span>' + esc(n) + '</span>' + (a ? '<button type="button" data-n="' + esc(n) + '" data-del>빼기</button>' : '') + '</div>';
    }).join('') : '<div class="empty">이 채팅에서 찾은 이름이 아직 없어요.</div>';
    $('fab').checked = !!skinCfg.fab;
  }

  var isPC = window.matchMedia && window.matchMedia('(pointer:fine)').matches;
  if (isPC) {
    bgGet().then(function (b) { if (b) bgUrl = URL.createObjectURL(b); applySkin(); });
    makeFab();
    try { if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('관리자 창 (발췌·배경·글꼴·대사)', openPane); } catch (_) {}
    window.__mokoTeapotSkin = openPane;
    var skinTimer = 0;
    new MutationObserver(function () {
      if (skinTimer) return;
      skinTimer = setTimeout(function () {
        skinTimer = 0;
        if (bgUrl) applyBg();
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
