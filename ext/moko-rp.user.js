// ==UserScript==
// @name         케이브덕·크랙·엘린 → 채팅 발췌기
// @namespace    https://mok0999.github.io/315/
// @version      1.7
// @description  (PC) 케이브덕·크랙·엘린에서 글을 긁으면 [발췌] 버튼이 떠요. 머리말 아이콘으로 채팅을 발췌기 모양(일반·메신저·로그·대본)으로 보고, 멤버·글꼴·배경·입력창을 꾸밀 수 있어요. 티팟 확프와는 따로 움직여요.
// @match        https://caveduck.io/*
// @match        https://*.caveduck.io/*
// @match        https://crack.wrtn.ai/*
// @match        https://elyn.ai/*
// @match        https://*.elyn.ai/*
// @run-at       document-idle
// @noframes
// @grant        GM_registerMenuCommand
// ==/UserScript==
(function () {
  'use strict';
  if (window.__mokoRp) return;
  window.__mokoRp = true;

  /* ---------- 사이트별 차이 (채팅 글 칸 · 문단 · 내 메시지 · 입력창 · 머리말) ----------
     나머지(말풍선 그리기·관리자 창·발췌기로 보내기)는 티팟 확프와 같은 코드. */
  function txt(e) { return (e && e.textContent || '').trim(); }
  function vis(e) { var b = e && e.getBoundingClientRect(); return !!(b && b.width > 0 && b.height > 0); }
  function upTo(el, stop) { var out = []; for (var e = el; e && e !== stop && e !== document.body; e = e.parentElement) out.push(e); return out; }
  var SITES = {
    caveduck: {
      label: '케이브덕',
      room: function () { var m = /\/talk\/([^\/?#]+)/.exec(location.pathname); return m ? m[1] : ''; },
      /* 채팅형: 말풍선(div.rounded-2xl) 안에 문단 / 소설형: div[class="[contain:paint]"] > div 안에 문단 (말풍선 없음) */
      bubbles: function (sc) { return sc.querySelectorAll('div.flex.gap-2 > div.relative > div.rounded-2xl, div[class="[contain:paint]"] > div:not(.moko-r)'); },
      root: function () { var b = SITE.bubbles(document)[0]; return b ? b.closest('.flex.flex-col.p-4') : null; },
      mds: function (root) { return Array.prototype.map.call(SITE.bubbles(root), function (b) { return b.querySelector('article.markdown-body') || b; }); },
      isPara: function (p) { return (p.tagName === 'P' || p.tagName === 'SPAN') && !p.classList.contains('moko-r'); },
      paraCss: 'div[class="[contain:paint]"] > div > span, div[class="[contain:paint]"] > div article.markdown-body > p, div.flex.gap-2 > div.relative > div.rounded-2xl > span, div.flex.gap-2 > div.relative > div.rounded-2xl article.markdown-body > p',
      isUser: function (md) { var r = md.closest('.flex.gap-2'); if (r) return r.classList.contains('justify-end'); var p = md.closest('div[class="[contain:paint]"]'); return !!(p && p.parentElement && p.parentElement.classList.contains('mb-4')); },   /* 소설형: 내 메시지는 div.mb-4 안 */
      strip: function (md) { var r = md.closest('.flex.gap-2'); return r ? upTo(md, r) : []; },   /* 소설형은 걷어낼 말풍선이 없음 */
      roomName: function () { var b = document.querySelector('header button.truncate'); return txt(b); },
      composer: function () { var i = document.querySelector('form [contenteditable]'); return i ? { input: i, box: i.closest('form') } : null; },
      sendSel: 'form button[type="submit"],form button[aria-label*="전송"],form button[aria-label*="보내기"]',
      board: function () { var r = SITE.root(); return r ? r.closest('section') : null; },   /* 채팅 칸(왼쪽 캐릭터 그림 제외) */
      hdrAnchor: function () { var b = Array.prototype.find.call(document.querySelectorAll('header button'), function (x) { return txt(x) === '설정' && vis(x); }); return b ? (b.parentElement && b.parentElement.classList.contains('relative') ? b.parentElement : b) : null; }
    },
    crack: {
      label: '크랙',
      room: function () { var m = /\/episodes\/([^\/?#]+)/.exec(location.pathname) || /\/(?:chats?|stories)\/([^\/?#]+)/.exec(location.pathname); return m ? m[1] : ''; },
      root: function () { var md = document.querySelector('.wrtn-markdown'); return md ? (md.closest('.flex-col-reverse') || md.parentElement) : null; },
      mds: function (root) { return root.querySelectorAll('.wrtn-markdown'); },
      isPara: function (p) { return p.tagName === 'P'; },
      paraCss: '.wrtn-markdown > p',
      isUser: function (md) { var p = md.parentElement; return !!(p && p.classList.contains('rounded-lg') && /\bpx-4\b/.test(p.className)); },
      strip: function (md) { return SITE.isUser(md) ? [md.parentElement] : []; },
      roomName: function () { var t = document.title.replace(/\s*\|\s*크랙\s*$/, ''); return t && t !== '크랙' ? t : ''; },
      composer: function () { var i = document.querySelector('.tiptap.ProseMirror[contenteditable]'); if (!i) return null; var box = i.closest('.rounded-lg.border') || i.parentElement.parentElement; return { input: i, box: box, wraps: [box.parentElement, box.parentElement && box.parentElement.parentElement] }; },   /* 상자 바깥 흰 판 두 겹: 배경을 깔거나 투명하게 할 땐 비운다 */
      sendSel: 'button[aria-label="메시지 보내기"]',
      hdrAnchor: function () { return document.querySelector('button[aria-label="메시지 검색"]'); }
    },
    elyn: {
      label: '엘린',
      room: function () { var m = /\/chat\/([^\/?#]+)/.exec(location.pathname); return m ? m[1] : ''; },
      root: function () { return document.querySelector('.space-y-3.py-4.font-pretendard'); },
      /* 방마다 두 가지 모양: .space-y-4 > .space-y-6 > p  또는  .space-y-4 > div.my-3 > p */
      mds: function (root) { return Array.prototype.map.call(root.querySelectorAll('.rounded-lg .space-y-4'), function (e) { var c = e.children.length === 1 && e.firstElementChild.classList.contains('space-y-6') ? e.firstElementChild : null; return c || e; }); },
      paras: function (md) { return Array.prototype.map.call(md.children, function (c) { return c.tagName === 'DIV' && c.children.length === 1 && /^(P|UL|OL)$/.test(c.firstElementChild.tagName) && !c.classList.contains('moko-r') ? c.firstElementChild : c; }); },
      isPara: function (p) { return p.tagName === 'P'; },
      paraCss: '.space-y-3.py-4.font-pretendard .space-y-4 p',
      noMessenger: true,   /* 내 메시지를 가려낼 수 없어서 메신저 모드는 숨김 */
      isUser: function () { return false; },   /* 엘린은 내 메시지와 캐릭터 메시지가 같은 모양이라 구분하지 않는다 */
      strip: function () { return []; },
      roomName: function () { var t = document.title.replace(/^엘린\s*-\s*/, ''); return /^엘린/.test(document.title) && t !== document.title ? t : ''; },
      /* 눈에 보이는 입력창 상자는 form 이 아니라 그 바깥 회색 둥근 판(form 위로 3칸쯤) — 배경색이 있는 첫 조상을 쓴다 */
      composer: function () {
        var i = document.querySelector('form textarea'); if (!i) return null;
        var old = document.querySelector('[data-moko-cmp]'); if (old && old.contains(i)) return { input: i, box: old };
        var f = i.closest('form'), b = f;
        for (var k = 0; k < 5 && b; k++) { var c = getComputedStyle(b).backgroundColor; if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) break; b = b.parentElement; }
        return { input: i, box: b || f };
      },
      sendSel: 'form button[type="submit"]:last-of-type',
      hdrAnchor: function () { return document.querySelector('button[aria-label="채팅 검색"]'); }
    }
  };
  var SITE = /caveduck\.io$/.test(location.hostname) ? SITES.caveduck : /wrtn\.ai$/.test(location.hostname) ? SITES.crack : SITES.elyn;
  var SL = SITE.label;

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
    var root = chatRoot();
    if (!root || !root.querySelector('.moko-r')) return null;
    var rng = sel.getRangeAt(0);
    if (!rng.intersectsNode(root)) return null;
    var list = Array.prototype.filter.call(root.querySelectorAll('.moko-r'), function (r) { return rng.intersectsNode(r); });
    if (!list.length) return null;
    var out = [], prevLi = null;
    list.forEach(function (row) {
      var body = row.querySelector('.moko-bub,.moko-qd,.moko-plain,.moko-sd,.moko-narr');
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
      /* 같은 목록의 항목끼리는 한 줄씩만 띄워 한 덩어리로 */
      var isLi = row.hasAttribute('data-li');
      /* 티팟처럼 '- ' 그대로 보이게: 발췌기가 동그라미 목록으로 바꾸지 않도록 하이픈(‐)으로 */
      if (isLi) t = t.replace(/^-\s/, '‐ ');
      if (isLi && prevLi && prevLi === row.__src && out.length) out[out.length - 1] += '\n' + t;
      else out.push(name ? name + '｜' + t : t);
      prevLi = isLi ? row.__src : null;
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
      + '.fw{flex:1 1 auto;position:relative;overflow:hidden;background:#fff}'
      + 'iframe{position:absolute;left:0;top:0;width:100%;height:100%;border:0;background:#fff;transform-origin:0 0}'
      + '</style>'
      + '<div class="wrap"><div class="bar"><button class="x" type="button" aria-label="닫기">×</button><b>채팅 발췌기</b>'
      + '<button class="nt" type="button">새 탭에서 열기</button></div>'
      + '<div class="fw"><iframe allow="clipboard-read; clipboard-write; web-share; fullscreen" title="채팅 발췌기"></iframe></div></div>';
    frame = root.querySelector('iframe');
    frame.addEventListener('load', function () {
      frameReady = true;
      if (pending) { var t = pending; pending = ''; if (wantLook()) postSend(t); else frame.src = sendUrl(t); }
    });
    fitFrame();
    window.addEventListener('resize', fitFrame);
    root.querySelector('.x').addEventListener('click', close);
    root.querySelector('.nt').addEventListener('click', function () {
      window.open(lastSent ? sendUrl(lastSent) : APP, '_blank', 'noopener');
    });
    document.documentElement.appendChild(host);

  }
  /* (PC) 티팟 화면을 확대해 쓰고 있으면 안에 띄운 발췌기도 같이 커져서 3단이 2단으로 무너진다.
     발췌기는 확대 전 크기(100%)로 펼친 다음 화면에 맞게 줄여서 보여 준다. 모바일은 손대지 않는다. */
  var ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  function pageZoom() {
    if (!(window.matchMedia && window.matchMedia('(pointer:fine)').matches)) return 1;
    var css = 1;
    try { css = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; } catch (_) {}
    var z = 1, r = window.outerWidth && window.innerWidth ? window.outerWidth / window.innerWidth : 1;
    var best = ZOOMS.reduce(function (a, b) { return Math.abs(b - r) < Math.abs(a - r) ? b : a; }, 1);
    if (Math.abs(best - r) < 0.03) z = best;
    return z * css;
  }
  function fitFrame() {
    if (!frame) return;
    var z = pageZoom();
    if (Math.abs(z - 1) < 0.02) { frame.style.width = frame.style.height = frame.style.transform = ''; return; }
    frame.style.width = (100 * z) + '%';
    frame.style.height = (100 * z) + '%';
    frame.style.transform = 'scale(' + (1 / z) + ')';
  }
  function wantLook() {
    return typeof skinCfg !== 'undefined' && skinCfg && skinCfg.quote && skinCfg.sendLook !== false;
  }
  function postSend(text) {
    buildLook().then(function (look) {
      try { frame.contentWindow.postMessage({ type: 'moko-send', text: narrMark(text, look), look: look }, 'https://mok0999.github.io'); } catch (_) { frame.src = sendUrl(text); }
    });
  }
  var prevOverflow = '';
  function open(text) {
    fitFrame();
    build();
    text = clean(text);
    if (text) {
      lastSent = text;
      if (wantLook()) {   /* (PC) 관리자 창에서 꾸민 모양을 글과 함께 보낸다 */
        if (!frame.getAttribute('src')) { frame.src = APP; pending = text; }
        else if (!frameReady) pending = text;
        else postSend(text);
      }
      else if (!frame.getAttribute('src')) frame.src = sendUrl(text);   /* 아직 안 불러왔으면 글과 함께 불러온다 */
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
  /* 이 사이트들엔 '대화 캡처' 같은 알약이 없어서, 긁은 글 끝 바로 아래에 [발췌] 버튼을 띄운다 */
  function selRect() {
    var s = window.getSelection();
    if (!s || !s.rangeCount || s.isCollapsed || !String(s).trim()) return null;
    var rt = chatRoot(), rng = s.getRangeAt(0);
    if (!rt || !rng.intersectsNode(rt)) return null;
    var a = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
    if (a && a.closest && a.closest('textarea,input,[contenteditable]')) return null;
    var rs = rng.getClientRects(), r = rs.length ? rs[rs.length - 1] : rng.getBoundingClientRect();
    return r && (r.width || r.height) ? r : null;
  }
  function place() {
    raf = 0;
    var r = selRect();
    if (!r) { if (mine) mine.style.display = 'none'; return; }
    if (!mine) makeMine();
    var btn0 = mineRoot.querySelector('button');
    btn0.style.height = '38px';
    mine.style.display = 'block';
    var w0 = btn0.offsetWidth || 72;
    var x0 = Math.max(8, Math.min(window.innerWidth - 8 - w0, r.right - w0 / 2));
    var y0 = r.bottom + 10; if (y0 + 46 > window.innerHeight) y0 = Math.max(8, r.top - 48);
    mine.style.left = Math.round(x0) + 'px'; mine.style.top = Math.round(y0) + 'px';
  }
  function placeOld() {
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
  function hookDialog() { }
  function hookDialogOld() {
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

  /* ---------- (PC) 관리자 창: 말풍선 · 멤버 · 글꼴 · 배경 · 탭 ----------
     · 오른쪽 아래 [관리] 버튼, 또는 탬퍼몽키 메뉴 → '관리자 창'
     · 말풍선: 티팟 문단을 발췌기처럼 다시 그려서 그 자리에 보여 준다 (티팟 원문은 숨기기만, 끄면 원래대로)
     · 설정은 이 브라우저의 티팟에만 저장 (배경 사진은 IndexedDB) */
  var SKIN_KEY = 'moko.rpSkin.v1';
  var AV_KEY = 'moko.rpAvatars.v1';
  var FONT_CSS = 'https://mok0999.github.io/315/fonts/fonts.css';   /* 굴림·조선신명조·산고·히비야 도트 등 발췌기 저장소의 글꼴 */
  /* 발췌기와 같은 글꼴 목록 */
  var GF = function (q) { return 'https://fonts.googleapis.com/css2?family=' + q + '&display=swap'; };
  var FONTS = [
    { id: '', name: '' + SL + ' 기본' },
    /* 케이브덕·크랙·엘린은 원래 자기 'Pretendard'(가변 글꼴)를 쓰고 있어서, 같은 이름으로 부르면 사이트 것이 그대로 나온다.
       발췌기와 똑같은 정적 프리텐다드를 다른 이름(MokoPretendard)으로 따로 불러온다. */
    { id: 'pretendard', name: '프리텐다드', fam: "'MokoPretendard'", css: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-dynamic-subset.min.css', rename: ['Pretendard', 'MokoPretendard'] },
    { id: 'notosanskr', name: '본고딕 (Noto)', fam: "'Noto Sans KR'", css: GF('Noto+Sans+KR:wght@400;700') },
    { id: 'nanummyeongjo', name: '나눔명조', fam: "'Nanum Myeongjo'", css: GF('Nanum+Myeongjo:wght@400;700'), serif: 1 },
    { id: 'kopubbatang', name: 'KoPub 바탕체', fam: "'KoPub Batang'", css: 'https://cdn.jsdelivr.net/npm/font-kopub@1.0/kopubbatang.min.css', serif: 1 },
    { id: 'gowundodum', name: '고운돋움', fam: "'Gowun Dodum'", css: GF('Gowun+Dodum') },
    { id: 'freesentation', name: '프리젠테이션', fam: "'Freesentation'", css: 'https://cdn.jsdelivr.net/gh/fonts-archive/Freesentation/Freesentation.css' },
    { id: 'paperlogy', name: '페이퍼로지', fam: "'Paperlogy'", css: 'https://cdn.jsdelivr.net/gh/fonts-archive/Paperlogy/Paperlogy.css' },
    { id: 'ongleip', name: '온글잎 박다현체', fam: "'OngleipParkDahyeon'", css: FONT_CSS },
    { id: 'chosunsm', name: '조선신명조', fam: "'ChosunSm'", css: FONT_CSS, serif: 1 },
    { id: 'gulim', name: '굴림', fam: "'Gulim','굴림'", css: FONT_CSS },
    { id: 'mona12', name: 'Mona12 (픽셀 · 12px 권장)', fam: "'Mona12'", css: 'https://cdn.jsdelivr.net/gh/MonadABXY/mona-font/web/mona.css' },
    { id: 'system', name: '시스템 기본', fam: "-apple-system,BlinkMacSystemFont,'Malgun Gothic'" },
    { id: 'custom', name: '직접 입력 (PC에 깔린 글꼴)' }
  ];
  var FONTS_JA = [
    { id: '', name: '자동 (본문 글꼴에 맞춤)' },
    { id: 'Noto Sans JP', name: 'Noto Sans JP · 본고딕', css: GF('Noto+Sans+JP:wght@400;700') },
    { id: 'Noto Serif JP', name: 'Noto Serif JP · 본명조', css: GF('Noto+Serif+JP:wght@400;700') },
    { id: 'DotGothic16', name: 'DotGothic16 · 도트', css: GF('DotGothic16') },
    { id: 'Zen Maru Gothic', name: 'Zen Maru Gothic · 둥근 고딕 · 본문용', css: GF('Zen+Maru+Gothic:wght@400;700') },
    { id: 'Zen Kaku Gothic New', name: 'Zen Kaku Gothic New · 차분한 돋움 · 중간 굵기', css: GF('Zen+Kaku+Gothic+New:wght@500;700') },
    { id: 'Shippori Mincho', name: '차분한 명조 (Shippori Mincho)', css: GF('Shippori+Mincho:wght@400;700') },
    { id: 'Sango', name: '珊瑚 · 산고 (컬러 도트)', css: FONT_CSS },
    { id: 'KH Dot Hibiya 24', name: 'KHドット日比谷24 · 히비야 도트', css: FONT_CSS }
  ];
  var FONTS_ZH = [
    { id: '', name: '자동 (본문 글꼴에 맞춤)' },
    { id: 'Noto Sans SC', name: 'Noto Sans SC · 본고딕', css: GF('Noto+Sans+SC:wght@400;700') },
    { id: 'Noto Serif SC', name: 'Noto Serif SC · 본명조', css: GF('Noto+Serif+SC:wght@400;700') },
    { id: 'LXGW WenKai TC', name: 'LXGW WenKai TC · 손글씨 · 번체 중심', css: GF('LXGW+WenKai+TC') },
    { id: 'Huninn', name: 'Huninn · 둥근 고딕 · 번체 중심', css: GF('Huninn') },
    { id: 'ZCOOL KuaiLe', name: 'ZCOOL KuaiLe · 발랄한 손글씨 · 간체', css: GF('ZCOOL+KuaiLe') },
    { id: 'Fusion Pixel 12px Proportional SC', name: '퓨전 도트 · 12px · 간체', css: 'https://cdn.jsdelivr.net/npm/@fontsource/fusion-pixel-12px-proportional-sc/index.css' },
    { id: 'Ark Pixel 12px Proportional SC', name: '아크 도트 · 12px · 간체', css: FONT_CSS },
    { id: 'Iansui', name: '또박또박 손글씨 · 번체 중심 (Iansui)', css: GF('Iansui') }
  ];
  function jload(k) { try { var o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } }
  function jsave(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); return true; } catch (_) { return false; } }
  var DEF = {
    op: 30, bgColor: '', bgMode: null, g1: '#E0C3FC', g2: '#8EC5FC', gAngle: 160, font: '', custom: '', fontJa: '', fontZh: '',
    tabTitle: '', favicon: '', avSize: 40, ovType: 'grad', cmpOp: 100, cmpBlur: false, ws: 100, bgBlur: 0, ovOn: false, ovColor: '#000000', ovOp: 60, ovAngle: 180, hideNames: false, scSep: false, scSepBold: true, scNarrIndent: false, tsOn: false, tsColor: '#000000', tsBlur: 4, tsX: 0, tsY: 1, tsOp: 100, tsBubOff: false, bsOn: false, bsColor: '#000000', bsBlur: 4, bsX: 0, bsY: 3, bsOp: 100, cmpPhText: '', cmpBg: '', cmpLine: '', cmpText: '', cmpPh: '', sendBg: '', sendArrow: '', sendImg: '', stripQ: false, scGap: 14, scGapMode: 'column', scNameAlign: 'left', rowGap: 14, narrAlign: 'left', bubAlign: 'left', rowAlign: 'left', myBubble: '#424448', myText: '#FFFFFF', nameBold: true,
    quote: false, mode: 'normal', btheme: 'default', tail: true, shape: 'circle',
    bubble: '#F2F2F3', text: '#424448', narr: '#727272', cardLine: '#E6E6E6',
    parenOn: false, paren: '#8A8F98', dqOn: false, dq: '#5B7FA8',
    typoOn: false, fs: 16, lh: 1.7, ls: 0, fw: '', radius: 14, bpy: 9, bpx: 13, nameSize: 13, indent: false,
    names: {}
  };
  function fill(c) {
    Object.keys(DEF).forEach(function (k) { if (c[k] == null && DEF[k] != null) c[k] = (k === 'names' ? {} : DEF[k]); });
    if (c.sendLook == null) c.sendLook = true;
    if (SITE.noMessenger && c.mode === 'messenger') c.mode = 'normal';
    if (!FONTS.some(function (f) { return f.id === c.font; })) c.font = '';   /* 목록에서 빠진 글꼴은 기본으로 */
    return c;
  }
  var globalCfg = jload(SKIN_KEY);
  if (globalCfg.bubble === '#FFFFFF' && !globalCfg.__v15) globalCfg.bubble = DEF.bubble;   /* 1.4 기본값(흰색)이었으면 발췌기 기본으로 */
  globalCfg.__v15 = 1;
  fill(globalCfg);
  /* 채팅방마다 따로: '모든 채팅방 같은 설정'을 끈 방은 자기 설정 묶음을 갖는다.
     멤버(이름별 인장·색·별명)와 관리자 창 상태는 모든 방이 함께 쓴다. */
  var ROOMS_KEY = 'moko.rpRooms.v1', SHARED = ['names', 'ui', '__v15'];
  var rooms = jload(ROOMS_KEY);
  function roomId() { return SITE.room(); }
  var curRoom = roomId();
  function roomOwn() { return !!(curRoom && rooms[curRoom]); }
  function activeCfg() {
    if (!roomOwn()) return globalCfg;
    var c = fill(JSON.parse(JSON.stringify(rooms[curRoom])));
    SHARED.forEach(function (k) { c[k] = globalCfg[k]; });
    if (!c.names) c.names = globalCfg.names = globalCfg.names || {};
    return c;
  }
  var skinCfg = activeCfg();
  function skinSave() {
    if (roomOwn() && skinCfg !== globalCfg) {
      var own = {};
      Object.keys(skinCfg).forEach(function (k) { if (SHARED.indexOf(k) < 0) own[k] = skinCfg[k]; });
      rooms[curRoom] = own; jsave(ROOMS_KEY, rooms);
      SHARED.forEach(function (k) { globalCfg[k] = skinCfg[k]; });
    }
    jsave(SKIN_KEY, globalCfg);
  }
  function bgKey() { return roomOwn() ? 'bg:' + curRoom : 'bg'; }
  var avatars = jload(AV_KEY);   /* { 이름: dataURL } */
  var HEX = /^#[0-9a-f]{6}$/i;
  function hex(v, d) { return HEX.test(v || '') ? v : d; }
  function num(v, d, lo, hi) { v = Number(v); if (!isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); }

  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('mokoRpSkin', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function idbGet(k) { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function idbKeys() { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = function () { res(q.result || []); }; q.onerror = function () { res([]); }; }); }).catch(function () { return []; }); }
  function idbPut(k, v) { return idb().then(function (db) { return new Promise(function (res) { var t = db.transaction('kv', 'readwrite'); if (v) t.objectStore('kv').put(v, k); else t.objectStore('kv').delete(k); t.oncomplete = function () { res(); }; t.onerror = function () { res(); }; }); }).catch(function () {}); }
  function bgGet() { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('kv').objectStore('kv').get(bgKey()); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function bgSet(blob) { return idb().then(function (db) { return new Promise(function (res) { var t = db.transaction('kv', 'readwrite'); var k = bgKey(); if (blob) t.objectStore('kv').put(blob, k); else t.objectStore('kv').delete(k); t.oncomplete = function () { res(); }; t.onerror = function () { res(); }; }); }).catch(function () {}); }

  /* --- 배경: 채팅 스크롤 영역을 감싸는 흰 판 안쪽 맨 뒤에 (색상 / 그라데이션 / 이미지 중 하나) --- */
  var bgLayer = null, bgImg = null, bgUrl = '';
  function chatBoard() {
    if (SITE.board) { try { var b0 = SITE.board(); if (b0) return b0; } catch (_) {} }
    var sc = chatRoot();
    var e = sc && sc.parentElement;
    while (e && e !== document.body) {
      var c = getComputedStyle(e).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return e;
      e = e.parentElement;
    }
    return null;
  }
  var bgOv = null;
  /* 사진 위 그라데이션: 고른 색이 한쪽에서 진하게 시작해 반대쪽으로 사라진다 */
  function ovRgba(end) { var h = hex(skinCfg.ovColor, '#000000'), n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + (end ? 0 : num(skinCfg.ovOp, 60, 0, 100) / 100) + ')'; }
  function applyBg() {
    if (!bgLayer) {
      bgLayer = document.createElement('div');
      bgLayer.setAttribute('aria-hidden', 'true');
      bgLayer.setAttribute('data-moko-bg', '');
      bgLayer.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:none';   /* 판(isolate) 안 맨 뒤: 글·말풍선은 항상 위 */
      bgImg = document.createElement('div');
      bgImg.style.cssText = 'position:absolute;inset:0;background:center/cover no-repeat';
      bgLayer.appendChild(bgImg);
      bgOv = document.createElement('div');
      bgOv.style.cssText = 'position:absolute;inset:0';
      bgLayer.appendChild(bgOv);
    }
    var mode = skinCfg.bgMode || 'none', on = false;
    bgLayer.style.backgroundColor = 'transparent'; bgLayer.style.backgroundImage = 'none';
    bgImg.style.backgroundImage = 'none'; bgImg.style.filter = 'none'; bgImg.style.transform = 'none'; bgOv.style.backgroundImage = 'none';
    bgLayer.style.overflow = 'hidden';
    if (mode === 'color' && HEX.test(skinCfg.bgColor || '')) { bgLayer.style.backgroundColor = skinCfg.bgColor; on = true; }
    else if (mode === 'grad') { bgLayer.style.backgroundImage = 'linear-gradient(' + num(skinCfg.gAngle, 160, 0, 360) + 'deg,' + hex(skinCfg.g1, DEF.g1) + ',' + hex(skinCfg.g2, DEF.g2) + ')'; on = true; }
    else if (mode === 'image' && bgUrl) {
      bgImg.style.backgroundImage = 'url("' + bgUrl + '")'; bgImg.style.opacity = String(num(skinCfg.op, 30, 0, 100) / 100); on = true;
      var bl = num(skinCfg.bgBlur, 0, 0, 30);
      if (bl) { bgImg.style.filter = 'blur(' + bl + 'px)'; bgImg.style.transform = 'scale(' + (1 + bl / 100 * 2.4) + ')'; }   /* 가장자리가 흐려 비지 않게 살짝 키움 */
      if (skinCfg.ovOn) bgOv.style.backgroundImage = skinCfg.ovType === 'solid' ? 'linear-gradient(' + ovRgba(0) + ',' + ovRgba(0) + ')' : 'linear-gradient(' + num(skinCfg.ovAngle, 180, 0, 360) + 'deg,' + ovRgba(0) + ',' + ovRgba(1) + ')';
    }
    try { if (typeof CMP_DEF !== 'undefined' && cmpStyle) applyComposer(); } catch (_) {}   /* 배경 유무에 따라 입력창 바깥 판을 비운다 */
    if (!on) { if (bgLayer.parentNode) bgLayer.parentNode.removeChild(bgLayer); return; }
    var board = chatBoard();
    if (!board) return;
    if (bgLayer.parentNode !== board || board.firstChild !== bgLayer) board.insertBefore(bgLayer, board.firstChild);
    if (getComputedStyle(board).position === 'static') board.style.position = 'relative';
    if (board.style.isolation !== 'isolate') board.style.isolation = 'isolate';
  }

  /* --- 글꼴 --- */
  var fontStyle = null, fontLinks = {};
  /* 글꼴 CSS 를 받아 @font-face 이름만 바꿔 넣는다 (사이트에 같은 이름 글꼴이 있을 때) */
  function loadRenamed(url, from, to) {
    var key = url + '#' + to; if (fontLinks[key]) return; fontLinks[key] = 1;
    fetch(url).then(function (r) { return r.text(); }).then(function (css) {
      var base = url.replace(/[^\/]*$/, '');
      css = css.replace(/font-family\s*:\s*(['"]?)([^;'"}]+)\1/g, function (m0, q, fam) { return fam.trim() === from ? "font-family:'" + to + "'" : m0; })
        .replace(/url\((['"]?)(?!data:|https?:|\/\/)([^)'"]+)\1\)/g, function (m0, q, u) { return 'url("' + base + u + '")'; });
      var st = document.createElement('style'); st.setAttribute('data-moko-font', to); st.textContent = css;
      (document.head || document.documentElement).appendChild(st);
    }).catch(function () { fontLinks[key] = 0; });
  }
  function loadCss(url) {
    if (!url || fontLinks[url]) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url;
    (document.head || document.documentElement).appendChild(l); fontLinks[url] = l;
  }
  function fontFamily() {
    var f = FONTS.find(function (x) { return x.id === skinCfg.font; });
    if (!f || !f.id) return '';
    if (f.id === 'custom') { var c = String(skinCfg.custom || '').trim(); return c ? '"' + c.replace(/["\\]/g, '') + '"' : ''; }
    if (f.rename) loadRenamed(f.css, f.rename[0], f.rename[1]); else loadCss(f.css);
    return f.fam;
  }
  /* 일본어(가나·한자) / 중국어(한자) 글씨체: 고른 것만 불러온다 */
  function cjkFam(lang) {
    var list = lang === 'ja' ? FONTS_JA : FONTS_ZH, id = lang === 'ja' ? skinCfg.fontJa : skinCfg.fontZh;
    var f = id && list.find(function (x) { return x.id === id; });
    if (!f) return '';
    loadCss(f.css);
    return "'" + f.id + "'";
  }
  function applyFont() {
    if (!fontStyle) { fontStyle = document.createElement('style'); fontStyle.id = 'moko-rp-font'; (document.head || document.documentElement).appendChild(fontStyle); }
    var fam = fontFamily(), ja = cjkFam('ja'), zh = cjkFam('zh'), css = '';
    /* 티팟 글 전체: 본문 글꼴 → 일본어 → 중국어 순서로 이어 붙인다 (한글 글꼴에 없는 글자만 뒤로 넘어감) */
    var stack = [fam, ja, zh].filter(Boolean).join(',');
    if (stack) css += 'body,body *:not(svg):not(svg *):not(i):not([class*="icon"]):not(code):not(pre){font-family:' + stack + ',sans-serif!important}';
    /* 발췌기 모양으로 그린 줄은 글자마다 나눠 두었으니 정확히 맞춘다 */
    /* 글자 굵기: 사이트 글은 보통 500(조금 굵게)이고 발췌기는 400. 굵게 표시한 부분(<b>·<strong>)은 그대로 굵게 */
    var fw = ({ 300: 1, 400: 1, 500: 1, 600: 1 })[skinCfg.fw] ? skinCfg.fw : '';
    if (fw) css += '.moko-r,' + SITE.paraCss.split(',').map(function (x) { return x.trim() + ':not(.moko-r)'; }).join(',') + '{font-weight:' + fw + '!important}';
    if (ja) css += '.moko-r .moko-ja{font-family:' + ja + ',sans-serif!important}';
    if (zh) css += '.moko-r .moko-zh{font-family:' + zh + ',sans-serif!important}';
    if (skinCfg.typoOn) {
      css += SITE.paraCss.split(',').map(function (x) { return x.trim() + ':not(.moko-r)'; }).join(',') + '{font-size:' + num(skinCfg.fs, 16, 10, 30) + 'px!important;line-height:' + num(skinCfg.lh, 1.7, 1, 3) + '!important;letter-spacing:' + num(skinCfg.ls, 0, -3, 5) + 'px!important}';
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
  /* 대사 줄 알아보기. { name, skip } — skip 이 true 면 앞의 굵은 이름 칸을 건너뛰고, 숫자면 그만큼 글자를 건너뛴다.
     1) <b>이름</b>｜"대사"  (티팟이 이름을 굵게 만든 경우)
     2) 이름｜"대사" · 이름|"대사"  (이름이 그냥 글자인 경우)
     3) 멤버 탭에 있는 이름 + ：/: 나 띄어쓰기 + 따옴표  (예: 로미오: "…", 로미오 "…") */
  function knownNames() { var o = rm().added.slice(); Object.keys(skinCfg.names || {}).forEach(function (n) { var al = aliasList(n); if (al.length) o = o.concat([n], al); }); return o.sort(function (x, y) { return y.length - x.length; }); }
  function lineInfo(p) {
    var s = p.firstElementChild;
    var f = p.firstChild; while (f && f.nodeType === 3 && !f.nodeValue.trim()) f = f.nextSibling;
    if (s && (s.tagName === 'STRONG' || s.tagName === 'B') && f === s) {
      var name = (s.textContent || '').trim().replace(/[｜|:：]\s*$/, '');
      if (name && name.length <= 24) {
        var n = s.nextSibling, nx = s.nextElementSibling;
        if ((n && n.nodeType === 3 && SEP.test(n.nodeValue)) || (nx && /^\s*["“「『]/.test(nx.textContent || '')) || /[｜|:：]\s*$/.test(s.textContent || '')) return { name: name, skip: true };
      }
    }
    var raw = p.textContent || '', lead = raw.length - raw.replace(/^\s+/, '').length, t = raw.slice(lead);
    var m = /^([^｜|\n"“「『]{1,24}?)\s*[｜|]\s*/.exec(t);
    if (m && m[1].trim() && !/[.!?。…]$/.test(m[1].trim())) return { name: m[1].trim(), skip: lead + m[0].length };
    var known = knownNames();
    for (var i = 0; i < known.length; i++) {
      var k = known[i];
      if (t.indexOf(k) !== 0) continue;
      var rest = t.slice(k.length), mm = /^\s*[:：]\s*|^\s+(?=["“「『])|^(?=["“「『])/.exec(rest);
      if (mm && (/[:：]/.test(mm[0]) || /^\s*["“「『]/.test(rest))) return { name: k, skip: lead + k.length + mm[0].length };
    }
    return { name: '', skip: false };
  }
  function lineName(p) { return resolveName(lineInfo(p).name); }
  var KANA = /[\u3040-\u30FF\u31F0-\u31FF\uFF66-\uFF9F々〆ヵヶ]/, HAN = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  /* 문단 → html. 괄호·따옴표 구간은 글자 단위로 따라가며 색을 입힌다 (태그를 넘어가도 이어짐) */
  function paraHTML(p, skipName, who) {
    var st = { par: 0, q: false }, out = [], first = true;
    var skipLeft = typeof skipName === 'number' ? skipName : 0, dropQ = !!(skinCfg.stripQ && who);
    if (skipLeft) skipName = false;
    var pc = hex(who && mem(who).paren, hex(skinCfg.paren, DEF.paren)), qc = hex(skinCfg.dq, DEF.dq);
    /* 한자는 가나가 같은 문단에 있으면 일본어, 없으면 중국어로 본다 (발췌기와 같은 규칙) */
    var hasKana = KANA.test(p.textContent || ''), wantCjk = !!(skinCfg.fontJa || skinCfg.fontZh);
    function lang(ch) {
      if (!wantCjk) return '';
      if (KANA.test(ch)) return 'ja';
      if (HAN.test(ch)) return hasKana ? 'ja' : 'zh';
      return '';
    }
    function text(t) {
      var buf = '', cur = '', curL = '';
      function flush() {
        if (!buf) return;
        var h = esc(buf);
        if (curL) h = '<span class="moko-' + curL + '">' + h + '</span>';
        out.push(cur ? '<span style="color:' + cur + '">' + h + '</span>' : h); buf = '';
      }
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
        var lg = lang(ch);
        if (col !== cur || lg !== curL) { flush(); cur = col; curL = lg; }
        if (!(dropQ && isQ && !st.par)) buf += ch;   /* "" 삭제: 대사의 따옴표 기호만 빼고, 색 구간은 그대로 */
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
          if (skipLeft) { var cut = Math.min(skipLeft, v.length); v = v.slice(cut); skipLeft -= cut; if (!v) continue; }
          if (skipName && out.length === 0 && SEP.test(v)) v = v.replace(SEP, '');
          v = v.replace(/\n/g, ' ');
          text(v);
        } else if (c.nodeType === 1) {
          var tg = c.tagName;
          if (tg === 'BR') { out.push('<br>'); continue; }
          var wrap = (tg === 'STRONG' || tg === 'B') ? 'b' : (tg === 'EM' || tg === 'I' || (tg === 'SPAN' && /(^|\s)italic(\s|$)/.test(c.className))) ? 'i' : (tg === 'S' || tg === 'DEL') ? 's' : tg === 'U' ? 'u' : '';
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
  /* 멤버별 설정: { aliases 별명(쉼표로 여러 개 — 이 이름들로 나온 대사도 이 멤버), color 이름 색, bubble 말풍선 색, btext 말풍선 글자 색, hl 대본 이름 형광펜, me 페르소나 } */
  function mem(n) { var o = skinCfg.names[n]; return o && typeof o === 'object' ? o : {}; }
  function memSet(n, patch) {
    var o = Object.assign({}, mem(n), patch);
    Object.keys(o).forEach(function (k) { if (o[k] === '' || o[k] == null || o[k] === false) delete o[k]; });
    if (Object.keys(o).length) skinCfg.names[n] = o; else delete skinCfg.names[n];
    skinSave();
  }
  function dispName(n) { return n; }
  /* 별명: '이름｜대사'의 이름이 별명 중 하나면 그 멤버로 본다 (대소문자·앞뒤 띄어쓰기 무시) */
  function aliasList(n) { return String(mem(n).aliases || '').split(/[,，、]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function resolveName(raw) {
    if (!raw) return raw;
    var names = skinCfg.names || {};
    if (names[raw]) return raw;
    var key = raw.trim().toLowerCase(), hit = '';
    Object.keys(names).some(function (n) { if (aliasList(n).some(function (a) { return a.toLowerCase() === key; })) { hit = n; return true; } return false; });
    return hit || raw;
  }
  /* 예전 버전의 '별명'(보이는 이름 바꾸기)은 별명 목록으로 옮긴다 */
  (function () {
    var ch = false;
    Object.keys(globalCfg.names || {}).forEach(function (n) { var o = globalCfg.names[n]; if (o && o.nick) { var al = String(o.aliases || ''); o.aliases = (al ? al + ', ' : '') + o.nick; delete o.nick; ch = true; } });
    if (ch) jsave(SKIN_KEY, globalCfg);
  })();
  function nameColor(n) { var c = mem(n).color; return HEX.test(c || '') ? c : ''; }
  /* 채팅방마다: 페르소나(나)와 직접 추가한 이름은 그 방에만. (인장·이름 색·별명 같은 꾸밈은 이름별로 모든 방이 같이 씀) */
  var RMEM_KEY = 'moko.rpRoomMembers.v1';
  var rmem = jload(RMEM_KEY);
  function rkey() { return curRoom || '_'; }
  function rm() { var o = rmem[rkey()]; if (!o || typeof o !== 'object') o = rmem[rkey()] = { me: [], added: [] }; if (!Array.isArray(o.me)) o.me = []; if (!Array.isArray(o.added)) o.added = []; return o; }
  function rmSave() { Object.keys(rmem).forEach(function (k) { var o = rmem[k]; if (o && !o.me.length && !o.added.length) delete rmem[k]; }); jsave(RMEM_KEY, rmem); }
  function rmToggle(list, n, on) { var a = rm()[list], i = a.indexOf(n); if (on && i < 0) a.push(n); if (!on && i >= 0) a.splice(i, 1); rmSave(); }
  function isMe(n) { return rm().me.indexOf(n) >= 0; }
  function isAdded(n) { return rm().added.indexOf(n) >= 0; }
  /* 예전 버전은 페르소나·추가 이름을 모든 방이 같이 써서 섞였다 → 한 번 걷어 낸다 */
  (function () {
    var changed = false;
    Object.keys(globalCfg.names || {}).forEach(function (n) { var o = globalCfg.names[n]; if (o && (o.me || o.added)) { delete o.me; delete o.added; changed = true; if (!Object.keys(o).length) delete globalCfg.names[n]; } });
    if (changed) jsave(SKIN_KEY, globalCfg);
  })();
  function avatarHTML(n) {
    var a = avatars[n];
    if (a) return '<span class="moko-av" style="background-image:url(' + esc(a) + ')"></span>';
    return '<span class="moko-av" style="background-color:' + (nameColor(n) || '#C7C7CC') + '">' + esc(initial(dispName(n))) + '</span>';
  }
  var nameCol = 96;
  function measureNames(names) {
    var max = 44;
    try {
      var ctx = measureNames.c || (measureNames.c = document.createElement('canvas').getContext('2d'));
      var fam = getComputedStyle(document.querySelector(SITE.paraCss) || document.body).fontFamily;
      ctx.font = '700 ' + num(skinCfg.fs, 16, 10, 30) + 'px ' + fam;
      var kk = num(skinCfg.ws, 100, 70, 130) / 100;
      names.forEach(function (n) { max = Math.max(max, Math.ceil(ctx.measureText(dispName(n)).width * kk) + 2); });
    } catch (_) {}
    return Math.min(180, max);
  }
  function m0hl(n) { return String(mem(n).hl || ''); }   /* 이름 형광펜: 모든 모드 */
  function quoteColor(n) { var m = mem(n); return HEX.test(m.qc || '') ? m.qc : (nameColor(n) || '#424448'); }
  function quoteHTML(n, html, cont, me, msgr, btx) {
    var nc = n ? (nameColor(n) || hex(skinCfg.text, DEF.text)) : '', show = n && !cont && !skinCfg.hideNames;
    var dn = n ? '<span class="moko-gi">' + (HEX.test(m0hl(n)) ? '<span class="moko-hl" style="background:' + m0hl(n) + '">' + esc(dispName(n)) + '</span>' : esc(dispName(n))) + '</span>' : '';
    var tc = btx || (me ? hex(skinCfg.myText, DEF.myText) : '');
    return '<div class="moko-q' + (me ? ' mine' : '') + (msgr ? ' msgr' : '') + (cont ? ' cont' : '') + '">'
      + (show ? '<div class="moko-name" style="color:' + nc + '">' + dn + '</div>' : '')
      + '<div class="moko-qd' + (msgr ? ' moko-qi' : '') + '" style="border-color:' + (n ? quoteColor(n) : '#424448') + ';' + (tc ? 'color:' + tc + ';' : '') + '">' + html + '</div></div>';
  }
  function rowHTML(info, cont) {
    var mode = skinCfg.mode, n = info.name;
    if (!n) return '<div class="moko-narr' + (mode === 'script' && skinCfg.scNarrIndent ? ' sc-in' : '') + '">' + info.html + '</div>';
    var m = mem(n), me = mode === 'messenger' && isMe(n);
    var nc = nameColor(n) || hex(skinCfg.text, DEF.text), dn = '<span class="moko-gi">' + (HEX.test(m0hl(n)) ? '<span class="moko-hl" style="background:' + m0hl(n) + '">' + esc(dispName(n)) + '</span>' : esc(dispName(n))) + '</span>';
    var bub = HEX.test(m.bubble || '') ? m.bubble : me ? hex(skinCfg.myBubble, DEF.myBubble) : '';
    var btx = HEX.test(m.btext || '') ? m.btext : me ? hex(skinCfg.myText, DEF.myText) : '';
    var bst = (bub ? 'background:' + bub + ';--bub:' + bub + ';' : '') + (btx ? 'color:' + btx + ';' : '');
    if (mode === 'script') {
      var hl = dn;
      return '<div class="moko-s' + (cont ? ' cont' : '') + '"><div class="moko-sn" style="color:' + nc + '">' + (cont || skinCfg.hideNames ? '' : hl + (skinCfg.scSep ? '<i class="moko-sep">|</i>' : '')) + '</div><div class="moko-sd"' + (btx ? ' style="color:' + btx + '"' : '') + '>' + info.html + '</div></div>';
    }
    var name = cont || skinCfg.hideNames ? '' : '<div class="moko-name" style="color:' + nc + '">' + dn + '</div>';
    /* 인용구 테마 (발췌기와 같게): 인장 없이 이름 + 왼쪽 세로선 대사. 메신저의 내 말은 오른쪽 선 */
    if ((mode === 'normal' || mode === 'messenger') && skinCfg.btheme === 'quote') return quoteHTML(n, info.html, cont, me, mode === 'messenger', btx);
    if (mode === 'messenger') {
      if (me) return '<div class="moko-m mine' + (cont ? ' cont' : '') + '"><div class="moko-bub" style="' + bst + '">' + info.html + '</div></div>';
      return '<div class="moko-m' + (cont ? ' cont' : '') + '">' + (cont ? '' : avatarHTML(n) + name) + '<div class="moko-bub" style="' + bst + '">' + info.html + '</div></div>';
    }
    var av = cont ? '<span class="moko-sp"></span>' : avatarHTML(n);
    var body = mode === 'log' ? '<div class="moko-plain"' + (btx ? ' style="color:' + btx + '"' : '') + '>' + info.html + '</div>' : '<div class="moko-bub" style="' + bst + '">' + info.html + '</div>';
    return '<div class="moko-n' + (cont ? ' cont' : '') + '">' + av + '<div class="moko-body">' + name + body + '</div></div>';
  }
  function al(v) { return v === 'justify' || v === 'center' || v === 'right' ? v : 'left'; }
  function quoteCss() {
    if (!quoteStyle) { quoteStyle = document.createElement('style'); quoteStyle.id = 'moko-rp-quote'; (document.head || document.documentElement).appendChild(quoteStyle); }
    if (!skinCfg.quote) { quoteStyle.textContent = ''; return; }
    var C = skinCfg, r = num(C.radius, 14, 0, 40), bub = hex(C.bubble, DEF.bubble), txt = hex(C.text, DEF.text);
    var fs = num(C.fs, 16, 10, 30), lh = num(C.lh, 1.7, 1, 3), ls = num(C.ls, 0, -3, 5);
    var AV = num(C.avSize, 40, 24, 80), AVM = Math.round(AV * 0.9), avr = C.shape === 'rounded' ? Math.round(AV * 0.3) + 'px' : C.shape === 'square' ? '0' : '50%', nw = C.nameBold === false ? 400 : 700;
    var tb = Math.max(15, r), td = Math.max(0, r - 15), ti = Math.max(0, r - 22);
    var css = ''
      + '[data-moko-src]{display:none!important}'
      + '[data-moko-strip]{background:transparent!important;padding:0!important;margin:0!important;max-width:100%!important;width:100%!important;flex:1 1 auto!important;box-shadow:none!important;border-color:transparent!important;border-radius:0!important}'
      + '.moko-r.moko-u{align-self:stretch;width:100%;font-weight:500}.moko-gs{display:block;max-width:none}.moko-gi{display:inline-block}'
      + '.moko-r{display:block;font-size:' + fs + 'px;line-height:' + lh + ';letter-spacing:' + ls + 'px;word-break:keep-all;overflow-wrap:break-word;text-align:left;margin:0}'
      + '.moko-r b{font-weight:700}'
      + '.moko-narr{color:' + hex(C.narr, DEF.narr) + ';text-align:' + al(C.narrAlign) + ';' + (C.indent ? 'text-indent:1em;' : '') + '}'
      + '.moko-n{display:flex;gap:12px;align-items:flex-start}'
      + '.moko-av{flex:0 0 auto;width:' + AV + 'px;height:' + AV + 'px;border-radius:' + avr + ';background:#C7C7CC center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:' + Math.round(AV * 0.4) + 'px;line-height:1;letter-spacing:0;overflow:hidden}'
      + '.moko-sp{flex:0 0 ' + AV + 'px;width:' + AV + 'px}'
      + '.moko-body{flex:1;min-width:0}'
      + '.moko-name{font-size:' + num(C.nameSize, 13, 9, 24) + 'px;font-weight:' + nw + ';margin-bottom:5px;line-height:1.25}'
      + '.moko-bub{--bub:' + bub + ';display:inline-block;vertical-align:top;max-width:100%;box-sizing:border-box;position:relative;z-index:0;text-align:' + al(C.bubAlign) + ';background:' + bub + ';color:' + txt + ';padding:' + num(C.bpy, 9, 0, 40) + 'px ' + num(C.bpx, 13, 0, 40) + 'px;border-radius:' + r + 'px}'
      + '.moko-plain{color:' + txt + '}'
      + '.moko-s{display:grid;grid-template-columns:' + (C.scGapMode === 'end' ? 'max-content' : 'var(--moko-ncol,96px)') + ' minmax(0,1fr);column-gap:' + num(C.scGap, 14, 0, 80) + 'px;align-items:first baseline}'
      + '.moko-sn{position:relative;font-weight:' + nw + ';white-space:nowrap;min-width:0;text-align:' + (C.scGapMode === 'end' ? 'left' : al(C.scNameAlign)) + '}.moko-hl{-webkit-box-decoration-break:clone;box-decoration-break:clone}'
      + '.moko-q .moko-name{padding-left:15.5px;text-align:left}.moko-qd{box-sizing:border-box;border-left:3.5px solid;padding:2px 0 2px 12px;color:' + txt + ';text-align:' + al(C.bubAlign) + '}'
      + '.moko-q.msgr .moko-qd{display:inline-block;vertical-align:top;max-width:78%}.moko-q.mine{text-align:right}.moko-q.mine .moko-name{padding:0 15.5px 0 0;text-align:right}.moko-q.mine .moko-qd{border-left:0;border-right:3.5px solid;padding:2px 12px 2px 0;text-align:' + al(C.bubAlign) + '}'
      + '.moko-m{position:relative;padding-left:' + (AVM + 14) + 'px}.moko-m.mine{padding-left:0;text-align:right}'
      + '.moko-m .moko-av{position:absolute;left:0;top:0;width:' + AVM + 'px;height:' + AVM + 'px}'
      + '.moko-m .moko-name{margin:0 3px 4px;text-align:left}.moko-m .moko-bub{max-width:78%}'
      + '.moko-sd{min-width:0;color:' + txt + ';text-align:' + al(C.bubAlign) + '}.moko-plain{text-align:' + al(C.bubAlign) + '}';
    /* 그림자 (발췌기와 같은 방식: 글자는 text-shadow, 말풍선은 꼬리까지 한 덩어리로 drop-shadow) */
    function rgba(h, op) { h = hex(h, '#000000'); var n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + num(op, 100, 0, 100) / 100 + ')'; }
    if (C.tsOn) {
      var tsel = C.tsBubOff ? ['.moko-narr'] : ['.moko-narr', '.moko-bub', '.moko-plain', '.moko-name', '.moko-sn', '.moko-sd'];
      css += tsel.map(function (x) { return '.moko-r ' + x; }).join(',') + '{text-shadow:' + num(C.tsX, 0, -12, 12) + 'px ' + num(C.tsY, 1, -12, 12) + 'px ' + num(C.tsBlur, 4, 0, 20) + 'px ' + rgba(C.tsColor, C.tsOp) + '}';
    }
    if (C.bsOn) {
      var bx = num(C.bsX, 0, -12, 12) + 'px ' + num(C.bsY, 3, -12, 12) + 'px ', bb = num(C.bsBlur, 4, 0, 20), bc = rgba(C.bsColor, C.bsOp);
      css += '.moko-r .moko-bub{filter:drop-shadow(' + bx + (bb * 1.2) + 'px ' + bc + ')}.moko-r .moko-av{box-shadow:' + bx + (bb * 1.4) + 'px ' + bc + '}';
    }
    css += '.moko-sep{position:absolute;top:0;right:' + (-num(C.scGap, 14, 0, 80) / 2) + 'px;transform:translateX(50%);font-style:normal;font-weight:' + (C.scSepBold === false ? 400 : 'inherit') + '}';   /* 발췌기와 같게: 이름과 같은 굵기·색 */
    if (C.scGapMode !== 'end') css += '.moko-narr.sc-in{padding-left:calc(var(--moko-ncol,96px) + ' + num(C.scGap, 14, 0, 80) + 'px)}';
    if (C.mode === 'normal' && C.rowAlign !== 'left') css += '.moko-n{justify-content:' + (C.rowAlign === 'right' ? 'flex-end' : 'center') + '}.moko-n .moko-body{flex:0 1 auto}';
    if (C.mode === 'normal' || C.mode === 'messenger') {
      var first = C.mode === 'normal' ? '.moko-n:not(.cont)' : '.moko-m:not(.cont):not(.mine)', mineSel = '.moko-m.mine:not(.cont)';
      if (C.btheme === 'corner') {
        css += first + ' .moko-bub{border-top-left-radius:' + (r * .25) + 'px}' + mineSel + ' .moko-bub{border-top-right-radius:' + (r * .25) + 'px}';
      } else if (C.btheme === 'card') {
        css += '.moko-bub{border-radius:' + (r * .25) + 'px;box-shadow:inset 0 0 0 1px ' + hex(C.cardLine, DEF.cardLine) + '}';
      } else if (C.tail) {
        /* 발췌기 기본 말풍선 꼬리와 같은 계산 (꼬리 크기 10). 받은 말은 왼쪽, 내(페르소나) 말은 오른쪽 */
        var tail = 'content:"";position:absolute;z-index:-1;width:0;height:0;pointer-events:none;top:' + (7.6 - td * .02) + 'px;'
          + 'border-top:' + (10 * .08 + .6 - td * .01) + 'px solid transparent;border-bottom:' + (10 * 1.48 + 3.6 + td * .31) + 'px solid transparent;';
        var side = (10 * -.9 + ti * .55 + 1) + 'px', w = (10 * 1.28 + tb - ti * .45) + 'px solid var(--bub)';
        css += first + ' .moko-bub:before{' + tail + 'left:' + side + ';border-right:' + w + '}';
        /* 내 말풍선 꼬리는 오른쪽 밖으로 나가서, 티팟 칸 끝에 잘리지 않게 그만큼 안쪽으로 들인다 */
        if (C.mode === 'messenger') css += mineSel + ' .moko-bub:after{' + tail + 'right:' + side + ';border-left:' + w + '}.moko-m.mine{padding-right:' + Math.ceil(10 * .9 - ti * .55 + 2) + 'px}';
      }
    }
    quoteStyle.textContent = css;
  }
  function chatRoot() { try { return SITE.root(); } catch (_) { return null; } }
  function unrenderAll() {
    document.querySelectorAll('.moko-r').forEach(function (r) { r.remove(); });
    document.querySelectorAll('[data-moko-src]').forEach(function (p) { p.removeAttribute('data-moko-src'); });
    document.querySelectorAll('[data-moko-strip]').forEach(function (p) { p.removeAttribute('data-moko-strip'); });
  }
  /* 사이트가 글을 말풍선(배경·안쪽 여백) 안에 넣어 그리는 곳은, 발췌기 모양으로 볼 때 그 껍데기를 비운다 */
  function paraList(md) { return SITE.paras ? SITE.paras(md) : Array.prototype.slice.call(md.children); }
  function stripMd(md) { (SITE.strip(md) || []).forEach(function (e) { if (e && !e.hasAttribute('data-moko-strip')) e.setAttribute('data-moko-strip', ''); }); }
  function scanQuotes() {
    quoteTimer = 0;
    if (!skinCfg.quote) { unrenderAll(); return; }
    var root = chatRoot(); if (!root) return;
    var names = {};
    Array.prototype.forEach.call(SITE.mds(root), function (md) {
      /* 내가 보낸 메시지(사이트가 따로 그리는 칸): 메신저 모드에선 통째로 내 말풍선 하나로 */
      if (isUserMd(md)) { if (skinCfg.mode === 'messenger') stripMd(md); userRow(md); return; }
      stripMd(md);
      var prev = '', prevKind = '';   /* 줄 사이 간격: 같은 사람 이어 말하기 6px · 대사끼리 14px · 지문과 대사 사이는 설정값 */
      var G = num(skinCfg.rowGap, 14, 0, 80);
      paraList(md).forEach(function (p) {
        if (p.classList.contains('moko-r')) return;
        /* 목록(- 항목 · 1. 항목): 항목마다 지문 한 줄로 그린다. 안 그리면 원래 목록이 말풍선에 딱 붙어 남고 색도 따로 논다 */
        if ((p.tagName === 'UL' || p.tagName === 'OL') && listOK(p)) {
          var items = Array.prototype.filter.call(p.children, function (c) { return c.tagName === 'LI'; });
          var rl = p.__mrows || (p.__mrows = []), anchor = p, start = parseInt(p.getAttribute('start'), 10) || 1;
          items.forEach(function (it, i) {
            var src = it.querySelector(':scope > p') || it;
            var mark = p.tagName === 'OL' ? (start + i) + '. ' : '- ';
            var sig = renderVer + '|li|' + mark + src.innerHTML;
            var row = rl[i];
            if (!row || row.parentNode !== p.parentNode || anchor.nextSibling !== row) {
              if (row && row.parentNode) row.parentNode.removeChild(row);
              row = document.createElement('div'); row.__src = p; rl[i] = row;
              p.parentNode.insertBefore(row, anchor.nextSibling);
            }
            if (row.__sig !== sig) {
              row.__sig = sig; row.className = 'moko-r'; row.removeAttribute('data-name'); row.setAttribute('data-li', '');
              row.innerHTML = rowHTML({ name: '', html: gs(esc(mark) + paraHTML(src, false, '')) }, false);
            }
            var mt = i ? 4 : (!prevKind ? 0 : prevKind === 'line' ? G : 16);
            if (row.style.marginTop !== mt + 'px') row.style.marginTop = mt + 'px';
            anchor = row;
          });
          rl.splice(items.length).forEach(function (r) { if (r.parentNode) r.parentNode.removeChild(r); });
          if (!p.hasAttribute('data-moko-src')) p.setAttribute('data-moko-src', '');
          prev = ''; prevKind = 'narr';
          return;
        }
        if (!SITE.isPara(p) || !simpleP(p) || !(p.textContent || '').trim()) { prev = ''; prevKind = ''; return; }
        /* 한 문단 안에 빈 줄(<br><br>)로 대사와 지문이 같이 들어오는 곳(케이브덕)은 빈 줄마다 따로 나눠 그린다 */
        var parts = splitPara(p), list = p.__mrows, anchor = p;
        if (!list) {
          list = p.__mrows = [];
          /* 같은 글을 사이트가 새 문단으로 바꿔 끼운 경우: 바로 뒤에 남은 옛 줄을 그대로 물려받는다 (다시 안 그림) */
          for (var nx = p.nextSibling; nx && nx.nodeType === 1 && nx.classList.contains('moko-r') && nx.__src && nx.__src !== p && !nx.__src.isConnected; nx = nx.nextSibling) { nx.__src = p; list.push(nx); }
        }
        parts.forEach(function (part, i) {
          var li = lineInfo(part), name = resolveName(li.name), cont = !!name && name === prev;
          if (name) names[name] = 1;
          var sig = renderVer + '|' + (cont ? 1 : 0) + '|' + name + '|' + part.innerHTML;
          var row = list[i];
          if (!row || row.parentNode !== p.parentNode || anchor.nextSibling !== row) {
            if (row && row.parentNode) row.parentNode.removeChild(row);
            row = document.createElement('div');
            row.__src = p; list[i] = row;
            p.parentNode.insertBefore(row, anchor.nextSibling);
          }
          if (row.__sig !== sig) {
            row.__sig = sig;
            row.className = 'moko-r' + (cont ? ' cont' : '');
            if (name) row.setAttribute('data-name', dispName(name)); else row.removeAttribute('data-name');
            row.innerHTML = rowHTML({ name: name, html: gs(paraHTML(part, name ? li.skip : false, name)) }, cont);
            fitQueue.push(row);
          }
          var kind = name ? 'line' : 'narr';
          var mt = !prevKind ? 0 : cont ? 6 : (kind !== prevKind ? G : (kind === 'narr' ? 16 : 14));
          if (row.style.marginTop !== mt + 'px') row.style.marginTop = mt + 'px';
          prev = name; prevKind = kind; anchor = row;
        });
        list.splice(parts.length).forEach(function (r) { if (r.parentNode) r.parentNode.removeChild(r); });
        if (!p.hasAttribute('data-moko-src')) p.setAttribute('data-moko-src', '');
      });
    });
    if (fitQueue.length) { var q = fitQueue; fitQueue = []; q.forEach(function (r) { if (r.isConnected) fitRow(r); }); }
    /* 원래 문단이 사라진 줄은 치운다 */
    root.querySelectorAll('.moko-r').forEach(function (r) {
      var s = r.__src;
      if (!s || !s.isConnected) { r.remove(); return; }
      if (s.__mrows) { if (s.__mrows.indexOf(r) < 0) r.remove(); return; }
      if (s.nextSibling !== r) r.remove();
    });
    if (skinCfg.mode === 'script') {
      /* 이름 칸 = 화면에 실제로 그려진 이름 중 가장 넓은 것 (글꼴·굵기·자간·장평이 다 반영된 실제 폭).
         그래야 구분선 | 이 '가장 긴 이름 끝'과 '대사 시작' 사이 한가운데에 온다. */
      var w = 0;
      root.querySelectorAll('.moko-s .moko-sn .moko-gi').forEach(function (g) { w = Math.max(w, g.getBoundingClientRect().width); });
      w = w ? Math.ceil(w) : measureNames(Object.keys(names));
      if (w !== nameCol) { nameCol = w; root.style.setProperty('--moko-ncol', nameCol + 'px'); }
      else if (!root.style.getPropertyValue('--moko-ncol')) root.style.setProperty('--moko-ncol', nameCol + 'px');
    }
  }
  /* 문단을 빈 줄(연속 <br> 2개 이상) 기준으로 나눈 조각들. 안 나뉘면 [p] 그대로.
     조각은 Range로 잘라 복사해서 기울임 같은 바깥 span 모양을 그대로 지닌다(사이트 DOM은 건드리지 않음). */
  function splitPara(p) {
    var brs = p.querySelectorAll('br');
    if (brs.length < 2) return [p];
    var cache = p.__mparts;
    if (cache && cache.html === p.innerHTML) return cache.parts;
    function blank(n) { return n && n.nodeType === 3 && !/\S/.test(n.nodeValue); }
    function nextLeaf(n) { while (n && !n.nextSibling) { n = n.parentNode; if (n === p) return null; } return n ? n.nextSibling : null; }
    function firstLeaf(n) { while (n && n.firstChild && n.nodeName !== 'BR') n = n.firstChild; return n; }
    var groups = [], i = 0, arr = Array.prototype.slice.call(brs);
    while (i < arr.length) {
      var g = [arr[i]], n = arr[i];
      for (;;) {
        var x = nextLeaf(n);
        while (x && (blank(x) || (x.nodeType === 1 && x.nodeName !== 'BR' && !/\S/.test(x.textContent) && !x.querySelector('br,img')))) x = nextLeaf(x);
        x = firstLeaf(x);
        while (blank(x)) { x = firstLeaf(nextLeaf(x)); }
        if (x && x.nodeName === 'BR' && arr.indexOf(x) > i) { g.push(x); n = x; i = arr.indexOf(x); } else break;
      }
      if (g.length >= 2) groups.push(g);
      i++;
    }
    var parts = [];
    if (groups.length) {
      var from = null;
      groups.concat([null]).forEach(function (g) {
        var r = document.createRange();
        if (from) r.setStartAfter(from); else r.setStart(p, 0);
        if (g) r.setEndBefore(g[0]); else r.setEnd(p, p.childNodes.length);
        var el = document.createElement('span'); el.appendChild(r.cloneContents());
        /* 조각 앞뒤에 남은 <br> 정리 */
        var t;
        while ((t = el.querySelector('br')) && !(function () { var w = document.createTreeWalker(el, 5), k; while ((k = w.nextNode())) { if (k === t) return false; if (k.nodeType === 3 && /\S/.test(k.nodeValue)) return true; } return false; })()) t.remove();
        var all = el.querySelectorAll('br'); t = all[all.length - 1];
        while (t && !(function () { var w = document.createTreeWalker(el, 5), k, after = false, txt = false; while ((k = w.nextNode())) { if (k === t) after = true; else if (after && k.nodeType === 3 && /\S/.test(k.nodeValue)) txt = true; } return txt; })()) { t.remove(); all = el.querySelectorAll('br'); t = all[all.length - 1]; }
        if (/\S/.test(el.textContent)) parts.push(el);
        from = g ? g[g.length - 1] : null;
      });
    }
    if (!parts.length) parts = [p];
    p.__mparts = { html: p.innerHTML, parts: parts };
    return parts;
  }
  /* 그릴 수 있는 목록: 항목 안이 문단 하나(또는 글자)뿐이고 안에 또 목록이 없을 때 */
  function listOK(l) {
    var items = Array.prototype.filter.call(l.children, function (c) { return c.tagName === 'LI'; });
    if (!items.length || items.length !== l.children.length) return false;
    return items.every(function (it) {
      var kids = Array.prototype.slice.call(it.children);
      if (kids.length === 1 && kids[0].tagName === 'P') return simpleP(kids[0]);
      return kids.every(function (k) { return OK_TAGS[k.tagName]; }) && simpleP(it);
    });
  }
  function isUserMd(md) { try { return !!SITE.isUser(md); } catch (_) { return false; } }
  function meName() { var m = rm().me[0]; return m ? dispName(m) : '나'; }
  function userRow(md) {
    var row = rows.get(md);
    if (skinCfg.mode !== 'messenger') {
      if (row && row.parentNode) row.parentNode.removeChild(row);
      rows.delete(md); md.removeAttribute('data-moko-src');
      return;
    }
    var ps = paraList(md).filter(function (c) { return SITE.isPara(c) && !c.classList.contains('moko-r'); });
    var sig = renderVer + '|u|' + md.innerHTML;
    if (!row || row.parentNode !== md.parentNode || md.nextSibling !== row) {
      if (row && row.parentNode) row.parentNode.removeChild(row);
      row = document.createElement('div'); row.__src = md; rows.set(md, row);
      md.parentNode.insertBefore(row, md.nextSibling);
    }
    if (row.__sig !== sig) {
      row.__sig = sig;
      row.className = 'moko-r moko-u';
      row.setAttribute('data-name', meName());
      var me = rm().me[0], m = me ? mem(me) : {};
      var bub = HEX.test(m.bubble || '') ? m.bubble : hex(skinCfg.myBubble, DEF.myBubble), btx = HEX.test(m.btext || '') ? m.btext : hex(skinCfg.myText, DEF.myText);
      var html = ps.length ? Array.prototype.map.call(ps, function (p) { return paraHTML(p, false, me || null); }).filter(Boolean).join('<br><br>') : esc((md.textContent || '').trim());
      row.innerHTML = skinCfg.btheme === 'quote' ? quoteHTML(me || '', gs(html), true, true, true, HEX.test(m.btext || '') ? m.btext : '') : '<div class="moko-m mine"><div class="moko-bub" style="background:' + bub + ';--bub:' + bub + ';color:' + btx + '">' + gs(html) + '</div></div>';
      fitQueue.push(row);
    }
    if (!md.hasAttribute('data-moko-src')) md.setAttribute('data-moko-src', '');
  }
  /* --- 장평 (글자 가로 폭) ---
     발췌기와 같은 방식: 글자 층을 가로로만 늘이고 줄이되, 줄바꿈은 줄어든(늘어난) 폭 기준으로 다시 맞춘다.
     지문·로그·대본 글은 칸을 꽉 채우게, 말풍선은 글 길이에 맞게 말풍선 폭까지 다시 잰다. */
  var fitQueue = [];
  function gs(h) { return '<div class="moko-gs">' + h + '</div>'; }
  function fitRow(row) {
    var k = num(skinCfg.ws, 100, 70, 130) / 100;
    row.querySelectorAll('.moko-gs').forEach(function (g) {
      var host = g.parentElement, bub = host.classList.contains('moko-bub') || host.classList.contains('moko-qi');
      g.style.cssText = ''; if (bub) host.style.width = '';
      if (k === 1) return;
      if (!bub) { g.style.width = (100 / k) + '%'; g.style.transform = 'scaleX(' + k + ')'; g.style.transformOrigin = 'left top'; return; }
      var cs = getComputedStyle(host), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      var lim = host.parentElement.clientWidth * (host.closest('.moko-m') || host.classList.contains('moko-qi') ? 0.78 : 1);
      g.style.display = 'inline-block'; g.style.maxWidth = Math.max(40, (lim - pad) / k) + 'px';
      var w = Math.ceil(g.getBoundingClientRect().width);
      g.style.width = w + 'px'; g.style.transform = 'scaleX(' + k + ')'; g.style.transformOrigin = 'left top';
      host.style.width = Math.ceil(w * k + pad) + 'px';
    });
    row.querySelectorAll('.moko-gi').forEach(function (n) {
      n.style.transform = k === 1 ? '' : 'scaleX(' + k + ')';
      var a = getComputedStyle(n.parentElement).textAlign;
      n.style.transformOrigin = a === 'right' ? 'right top' : a === 'center' ? 'center top' : 'left top';
    });
  }
  function fitAll() { document.querySelectorAll('.moko-r').forEach(fitRow); }
  function rerender() { renderVer++; quoteCss(); scanQuotes(); }
  function queueScan() { if (!quoteTimer) quoteTimer = setTimeout(scanQuotes, 120); }
  function speakers() {
    var seen = {}, out = [];
    var rt = chatRoot(), all = [];
    if (rt) Array.prototype.forEach.call(SITE.mds(rt), function (md) { if (!isUserMd(md)) paraList(md).forEach(function (c) { if (SITE.isPara(c) && !c.classList.contains('moko-r')) all.push(c); }); });
    all.forEach(function (p) {
      var n = lineName(p);
      if (n && !seen[n]) { seen[n] = 1; out.push(n); }
    });
    rm().added.forEach(function (n) { if (!seen[n]) { seen[n] = 1; out.push(n); } });   /* 이 방에 직접 추가한 이름만 (다른 방 멤버는 안 섞이게) */
    return out;
  }

  /* --- 인장 자르기 (발췌기와 같은 방식: 끌어서 위치, 슬라이더·휠로 크기) --- */
  function openCrop(file, done, opt) {
    opt = opt || {};
    var BOX = 260, host2 = document.createElement('div');
    host2.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647';
    var r = host2.attachShadow({ mode: 'open' });
    var shp = opt.shape || skinCfg.shape, round = shp === 'rounded' ? '40px' : shp === 'square' ? '0' : '50%', OUT = opt.size || 192;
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
      + '</style><div class="ov"><div class="m"><div class="t">' + (opt.title || '인장 자르기') + '</div><div class="s">드래그로 위치, 슬라이더나 휠로 크기를 맞춰요</div>'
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
    /* 한 손가락(마우스)은 끌기, 두 손가락은 벌리고 오므려서 크기 */
    var pts = {}, pinch = null;
    function two() { var k = Object.keys(pts); return k.length >= 2 ? [pts[k[0]], pts[k[1]]] : null; }
    box.addEventListener('pointerdown', function (e) {
      pts[e.pointerId] = { x: e.clientX, y: e.clientY }; try { box.setPointerCapture(e.pointerId); } catch (_) {}
      var t = two();
      if (t) { var b = box.getBoundingClientRect(); pinch = { d: Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) || 1, s: c.s, cx: (t[0].x + t[1].x) / 2 - b.left, cy: (t[0].y + t[1].y) / 2 - b.top }; drag = null; }
      else { drag = { sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y }; box.classList.add('g'); }
    });
    box.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var t = two();
      if (t && pinch) { scaleTo(pinch.s * Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) / pinch.d, pinch.cx, pinch.cy); return; }
      if (!drag) return; c.x = drag.ox + e.clientX - drag.sx; c.y = drag.oy + e.clientY - drag.sy; clamp(); apply();
    });
    function up(e) { if (e) delete pts[e.pointerId]; if (!two()) pinch = null; if (!Object.keys(pts).length) { drag = null; box.classList.remove('g'); } }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('wheel', function (e) { e.preventDefault(); var b = box.getBoundingClientRect(); scaleTo(c.s * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022)), e.clientX - b.left, e.clientY - b.top); }, { passive: false });
    r.querySelector('.no').addEventListener('click', close);
    r.querySelector('.ov').addEventListener('click', function (e) { if (e.target === e.currentTarget) close(); });
    r.querySelector('.ok').addEventListener('click', function () {
      var out = document.createElement('canvas'); out.width = out.height = OUT;
      var s = c.base * c.s;
      out.getContext('2d').drawImage(img, -c.x / s, -c.y / s, BOX / s, BOX / s, 0, 0, OUT, OUT);
      var d = opt.png ? out.toDataURL('image/png') : out.toDataURL('image/webp', 0.88);
      if (d.indexOf('data:image/webp') !== 0) d = out.toDataURL('image/png');
      close(); done(d);
    });
    document.documentElement.appendChild(host2);
  }

  /* 발췌기 글꼴 칸에 들어가는 값 (발췌기 글꼴 목록과 같은 문자열이어야 거기서도 불러온다) */
  var FONT_V = {"pretendard": "'Pretendard',-apple-system,'Malgun Gothic',sans-serif", "notosanskr": "'Noto Sans KR',sans-serif", "nanummyeongjo": "'Nanum Myeongjo',serif", "kopubbatang": "'KoPub Batang',serif", "gowundodum": "'Gowun Dodum',sans-serif", "freesentation": "'Freesentation',sans-serif", "paperlogy": "'Paperlogy',sans-serif", "ongleip": "'OngleipParkDahyeon',sans-serif", "chosunsm": "'ChosunSm',serif", "gulim": "'Gulim','굴림',sans-serif", "mona12": "'Mona12',sans-serif", "system": "-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif"};
  function fontForApp() {
    if (skinCfg.font === 'custom') { var c = String(skinCfg.custom || '').trim().replace(/['"\\]/g, ''); return c ? "'" + c + "',sans-serif" : ''; }
    return FONT_V[skinCfg.font] || '';
  }
  var bgDataUrl = '', bgDataFor = '';
  function bgData() {
    if (!bgUrl) return Promise.resolve('');
    if (bgDataFor === bgUrl) return Promise.resolve(bgDataUrl);
    return bgGet().then(function (b) {
      if (!b) return '';
      return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { bgDataUrl = String(fr.result || ''); bgDataFor = bgUrl; res(bgDataUrl); }; fr.onerror = function () { res(''); }; fr.readAsDataURL(b); });
    });
  }
  /* 티팟 채팅 글 칸 너비 (발췌기도 같은 폭으로 그려서 줄바꿈이 같게) */
  function chatColWidth() {
    var rt = chatRoot(), md = rt && SITE.mds(rt)[0];
    var w = md ? Math.round(md.getBoundingClientRect().width) : 0;
    return w >= 200 ? w : 0;
  }
  /* 관리자 창에서 꾸민 모양을 발췌기로 넘길 꾸러미 */
  function buildLook() {
    var C = skinCfg, bm = C.bgMode || 'none';
    return (bm === 'image' ? bgData() : Promise.resolve('')).then(function (src) {
      return {
        mode: C.mode, btheme: C.btheme, shape: C.shape, avSize: num(C.avSize, 40, 24, 80), tail: C.tail !== false, radius: C.radius, bpx: C.bpx, bpy: C.bpy, nameSize: C.nameSize,
        stripQ: !!C.stripQ, hideNames: !!C.hideNames, scSep: !!C.scSep, scSepBold: C.scSepBold !== false, scNarrIndent: !!C.scNarrIndent, shadow: { tsOn: !!C.tsOn, tsColor: hex(C.tsColor, '#000000'), tsBlur: num(C.tsBlur, 4, 0, 20), tsX: num(C.tsX, 0, -12, 12), tsY: num(C.tsY, 1, -12, 12), tsOp: num(C.tsOp, 100, 0, 100), tsBubOff: !!C.tsBubOff, bsOn: !!C.bsOn, bsColor: hex(C.bsColor, '#000000'), bsBlur: num(C.bsBlur, 4, 0, 20), bsX: num(C.bsX, 0, -12, 12), bsY: num(C.bsY, 3, -12, 12), bsOp: num(C.bsOp, 100, 0, 100) }, rowGap: num(C.rowGap, 14, 0, 80), scGap: num(C.scGap, 14, 0, 80), scGapMode: C.scGapMode === 'end' ? 'end' : 'column', scNameAlign: al(C.scNameAlign), indent: !!C.indent, narrAlign: al(C.narrAlign), bubAlign: al(C.bubAlign), rowAlign: C.rowAlign === 'center' || C.rowAlign === 'right' ? C.rowAlign : 'left', nameBold: C.nameBold !== false, typoOn: true, fs: C.fs, lh: C.lh, ls: C.ls, ws: num(C.ws, 100, 70, 130), width: chatColWidth(),
        font: fontForApp(), fontJa: C.fontJa || '', fontZh: C.fontZh || '',
        bubble: hex(C.bubble, DEF.bubble), text: hex(C.text, DEF.text), narr: hex(C.narr, DEF.narr), myBubble: hex(C.myBubble, DEF.myBubble), myText: hex(C.myText, DEF.myText),
        paren: hex(C.paren, DEF.paren), dq: hex(C.dq, DEF.dq), cardLine: hex(C.cardLine, DEF.cardLine), parenOn: !!C.parenOn, dqOn: !!C.dqOn,
        bg: { blur: num(C.bgBlur, 0, 0, 30), ovOn: !!C.ovOn, ovType: C.ovType === 'solid' ? 'solid' : 'grad', ovColor: hex(C.ovColor, '#000000'), ovOp: num(C.ovOp, 60, 0, 100), ovAngle: num(C.ovAngle, 180, 0, 360), mode: bm, color: C.bgColor, g1: hex(C.g1, DEF.g1), g2: hex(C.g2, DEF.g2), angle: num(C.gAngle, 160, 0, 360), src: src, op: num(C.op, 30, 0, 100) },
        members: speakers().map(function (n) { var m = mem(n); return { name: n, alias: aliasList(n).join(', '), image: avatars[n] || null, color: nameColor(n) || '', bubble: m.bubble || '', text: m.btext || '', paren: m.paren || '', qc: m.qc || '', hl: m.hl || '', me: isMe(n) }; }).concat(rm().me.length || C.mode !== 'messenger' ? [] : [{ name: '나', me: true }])
      };
    });
  }
  /* 지문 글자 색이 대사 글자 색과 다르면 지문 문단만 [#색]…[/] 로 감싸서 보낸다 (발췌기의 부분 글자 색 표시) */
  function narrMark(text, look) {
    if (!look || !look.narr || look.narr.toUpperCase() === String(look.text).toUpperCase()) return text;
    return String(text).split(/\n{2,}/).map(function (p) {
      if (!p.trim() || /^\s*[^｜|\n]{1,24}[｜|]/.test(p)) return p;
      /* 줄마다 따로 감싼다 — 여러 줄을 한 번에 감싸면 그 안의 목록 줄(- …)에서 색 표시가 끊겨 [#색]·[/] 가 글자로 보였다.
         목록 표시(- · 1.)는 색 표시 바깥에 둬야 발췌기가 목록으로 알아본다. */
      var tag = '[' + look.narr.toUpperCase() + ']';
      return p.split('\n').map(function (ln) {
        if (!ln.trim()) return ln;
        var mk = /^(\s*(?:[-*‐]|\d+\.)\s+)/.exec(ln), pre = mk ? mk[1] : '';
        return pre + tag + ln.slice(pre.length) + '[/]';
      }).join('\n');
    }).join('\n\n');
  }

  /* --- 설정 내보내기 · 불러오기 (다른 기기·브라우저로 옮기기) --- */
  function blobToData(b) { return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result || '')); }; fr.onerror = function () { res(''); }; fr.readAsDataURL(b); }); }
  function dataToBlob(u) {
    var m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(u || ''); if (!m) return null;
    var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: m[1] || 'application/octet-stream' });
  }
  function exportData() {
    return idbKeys().then(function (keys) {
      keys = keys.filter(function (k) { return /^bg(:|$)/.test(String(k)); });
      return Promise.all(keys.map(function (k) { return idbGet(k).then(function (b) { return b ? blobToData(b) : ''; }); })).then(function (vals) {
        var bgs = {}; keys.forEach(function (k, i) { if (vals[i]) bgs[k] = vals[i]; });
        var g = JSON.parse(JSON.stringify(globalCfg)); delete g.ui;
        return { app: 'moko-rp', v: 1, at: Date.now(), global: g, rooms: rooms, avatars: avatars, roomMembers: rmem, bg: bgs };
      });
    });
  }
  function importData(d) {
    var ui = globalCfg.ui;
    var g = fill(Object.assign({}, d.global || {})); g.ui = ui; g.__v15 = 1; if (!g.names || typeof g.names !== 'object') g.names = {};
    var nr = d.rooms && typeof d.rooms === 'object' ? d.rooms : {}, na = d.avatars && typeof d.avatars === 'object' ? d.avatars : {};
    if (!jsave(SKIN_KEY, g) || !jsave(ROOMS_KEY, nr) || !jsave(AV_KEY, na)) return Promise.reject();
    globalCfg = g; rooms = nr; avatars = na;
    rmem = d.roomMembers && typeof d.roomMembers === 'object' ? d.roomMembers : {}; jsave(RMEM_KEY, rmem);
    return idbKeys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return /^bg(:|$)/.test(String(k)); }).map(function (k) { return idbPut(k, null); }));
    }).then(function () {
      var bg = d.bg || {};
      return Promise.all(Object.keys(bg).filter(function (k) { return /^bg(:|$)/.test(k); }).map(function (k) { var b = dataToBlob(bg[k]); return b ? idbPut(k, b) : null; }));
    }).then(reloadRoom);
  }

  /* 방 설정 켜기·끄기 / 방이 바뀌었을 때 */
  function reloadRoom() {
    skinCfg = activeCfg();
    if (bgUrl) { URL.revokeObjectURL(bgUrl); bgUrl = ''; }
    bgDataFor = '';
    return bgGet().then(function (b) { if (b) bgUrl = URL.createObjectURL(b); applySkin(); applyTab(); syncPane(); });
  }
  function setRoomOwn(on) {
    if (!curRoom) return Promise.resolve();
    if (on && !rooms[curRoom]) {
      /* 지금 전체 설정을 그대로 복사해서 이 방 설정으로 시작 (배경 사진도) */
      var own = {}; Object.keys(globalCfg).forEach(function (k) { if (SHARED.indexOf(k) < 0) own[k] = JSON.parse(JSON.stringify(globalCfg[k])); });
      return bgGet().then(function (b) {
        rooms[curRoom] = own; jsave(ROOMS_KEY, rooms);
        return b ? bgSet(b) : null;
      }).then(reloadRoom);
    }
    if (!on && rooms[curRoom]) {
      var k = curRoom;
      return bgSet(null).then(function () { delete rooms[k]; jsave(ROOMS_KEY, rooms); return reloadRoom(); });
    }
    return Promise.resolve();
  }
  /* 티팟 탭 제목은 늘 '티팟'이라, 화면 맨 위 머리말의 채팅방 이름(<h1>)을 읽는다 */
  function chatRoomName() { try { return SITE.roomName() || ''; } catch (_) { return ''; } }
  function watchRoom() {
    markComposer();   /* 티팟이 입력창을 새로 그리면 안내문 글귀를 다시 넣는다 */
    if (paneOpen && pane) { var el = pane.__r.getElementById('roomName'); if (el && curRoom) { var nm = chatRoomName(); if (nm && el.textContent !== nm) el.textContent = nm; } }
    var r = roomId();
    if (r === curRoom) return;
    var had = roomOwn();
    curRoom = r;
    if (had || roomOwn()) reloadRoom(); else { rerender(); if (paneOpen) syncPane(); }   /* 페르소나·추가 이름은 방마다 달라서 다시 그린다 */
  }

  /* --- 입력창: 상자·테두리·글자·안내문 색, 전송 버튼 색·이미지 ---
     티팟 입력 상자는 <textarea> 의 두 단계 위 상자, 전송 버튼은 aria-label="전송" (안에 초록 네모 + 흰 화살표 svg) */
  var CMP_DEF = { cmpBg: '#F8F8F8', cmpLine: '#EDEDED', cmpText: '#252525', cmpPh: '#727272', sendBg: '#00AF66', sendArrow: '#FFFFFF' };
  var cmpStyle = null;
  function markComposer() {
    var cp = null; try { cp = SITE.composer(); } catch (_) {}
    var box = cp && cp.box, ta = cp && cp.input && cp.input.tagName === 'TEXTAREA' ? cp.input : null;
    if (box && !box.hasAttribute('data-moko-cmp')) {
      var old = document.querySelector('[data-moko-cmp]'); if (old && old !== box) old.removeAttribute('data-moko-cmp');
      box.setAttribute('data-moko-cmp', '');
    }
    ((cp && cp.wraps) || []).forEach(function (w) { if (w && !w.hasAttribute('data-moko-cmpwrap')) w.setAttribute('data-moko-cmpwrap', ''); });
    /* 안내문 글귀: 티팟 원래 글귀는 기억해 두고, 비우면 되돌린다 */
    if (ta) {
      var want = typeof skinCfg !== 'undefined' && skinCfg ? String(skinCfg.cmpPhText || '') : '';
      if (want) {
        if (!ta.hasAttribute('data-moko-ph')) ta.setAttribute('data-moko-ph', ta.getAttribute('placeholder') || '');
        if (ta.getAttribute('placeholder') !== want) ta.setAttribute('placeholder', want);
      } else if (ta.hasAttribute('data-moko-ph')) {
        ta.setAttribute('placeholder', ta.getAttribute('data-moko-ph')); ta.removeAttribute('data-moko-ph');
      }
    }
  }
  function applyComposer() {
    if (!cmpStyle) { cmpStyle = document.createElement('style'); cmpStyle.id = 'moko-rp-composer'; (document.head || document.documentElement).appendChild(cmpStyle); }
    markComposer();
    var C = skinCfg, css = '', h = function (k) { return HEX.test(C[k] || '') ? C[k] : ''; };
    var cop = num(C.cmpOp, 100, 0, 100);
    if (h('cmpBg') || cop < 100) {
      var bgc = h('cmpBg') || CMP_DEF.cmpBg, nn = parseInt(bgc.slice(1), 16);
      css += '[data-moko-cmp]{background:rgba(' + (nn >> 16 & 255) + ',' + (nn >> 8 & 255) + ',' + (nn & 255) + ',' + cop / 100 + ')!important}';
    }
    if (h('cmpBg') || cop < 100 || (C.bgMode && C.bgMode !== 'none')) css += '[data-moko-cmpwrap]{background:transparent!important;box-shadow:none!important}';
    if (C.cmpBlur) css += '[data-moko-cmp]{-webkit-backdrop-filter:blur(12px)!important;backdrop-filter:blur(12px)!important}';
    if (h('cmpLine')) css += '[data-moko-cmp]{border-color:' + h('cmpLine') + '!important}';
    if (h('cmpText')) css += '[data-moko-cmp] textarea,[data-moko-cmp] [contenteditable],[data-moko-cmp] [contenteditable] *{color:' + h('cmpText') + '!important;caret-color:' + h('cmpText') + '!important}';
    if (h('cmpPh')) css += '[data-moko-cmp] textarea::placeholder{color:' + h('cmpPh') + '!important;opacity:1!important}';
    var SB = SITE.sendSel.split(',').map(function (x) { return x.trim(); });
    function each(suf) { return SB.map(function (x) { return x + suf; }).join(','); }
    if (h('sendBg')) css += each('') + '{background:' + h('sendBg') + '!important;border-radius:999px}';
    if (h('sendArrow')) css += each('') + '{color:' + h('sendArrow') + '!important}' + each(' svg [fill]:not([fill="none"])') + '{fill:' + h('sendArrow') + '!important}' + each(' svg [stroke]:not([stroke="none"])') + '{stroke:' + h('sendArrow') + '!important}';
    if (/^data:image\//.test(C.sendImg || '')) css += each('') + '{background:center/contain no-repeat url("' + C.sendImg + '")!important}' + each(' > *') + '{visibility:hidden!important}';
    cmpStyle.textContent = css;
  }

  function applySkin() { applyBg(); applyFont(); quoteCss(); scanQuotes(); applyComposer(); }

  /* --- 관리자 창 --- */
  /* 폰(손가락 화면)이면 관리자 창을 아래에서 올라오는 시트로 */
  var MOBILE = !!(window.matchMedia && (window.matchMedia('(pointer:coarse)').matches || window.matchMedia('(max-width:640px)').matches));
  var pane = null, fab = null, fabRoot = null, tab = 'cut', paneOpen = false, hideTimer = 0;
  var GRADS = [
    ['#FBD3E9', '#BB377D'], ['#E0C3FC', '#8EC5FC'], ['#FDFCFB', '#E2D1C3'], ['#A1C4FD', '#C2E9FB'],
    ['#FFECD2', '#FCB69F'], ['#D4FC79', '#96E6A1'], ['#CFD9DF', '#E2EBF0'], ['#2B2D42', '#8D99AE']
  ];
  var SOLIDS = ['#FFFFFF', '#F4F4F2', '#EDEDEE', '#FFF6E9', '#FDEEF2', '#EEF3FB', '#EAF5EE', '#26262B'];
  var UI_FONT = '"Pretendard Variable","Pretendard",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  function makeFab() {
    if (fab) return;
    fab = document.createElement('div');
    fab.style.cssText = MOBILE ? 'all:initial;position:fixed;right:12px;bottom:calc(150px + env(safe-area-inset-bottom,0px));z-index:2147483645'
      : 'all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483645';
    fabRoot = fab.attachShadow({ mode: 'open' });
    fabRoot.innerHTML = '<style>'
      + 'button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 15px 0 13px;border-radius:19px;background:rgba(255,255,255,.92);'
      + '-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#2B2C30;font:700 13px/1 ' + UI_FONT + ';letter-spacing:-.01em;'
      + 'box-shadow:0 6px 20px rgba(20,20,30,.12),0 0 0 1px rgba(20,20,30,.06);transition:transform .2s cubic-bezier(.2,.8,.2,1),box-shadow .2s,background .2s,color .2s}'
      + 'button:hover{transform:translateY(-2px);box-shadow:0 10px 26px rgba(20,20,30,.16),0 0 0 1px rgba(20,20,30,.06)}'
      + 'button:active{transform:translateY(0) scale(.97)}'
      + 'button.on{background:#2B2C30;color:#fff}'
      + 'svg{width:16px;height:16px;transition:transform .35s cubic-bezier(.2,.8,.2,1)}button.on svg{transform:rotate(90deg)}'
      + '</style><button type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>관리</button>';
    fabRoot.querySelector('button').addEventListener('click', function () { if (paneOpen) hidePane(); else openPane(); });
    document.documentElement.appendChild(fab);
  }
  function fabState() {
    if (fabRoot) fabRoot.querySelector('button').classList.toggle('on', paneOpen);
    if (hdrBtn) hdrBtn.style.background = paneOpen ? 'rgba(0,0,0,.08)' : 'transparent';
  }
  /* (폰) 떠 있는 [관리] 버튼 대신, 티팟 머리말의 톱니바퀴(채팅 설정) 바로 왼쪽에 아이콘 하나 */
  var hdrBtn = null;
  function placeHeaderBtn() {
    var gear = null; try { gear = SITE.hdrAnchor(); } catch (_) {}
    if (!gear || !gear.parentNode) return;
    if (!hdrBtn) {
      hdrBtn = document.createElement('button');
      hdrBtn.type = 'button';
      hdrBtn.setAttribute('aria-label', '관리자 창');
      hdrBtn.setAttribute('data-moko-hdr', '');
      hdrBtn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;margin:0;border:0;border-radius:6px;background:transparent;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .15s';
      hdrBtn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="display:block"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';
      hdrBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); if (paneOpen) hidePane(); else openPane(); });
    }
    if (hdrBtn.parentNode !== gear.parentNode || hdrBtn.nextSibling !== gear) gear.parentNode.insertBefore(hdrBtn, gear);
    hdrBtn.style.color = getComputedStyle(gear).color || 'inherit';
  }

  /* 작은 부품들 */
  function chip(id, label) { return '<label class="chip"><span class="sw-c"><input type="color" id="' + id + '"></span><span class="chip-t"><b>' + label + '</b><em id="' + id + 'V"></em></span></label>'; }
  function range(id, label, min, max, step) { return '<div class="rg"><div class="rg-h"><span>' + label + '</span><em id="' + id + 'V"></em></div><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '"></div>'; }
  function seg(id, items) { return '<div class="seg" id="' + id + '"><i class="seg-ind"></i>' + items.map(function (x) { return '<button type="button" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
  function tog(id, label, desc) { return '<label class="it"><span class="it-l">' + label + (desc ? '<small>' + desc + '</small>' : '') + '</span><input type="checkbox" class="sw" id="' + id + '"></label>'; }
  function acc(id, title, body) {
    return '<div class="acc" data-acc="' + id + '"><button type="button" class="acc-h"><span class="acc-t">' + title + '</span><span class="acc-s" id="' + id + 'S"></span>'
      + '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>'
      + '<div class="acc-b"><div class="acc-in"><div class="acc-pad">' + body + '</div></div></div></div>';
  }
  function lbl(t) { return '<div class="lb">' + t + '</div>'; }

  var CSS = ''
    + ':host{all:initial}'
    + '*{box-sizing:border-box}'
    + '.p{width:360px;display:flex;flex-direction:column;height:min(max(50vh,440px),calc(100vh - 96px));border-radius:22px;background:rgba(255,255,255,.94);-webkit-backdrop-filter:blur(20px) saturate(1.4);backdrop-filter:blur(20px) saturate(1.4);'
    + 'color:#2B2C30;font:500 13px/1.45 ' + UI_FONT + ';letter-spacing:-.01em;box-shadow:0 24px 60px rgba(20,20,30,.18),0 4px 14px rgba(20,20,30,.08),0 0 0 1px rgba(20,20,30,.06);'
    + 'opacity:0;transform:translateY(-10px) scale(.96);transform-origin:100% 0;transition:opacity .22s ease,transform .32s cubic-bezier(.2,.9,.25,1)}'
    + '.p.show{opacity:1;transform:none}'
    + '.hd{display:flex;align-items:center;gap:10px;padding:16px 16px 10px 18px}'
    + '.logo{width:28px;height:28px;border-radius:9px;background:linear-gradient(135deg,#2B2C30,#5A5D66);display:flex;align-items:center;justify-content:center;color:#fff}.logo svg{width:15px;height:15px}'
    + '.ttl{flex:1;min-width:0}.ttl b{display:block;font-size:15px;font-weight:800;letter-spacing:-.02em}.ttl small{display:block;color:#9A9CA3;font-size:11px;font-weight:500;margin-top:1px}'
    + 'button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;font:inherit}'
    + '.x{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#8B8D93;transition:background .15s,color .15s,transform .2s}.x:hover{background:#F0F0F2;color:#2B2C30;transform:rotate(90deg)}.x svg{width:15px;height:15px}'
    + '.tabs{position:relative;display:flex;margin:0 14px 6px;padding:4px;border-radius:13px;background:#F1F1F3}'
    + '.tab-ind{position:absolute;top:4px;bottom:4px;left:4px;border-radius:10px;background:#fff;box-shadow:0 1px 3px rgba(20,20,30,.1),0 0 0 .5px rgba(20,20,30,.05);transition:transform .3s cubic-bezier(.2,.9,.25,1),width .3s cubic-bezier(.2,.9,.25,1)}'
    + '.tabs button{position:relative;z-index:1;flex:1;height:30px;display:flex;align-items:center;justify-content:center;border-radius:10px;color:#8B8D93;font-weight:700;transition:color .2s}'
    + '.tabs button.on{color:#2B2C30}'
    + '.bd{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:4px 14px 14px;scrollbar-width:thin}'
    + '.sec{display:none}.sec.on{display:block;animation:in .32s cubic-bezier(.2,.9,.25,1)}'
    + '@keyframes in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}'
    + '.ft{padding:10px 18px 14px;border-top:1px solid #F0F0F2}'
    /* 카드형 큰 토글 */
    + '.hero{display:flex;align-items:center;gap:12px;padding:14px;border-radius:16px;background:linear-gradient(135deg,#F6F6F8,#EFEFF3);margin-top:6px;cursor:pointer;transition:background .25s}'
    + '.hero.on{background:linear-gradient(135deg,#2B2C30,#4A4C55);color:#fff}.hero.on small{color:rgba(255,255,255,.65)}'
    + '.hero .it-l{flex:1}.hero b{display:block;font-size:14px;font-weight:800}.hero small{display:block;font-size:11.5px;color:#8B8D93;margin-top:2px;transition:color .25s}'
    /* 아코디언 */
    + '.acc{margin-top:8px;border-radius:16px;background:#F6F6F8;transition:background .2s,box-shadow .2s}'
    + '.acc.open{background:#fff;box-shadow:0 0 0 1px #ECECEF,0 4px 14px rgba(20,20,30,.05)}'
    + '.acc-h{width:100%;display:flex;align-items:center;gap:8px;padding:13px 14px;border-radius:16px}'
    + '.acc-t{font-weight:800;font-size:13.5px;white-space:nowrap}.acc-s{flex:1;min-width:0;text-align:right;color:#9A9CA3;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.chev{flex:0 0 auto;width:16px;height:16px;color:#9A9CA3;transition:transform .3s cubic-bezier(.2,.9,.25,1)}.acc.open .chev{transform:rotate(180deg)}'
    + '.acc-b{display:grid;grid-template-rows:0fr;transition:grid-template-rows .32s cubic-bezier(.2,.9,.25,1)}.acc.open .acc-b{grid-template-rows:1fr}'
    + '.acc-in{overflow:hidden;min-height:0}.acc-pad{padding:2px 14px 14px;opacity:0;transform:translateY(-4px);transition:opacity .2s,transform .3s}.acc.open .acc-pad{opacity:1;transform:none;transition-delay:.06s}'
    + '.dis{opacity:.38;pointer-events:none;filter:saturate(.4);transition:opacity .25s}'
    + '.lb{margin:14px 0 7px;font-size:11.5px;font-weight:700;color:#8B8D93}.acc-pad>.lb:first-child{margin-top:2px}'
    /* 세그먼트 */
    + '.seg{position:relative;display:flex;padding:3px;border-radius:11px;background:#F1F1F3}.acc.open .seg{background:#F3F3F5}'
    + '.seg-ind{position:absolute;top:3px;bottom:3px;left:3px;border-radius:9px;background:#fff;box-shadow:0 1px 3px rgba(20,20,30,.12);transition:transform .28s cubic-bezier(.2,.9,.25,1),width .28s cubic-bezier(.2,.9,.25,1);pointer-events:none}'
    + '.seg button{position:relative;z-index:1;flex:1;height:30px;display:flex;align-items:center;justify-content:center;border-radius:9px;color:#8B8D93;font-weight:700;font-size:12.5px;transition:color .2s}.seg button.on{color:#2B2C30}'
    /* 줄 + 스위치 */
    + '.it{display:flex;align-items:center;gap:10px;padding:9px 0;cursor:pointer}.it+.it{border-top:1px solid #F2F2F4}'
    + '.it-l{flex:1;min-width:0;font-weight:700}.it-l small{display:block;font-weight:500;font-size:11px;color:#9A9CA3;margin-top:1px}'
    + '.sw{-webkit-appearance:none;appearance:none;flex:0 0 auto;position:relative;width:38px;height:23px;margin:0;border-radius:12px;background:#DCDCE1;cursor:pointer;transition:background .25s}'
    + '.sw:after{content:"";position:absolute;top:2.5px;left:2.5px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2);transition:transform .28s cubic-bezier(.2,.9,.25,1)}'
    + '.sw:checked{background:#2B2C30}.sw:checked:after{transform:translateX(15px)}'
    + '.hero .sw:checked{background:#7BD88F}'
    /* 색 칩 */
    + '.chips{display:grid;grid-template-columns:1fr 1fr;gap:6px}'
    + '.chip{display:flex;align-items:center;gap:9px;min-width:0;padding:8px 10px;border-radius:12px;background:#F3F3F5;cursor:pointer;transition:background .15s}.chip:hover{background:#ECECEF}'
    + '.sw-c{position:relative;flex:0 0 auto;width:26px;height:26px;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1);overflow:hidden}'
    + '.sw-c input{position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);border:0;padding:0;cursor:pointer;opacity:0}'
    + '.chip-t{min-width:0;display:flex;flex-direction:column}.chip-t b{font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.chip-t em{font-style:normal;font-size:10.5px;color:#9A9CA3;font-variant-numeric:tabular-nums}'
    + '.pair{display:flex;align-items:center;gap:8px}.pair+.pair{margin-top:6px}.pair .chip{flex:1}'
    /* 슬라이더 */
    + '.rg{margin-top:12px}.rg-h{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6px;font-weight:700;font-size:12.5px}.rg-h em{font-style:normal;font-size:11.5px;color:#8B8D93;font-variant-numeric:tabular-nums;background:#F1F1F3;padding:1px 7px;border-radius:6px}'
    + 'input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:20px;margin:0;background:transparent;cursor:pointer;--p:50%}'
    + 'input[type=range]::-webkit-slider-runnable-track{height:5px;border-radius:3px;background:linear-gradient(90deg,#2B2C30 var(--p),#E2E2E6 var(--p))}'
    + 'input[type=range]::-moz-range-track{height:5px;border-radius:3px;background:linear-gradient(90deg,#2B2C30 var(--p),#E2E2E6 var(--p))}'
    + 'input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-6.5px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25),0 0 0 .5px rgba(0,0,0,.08);transition:transform .15s}'
    + 'input[type=range]::-moz-range-thumb{width:18px;height:18px;border:0;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)}'
    + 'input[type=range]:active::-webkit-slider-thumb{transform:scale(1.15)}'
    /* 입력·버튼 */
    + 'select,input[type=text]{width:100%;height:38px;border:0;border-radius:11px;padding:0 12px;font:inherit;font-weight:600;color:#2B2C30;background:#F3F3F5;outline:none;transition:box-shadow .15s}'
    + 'select:focus,input[type=text]:focus{box-shadow:inset 0 0 0 2px #2B2C30}'
    + 'select{-webkit-appearance:none;appearance:none;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%238B8D93%27 stroke-width=%272.4%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center;background-size:14px}'
    + '.btn{display:inline-flex;align-items:center;justify-content:center;height:38px;padding:0 14px;border-radius:11px;background:#F1F1F3;font-weight:700;white-space:nowrap;transition:background .15s,transform .1s}.btn:hover{background:#E8E8EB}.btn:active{transform:scale(.97)}'
    + '.btn.dark{background:#2B2C30;color:#fff}.btn.dark:hover{background:#3C3E44}'
    + '.row{display:flex;gap:6px;align-items:center}.row>.grow{flex:1;min-width:0}'
    + '.hint{margin-top:8px;font-size:11px;color:#9A9CA3}'
    /* 배경 종류 타일 */
    + '.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:6px}'
    + '.tile{display:flex;flex-direction:column;align-items:center;gap:6px;padding:7px 4px 8px;border-radius:14px;background:#F6F6F8;color:#8B8D93;font-weight:700;font-size:11.5px;transition:background .2s,color .2s,box-shadow .2s,transform .15s}'
    + '.tile:hover{transform:translateY(-1px)}.tile.on{background:#fff;color:#2B2C30;box-shadow:0 0 0 2px #2B2C30,0 6px 16px rgba(20,20,30,.08)}'
    + '.tile i{display:block;width:100%;aspect-ratio:1.25;border-radius:9px;background:#fff center/cover no-repeat;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}'
    + '.tile i.none{background:repeating-linear-gradient(135deg,#fff 0 6px,#F0F0F2 6px 12px)}'
    + '.bgp{display:none}.bgp.on{display:block;animation:in .3s cubic-bezier(.2,.9,.25,1)}'
    + '.swatches{display:grid;grid-template-columns:repeat(8,1fr);gap:6px;margin-top:10px}'
    + '.swatch{aspect-ratio:1;border-radius:9px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1);transition:transform .15s,box-shadow .15s}.swatch:hover{transform:scale(1.1)}'
    + '.gview{height:64px;border-radius:14px;margin-top:2px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.06);position:relative}'
    + '.gview i{position:absolute;left:50%;top:50%;width:24px;height:24px;margin:-12px;border-radius:50%;background:rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.15)}'
    + '.gview i svg{width:15px;height:15px;color:#2B2C30}'
    + '.th{height:96px;border-radius:14px;background:#F3F3F5 center/cover no-repeat;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;color:#9A9CA3;font-size:12px;font-weight:600;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.05);transition:filter .15s}.th:hover{filter:brightness(.97)}'
    + '.th svg{width:22px;height:22px}'
    /* 인장 목록 */
    + '.sp{display:flex;align-items:center;gap:10px;padding:8px 0}.sp+.sp{border-top:1px solid #F2F2F4}'
    + '.av{position:relative;flex:0 0 auto;width:40px;height:40px;border-radius:50%;background:#C7C7CC center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;cursor:pointer;transition:transform .15s,box-shadow .15s}'
    + '.av:hover{transform:scale(1.06);box-shadow:0 0 0 3px #fff,0 0 0 5px #2B2C30}'
    + '.sp .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800}'
    + '.sp .sw-c{width:28px;height:28px;border-radius:50%}'
    + '.sp .btn{height:30px;padding:0 10px;font-size:12px}'
    + '.empty{color:#9A9CA3;font-size:12px;padding:14px 0;text-align:center}'
    + '.tabs button{font-size:12px;padding:0 2px}'
    + 'textarea{width:100%;height:84px;resize:vertical;border:0;border-radius:11px;padding:10px 12px;font:inherit;font-size:12px;color:#2B2C30;background:#fff;box-shadow:inset 0 0 0 1px #E3E3E7;outline:none}textarea:focus{box-shadow:inset 0 0 0 2px #2B2C30}'
    + '.mdet{display:grid;grid-template-rows:0fr;transition:grid-template-rows .34s cubic-bezier(.2,.9,.25,1)}.mdet.open{grid-template-rows:1fr}'
    + '.mdet-pad{padding-top:10px;opacity:0;transform:translateY(-6px);transition:opacity .2s,transform .3s}.mdet.open .mdet-pad{opacity:1;transform:none;transition-delay:.08s}'
    + '.cmpv{display:flex;align-items:center;gap:10px;height:52px;margin-top:6px;padding:0 10px 0 14px;border-radius:16px;border:1px solid #EDEDED;transition:background .2s,border-color .2s}'
    + '.cmpv-t{flex:1;min-width:0;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.cmpv-s{flex:0 0 auto;width:32px;height:32px;background:center/contain no-repeat}.cmpv-s svg{display:block;width:32px;height:32px}'
    + '.room{display:flex;align-items:center;gap:10px;padding:10px 12px;margin-top:6px;border-radius:14px;background:#F6F6F8}'
    + '.room-dot{flex:0 0 auto;width:10px;height:10px;border-radius:50%;background:#C7C7CC;box-shadow:0 0 0 3px rgba(199,199,204,.25);transition:background .2s,box-shadow .2s}'
    + '.room-dot.own{background:#7BD88F;box-shadow:0 0 0 3px rgba(123,216,143,.25)}'
    + '.room-t{min-width:0;display:flex;flex-direction:column}.room-t small{font-size:11px;color:#9A9CA3}.room-t b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.card{margin-top:8px;padding:2px 14px;border-radius:16px;background:#F6F6F8}'
    + '.btn.ghost{background:transparent;color:#8B8D93;font-weight:600;font-size:12px;height:32px}.btn.ghost:hover{background:#F3F3F5;color:#2B2C30}'
    /* 멤버 */
    + '.mem{border-radius:14px;transition:background .2s,box-shadow .2s}.mem+.mem{margin-top:4px}'
    + '.mem.open{background:#fff;box-shadow:0 0 0 1px #ECECEF,0 4px 14px rgba(20,20,30,.05)}'
    + '.mem .sp{padding:8px 6px}.mem+.mem .sp{border-top:0}'
    + '.nm{display:flex;flex-direction:column;line-height:1.25}.nm small{font-weight:500;font-size:11px;color:#9A9CA3}.nm small:empty{display:none}'
    + '.ic{flex:0 0 auto;width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#A3A5AB;transition:background .15s,color .15s,transform .15s}'
    + '.ic svg{width:17px;height:17px}.ic:hover{background:#F1F1F3;color:#2B2C30}.ic:active{transform:scale(.92)}'
    + '.ic.on{background:#2B2C30;color:#fff}.me-ic.on{background:#7BD88F;color:#fff}'
    + '.mem.me .av{box-shadow:0 0 0 2px #fff,0 0 0 4px #7BD88F}'
    + '.med{display:grid;grid-template-rows:0fr;transition:grid-template-rows .32s cubic-bezier(.2,.9,.25,1)}.mem.open .med{grid-template-rows:1fr}'
    + '.med-pad{padding:0 10px 12px;opacity:0;transition:opacity .2s}.mem.open .med-pad{opacity:1;transition-delay:.06s}'
    /* 탭 */
    + '.tabprev{display:flex;align-items:center;gap:8px;height:38px;margin-top:6px;padding:0 12px;border-radius:12px 12px 0 0;background:#fff;box-shadow:0 0 0 1px #ECECEF;max-width:250px}'
    + '.tp-ic{flex:0 0 auto;width:16px;height:16px;border-radius:3px;background:#E3E3E7 center/cover no-repeat}'
    + '.tp-t{flex:1;min-width:0;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tp-x{color:#9A9CA3}'
    + (MOBILE ? ''
      + '.dim{position:fixed;inset:0;background:rgba(20,20,24,.32);opacity:0;transition:opacity .25s}.dim.show{opacity:1}'
      + '.p{position:fixed;left:0;right:0;bottom:0;width:auto;height:min(60vh,calc(100vh - 60px))!important;border-radius:22px 22px 0 0;padding-bottom:env(safe-area-inset-bottom,0px);transform:translateY(100%);opacity:1;transition:transform .34s cubic-bezier(.2,.9,.25,1)}'
      + '.p.show{transform:none}'
      + '.grab{width:38px;height:5px;border-radius:3px;background:#DADADF;margin:8px auto 0}'
      + '.hd{padding-top:8px}'
      + 'select,input[type=text],textarea{font-size:16px!important}'   /* 아이폰이 입력칸 누를 때 확대하지 않게 */
      + '.tabs button[data-t="tab"]{display:none}'
      + '.x:hover{transform:none}'
      : '')
    + '.fav{flex:0 0 auto;width:56px;height:56px;border-radius:14px;background:#F3F3F5 center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:#9A9CA3;box-shadow:inset 0 0 0 1px rgba(0,0,0,.05);transition:filter .15s}.fav:hover{filter:brightness(.96)}.fav svg{width:22px;height:22px}';

  function showPane() {
    clearTimeout(hideTimer);
    pane.style.display = 'block';
    paneOpen = true; fabState();
    var p = pane.__r.querySelector('.p');
    var dm = pane.__r.querySelector('.dim');
    requestAnimationFrame(function () { requestAnimationFrame(function () { p.classList.add('show'); if (dm) dm.classList.add('show'); moveInd(); }); });
  }
  function hidePane() {
    if (!pane) return;
    paneOpen = false; fabState();
    pane.__r.querySelector('.p').classList.remove('show');
    var dm = pane.__r.querySelector('.dim'); if (dm) dm.classList.remove('show');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { if (!paneOpen) pane.style.display = 'none'; }, MOBILE ? 340 : 260);
  }
  /* 탭·세그먼트의 흰 알약을 고른 칸으로 미끄러뜨린다 */
  function moveInd() {
    if (!pane) return; var r = pane.__r;
    var t = r.querySelector('.tabs'), on = t.querySelector('button.on'), ind = t.querySelector('.tab-ind');
    if (on) { ind.style.width = on.offsetWidth + 'px'; ind.style.transform = 'translateX(' + (on.offsetLeft - 4) + 'px)'; }
    r.querySelectorAll('.seg').forEach(function (s) {
      var b = s.querySelector('button.on'), i = s.querySelector('.seg-ind');
      if (b && b.offsetWidth) { i.style.opacity = '1'; i.style.width = b.offsetWidth + 'px'; i.style.transform = 'translateX(' + (b.offsetLeft - 3) + 'px)'; }
      else if (!b) i.style.opacity = '0';
    });
  }
  function fillRange(el) { var mn = +el.min, mx = +el.max; el.style.setProperty('--p', ((+el.value - mn) / (mx - mn || 1) * 100) + '%'); }
  var accOpen = (skinCfg.ui && skinCfg.ui.acc) || { shape: true, color: false, narr: false, size: false, fontf: true, typo: true };
  var memOpen = '';   /* 수정 칸이 열린 멤버 */
  var ICON = {
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>'
  };
  function mchip(k, label) { return '<label class="chip"><span class="sw-c"><input type="color" data-k="' + k + '"></span><span class="chip-t"><b>' + label + '</b><em data-v="' + k + '"></em></span></label>'; }
  function fontOpts(list) { return list.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.name) + '</option>'; }).join(''); }

  function openPane() {
    if (pane) { showPane(); syncPane(); return; }
    pane = document.createElement('div');
    pane.style.cssText = MOBILE ? 'all:initial;position:fixed;inset:0;z-index:2147483645;display:none'
      : 'all:initial;position:fixed;right:14px;top:56px;z-index:2147483645;display:none';   /* 머리말 아이콘 바로 아래에서 열림 */
    var r = pane.attachShadow({ mode: 'open' });
    r.innerHTML = '<style>' + CSS + '</style>'
      + (MOBILE ? '<div class="dim"></div>' : '')
      + '<div class="p">' + (MOBILE ? '<div class="grab"></div>' : '')
      + '<div class="hd"><span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg></span>'
      + '<span class="ttl"><b>관리자 창</b><small>이 브라우저의 ' + SL + '에만 적용돼요</small></span>'
      + '<button class="x" type="button" aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
      + '<div class="tabs"><i class="tab-ind"></i><button type="button" data-t="cut">발췌</button><button type="button" data-t="bubble">말풍선</button><button type="button" data-t="mem">멤버</button><button type="button" data-t="font">글꼴</button><button type="button" data-t="bg">배경</button><button type="button" data-t="cmp">입력창</button><button type="button" data-t="tab">탭</button></div>'
      + '<div class="bd">'
      /* 발췌 */
      + '<div class="sec" data-s="cut">'
      + '<div class="room"><span class="room-dot" id="roomDot"></span><span class="room-t"><small>지금 채팅방</small><b id="roomName"></b></span></div>'
      + '<label class="hero" id="heroAll"><span class="it-l"><b>모든 채팅방 같은 설정</b><small id="allDesc"></small></span><input type="checkbox" class="sw" id="allSame"></label>'
      + '<div class="card">' + tog('sendLook', '발췌할 때 꾸민 모양 그대로', '발췌기 모양으로 보기를 켰을 때, 꾸민 설정을 발췌기에 같이 넘겨요') + '</div>'
      + '<div class="hint" id="roomCount" style="margin-top:10px"></div>'
      + '<div class="hint">멤버(인장·별명·색)는 모든 채팅방이 함께 써요.</div>'
      + lbl('설정 옮기기') + '<div class="card" style="padding:12px 14px">'
      + '<div class="row"><button type="button" class="btn grow" id="expFile">파일로 내보내기</button><button type="button" class="btn grow" id="expCopy">코드 복사</button></div>'
      + '<div class="row" style="margin-top:6px"><button type="button" class="btn grow" id="impFile">파일 불러오기</button><button type="button" class="btn grow" id="impPaste">코드 붙여넣기</button></div>'
      + '<div id="impBox" style="display:none;margin-top:8px"><textarea id="impText" placeholder="복사한 설정 코드를 여기에 붙여 넣어 주세요"></textarea>'
      + '<div class="row" style="margin-top:6px"><button type="button" class="btn ghost grow" id="impCancel">취소</button><button type="button" class="btn dark grow" id="impGo">불러오기</button></div></div>'
      + '<input type="file" id="impInput" accept=".json,application/json,text/plain" hidden>'
      + '<div class="hint" id="ioMsg">모든 채팅방 설정·멤버·인장·배경 사진까지 한 번에 담겨요. 다른 기기(폰·PC)나 브라우저에서 불러오면 똑같이 꾸며져요.</div></div>'
      + '</div>'
      /* 말풍선 */
      + '<div class="sec" data-s="bubble">'
      + '<label class="hero" id="heroQ"><span class="it-l"><b>발췌기 모양으로 보기</b><small>대사는 인장 + 말풍선, 지문은 글로</small></span><input type="checkbox" class="sw" id="qon"></label>'
      + '<div id="qbody">'
      + acc('shape', '모드 · 모양', lbl('모드') + seg('mode', [['normal', '일반'], ['messenger', '메신저'], ['log', '로그'], ['script', '대본']].filter(function (x) { return !(SITE.noMessenger && x[0] === 'messenger'); }))
          /* 모드를 고르면 그 모드의 세부 설정이 아래로 펼쳐진다 */
          + '<div class="mdet" data-m="normal messenger"><div class="acc-in"><div class="mdet-pad">'
          + '<div class="hint" id="msgHint" style="display:none;margin-top:0">멤버 탭에서 <b>사람 아이콘</b>을 누른 멤버가 내(페르소나) 말풍선으로 오른쪽에 떠요. 내 말풍선 색은 [색]에서 바꿔요.</div>'
          + lbl('말풍선 테마') + seg('btheme', [['default', '기본'], ['corner', '모서리'], ['card', '카드'], ['quote', '인용구']])
          + '<div id="tailWrap" style="margin-top:4px">' + tog('tail', '말풍선 꼬리') + '</div>'
          + '</div></div></div>'
          + '<div class="mdet" data-m="log"><div class="acc-in"><div class="mdet-pad"><div class="hint" style="margin-top:0">인장 + 이름 아래에 글이 말풍선 없이 이어져요. 글자 색은 [색]의 대사 글자 색을 따라요.</div></div></div></div>'
          + '<div class="mdet" data-m="script"><div class="acc-in"><div class="mdet-pad">'
          + lbl('이름 / 대사 간격 기준') + seg('scGapMode', [['column', '대사 시작선 맞춤'], ['end', '이름 끝 기준']])
          + range('scGap', '이름과 대사 사이', 0, 60, 1)
          + '<div id="scAlignWrap">' + lbl('이름 위치') + seg('scNameAlign', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']]) + '</div>'
          + '<div class="hint">이름 칸은 이 채팅에 나오는 이름 중 가장 긴 것에 맞춰요.</div>'
          + '<div style="margin-top:8px">' + tog('scSep', '이름 / 대사 구분선 |') + '<div id="scSepBoldWrap">' + tog('scSepBold', '구분선 굵게') + '</div>' + tog('scNarrIndent', '지문 시작을 대사 시작에 맞춤') + '</div>'
          + '</div></div></div>'
          + tog('hideNames', '이름 숨기기', '말풍선·대사 위의 이름을 안 보이게 해요') + tog('nameBold', '이름 굵게') + tog('stripQ', '" " · 「」 삭제', '대사(말풍선)에서만 따옴표 기호를 지워요. 지문은 그대로'))
      + acc('color', '색', '<div class="chips"><span id="bubbleWrap">' + chip('bubble', '말풍선') + '</span>' + chip('text', '대사 글자') + chip('narr', '지문 글자')
          + '<span id="myWrap1">' + chip('myBubble', '내 말풍선') + '</span><span id="myWrap2">' + chip('myText', '내 글자') + '</span>'
          + '<span id="cardWrap">' + chip('cardLine', '카드 테두리') + '</span></div>'
          + lbl('구간 글자 색') + '<div class="pair"><input type="checkbox" class="sw" id="parenOn">' + chip('paren', '( ) 안') + '</div>'
          + '<div class="pair"><input type="checkbox" class="sw" id="dqOn">' + chip('dq', '" " 안') + '</div>')
      + acc('narr', '지문', tog('indent', '지문 들여쓰기', '문단 첫 줄을 한 칸 들여 써요'))
      + acc('align', '정렬', lbl('지문') + seg('narrAlign', [['justify', '양쪽'], ['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']])
          + lbl('말풍선 안 글') + seg('bubAlign', [['justify', '양쪽'], ['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']])
          + '<div id="rowAlignWrap">' + lbl('말풍선 위치') + seg('rowAlign', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']]) + '</div>')
      + acc('shadow', '그림자',
          tog('tsOn', '글자 그림자')
          + '<div class="mdet" id="tsBox"><div class="acc-in"><div class="mdet-pad" style="padding-bottom:6px">'
          + chip('tsColor', '그림자 색') + range('tsBlur', '번짐', 0, 20, 1) + range('tsX', '가로', -12, 12, 1) + range('tsY', '세로', -12, 12, 1) + range('tsOp', '진하기', 0, 100, 1)
          + tog('tsBubOff', '말풍선 글자엔 빼기', '지문에만 그림자를 넣어요')
          + '</div></div></div>'
          + tog('bsOn', '말풍선 그림자')
          + '<div class="mdet" id="bsBox"><div class="acc-in"><div class="mdet-pad">'
          + chip('bsColor', '그림자 색') + range('bsBlur', '번짐', 0, 20, 1) + range('bsX', '가로', -12, 12, 1) + range('bsY', '세로', -12, 12, 1) + range('bsOp', '진하기', 0, 100, 1)
          + '<div class="hint">말풍선과 꼬리를 한 덩어리로 보고 그림자를 하나만 넣어요. 인장에도 같이 들어가요.</div>'
          + '</div></div></div>')
      + acc('size', '말풍선 편집', range('radius', '모서리 둥글기', 0, 30, 1) + range('bpx', '안쪽 여백 (좌우)', 4, 30, 1) + range('bpy', '안쪽 여백 (위아래)', 2, 24, 1))
      + '</div></div>'
      /* 멤버 */
      + '<div class="sec" data-s="mem">' + lbl('인장 모양') + seg('shape', [['circle', '동그라미'], ['rounded', '둥근 네모'], ['square', '네모']])
      + range('avSize', '인장 크기', 24, 80, 1) + lbl('멤버') + '<div class="row" style="margin-bottom:8px"><input type="text" id="newMem" class="grow" maxlength="24" placeholder="이름 직접 추가 (예: 로미오)"><button type="button" class="btn dark" id="addMem">추가</button></div>'
      + '<div class="hint" style="margin:-2px 0 6px">추가한 이름으로 시작하는 줄(이름｜"…", 이름: "…", 이름 "…")은 말풍선이 돼요.<br>동그라미: 인장 넣기 · 사람: 페르소나(나) · 연필: 별명·색 수정</div><div id="sps"></div>'
      + '<input id="avfile" type="file" accept="image/*" hidden></div>'
      /* 글꼴 */
      + '<div class="sec" data-s="font">'
      + acc('fontf', '글꼴', lbl('본문') + '<select id="font">' + fontOpts(FONTS) + '</select>'
          + '<input id="custom" type="text" placeholder="예) 나눔스퀘어, KoPub돋움체" style="margin-top:6px;display:none">'
          + lbl('글자 굵기') + '<select id="fw"><option value="">' + SL + ' 기본</option><option value="300">얇게 (300)</option><option value="400">보통 (400) · 발췌기</option><option value="500">조금 굵게 (500)</option><option value="600">굵게 (600)</option></select>'
          + lbl('일본어 글씨체') + '<select id="fontJa">' + fontOpts(FONTS_JA) + '</select>'
          + lbl('중국어 글씨체') + '<select id="fontZh">' + fontOpts(FONTS_ZH) + '</select>')
      + acc('typo', '크기 · 간격', range('fs', '글자 크기', 12, 24, 0.5) + range('lh', '줄 간격', 1.2, 2.4, 0.05) + range('ls', '자간', -2, 3, 0.1) + range('ws', '장평', 70, 130, 1) + range('nameSize', '이름 크기', 10, 20, 0.5) + range('rowGap', '지문과 말풍선 사이', 0, 60, 1)
          + '<button type="button" class="btn" id="typoReset" style="width:100%;margin-top:14px">' + SL + ' 기본으로</button>')
      + '</div>'
      /* 배경 */
      + '<div class="sec" data-s="bg">' + lbl('배경 종류')
      + '<div class="tiles" id="bgTiles">'
      + '<button type="button" class="tile" data-v="none"><i class="none"></i>기본</button>'
      + '<button type="button" class="tile" data-v="color"><i id="tColor"></i>색상</button>'
      + '<button type="button" class="tile" data-v="grad"><i id="tGrad"></i>그라데이션</button>'
      + '<button type="button" class="tile" data-v="image"><i id="tImg"></i>이미지</button></div>'
      + '<div class="bgp" data-b="none"><div class="hint" style="margin-top:12px">' + SL + ' 원래 배경이에요.</div></div>'
      + '<div class="bgp" data-b="color">' + lbl('색') + chip('bgColor', '배경 색') + '<div class="swatches" id="solidSw">' + SOLIDS.map(function (c) { return '<button type="button" class="swatch" data-c="' + c + '" style="background:' + c + '"></button>'; }).join('') + '</div></div>'
      + '<div class="bgp" data-b="grad">' + lbl('미리 보기') + '<div class="gview" id="gview"><i id="gdir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></i></div>'
      + '<div class="chips" style="margin-top:8px">' + chip('g1', '시작 색') + chip('g2', '끝 색') + '</div>'
      + range('gAngle', '방향', 0, 360, 5)
      + lbl('추천') + '<div class="swatches" id="gradSw">' + GRADS.map(function (g, i) { return '<button type="button" class="swatch" data-i="' + i + '" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ')"></button>'; }).join('') + '</div></div>'
      + '<div class="bgp" data-b="image">' + lbl('이미지') + '<div class="th" id="th"></div>'
      + '<div class="row" style="margin-top:8px"><button type="button" class="btn grow" id="pick">이미지 고르기</button><button type="button" class="btn" id="clr">지우기</button><input id="file" type="file" accept="image/*" hidden></div>'
      + range('op', '진하기', 0, 100, 1) + range('bgBlur', '흐림 (블러)', 0, 30, 1)
      + '<div style="margin-top:12px">' + tog('ovOn', '사진 위 오버레이', '사진 위에 색을 한 겹 덮어요') + '</div>'
      + '<div class="mdet" id="ovBox"><div class="acc-in"><div class="mdet-pad" style="padding-top:2px">' + seg('ovType', [['solid', '단색'], ['grad', '그라데이션']]) + '<div style="margin-top:8px">' + chip('ovColor', '오버레이 색') + '</div>' + range('ovOp', '진하기', 0, 100, 1) + '<div id="ovAngleWrap">' + range('ovAngle', '방향', 0, 360, 5) + '<div class="hint">고른 색이 한쪽에서 시작해 반대쪽으로 사라져요.</div></div></div></div></div>'
      + '<div class="hint">채팅 글 뒤에 깔려요. 글자와 버튼은 그대로예요.</div></div>'
      + '</div>'
      /* 입력창 */
      + '<div class="sec" data-s="cmp">'
      + '<div class="cmpv" id="cmpv"><span class="cmpv-t" id="cmpvT">메시지를 입력하세요...</span><span class="cmpv-s" id="cmpvS"><svg viewBox="0 0 33 33"><rect x="0.5" y="0.16" width="32" height="32" rx="9"/><path d="M11.58 22.02c-.26.1-.5.08-.73-.07-.23-.15-.35-.36-.35-.65v-2.89c0-.18.05-.34.15-.48.1-.14.25-.23.43-.27l5.62-1.4-5.62-1.39c-.18-.04-.32-.13-.43-.27-.1-.14-.15-.3-.15-.48v-2.89c0-.28.12-.5.35-.65.23-.15.47-.17.73-.07l11.93 5.04c.32.14.48.38.48.72s-.16.57-.48.72l-11.93 5.04z"/></svg></span></div>'
      + lbl('안내문 글귀') + '<div class="row"><input type="text" id="cmpPhText" class="grow" maxlength="80" placeholder="비우면 ' + SL + ' 원래 글귀"><button type="button" class="btn" id="cmpPhClr">원래대로</button></div>'
      + lbl('입력 상자') + '<div class="chips">' + chip('cmpBg', '상자') + chip('cmpLine', '테두리') + chip('cmpText', '글자') + chip('cmpPh', '안내문') + '</div>'
      + range('cmpOp', '상자 불투명도', 0, 100, 1) + tog('cmpBlur', '상자 뒤 흐리게', '투명하게 했을 때 뒤 배경을 흐려서 글씨가 잘 보이게')
      + lbl('전송 버튼') + '<div class="chips">' + chip('sendBg', '버튼') + chip('sendArrow', '화살표') + '</div>'
      + lbl('전송 버튼 이미지') + '<div class="row"><button type="button" class="fav" id="sendPick"></button><span class="grow hint" style="margin:0">정사각형으로 잘라서 버튼 자리에 넣어요. 배경이 투명한 PNG가 잘 어울려요.</span></div>'
      + '<div class="row" style="margin-top:8px"><button type="button" class="btn grow" id="sendPick2">이미지 고르기</button><button type="button" class="btn" id="sendClr">원래대로</button></div>'
      + '<input id="sendfile" type="file" accept="image/*" hidden>'
      + '<button type="button" class="btn ghost" id="cmpReset" style="width:100%;margin-top:12px">입력창 색 모두 ' + SL + ' 기본으로</button>'
      + '</div>'
      /* 탭 */
      + '<div class="sec" data-s="tab">'
      + '<div class="tabprev"><span class="tp-ic" id="tpIc"></span><span class="tp-t" id="tpT"></span><span class="tp-x">×</span></div>'
      + lbl('탭 이름') + '<div class="row"><input type="text" id="tabTitle" class="grow" placeholder="비우면 ' + SL + ' 원래 이름"><button type="button" class="btn" id="tabTitleClr">원래대로</button></div>'
      + lbl('파비콘') + '<div class="row"><button type="button" class="fav" id="favPick"></button><span class="grow hint" style="margin:0">정사각형으로 잘라서 넣어요. 작게 보이니 단순한 그림이 잘 보여요.</span></div>'
      + '<div class="row" style="margin-top:8px"><button type="button" class="btn grow" id="favPick2">이미지 고르기</button><button type="button" class="btn" id="favClr">원래대로</button></div>'
      + '<input id="favfile" type="file" accept="image/*" hidden></div>'
      + '</div></div>';
    document.documentElement.appendChild(pane);
    pane.__r = r;
    var $ = function (id) { return r.getElementById(id); };
    function set(k, v, kind) {
      skinCfg[k] = v; skinSave();
      if (kind === 'bg') applyBg();
      else if (kind === 'font') { applyFont(); rerender(); }
      else if (kind !== 'none') rerender();
      syncPane();
    }
    r.querySelector('.x').addEventListener('click', hidePane);
    if (MOBILE) r.querySelector('.dim').addEventListener('click', hidePane);
    r.querySelectorAll('.tabs button').forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-t'); syncPane(); }); });
    r.querySelectorAll('.acc-h').forEach(function (h) {
      h.addEventListener('click', function () {
        var a = h.parentNode, id = a.getAttribute('data-acc');
        accOpen[id] = !a.classList.contains('open'); a.classList.toggle('open', accOpen[id]);
        skinCfg.ui = { acc: accOpen }; skinSave();
        if (accOpen[id]) setTimeout(moveInd, 30);
      });
    });
    r.addEventListener('input', function (e) {
      var el = e.target;
      if (el.type === 'range') fillRange(el);
      if (el.type === 'color' && el.parentNode.classList.contains('sw-c')) el.parentNode.style.background = el.value;
    });
    /* 말풍선 */
    $('qon').addEventListener('change', function (e) { set('quote', e.target.checked); });
    $('allSame').addEventListener('change', function (e) {
      var same = e.target.checked;
      if (same && roomOwn() && !confirm('이 채팅방만의 설정을 지우고 모든 채팅방 설정을 따를까요?')) { e.target.checked = false; return; }
      setRoomOwn(!same);
    });
    $('sendLook').addEventListener('change', function (e) { set('sendLook', e.target.checked, 'none'); });
    function say(t) { $('ioMsg').textContent = t; }
    $('expFile').addEventListener('click', function () {
      say('담는 중…');
      exportData().then(function (d) {
        var blob = new Blob([JSON.stringify(d)], { type: 'application/json' }), u = URL.createObjectURL(blob), a = document.createElement('a');
        var dt = new Date(), pad = function (n) { return (n < 10 ? '0' : '') + n; };
        a.href = u; a.download = 'moko-rp-' + dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate()) + '.json';
        document.documentElement.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
        say('파일로 내보냈어요. 다른 기기에서 [파일 불러오기]로 열면 돼요.');
      });
    });
    $('expCopy').addEventListener('click', function () {
      say('담는 중…');
      exportData().then(function (d) {
        var code = 'MOKO1:' + JSON.stringify(d);
        var ok = function () { say('코드를 복사했어요 (' + Math.round(code.length / 1024) + 'KB). 다른 기기에서 [코드 붙여넣기]에 넣어 주세요.'); };
        var fallback = function () { var ta = $('impText'); $('impBox').style.display = ''; ta.value = code; ta.select(); try { document.execCommand('copy'); ok(); } catch (_) { say('자동 복사가 막혀서 아래 칸에 코드를 띄웠어요. 직접 복사해 주세요.'); } };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(ok, fallback); else fallback();
      });
    });
    $('impFile').addEventListener('click', function () { $('impInput').click(); });
    $('impInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      f.text().then(function (t) { doImport(t); });
    });
    $('impPaste').addEventListener('click', function () { $('impBox').style.display = ''; $('impText').value = ''; $('impText').focus(); });
    $('impCancel').addEventListener('click', function () { $('impBox').style.display = 'none'; });
    $('impGo').addEventListener('click', function () { doImport($('impText').value); });
    function doImport(t) {
      var d = null;
      try { d = JSON.parse(String(t || '').trim().replace(/^MOKO1:/, '')); } catch (_) {}
      if (!d || (d.app !== 'moko-rp' && d.app !== 'moko-teapot')) { say('설정 코드가 아니에요. 내보낸 파일이나 코드를 그대로 넣어 주세요.'); return; }
      if (!confirm('지금 이 브라우저의 설정을 불러온 설정으로 바꿀까요? (지금 설정은 사라져요)')) return;
      say('불러오는 중…');
      importData(d).then(function () { $('impBox').style.display = 'none'; say('불러왔어요!'); }, function () { say('불러오다 문제가 생겼어요. 저장 공간이 부족할 수 있어요.'); });
    }
    ['mode', 'btheme', 'shape', 'narrAlign', 'bubAlign', 'rowAlign', 'scGapMode', 'scNameAlign'].forEach(function (k) {
      $(k).addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) set(k, b.getAttribute('data-v')); });
    });
    ['tail', 'parenOn', 'dqOn', 'indent', 'nameBold', 'stripQ', 'hideNames', 'scSep', 'scSepBold', 'scNarrIndent'].forEach(function (k) { $(k).addEventListener('change', function (e) { set(k, e.target.checked); }); });
    ['bubble', 'text', 'narr', 'cardLine', 'paren', 'dq', 'myBubble', 'myText'].forEach(function (k) {
      $(k).addEventListener('input', function (e) { skinCfg[k] = e.target.value.toUpperCase(); skinSave(); $(k + 'V').textContent = skinCfg[k]; rerender(); });
    });
    ['radius', 'bpx', 'bpy'].forEach(function (k) {
      $(k).addEventListener('input', function (e) { skinCfg[k] = Number(e.target.value); skinSave(); $(k + 'V').textContent = skinCfg[k] + 'px'; quoteCss(); });
    });
    ['tsOn', 'tsBubOff', 'bsOn'].forEach(function (k) { $(k).addEventListener('change', function (e) { skinCfg[k] = e.target.checked; skinSave(); quoteCss(); syncPane(); }); });
    ['tsColor', 'bsColor'].forEach(function (k) { $(k).addEventListener('input', function (e) { skinCfg[k] = e.target.value.toUpperCase(); skinSave(); $(k + 'V').textContent = skinCfg[k]; quoteCss(); }); });
    [['tsBlur', 'px'], ['tsX', 'px'], ['tsY', 'px'], ['tsOp', '%'], ['bsBlur', 'px'], ['bsX', 'px'], ['bsY', 'px'], ['bsOp', '%']].forEach(function (x) {
      $(x[0]).addEventListener('input', function (e) { skinCfg[x[0]] = Number(e.target.value); skinSave(); $(x[0] + 'V').textContent = skinCfg[x[0]] + x[1]; quoteCss(); });
    });
    ['scGap', 'rowGap'].forEach(function (k) {
      $(k).addEventListener('input', function (e) { skinCfg[k] = Number(e.target.value); skinSave(); $(k + 'V').textContent = skinCfg[k] + 'px'; if (k === 'rowGap') scanQuotes(); else quoteCss(); });
    });
    /* 멤버 */
    var avFor = '';
    $('sps').addEventListener('click', function (e) {
      var t = e.target.closest('[data-act]'); if (!t) return;
      var n = t.closest('.mem').getAttribute('data-n'), act = t.getAttribute('data-act');
      if (act === 'av') { avFor = n; $('avfile').click(); return; }
      if (act === 'avdel') { delete avatars[n]; jsave(AV_KEY, avatars); rerender(); syncPane(); return; }
      if (act === 'me') { rmToggle('me', n, !isMe(n)); rerender(); syncPane(); return; }
      if (act === 'edit') {
        memOpen = memOpen === n ? '' : n;
        $('sps').querySelectorAll('.mem').forEach(function (b) { var on = b.getAttribute('data-n') === memOpen; b.classList.toggle('open', on); b.querySelector('[data-act=edit]').classList.toggle('on', on); });
        return;
      }
      if (act === 'del') { if (!confirm(n + ' 멤버를 이 채팅방 목록에서 뺄까요? (인장·색·별명은 지워져요)')) return; rmToggle('added', n, false); rmToggle('me', n, false); delete skinCfg.names[n]; delete avatars[n]; skinSave(); jsave(AV_KEY, avatars); memOpen = ''; rerender(); syncPane(); return; }
      if (act === 'reset') { delete skinCfg.names[n]; skinSave(); rerender(); syncMembers(true); return; }
    });
    $('sps').addEventListener('input', function (e) {
      var t = e.target, box = t.closest('.mem'); if (!box) return;
      var n = box.getAttribute('data-n'), k = t.getAttribute('data-k'); if (!k) return;
      if (k === 'hlOn') {
        var hc = box.querySelector('input[data-k="hl"]').value.toUpperCase();
        memSet(n, { hl: t.checked ? hc : '' }); box.querySelector('[data-v="hl"]').textContent = t.checked ? hc : '없음';
        rerender(); return;
      }
      if (t.type === 'color') {
        var patch = {}; patch[k] = t.value.toUpperCase(); memSet(n, patch);
        if (k === 'hl') { var ho = box.querySelector('input[data-k="hlOn"]'); if (ho) ho.checked = true; }
        var v = box.querySelector('[data-v="' + k + '"]'); if (v) v.textContent = t.value.toUpperCase();
        if (k === 'color') { box.querySelector('.nm b').style.color = t.value; var av = box.querySelector('.av'); if (av && !avatars[n]) av.style.backgroundColor = t.value; }
      } else if (k === 'aliases') {
        memSet(n, { aliases: t.value.slice(0, 200) });
        var o = box.querySelector('.nm small'); if (o) o.textContent = aliasList(n).join(' · ');
      }
      rerender();
    });
    function addMember() {
      var n = String($('newMem').value || '').replace(/[｜|:：]/g, '').trim().slice(0, 24); if (!n) return;
      rmToggle('added', n, true);
      $('newMem').value = ''; memOpen = n; rerender(); syncPane();
    }
    $('addMem').addEventListener('click', addMember);
    $('newMem').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addMember(); } });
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
    $('font').addEventListener('change', function (e) {
      /* 프리텐다드는 사이트도 쓰는 글꼴이라 글꼴만 바꾸면 티가 안 난다. 발췌기 기본 글자 간격(자간 -0.5px · 줄 간격 1.55)을 같이 맞춘다.
         이미 크기·간격을 직접 만졌으면 그대로 둔다. */
      if (e.target.value === 'pretendard' && !skinCfg.typoOn) { skinCfg.typoOn = true; skinCfg.fs = 16; skinCfg.lh = 1.55; skinCfg.ls = -0.5; }
      if (e.target.value === 'pretendard' && !skinCfg.fw) skinCfg.fw = '400';   /* 발췌기 굵기 */
      set('font', e.target.value, 'font');
    });
    $('fw').addEventListener('change', function (e) { set('fw', e.target.value, 'font'); });
    $('fontJa').addEventListener('change', function (e) { set('fontJa', e.target.value, 'font'); });
    $('fontZh').addEventListener('change', function (e) { set('fontZh', e.target.value, 'font'); });
    $('custom').addEventListener('input', function (e) { skinCfg.custom = e.target.value; skinSave(); applyFont(); });
    $('ws').addEventListener('input', function (e) { skinCfg.ws = Number(e.target.value); skinSave(); $('wsV').textContent = skinCfg.ws + '%'; quoteCss(); scanQuotes(); fitAll(); });
    [['fs', 'px'], ['lh', ''], ['ls', 'px'], ['nameSize', 'px']].forEach(function (x) {
      var k = x[0];
      $(k).addEventListener('input', function (e) {
        skinCfg[k] = Number(e.target.value); if (k !== 'nameSize') skinCfg.typoOn = true; skinSave();
        $(k + 'V').textContent = skinCfg[k] + x[1]; applyFont(); quoteCss();
      });
    });
    $('typoReset').addEventListener('click', function () { skinCfg.typoOn = false; skinCfg.ws = 100; skinCfg.fs = DEF.fs; skinCfg.lh = DEF.lh; skinCfg.ls = DEF.ls; skinCfg.nameSize = DEF.nameSize; skinSave(); applyFont(); rerender(); syncPane(); });
    /* 배경 */
    $('bgTiles').addEventListener('click', function (e) {
      var b = e.target.closest('.tile'); if (!b) return;
      var v = b.getAttribute('data-v');
      if (v === 'color' && !HEX.test(skinCfg.bgColor || '')) skinCfg.bgColor = '#F4F4F2';
      if (v === 'image' && !bgUrl) { skinCfg.bgMode = 'image'; skinSave(); syncPane(); $('file').click(); return; }
      set('bgMode', v, 'bg');
    });
    $('bgColor').addEventListener('input', function (e) { skinCfg.bgColor = e.target.value.toUpperCase(); skinCfg.bgMode = 'color'; skinSave(); applyBg(); syncBgPreview(); });
    $('solidSw').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (b) { skinCfg.bgColor = b.getAttribute('data-c'); set('bgMode', 'color', 'bg'); } });
    ['g1', 'g2'].forEach(function (k) { $(k).addEventListener('input', function (e) { skinCfg[k] = e.target.value.toUpperCase(); skinSave(); applyBg(); syncBgPreview(); }); });
    $('gAngle').addEventListener('input', function (e) { skinCfg.gAngle = Number(e.target.value); skinSave(); applyBg(); syncBgPreview(); });
    $('gradSw').addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (!b) return; var g = GRADS[+b.getAttribute('data-i')]; skinCfg.g1 = g[0]; skinCfg.g2 = g[1]; set('bgMode', 'grad', 'bg'); });
    $('th').addEventListener('click', function () { $('file').click(); });
    $('pick').addEventListener('click', function () { $('file').click(); });
    $('file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      bgSet(f).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = URL.createObjectURL(f); skinCfg.bgMode = 'image'; skinSave(); applyBg(); syncPane(); });
    });
    $('clr').addEventListener('click', function () { bgSet(null).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = ''; applyBg(); syncPane(); }); });
    $('op').addEventListener('input', function (e) { skinCfg.op = Number(e.target.value); skinSave(); applyBg(); $('opV').textContent = skinCfg.op + '%'; });
    [['bgBlur', 'px'], ['ovOp', '%'], ['ovAngle', '°']].forEach(function (x) { $(x[0]).addEventListener('input', function (e) { skinCfg[x[0]] = Number(e.target.value); skinSave(); applyBg(); bgDataFor = ''; $(x[0] + 'V').textContent = skinCfg[x[0]] + x[1]; }); });
    $('ovType').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; skinCfg.ovType = b.getAttribute('data-v'); skinSave(); applyBg(); syncPane(); });
    $('avSize').addEventListener('input', function (e) { skinCfg.avSize = Number(e.target.value); skinSave(); $('avSizeV').textContent = skinCfg.avSize + 'px'; quoteCss(); });
    $('cmpOp').addEventListener('input', function (e) { skinCfg.cmpOp = Number(e.target.value); skinSave(); $('cmpOpV').textContent = skinCfg.cmpOp + '%'; applyComposer(); });
    $('cmpBlur').addEventListener('change', function (e) { skinCfg.cmpBlur = e.target.checked; skinSave(); applyComposer(); });
    $('ovOn').addEventListener('change', function (e) { skinCfg.ovOn = e.target.checked; skinSave(); applyBg(); syncPane(); });
    $('ovColor').addEventListener('input', function (e) { skinCfg.ovColor = e.target.value.toUpperCase(); skinSave(); applyBg(); $('ovColorV').textContent = skinCfg.ovColor; });
    /* 탭 */
    $('tabTitle').addEventListener('input', function (e) { skinCfg.tabTitle = e.target.value.slice(0, 120); skinSave(); tabPauseUntil = 0; applyTab(); syncTabPreview(); });
    $('tabTitleClr').addEventListener('click', function () { skinCfg.tabTitle = ''; skinSave(); applyTab(); syncPane(); });
    function pickFav() { $('favfile').click(); }
    $('favPick').addEventListener('click', pickFav); $('favPick2').addEventListener('click', pickFav);
    $('favfile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      openCrop(f, function (url) {
        var prev = skinCfg.favicon; skinCfg.favicon = url;
        if (!jsave(SKIN_KEY, skinCfg)) { skinCfg.favicon = prev; alert('저장 공간이 부족해요.'); return; }
        applyTab(); syncPane();
      }, { shape: 'square', size: 64, png: true, title: '파비콘 자르기' });
    });
    $('favClr').addEventListener('click', function () { skinCfg.favicon = ''; skinSave(); applyTab(); syncPane(); });
    /* 입력창 */
    Object.keys(CMP_DEF).forEach(function (k) {
      $(k).addEventListener('input', function (e) { skinCfg[k] = e.target.value.toUpperCase(); skinSave(); applyComposer(); syncCmpPreview(); });
    });
    $('cmpPhText').addEventListener('input', function (e) { skinCfg.cmpPhText = e.target.value.slice(0, 80); skinSave(); markComposer(); syncCmpPreview(); });
    $('cmpPhClr').addEventListener('click', function () { skinCfg.cmpPhText = ''; skinSave(); markComposer(); syncPane(); });
    function pickSend() { $('sendfile').click(); }
    $('sendPick').addEventListener('click', pickSend); $('sendPick2').addEventListener('click', pickSend);
    $('sendfile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      openCrop(f, function (url) {
        var prev = skinCfg.sendImg; skinCfg.sendImg = url; skinSave();
        if (skinCfg.sendImg !== url) { skinCfg.sendImg = prev; return; }
        applyComposer(); syncPane();
      }, { shape: 'square', size: 96, png: true, title: '전송 버튼 이미지 자르기' });
    });
    $('sendClr').addEventListener('click', function () { skinCfg.sendImg = ''; skinSave(); applyComposer(); syncPane(); });
    $('cmpReset').addEventListener('click', function () { skinCfg.cmpOp = 100; skinCfg.cmpBlur = false; Object.keys(CMP_DEF).forEach(function (k) { skinCfg[k] = ''; }); skinSave(); applyComposer(); syncPane(); });
    syncPane();
    showPane();
  }
  function gradCss() { return 'linear-gradient(' + num(skinCfg.gAngle, 160, 0, 360) + 'deg,' + hex(skinCfg.g1, DEF.g1) + ',' + hex(skinCfg.g2, DEF.g2) + ')'; }
  function syncBgPreview() {
    if (!pane) return; var r = pane.__r, $ = function (id) { return r.getElementById(id); }, C = skinCfg;
    $('tColor').style.background = hex(C.bgColor, '#F4F4F2');
    $('tGrad').style.background = gradCss();
    $('tImg').style.background = bgUrl ? 'center/cover no-repeat url("' + bgUrl + '")' : '#F3F3F5';
    $('gview').style.background = gradCss();
    $('gdir').style.transform = 'rotate(' + num(C.gAngle, 160, 0, 360) + 'deg)';
    ['bgColor', 'g1', 'g2'].forEach(function (k) { var v = hex(C[k], DEF[k] || '#FFFFFF'); $(k).value = v.toLowerCase(); $(k).parentNode.style.background = v; $(k + 'V').textContent = v.toUpperCase(); });
    $('gAngle').value = String(num(C.gAngle, 160, 0, 360)); $('gAngleV').textContent = num(C.gAngle, 160, 0, 360) + '°'; fillRange($('gAngle'));
  }
  function syncCmpPreview() {
    if (!pane) return; var r = pane.__r, C = skinCfg, g = function (k) { return HEX.test(C[k] || '') ? C[k] : CMP_DEF[k]; };
    var v = r.getElementById('cmpv'); v.style.background = g('cmpBg'); v.style.borderColor = g('cmpLine');
    r.getElementById('cmpvT').style.color = g('cmpPh');
    var ta = document.querySelector('textarea[data-moko-ph]') || document.querySelector('textarea');
    r.getElementById('cmpvT').textContent = C.cmpPhText || (ta && (ta.getAttribute('data-moko-ph') || ta.getAttribute('placeholder'))) || '메시지를 입력하세요...';
    var sb = r.getElementById('cmpvS');
    sb.querySelector('rect').style.fill = g('sendBg'); sb.querySelector('path').style.fill = g('sendArrow');
    sb.style.backgroundImage = C.sendImg ? 'url("' + C.sendImg + '")' : 'none';
    sb.querySelector('svg').style.visibility = C.sendImg ? 'hidden' : '';
  }
  function syncTabPreview() {
    if (!pane) return; var r = pane.__r, $ = function (id) { return r.getElementById(id); };
    var fav = skinCfg.favicon || origFav();
    $('tpIc').style.backgroundImage = fav ? 'url("' + fav + '")' : 'none';
    $('tpT').textContent = skinCfg.tabTitle || origTitle() || document.title;
    $('favPick').style.backgroundImage = skinCfg.favicon ? 'url("' + skinCfg.favicon + '")' : 'none';
    $('favPick').innerHTML = skinCfg.favicon ? '' : ICON.img;
  }
  /* 멤버 목록 (수정 칸 포함). keepOpen: 열린 칸을 다시 그릴 때 애니메이션 없이 */
  function syncMembers(keepOpen) {
    if (!pane) return; var r = pane.__r, C = skinCfg;
    var sp = speakers(), avr = C.shape === 'rounded' ? '12px' : C.shape === 'square' ? '0' : '50%';
    var host = r.getElementById('sps');
    if (!sp.length) { host.innerHTML = '<div class="empty">이 채팅에서 찾은 이름이 아직 없어요.</div>'; return; }
    var baseB = hex(C.bubble, DEF.bubble), baseT = hex(C.text, DEF.text);
    host.innerHTML = sp.map(function (n) {
      var m = mem(n), a = avatars[n], col = nameColor(n), cv = col || baseT, nick = aliasList(n).join(' · ');
      var open = memOpen === n;
      return '<div class="mem' + (open ? ' open' : '') + (isMe(n) ? ' me' : '') + '" data-n="' + esc(n) + '">'
        + '<div class="sp"><div class="av" data-act="av" title="인장 넣기" style="border-radius:' + avr + ';' + (a ? 'background-image:url(' + esc(a) + ')' : 'background-color:' + (col || '#C7C7CC')) + '">' + (a ? '' : esc(initial(dispName(n)))) + '</div>'
        + '<span class="nm"><b style="color:' + cv + '">' + esc(n) + '</b><small>' + esc(nick) + '</small></span>'
        + '<button type="button" class="ic me-ic' + (isMe(n) ? ' on' : '') + '" data-act="me" title="페르소나(나)로 설정">' + ICON.me + '</button>'
        + '<button type="button" class="ic' + (open ? ' on' : '') + '" data-act="edit" title="수정">' + ICON.edit + '</button></div>'
        + '<div class="med"><div class="acc-in"><div class="med-pad">'
        + '<div class="lb" style="margin-top:4px">별명 <span style="font-weight:500;color:#9A9CA3">(쉼표로 여러 개)</span></div><input type="text" data-k="aliases" maxlength="200" placeholder="예: 허니번, Honeybun, 허니" value="' + esc(String(m.aliases || '')) + '">'
        + '<div class="hint" style="margin-top:4px">별명｜"대사" 로 나온 줄도 이 멤버로 알아봐요. 이름은 ' + esc(n) + ' 그대로 보여요.</div>'
        + '<div class="lb">색</div><div class="chips">' + mchip('color', '이름') + mchip('bubble', '말풍선') + mchip('btext', '대사 글자') + mchip('paren', '( ) 안') + mchip('qc', '인용구 선') + '</div>'
        + '<div class="lb">이름 형광펜</div><div class="pair"><input type="checkbox" class="sw" data-k="hlOn"' + (m.hl ? ' checked' : '') + '>' + mchip('hl', '형광펜 색') + '</div>'
        + '<div class="row" style="margin-top:10px"><button type="button" class="btn grow" data-act="av">인장 ' + (a ? '바꾸기' : '넣기') + '</button>' + (a ? '<button type="button" class="btn" data-act="avdel">인장 빼기</button>' : '')
        + '</div>'
        + '<div class="row" style="margin-top:6px"><button type="button" class="btn ghost grow" data-act="reset">색·별명 기본으로</button><button type="button" class="btn ghost" data-act="del" style="color:#D2453B">멤버 지우기</button></div>'
        + '</div></div></div></div>';
    }).join('');
    host.querySelectorAll('.mem').forEach(function (box) {
      var n = box.getAttribute('data-n'), m = mem(n), col = nameColor(n);
      var vals = {
        color: col || baseT,
        bubble: hex(m.bubble, isMe(n) && C.mode === 'messenger' ? hex(C.myBubble, DEF.myBubble) : baseB),
        btext: hex(m.btext, isMe(n) && C.mode === 'messenger' ? hex(C.myText, DEF.myText) : baseT),
        paren: hex(m.paren, hex(C.paren, DEF.paren)),
        qc: hex(m.qc, nameColor(n) || '#424448'),
        hl: hex(m.hl, '#FFF3A3')
      };
      Object.keys(vals).forEach(function (k) {
        var inp = box.querySelector('input[data-k="' + k + '"]'); inp.value = vals[k].toLowerCase(); inp.parentNode.style.background = vals[k];
        var setv = HEX.test(m[k] || '') || (k === 'color' && col);
        box.querySelector('[data-v="' + k + '"]').textContent = setv ? vals[k].toUpperCase() : (k === 'hl' ? '없음' : '기본');
      });
    });
  }
  function syncPane() {
    if (!pane) return; var r = pane.__r, $ = function (id) { return r.getElementById(id); }, C = skinCfg;
    r.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tab); });
    r.querySelectorAll('.sec').forEach(function (s) { var on = s.getAttribute('data-s') === tab; if (s.classList.contains('on') !== on) s.classList.toggle('on', on); });
    r.querySelectorAll('.acc').forEach(function (a) { a.classList.toggle('open', !!accOpen[a.getAttribute('data-acc')]); });
    /* 발췌 */
    var own = roomOwn();
    $('roomName').textContent = curRoom ? (chatRoomName() || '채팅방 이름 불러오는 중…') : '채팅방이 아니에요';
    $('roomDot').classList.toggle('own', own);
    $('allSame').checked = !own; $('heroAll').classList.toggle('on', !own);
    $('heroAll').classList.toggle('dis', !curRoom);
    $('allDesc').textContent = !curRoom ? '채팅방에 들어가면 고를 수 있어요' : own ? '꺼짐 — 이 채팅방만 따로 꾸미는 중이에요' : '켜짐 — 끄면 이 채팅방만 따로 꾸밀 수 있어요';
    $('sendLook').checked = C.sendLook !== false;
    var nOwn = Object.keys(rooms).length;
    $('roomCount').textContent = nOwn ? '따로 꾸민 채팅방: ' + nOwn + '개' : '';
    /* 말풍선 */
    $('qon').checked = !!C.quote; $('heroQ').classList.toggle('on', !!C.quote);
    $('qbody').classList.toggle('dis', !C.quote);
    var AN = { justify: '양쪽', left: '왼쪽', center: '가운데', right: '오른쪽' };
    $('alignS').textContent = '지문 ' + AN[al(C.narrAlign)] + ' · 말풍선 ' + AN[al(C.bubAlign)];
    $('rowAlignWrap').style.display = C.mode === 'normal' ? '' : 'none';
    r.querySelectorAll('.mdet[data-m]').forEach(function (d) { d.classList.toggle('open', d.getAttribute('data-m').split(' ').indexOf(C.mode) >= 0); });
    $('scAlignWrap').style.display = C.scGapMode === 'end' ? 'none' : '';
    $('tsOn').checked = !!C.tsOn; $('tsBubOff').checked = !!C.tsBubOff; $('bsOn').checked = !!C.bsOn;
    $('tsBox').classList.toggle('open', !!C.tsOn); $('bsBox').classList.toggle('open', !!C.bsOn);
    ['tsColor', 'bsColor'].forEach(function (k) { var v = hex(C[k], '#000000'); $(k).value = v.toLowerCase(); $(k).parentNode.style.background = v; $(k + 'V').textContent = v.toUpperCase(); });
    [['tsBlur', 'px', 4], ['tsX', 'px', 0], ['tsY', 'px', 1], ['tsOp', '%', 100], ['bsBlur', 'px', 4], ['bsX', 'px', 0], ['bsY', 'px', 3], ['bsOp', '%', 100]].forEach(function (x) {
      var v = num(C[x[0]], x[2], -100, 100); $(x[0]).value = String(v); $(x[0] + 'V').textContent = v + x[1];
    });
    $('shadowS').textContent = [C.tsOn ? '글자' : '', C.bsOn ? '말풍선' : ''].filter(Boolean).join(' · ');
    ['scGap', 'rowGap'].forEach(function (k) { $(k).value = String(num(C[k], 14, 0, 80)); $(k + 'V').textContent = num(C[k], 14, 0, 80) + 'px'; });
    ['mode', 'btheme', 'shape', 'narrAlign', 'bubAlign', 'rowAlign', 'scGapMode', 'scNameAlign'].forEach(function (k) { r.querySelectorAll('#' + k + ' button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === C[k]); }); });
    var MN = { normal: '일반', messenger: '메신저', log: '로그', script: '대본' }, BN = { 'default': '기본', corner: '모서리', card: '카드', quote: '인용구' };
    var bubbly = C.mode === 'normal' || C.mode === 'messenger';
    $('shapeS').textContent = MN[C.mode] + (bubbly ? ' · ' + BN[C.btheme] : '');
    $('msgHint').style.display = C.mode === 'messenger' ? '' : 'none';
    $('tailWrap').style.display = C.btheme === 'default' ? '' : 'none';
    $('cardWrap').style.display = bubbly && C.btheme === 'card' ? '' : 'none';
    $('bubbleWrap').style.display = bubbly ? '' : 'none';
    $('myWrap1').style.display = $('myWrap2').style.display = C.mode === 'messenger' ? '' : 'none';
    ['tail', 'parenOn', 'dqOn', 'indent', 'stripQ', 'hideNames', 'scSep', 'scNarrIndent'].forEach(function (k) { $(k).checked = !!C[k]; });
    $('scSepBold').checked = C.scSepBold !== false; $('scSepBoldWrap').style.display = C.scSep ? '' : 'none';
    $('nameBold').checked = C.nameBold !== false;
    ['bubble', 'text', 'narr', 'cardLine', 'paren', 'dq', 'myBubble', 'myText'].forEach(function (k) { var v = hex(C[k], DEF[k]); $(k).value = v.toLowerCase(); $(k).parentNode.style.background = v; $(k + 'V').textContent = v.toUpperCase(); });
    $('colorS').innerHTML = ['bubble', 'text', 'narr'].map(function (k) { return '<span style="display:inline-block;width:10px;height:10px;border-radius:50%;margin-left:3px;vertical-align:-1px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12);background:' + hex(C[k], DEF[k]) + '"></span>'; }).join('');
    $('narrS').textContent = C.indent ? '들여쓰기' : '';
    ['radius', 'bpx', 'bpy'].forEach(function (k) { $(k).value = String(C[k]); $(k + 'V').textContent = C[k] + 'px'; });
    $('sizeS').textContent = '모서리 ' + C.radius + 'px · 여백 ' + C.bpx + '/' + C.bpy;
    /* 멤버 */
    syncMembers(true);
    /* 글꼴 */
    $('font').value = C.font || ''; $('fw').value = C.fw || ''; $('fontJa').value = C.fontJa || ''; $('fontZh').value = C.fontZh || '';
    var fo = FONTS.find(function (f) { return f.id === (C.font || ''); });
    $('fontfS').textContent = C.font === 'custom' ? (C.custom || '직접 입력') : (fo ? fo.name : '');
    $('custom').style.display = C.font === 'custom' ? 'block' : 'none';
    if (r.activeElement !== $('custom')) $('custom').value = C.custom || '';
    $('ws').value = String(num(C.ws, 100, 70, 130)); $('wsV').textContent = num(C.ws, 100, 70, 130) + '%';
    [['fs', 'px'], ['lh', ''], ['ls', 'px'], ['nameSize', 'px']].forEach(function (x) { $(x[0]).value = String(C[x[0]]); $(x[0] + 'V').textContent = C[x[0]] + x[1]; });
    $('typoS').textContent = C.typoOn ? C.fs + 'px · ' + C.lh : '' + SL + ' 기본';
    /* 배경 */
    var bm = C.bgMode || 'none';
    r.querySelectorAll('#bgTiles .tile').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-v') === bm); });
    r.querySelectorAll('.bgp').forEach(function (p) { var on = p.getAttribute('data-b') === bm; if (p.classList.contains('on') !== on) p.classList.toggle('on', on); });
    $('th').style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : 'none';
    $('th').innerHTML = bgUrl ? '' : ICON.img + '눌러서 이미지 고르기';
    $('op').value = String(C.op); $('opV').textContent = C.op + '%';
    [['bgBlur', 'px', 0], ['ovOp', '%', 60], ['ovAngle', '°', 180]].forEach(function (x) { var v = num(C[x[0]], x[2], 0, 360); $(x[0]).value = String(v); $(x[0] + 'V').textContent = v + x[1]; });
    $('ovOn').checked = !!C.ovOn; $('ovBox').classList.toggle('open', !!C.ovOn);
    r.querySelectorAll('#ovType button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === (C.ovType === 'solid' ? 'solid' : 'grad')); });
    $('ovAngleWrap').style.display = C.ovType === 'solid' ? 'none' : '';
    $('avSize').value = String(num(C.avSize, 40, 24, 80)); $('avSizeV').textContent = num(C.avSize, 40, 24, 80) + 'px';
    $('cmpOp').value = String(num(C.cmpOp, 100, 0, 100)); $('cmpOpV').textContent = num(C.cmpOp, 100, 0, 100) + '%'; $('cmpBlur').checked = !!C.cmpBlur;
    var ovc = hex(C.ovColor, '#000000'); $('ovColor').value = ovc.toLowerCase(); $('ovColor').parentNode.style.background = ovc; $('ovColorV').textContent = ovc;
    syncBgPreview();
    /* 탭 */
    if (r.activeElement !== $('tabTitle')) $('tabTitle').value = C.tabTitle || '';
    syncTabPreview();
    /* 입력창 */
    Object.keys(CMP_DEF).forEach(function (k) {
      var v = HEX.test(C[k] || '') ? C[k] : CMP_DEF[k];
      $(k).value = v.toLowerCase(); $(k).parentNode.style.background = v; $(k + 'V').textContent = HEX.test(C[k] || '') ? v : '' + SL + ' 기본';
    });
    if (r.activeElement !== $('cmpPhText')) $('cmpPhText').value = C.cmpPhText || '';
    $('sendPick').style.backgroundImage = C.sendImg ? 'url("' + C.sendImg + '")' : 'none';
    $('sendPick').innerHTML = C.sendImg ? '' : ICON.img;
    syncCmpPreview();
    r.querySelectorAll('input[type=range]').forEach(fillRange);
    requestAnimationFrame(moveInd);
  }

  /* --- 브라우저 탭 이름 · 파비콘 --- */
  var titleEl = null, favLink = null, tabBusy = false;
  function origTitle() { var e = document.head && document.head.querySelector('title:not([data-moko-title])'); return e ? e.textContent : ''; }
  /* 티팟도 탭 이름을 계속 다시 쓰면 둘이 끝없이 주고받다 화면이 멈춘다.
     그래서 바로 맞서지 않고 잠깐 뒤에 한 번만 맞추고, 너무 자주 부딪히면 잠시 쉰다. */
  var tabTimer = 0, tabHits = [], tabPauseUntil = 0;
  function queueTab() {
    if (tabTimer || Date.now() < tabPauseUntil) return;
    tabTimer = setTimeout(function () {
      tabTimer = 0;
      var now = Date.now();
      tabHits = tabHits.filter(function (t) { return now - t < 5000; });
      tabHits.push(now);
      if (tabHits.length > 12) { tabPauseUntil = now + 15000; tabHits = []; return; }
      applyTab();
    }, 300);
  }
  function origFav() {
    var l = document.querySelector('link[rel~="icon"]:not([data-moko-fav])');
    return l ? (l.getAttribute('data-moko-href') || l.href) : '';
  }
  function applyTab() {
    if (tabBusy) return; tabBusy = true;
    try {
      var t = String(skinCfg.tabTitle || '');
      /* 티팟의 <title> 은 그대로 두고, 내 <title> 을 머리 맨 앞에 하나 더 둔다.
         탭에는 맨 앞 <title> 이 보이니 티팟이 자기 제목을 고쳐도 서로 부딪히지 않는다. */
      var h = document.head;
      if (t && h) {
        if (!titleEl) { titleEl = document.createElement('title'); titleEl.setAttribute('data-moko-title', ''); }
        if (h.querySelector('title') !== titleEl) h.insertBefore(titleEl, h.firstChild);
        if (titleEl.textContent !== t) titleEl.textContent = t;
      } else if (titleEl) { titleEl.remove(); titleEl = null; }
      var icons = document.querySelectorAll('link[rel~="icon"]:not([data-moko-fav]),link[rel="apple-touch-icon"]');
      if (skinCfg.favicon) {
        /* 티팟 아이콘 주소는 기억해 두고 내 그림으로 바꿔 둔다 (끄면 되돌림) */
        icons.forEach(function (l) { if (!l.hasAttribute('data-moko-href')) l.setAttribute('data-moko-href', l.getAttribute('href') || ''); if (l.getAttribute('href') !== skinCfg.favicon) l.setAttribute('href', skinCfg.favicon); });
        if (!favLink || !favLink.isConnected) { favLink = document.createElement('link'); favLink.rel = 'icon'; favLink.setAttribute('data-moko-fav', ''); (document.head || document.documentElement).appendChild(favLink); }
        if (favLink.getAttribute('href') !== skinCfg.favicon) favLink.setAttribute('href', skinCfg.favicon);
        if (h && h.lastElementChild !== favLink) h.appendChild(favLink);
      } else {
        icons.forEach(function (l) { if (l.hasAttribute('data-moko-href')) { l.setAttribute('href', l.getAttribute('data-moko-href')); l.removeAttribute('data-moko-href'); } });
        if (favLink) { favLink.remove(); favLink = null; }
      }
    } finally { tabBusy = false; }
  }

  /* 관리자 창 꾸미기: PC·폰 모두 (탭 이름·파비콘은 폰에서 안 보이니 탭만 숨김) */
  if (true) {
    bgGet().then(function (b) {
      if (b) bgUrl = URL.createObjectURL(b);
      if (!skinCfg.bgMode) { skinCfg.bgMode = bgUrl ? 'image' : HEX.test(skinCfg.bgColor || '') ? 'color' : 'none'; skinSave(); }   /* 1.5 이전 설정 옮기기 */
      applySkin();
    });
    placeHeaderBtn();   /* PC·폰 모두 머리말 톱니바퀴 옆 아이콘 */
    try { if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('관리자 창 (발췌·말풍선·멤버·글꼴·배경·탭)', openPane); } catch (_) {}
    applyTab();
    /* 티팟이 페이지를 옮길 때 탭 이름·아이콘을 다시 써 넣으니, 머리 부분이 바뀌면 다시 맞춘다 */
    if (document.head) new MutationObserver(function () { if (!tabBusy && (skinCfg.tabTitle || skinCfg.favicon)) queueTab(); }).observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href'] });
    window.addEventListener('focus', function () { if (paneOpen) syncPane(); });
    setInterval(watchRoom, 600);
    try { document.fonts && document.fonts.addEventListener('loadingdone', function () { if (skinCfg.quote && skinCfg.mode === 'script') { nameCol = 0; scanQuotes(); } }); } catch (_) {}   /* 티팟은 채팅방을 옮겨도 새로고침하지 않아서 주소를 지켜본다 */
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && paneOpen) hidePane(); });
    window.__mokoRpSkin = openPane;
    var skinTimer = 0;
    /* 사이트가 글 문단을 통째로 새로 그리면(엘린은 몇 초마다) 다음 화면이 그려지기 전에 바로 다시 입힌다 — 안 그러면 원래 글이 잠깐 보였다 사라진다 */
    new MutationObserver(function (list) {
      if (!skinCfg.quote) return;
      var rt = chatRoot(); if (!rt) return;
      for (var i = 0; i < list.length; i++) {
        var m = list[i]; if (m.type !== 'childList' || !rt.contains(m.target) || (m.target.closest && m.target.closest('.moko-r'))) continue;
        var hit = false;
        m.removedNodes.forEach(function (n) { if (n.nodeType === 1 && (n.classList.contains('moko-r') || (n.querySelector && n.querySelector('.moko-r')))) hit = true; });
        m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && !n.classList.contains('moko-r') && (n.tagName === 'P' || n.tagName === 'SPAN' || (n.querySelector && n.querySelector('p')))) hit = true; });
        if (hit) { if (quoteTimer) { clearTimeout(quoteTimer); quoteTimer = 0; } scanQuotes(); return; }
      }
    }).observe(document.body || document.documentElement, { childList: true, subtree: true });
    new MutationObserver(function (list) {
      /* 내가 그린 줄만 바뀐 거면 무시 */
      var mine = list.every(function (m) { var t = m.target.nodeType === 1 ? m.target : m.target.parentNode; return t && t.closest && t.closest('.moko-r,[data-moko-bg],[data-moko-hdr]'); });
      if (mine || skinTimer) return;
      skinTimer = setTimeout(function () {
        skinTimer = 0;
        placeHeaderBtn();
        markComposer();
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
