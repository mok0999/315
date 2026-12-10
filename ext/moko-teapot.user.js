// ==UserScript==
// @name         티팟 → 채팅 발췌기
// @namespace    https://mok0999.github.io/315/
// @version      1.3
// @description  티팟에서 글을 긁으면 '대화 캡처' 옆에 [발췌] 버튼이 떠요. 누르면 채팅 발췌기가 화면 위에 열리고, 이름｜대사 줄은 멤버를 알아서 만들어 말풍선으로 들어가요. (PC) 탬퍼몽키 메뉴 '티팟 꾸미기'로 배경 이미지·글꼴을 바꿀 수 있어요.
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

  /* ---------- (PC) 티팟 꾸미기: 배경 이미지를 은은하게 깔고, 글꼴 바꾸기 ----------
     · 탬퍼몽키 메뉴 → '티팟 꾸미기'
     · 배경은 화면 맨 위에 '곱하기'로 얇게 덮는다 → 흰 바탕엔 그림이 비치고 글자는 그대로 진하게. 클릭은 그대로 통과
     · 설정은 이 브라우저의 티팟 사이트에 저장 (사진은 IndexedDB) */
  var SKIN_KEY = 'moko.teapotSkin.v1';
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
  function skinLoad() { try { var o = JSON.parse(localStorage.getItem(SKIN_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } }
  function skinSave() { try { localStorage.setItem(SKIN_KEY, JSON.stringify(skinCfg)); } catch (_) {} }
  var skinCfg = skinLoad();
  if (skinCfg.op == null) skinCfg.op = 20;

  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('mokoTeapotSkin', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function bgGet() { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('kv').objectStore('kv').get('bg'); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function bgSet(blob) { return idb().then(function (db) { return new Promise(function (res) { var t = db.transaction('kv', 'readwrite'); if (blob) t.objectStore('kv').put(blob, 'bg'); else t.objectStore('kv').delete('bg'); t.oncomplete = function () { res(); }; t.onerror = function () { res(); }; }); }).catch(function () {}); }

  var bgLayer = null, bgUrl = '', fontStyle = null, fontLinks = {};
  function applyBg() {
    if (!bgLayer) {
      bgLayer = document.createElement('div');
      bgLayer.setAttribute('aria-hidden', 'true');
      bgLayer.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;background:center/cover no-repeat;mix-blend-mode:multiply;display:none';
      document.documentElement.appendChild(bgLayer);
    }
    bgLayer.style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : 'none';
    bgLayer.style.opacity = String(Math.max(0, Math.min(100, Number(skinCfg.op) || 0)) / 100);
    bgLayer.style.display = bgUrl ? 'block' : 'none';
  }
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
  function applySkin() { applyBg(); applyFont(); }

  var pane = null;
  function openSkin() {
    if (pane) { pane.style.display = 'block'; syncPane(); return; }
    pane = document.createElement('div');
    pane.style.cssText = 'all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483647';
    var r = pane.attachShadow({ mode: 'open' });
    r.innerHTML = '<style>'
      + '.p{width:300px;box-sizing:border-box;padding:16px;border-radius:16px;background:#fff;color:#222;box-shadow:0 12px 40px rgba(0,0,0,.2);font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard",sans-serif}'
      + '.hd{display:flex;align-items:center;margin-bottom:12px}.hd b{flex:1;font-size:15px}'
      + 'button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 12px;border-radius:9px;background:#F1F1F1;font:inherit;font-weight:700}'
      + 'button.x{width:30px;padding:0;font-size:18px;font-weight:400;background:transparent}'
      + '.lb{margin:12px 0 6px;font-weight:700;color:#555}'
      + '.row{display:flex;align-items:center;gap:8px}'
      + '.th{width:100%;height:84px;border-radius:10px;background:#F4F4F2 center/cover no-repeat;border:1px solid #E5E5E5;display:flex;align-items:center;justify-content:center;color:#999;font-size:12px}'
      + 'input[type=range]{flex:1;accent-color:#424448}'
      + 'select,input[type=text]{width:100%;box-sizing:border-box;height:34px;border:1px solid #DDD;border-radius:9px;padding:0 10px;font:inherit;background:#fff}'
      + '.v{width:40px;text-align:right;font-variant-numeric:tabular-nums}'
      + '.hint{margin-top:10px;font-size:11px;color:#888}'
      + '</style>'
      + '<div class="p"><div class="hd"><b>티팟 꾸미기</b><button class="x" type="button" aria-label="닫기">\u00D7</button></div>'
      + '<div class="lb">배경 이미지</div><div class="th" id="th">이미지 없음</div>'
      + '<div class="row" style="margin-top:8px"><button type="button" id="pick">이미지 고르기</button><button type="button" id="clr">지우기</button><input id="file" type="file" accept="image/*" hidden></div>'
      + '<div class="lb">진하기</div><div class="row"><input id="op" type="range" min="0" max="80" step="1"><span class="v" id="opv"></span></div>'
      + '<div class="lb">글꼴</div><select id="font">' + FONTS.map(function (f) { return '<option value="' + f.id + '">' + f.name + '</option>'; }).join('') + '</select>'
      + '<input id="custom" type="text" placeholder="예) 나눔스퀘어, KoPub돋움체" style="margin-top:6px;display:none">'
      + '<div class="hint">이 브라우저의 티팟에만 적용돼요. 배경은 글 뒤가 아니라 화면 위에 얇게 덮이고, 글자와 클릭은 그대로예요.</div></div>';
    document.documentElement.appendChild(pane);
    var $ = function (id) { return r.getElementById(id); };
    r.querySelector('.x').addEventListener('click', function () { pane.style.display = 'none'; });
    $('pick').addEventListener('click', function () { $('file').click(); });
    $('file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      bgSet(f).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = URL.createObjectURL(f); applyBg(); syncPane(); });
    });
    $('clr').addEventListener('click', function () { bgSet(null).then(function () { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = ''; applyBg(); syncPane(); }); });
    $('op').addEventListener('input', function (e) { skinCfg.op = Number(e.target.value); skinSave(); applyBg(); syncPane(); });
    $('font').addEventListener('change', function (e) { skinCfg.font = e.target.value; skinSave(); applyFont(); syncPane(); });
    $('custom').addEventListener('input', function (e) { skinCfg.custom = e.target.value; skinSave(); applyFont(); });
    pane.__r = r;
    syncPane();
  }
  function syncPane() {
    if (!pane) return; var r = pane.__r, $ = function (id) { return r.getElementById(id); };
    $('th').style.backgroundImage = bgUrl ? 'url("' + bgUrl + '")' : 'none';
    $('th').textContent = bgUrl ? '' : '이미지 없음';
    $('op').value = String(skinCfg.op); $('opv').textContent = skinCfg.op + '%';
    $('font').value = skinCfg.font || '';
    $('custom').style.display = skinCfg.font === 'custom' ? 'block' : 'none';
    if (document.activeElement !== pane) $('custom').value = skinCfg.custom || '';
  }
  var isPC = window.matchMedia && window.matchMedia('(pointer:fine)').matches;
  if (isPC) {
    bgGet().then(function (b) { if (b) bgUrl = URL.createObjectURL(b); applySkin(); });
    try { if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('티팟 꾸미기 (배경·글꼴)', openSkin); } catch (_) {}
    window.__mokoTeapotSkin = openSkin;
  }

  var mo = new MutationObserver(function () { hookDialog(); loop(); });
  mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
  document.addEventListener('selectionchange', loop);
  window.addEventListener('scroll', loop, true);
  window.addEventListener('resize', loop);
  hookDialog(); loop();
})();
