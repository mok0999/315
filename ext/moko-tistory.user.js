// ==UserScript==
// @name         티스토리 → 발췌기 모양으로 넣기
// @namespace    https://mok0999.github.io/315/
// @version      1.0
// @description  채팅 글을 복사해 두고 티스토리 글쓰기에서 Ctrl+Shift+V(또는 [발췌] 버튼) → 발췌기 테마를 골라 발췌기 모양 그대로 글에 넣기 (PC)
// @match        https://*.tistory.com/manage/newpost*
// @match        https://*.tistory.com/manage/post/*
// @match        https://mok0999.github.io/315/chat.html*
// @run-at       document-idle
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @updateURL    https://mok0999.github.io/315/ext/moko-tistory.user.js
// @downloadURL  https://mok0999.github.io/315/ext/moko-tistory.user.js
// ==/UserScript==

(() => {
  'use strict';
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const CHAT = 'https://mok0999.github.io/315/chat.html';

  /* ---------- 1) 발췌기(평소에 쓰는 창)에서 저장한 테마·멤버 프리셋을 가져와 둔다 ---------- */
  if (location.hostname === 'mok0999.github.io') {
    const sync = () => {
      try {
        const th = localStorage.getItem('chatEditorThemes_v1');
        const pr = localStorage.getItem('chatEditorMemberPresets_v1');
        if (th && th !== GM_getValue('themes', '')) GM_setValue('themes', th);
        if (pr && pr !== GM_getValue('presets', '')) GM_setValue('presets', pr);
      } catch (_) {}
    };
    sync();
    setInterval(sync, 4000);
    addEventListener('beforeunload', sync);
    return;
  }

  /* ---------- 2) 티스토리 글쓰기 ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const themes = () => { try { return JSON.parse(GM_getValue('themes', '') || '[]').filter(t => t && t.name); } catch (_) { return []; } };
  const presets = () => { try { return JSON.parse(GM_getValue('presets', '') || '[]'); } catch (_) { return []; } };
  const editor = () => { try { return W.tinymce && (W.tinymce.activeEditor || (W.tinymce.editors && W.tinymce.editors[0])); } catch (_) { return null; } };

  /* 숨겨 둔 발췌기 (모양 계산용) */
  let frame = null, ready = null, seq = 0;
  const waits = new Map();
  addEventListener('message', e => {
    if (e.origin !== 'https://mok0999.github.io' || !e.data || !waits.has(e.data.id)) return;
    const w = waits.get(e.data.id); waits.delete(e.data.id); w(e.data);
  });
  const ask = (msg, ms = 20000) => new Promise((res, rej) => {
    const id = 'ts' + (++seq); const t = setTimeout(() => { waits.delete(id); rej(new Error('시간 초과')); }, ms);
    waits.set(id, d => { clearTimeout(t); res(d); });
    frame.contentWindow.postMessage(Object.assign({ id }, msg), 'https://mok0999.github.io');
  });
  const boot = () => {
    if (ready) return ready;
    frame = document.createElement('iframe');
    frame.src = CHAT + '?tistory=1';
    frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:1400px;height:1000px;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(frame);
    ready = new Promise((res, rej) => {
      let n = 0;
      const tick = async () => {
        try { await ask({ type: 'moko-ts-ping' }, 800); res(); }
        catch (_) { if (++n > 60) rej(new Error('발췌기를 불러오지 못했어요')); else setTimeout(tick, 500); }
      };
      frame.addEventListener('load', () => setTimeout(tick, 300), { once: true });
    });
    return ready;
  };

  /* ---------- 창 ---------- */
  const css = document.createElement('style');
  css.textContent = `
#mkts-fab{position:fixed;right:22px;bottom:84px;z-index:2147483000;border:0;border-radius:999px;padding:10px 16px;background:#2B2C30;color:#fff;
  font:700 13px/1 -apple-system,'Pretendard','Malgun Gothic',sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.22);cursor:pointer}
#mkts-fab:hover{background:#000}
#mkts{position:fixed;inset:0;z-index:2147483001;background:rgba(20,20,24,.38);display:flex;align-items:center;justify-content:center;
  font:13px/1.5 -apple-system,'Pretendard','Malgun Gothic',sans-serif;color:#2B2C30}
#mkts .box{width:min(980px,94vw);height:min(720px,90vh);background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.25);display:grid;grid-template-columns:300px 1fr;overflow:hidden}
#mkts .side{border-right:1px solid #ECECEF;padding:16px;display:flex;flex-direction:column;gap:12px;min-height:0;overflow:auto}
#mkts h3{margin:0;font-size:15px}
#mkts .lb{font-size:11.5px;font-weight:700;color:#71717A;margin:0 0 6px}
#mkts textarea{width:100%;box-sizing:border-box;height:150px;resize:vertical;border:1px solid #E4E4E7;border-radius:10px;padding:9px 10px;font:12.5px/1.55 inherit;color:inherit}
#mkts .seg{display:flex;gap:5px;flex-wrap:wrap}
#mkts .seg button,#mkts .th button{border:1px solid #E4E4E7;background:#F7F7F8;border-radius:8px;padding:7px 10px;font:600 12px/1 inherit;color:#52525B;cursor:pointer}
#mkts .seg button.on,#mkts .th button.on{background:#2B2C30;border-color:#2B2C30;color:#fff}
#mkts .th{display:flex;flex-wrap:wrap;gap:5px}
#mkts .note{font-size:11.5px;color:#8A8F98;line-height:1.55}
#mkts .acts{margin-top:auto;display:flex;gap:8px}
#mkts .acts button{flex:1;border:0;border-radius:10px;padding:11px;font:700 13px/1 inherit;cursor:pointer}
#mkts .go{background:#2B2C30;color:#fff}#mkts .go:disabled{opacity:.4;cursor:default}
#mkts .no{background:#F1F1F3;color:#52525B}
#mkts .pv{position:relative;background:#F4F4F6;overflow:auto;padding:22px;display:flex;justify-content:center;align-items:flex-start}
#mkts .pv .msg{margin:auto;color:#8A8F98;font-size:13px;text-align:center}
#mkts .pv .doc{background:#fff;padding:18px;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.06);max-width:100%}
`;
  document.head.appendChild(css);

  let st = null;
  const open = text => {
    close();
    const ed = editor();
    let bm = null; try { bm = ed && ed.selection.getBookmark(2, true); } catch (_) {}
    const ths = themes();
    const lastT = GM_getValue('lastTheme', ''), lastM = GM_getValue('lastMode', 'normal');
    st = { text: text || '', theme: ths.find(t => t.id === lastT) ? lastT : (ths[0] ? ths[0].id : ''), mode: lastM, html: '', bm, busy: 0 };
    const el = document.createElement('div'); el.id = 'mkts';
    el.innerHTML = `<div class="box"><div class="side">
      <h3>발췌기 모양으로 넣기</h3>
      <div><div class="lb">넣을 글</div><textarea placeholder="채팅 글을 여기에 붙여넣어도 돼요"></textarea></div>
      <div><div class="lb">모드</div><div class="seg md">
        <button data-m="normal">기본</button><button data-m="messenger">메신저</button><button data-m="log">로그</button><button data-m="script">대본</button></div></div>
      <div><div class="lb">테마</div><div class="th">${ths.length ? ths.map(t => `<button data-t="${esc(t.id)}">${esc(t.name)}</button>`).join('') : ''}</div>
        <div class="note">${ths.length ? '발췌기에서 저장한 테마예요.' : '아직 가져온 테마가 없어요. 탬퍼몽키를 켠 채로 발췌기를 한 번 열면 저장한 테마가 여기에 떠요.'}</div></div>
      <div class="acts"><button class="no">취소</button><button class="go" disabled>넣기</button></div>
    </div><div class="pv"><div class="msg">발췌기 모양을 만드는 중…</div></div></div>`;
    document.body.appendChild(el);
    const ta = $('textarea', el); ta.value = st.text;
    const sync = () => {
      el.querySelectorAll('.md button').forEach(b => b.classList.toggle('on', b.dataset.m === st.mode));
      el.querySelectorAll('.th button').forEach(b => b.classList.toggle('on', b.dataset.t === st.theme));
    };
    sync();
    let tm = 0;
    const later = () => { clearTimeout(tm); tm = setTimeout(render, 350); };
    ta.addEventListener('input', () => { st.text = ta.value; later(); });
    $('.md', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.mode = b.dataset.m; GM_setValue('lastMode', st.mode); sync(); render(); });
    $('.th', el).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.theme = b.dataset.t; GM_setValue('lastTheme', st.theme); sync(); render(); });
    $('.no', el).addEventListener('click', close);
    el.addEventListener('mousedown', e => { if (e.target === el) close(); });
    $('.go', el).addEventListener('click', insert);
    document.addEventListener('keydown', onEsc, true);
    st.el = el;
    render();
    if (!st.text) ta.focus();
  };
  const onEsc = e => { if (e.key === 'Escape' && st) { e.preventDefault(); close(); } };
  const close = () => { if (!st) return; document.removeEventListener('keydown', onEsc, true); st.el && st.el.remove(); st = null; };

  const render = async () => {
    if (!st) return;
    const my = ++st.busy, pv = $('.pv', st.el), go = $('.go', st.el);
    go.disabled = true; st.html = '';
    if (!st.text.trim()) { pv.innerHTML = '<div class="msg">왼쪽 칸에 채팅 글을 붙여넣어 주세요</div>'; return; }
    pv.innerHTML = '<div class="msg">발췌기 모양을 만드는 중…</div>';
    try {
      await boot();
      const theme = themes().find(t => t.id === st.theme) || null;
      const r = await ask({ type: 'moko-ts-render', text: st.text, theme, mode: st.mode, presets: presets() });
      if (!st || my !== st.busy) return;
      if (r.type !== 'moko-ts-html' || !r.html) throw new Error(r.error || '모양을 만들지 못했어요');
      st.html = r.html;
      pv.innerHTML = '<div class="doc">' + r.html + '</div>';
      go.disabled = false;
    } catch (err) {
      if (st && my === st.busy) pv.innerHTML = '<div class="msg">' + esc(err.message || err) + '</div>';
    }
  };

  const insert = () => {
    if (!st || !st.html) return;
    const html = st.html + '<p><br></p>';
    const ed = editor();
    if (ed) {
      try {
        ed.focus();
        if (st.bm) { try { ed.selection.moveToBookmark(st.bm); } catch (_) {} }
        ed.insertContent(html);
        try { ed.fire && ed.fire('change'); ed.nodeChanged && ed.nodeChanged(); } catch (_) {}
        close(); return;
      } catch (_) {}
    }
    /* 편집기를 못 찾으면 코드 복사 */
    const done = () => { alert('글쓰기 편집기를 못 찾아서 HTML 코드를 복사했어요. 티스토리 HTML 모드에 붙여넣어 주세요.'); close(); };
    try { navigator.clipboard.writeText(html).then(done, () => { prompt('아래 코드를 복사해 HTML 모드에 붙여넣어 주세요', html); close(); }); }
    catch (_) { prompt('아래 코드를 복사해 HTML 모드에 붙여넣어 주세요', html); close(); }
  };

  /* ---------- 여는 방법: 버튼 · Ctrl(⌘)+Shift+V ---------- */
  const fab = document.createElement('button');
  fab.id = 'mkts-fab'; fab.type = 'button'; fab.textContent = '발췌';
  fab.title = '복사해 둔 채팅 글을 발췌기 모양으로 넣기 (Ctrl+Shift+V)';
  fab.addEventListener('click', async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch (_) {}
    open(t);
  });
  document.body.appendChild(fab);
  /* 미리 불러 두면 처음 열 때 빨라진다 */
  setTimeout(() => { boot().catch(() => {}); }, 2500);

  let armed = 0;
  const onKey = e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'V' || e.key === 'v' || e.code === 'KeyV')) armed = Date.now();
  };
  const onPaste = e => {
    if (!armed || Date.now() - armed > 1500) return;
    armed = 0;
    const t = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!t || !t.trim()) return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    open(t);
  };
  const hook = doc => {
    if (!doc || doc.__mkts) return; doc.__mkts = 1;
    doc.addEventListener('keydown', onKey, true);
    doc.addEventListener('paste', onPaste, true);
  };
  hook(document);
  /* 편집기(아이프레임)가 늦게 뜨므로 계속 확인 */
  setInterval(() => {
    const ed = editor();
    try { if (ed && ed.getDoc) hook(ed.getDoc()); } catch (_) {}
    document.querySelectorAll('iframe').forEach(f => { try { if (f !== frame && f.contentDocument && f.contentDocument.body && f.contentDocument.body.isContentEditable) hook(f.contentDocument); } catch (_) {} });
  }, 1000);
})();
