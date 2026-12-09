// ==UserScript==
// @name         티팟 → 채팅 발췌기
// @namespace    https://mok0999.github.io/315/
// @version      1.0
// @description  티팟에서 글을 긁으면 '대화 캡처' 옆에 발췌기 버튼이 떠요. 누르면 채팅 발췌기가 화면 위에 열리고 글이 바로 들어가요.
// @match        https://teapotchat.com/*
// @match        https://*.teapotchat.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==
(function () {
  'use strict';
  if (window.__mokoTeapot) return;
  window.__mokoTeapot = true;

  var APP = 'https://mok0999.github.io/315/chat.html';
  var ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>';

  /* ---------- 긁은 글 기억 (아이폰은 버튼을 누르는 순간 선택이 풀릴 수 있어서 미리 잡아 둔다) ---------- */
  var lastSel = '';
  function readSel() {
    try { var s = window.getSelection(); return s ? String(s) : ''; } catch (_) { return ''; }
  }
  document.addEventListener('selectionchange', function () {
    var t = readSel();
    if (t.trim()) lastSel = t;
  });

  function clean(t) {
    return String(t || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ---------- 발췌기 창 (티팟 화면 위에 전체로) ---------- */
  var host = null, root = null, frame = null, tab = null, lastSent = '';
  function sendUrl(text) {
    return APP + '#moko-send=' + Date.now() + '&q=1&text=' + encodeURIComponent(text);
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
    root.querySelector('.x').addEventListener('click', close);
    root.querySelector('.nt').addEventListener('click', function () {
      window.open(lastSent ? sendUrl(lastSent) : APP, '_blank', 'noopener');
    });
    document.documentElement.appendChild(host);

    /* 닫은 뒤에도 하던 작업으로 돌아갈 수 있게 오른쪽 끝에 작은 손잡이 */
    tab = document.createElement('div');
    tab.style.cssText = 'all:initial;position:fixed;right:0;top:42%;z-index:2147483645;display:none';
    var tr = tab.attachShadow({ mode: 'open' });
    tr.innerHTML = '<style>button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;display:flex;align-items:center;justify-content:center;'
      + 'width:30px;height:44px;border-radius:12px 0 0 12px;background:#424448;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.22)}</style>'
      + '<button type="button" aria-label="발췌기 다시 열기" title="발췌기 다시 열기">' + ICON + '</button>';
    tr.querySelector('button').addEventListener('click', function () { open(''); });
    document.documentElement.appendChild(tab);
  }
  var prevOverflow = '';
  function open(text) {
    build();
    text = clean(text);
    if (text) {
      lastSent = text;
      frame.src = sendUrl(text);          /* 처음엔 발췌기를 불러오고, 그 뒤엔 주소 뒤쪽만 바뀌어 작성창에 이어서 들어간다 */
    } else if (!frame.getAttribute('src')) {
      frame.src = APP;
    }
    if (host.style.display !== 'block') {
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
    host.style.display = 'block';
    tab.style.display = 'none';
  }
  function close() {
    if (!host) return;
    host.style.display = 'none';
    document.documentElement.style.overflow = prevOverflow;
    tab.style.display = frame && frame.getAttribute('src') ? 'block' : 'none';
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
    mineRoot.innerHTML = '<style>button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;display:inline-flex;align-items:center;gap:6px;'
      + 'padding:0 14px;border-radius:999px;background:#424448;color:#fff;font:700 14px/1 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif;'
      + 'box-shadow:0 2px 10px rgba(0,0,0,.18);white-space:nowrap}</style>'
      + '<button type="button">' + ICON + '<span>발췌기</span></button>';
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
    var r = pill.getBoundingClientRect();
    var btn = mineRoot.querySelector('button');
    btn.style.height = Math.round(r.height) + 'px';
    mine.style.display = 'block';
    var w = btn.offsetWidth || 92;
    var x = r.right + 8;
    if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - 8 - w);   /* 오른쪽에 자리가 없으면 왼쪽에 */
    mine.style.left = Math.round(x) + 'px';
    mine.style.top = Math.round(r.top) + 'px';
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
      b.innerHTML = ICON + '<span>발췌기</span>';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var dd = e.currentTarget.closest('[role="dialog"]');
        var src = dd && (dd.querySelector('[data-capture-section-id="excerpt"] .whitespace-pre-wrap') || dd.querySelector('[data-capture-section-id="excerpt"]'));
        open(src ? (src.innerText || src.textContent) : lastSel);
      });
      if (share) box.insertBefore(b, share); else box.insertBefore(b, box.firstChild);
    }
  }

  var mo = new MutationObserver(function () { hookDialog(); loop(); });
  mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
  document.addEventListener('selectionchange', loop);
  window.addEventListener('scroll', loop, true);
  window.addEventListener('resize', loop);
  hookDialog(); loop();
})();
