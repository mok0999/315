// ==UserScript==
// @name         채팅 로그 저장 (티팟·크랙·케이브덕)
// @namespace    https://mok0999.github.io/315/
// @version      1.2
// @description  티팟, 크랙, 케이브덕 채팅 로그를 JSONL, TXT, HTML, JSON 파일로 저장
// @match        https://teapotchat.com/*
// @match        https://*.teapotchat.com/*
// @match        https://crack.wrtn.ai/*
// @match        https://caveduck.io/*
// @match        https://*.caveduck.io/*
// @run-at       document-idle
// @noframes
// @grant        none
// @updateURL    https://mok0999.github.io/315/ext/chat-log-saver.user.js
// @downloadURL  https://mok0999.github.io/315/ext/chat-log-saver.user.js
// ==/UserScript==

(() => {
  'use strict';
  const toggle = (async () => {
  const old = document.getElementById('tpbk');
  if (old) { old.remove(); return; }
  const crack = location.hostname === 'crack.wrtn.ai';
  const cave = /(^|\.)caveduck\.io$/.test(location.hostname);
  if (!crack && !cave && !/(^|\.)teapotchat\.com$/.test(location.hostname)) { alert('티팟, 크랙, 케이브덕에서 눌러줘!'); return; }
  const SITE = cave ? '케이브덕' : crack ? '크랙' : '티팟', UNIT = crack ? '개' : '턴';
  const API = cave ? '/api/chat' : crack ? 'https://crack-api.wrtn.ai/crack-gen/v3' : 'https://api.teapotchat.com/v1';
  const getToken = () => cave ? Promise.resolve('cookie') : crack ? Promise.resolve(decodeURIComponent((document.cookie.match(/(?:^|; )access_token=([^;]*)/) || [])[1] || '')) : new Promise(res => {
    const q = indexedDB.open('firebaseLocalStorageDb');
    q.onerror = () => res(null);
    q.onsuccess = () => {
      const db = q.result;
      try {
        const t = db.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAll();
        t.onsuccess = () => { db.close(); res(t.result.map(x => x.value?.stsTokenManager?.accessToken).find(Boolean)); };
        t.onerror = () => { db.close(); res(null); };
      } catch (e) { db.close(); res(null); }
    };
  });
  if (!await getToken()) { alert(SITE + '에 로그인한 상태에서 눌러줘!'); return; }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const get = async p => {
    for (let i = 0; ; i++) {
      const r = await fetch(API + p, cave ? { credentials: 'include' } : { headers: { Authorization: 'Bearer ' + await getToken() } });
      if (r.ok) return r.json();
      if (i >= 2 || (r.status !== 429 && r.status < 500)) throw new Error(r.status === 401 ? '로그인이 만료됐어. 새로고침하고 다시 눌러줘' : SITE + ' 응답 오류 ' + r.status);
      await sleep(1500 * (i + 1));
    }
  };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const fname = s => String(s).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 80);
  const date = s => s ? new Date(s).toLocaleString('ko-KR') : '';

  const box = document.createElement('div');
  box.id = 'tpbk';
  box.innerHTML = `<style>
#tpbk{position:fixed;top:16px;right:16px;z-index:2147483647;width:min(350px,calc(100vw - 32px));max-height:80vh;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;padding:16px;background:#fff;color:#222;border:1px solid #ddd;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.22);font:13px/1.5 sans-serif;text-align:left}
#tpbk *{box-sizing:border-box}#tpbk label{cursor:pointer;color:#222}#tpbk input{accent-color:#333}
#tpbk .r{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
#tpbk .x{margin-left:auto;border:0;background:none;color:#222;font-size:17px;cursor:pointer}
#tpbk .l{overflow:auto;flex:1;min-height:90px;border:1px solid #e5e5e5;border-radius:8px;padding:4px 8px}
#tpbk .l label{display:block;padding:5px 0;border-bottom:1px solid #f2f2f2}
#tpbk .g{color:#777}
#tpbk .n{flex:1;min-width:0;border:1px solid #ddd;border-radius:7px;padding:5px 8px;background:#fff;color:#222;font-size:16px}
#tpbk .go{padding:10px;border:0;border-radius:9px;background:#222;color:#fff;font-weight:bold;cursor:pointer}#tpbk .go:disabled{opacity:.4}
</style><div class="r"><b style="font-size:15px">${SITE} 로그 저장</b><button class="x" aria-label="닫기">✕</button></div>
<div class="s" role="status">채팅 목록 불러오는 중…</div>
<label><input type="checkbox" class="a"> 전체 선택</label><div class="l"></div>
<div class="r"><label><input type="radio" name="tpf" value="jsonl" checked> JSONL (실리태번 형식, Pair Recap용)</label><label><input type="radio" name="tpf" value="txt"> TXT</label><label><input type="radio" name="tpf" value="html"> HTML</label><label><input type="radio" name="tpf" value="json"> JSON</label></div>
<label class="r">내 이름 <input class="n" placeholder="나"></label>
<label><input type="checkbox" class="o"> 여러 개를 파일 하나로 이어 붙이기</label>
<button class="go" disabled>로그 다운받기</button>`;
  document.body.appendChild(box);
  const $ = s => box.querySelector(s), st = t => { $('.s').textContent = t; };
  $('.x').onclick = () => box.remove();
  for (const ev of ['keydown', 'keyup', 'keypress']) box.addEventListener(ev, e => e.stopPropagation());
  try { $('.n').value = localStorage.getItem('tpbk_name') || ''; } catch (e) {}

  // 케이브덕: 여러 언어로 저장된 글 중 지금 보는 언어 고르기
  const LANG = (location.pathname.match(/^\/([a-z]{2})(\/|$)/) || [])[1] || 'ko';
  const pick = (o, l) => typeof o === 'string' ? o : (o?.[LANG] || o?.[l] || Object.values(o || {}).find(v => typeof v === 'string' && v) || '');
  // 케이브덕은 캐릭터마다 방이 여러 개라 캐릭터 목록 → 방 목록 순서로 모은다
  const caveRooms = async () => {
    const chars = new Map(), rooms = new Map();
    for (let p = 0; ; p++) {
      const j = await get(`/recent-chats?page=${p}&pageSize=50&locale=${LANG}`), n = chars.size;
      j.items.forEach(c => chars.set(c.character_uuid, c));
      if (!j.items.length || chars.size >= j.total || chars.size === n) break;
    }
    const todo = [...chars.values()];
    let done = 0;
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let c; (c = todo.shift());) {
        for (let p = 0, n = 0; ; p++) {
          const j = await get(`/chat-session-list/${c.character_uuid}?num_per_page=50&page=${p}&count_limit=100`);
          n += j.rows.length;
          j.rows.forEach(r => rooms.set(r.uuid, { id: r.uuid, oc_name: pick(c.name), chat_name: r.params?.title || '', time_created: r.created_at, time_updated: r.last_message_at || r.created_at, raw: r }));
          if (!j.rows.length || n >= j.total_count) break;
        }
        st(`채팅 목록 불러오는 중… 캐릭터 ${++done}/${chars.size}`);
      }
    }));
    return [...rooms.values()].sort((a, b) => new Date(b.time_updated) - new Date(a.time_updated));
  };

  const chats = [];
  try {
    if (cave) chats.push(...await caveRooms());
    else {
    const seen = new Set();
    let cur = null;
    do {
      seen.add(cur);
      const q = cur ? '&cursor=' + encodeURIComponent(cur) : '';
      const j = crack ? (await get('/chats?limit=40' + q)).data : await get('/chat/chats?limit=50' + q);
      if (crack) {
        j.next_cursor = j.nextCursor;
        j.chats = j.chats.map(c => ({ id: c._id, oc_name: c.story?.name || c.character?.name || c.title, chat_name: c.title !== c.story?.name ? c.title : '', time_created: c.createdAt, time_updated: c.messagedAt || c.updatedAt, raw: c }));
      }
      chats.push(...(j.chats || []).filter(c => !c.is_deleted));
      cur = j.next_cursor;
      st(`채팅 목록 불러오는 중… ${chats.length}개`);
    } while (cur && !seen.has(cur));
    }
  } catch (e) { st('목록을 못 불러왔어: ' + e.message); return; }
  const now = chats.findIndex(c => location.pathname.includes(c.id));
  if (now > 0) chats.unshift(chats.splice(now, 1)[0]);
  $('.l').innerHTML = chats.map((c, i) => `<label><input type="checkbox" data-i="${i}"${now >= 0 && !i ? ' checked' : ''}> <b>${esc(c.oc_name)}</b> ${esc(c.chat_name)} <span class="g">${crack || cave ? date(c.time_updated) : (c.last_message_index ?? 0) + '턴'}${now >= 0 && !i ? ', 지금 보는 채팅' : ''}</span></label>`).join('');
  st(now >= 0 ? '지금 보는 채팅을 골라뒀어. 바로 받아도 돼!' : `채팅 ${chats.length}개 찾았어. 받을 걸 골라줘!`);
  $('.go').disabled = false;
  $('.a').onchange = e => box.querySelectorAll('.l input').forEach(x => { x.checked = e.target.checked; });

  const messages = async (id, tick) => {
    if (cave) {
      const all = new Map();
      let cur = null;
      while (true) {
        const j = await get(`/sessions/${id}/chats?page_size=50` + (cur != null ? `&chat_id=${cur}&direction=older` : '')), n = all.size;
        j.chats.forEach(m => all.set(m.id, m));
        tick(all.size);
        if (!j.has_next || all.size === n) break;
        cur = j.chats[j.chats.length - 1].id;
        await sleep(150);
      }
      return [...all.values()].sort((a, b) => a.id - b.id).map((m, i) => {
        const d = m.content?.data || {};
        return { id: m.id, index: i, raw: m, time_created: m.created_at, user_chat: d.greeting ? '' : pick(d.query, d.user_lang), selected_response: { response: pick(d.answer, d.user_lang) } };
      });
    }
    if (crack) {
      const all = new Map(), seen = new Set();
      let cur = null;
      do {
        seen.add(cur);
        const j = (await get(`/chats/${id}/messages?limit=100` + (cur ? '&cursor=' + encodeURIComponent(cur) : ''))).data;
        j.messages.forEach(m => all.set(m._id, m));
        tick(all.size);
        cur = j.hasNext ? j.nextCursor : null;
        await sleep(150);
      } while (cur && !seen.has(cur));
      return [...all.values()].reverse().map((m, i) => ({
        id: m._id, index: i, raw: m,
        time_created: new Date(parseInt(m._id.slice(0, 8), 16) * 1000).toISOString(),
        user_chat: m.role === 'user' ? m.content : '',
        selected_response: { response: m.role === 'user' ? '' : m.content }
      }));
    }
    const all = new Map();
    let before = null;
    while (true) {
      const j = await get(`/chat/chats/${id}/messages?limit=100` + (before != null ? '&before_index=' + before : ''));
      const ms = j.messages || [];
      ms.forEach(m => all.set(m.id, m));
      tick(all.size);
      const nx = j.next_before_index;
      if (!ms.length || nx == null || (before != null && nx >= before)) break;
      before = nx;
      await sleep(150);
    }
    return [...all.values()].filter(m => !m.is_deleted).sort((a, b) => a.index - b.index);
  };
  const lines = (c, ms, me) => {
    const L = [];
    const intro = c.start_setting?.start_message || c.entering_message;
    if (intro) L.push([c.oc_name, intro]);
    for (const m of ms) {
      if (m.user_chat) L.push([me, m.user_chat, 1]);
      const r = m.selected_response?.response;
      if (r) L.push([m.oc?.oc_name || c.oc_name, r]);
    }
    return L;
  };
  const title = c => [c.oc_name, c.chat_name].filter(Boolean).join(' · ');
  const make = {
    txt: (rs, me) => rs.map(r => `${title(r.chat)}\n${date(r.chat.time_created)} ~ ${date(r.chat.time_updated)}\n${'='.repeat(30)}\n\n` + lines(r.chat, r.messages, me).map(l => `[${l[0]}]\n${l[1]}\n`).join('\n')).join('\n\n\n'),
    html: (rs, me) => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title(rs[0].chat))}</title><style>body{max-width:720px;margin:0 auto;padding:24px 16px;font:15px/1.75 sans-serif;background:#f5f5f5;color:#222}h2{margin:40px 0 0}.d{color:#777;font-size:12px}.m{background:#fff;border-radius:12px;padding:12px 16px;margin:10px 0}.me{background:#e4e4e4}.t{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body>` + rs.map(r => `<h2>${esc(title(r.chat))}</h2><p class="d">${date(r.chat.time_created)} ~ ${date(r.chat.time_updated)}</p>` + lines(r.chat, r.messages, me).map(l => `<div class="m${l[2] ? ' me' : ''}"><b>${esc(l[0])}</b><div class="t">${esc(l[1])}</div></div>`).join('')).join('') + '</body></html>',
    json: rs => JSON.stringify(rs.map(r => ({ chat: r.chat.raw || r.chat, messages: r.messages.map(m => m.raw || m) })), null, 2),
    jsonl: (rs, me) => {
      const out = [{ user_name: me, character_name: rs[0].chat.oc_name, create_date: rs[0].chat.time_created, chat_metadata: {} }];
      for (const { chat: c, messages: ms } of rs) {
        const add = (name, is_user, mes, at) => { if (mes) out.push({ name, is_user, is_system: false, send_date: at || c.time_created, mes }); };
        add(c.oc_name, false, c.start_setting?.start_message || c.entering_message);
        for (const m of ms) {
          add(me, true, m.user_chat, m.time_created);
          add(m.oc?.oc_name || c.oc_name, false, m.selected_response?.response, m.time_created);
        }
      }
      return out.map(x => JSON.stringify(x)).join('\n');
    }
  };
  const zip = files => {
    const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const crc = b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
    const le = a => { const o = []; for (const [v, n] of a) for (let i = 0; i < n; i++) o.push((v >>> (8 * i)) & 255); return new Uint8Array(o); };
    const enc = new TextEncoder(), out = [], dir = [];
    let at = 0, ds = 0;
    for (const [name, text] of files) {
      const n = enc.encode(name), b = enc.encode(text);
      const h = [[20, 2], [2048, 2], [0, 2], [0, 2], [33, 2], [crc(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
      out.push(le([[0x04034b50, 4], ...h]), n, b);
      dir.push(le([[0x02014b50, 4], [20, 2], ...h, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), n);
      at += 30 + n.length + b.length; ds += 46 + n.length;
    }
    return new Blob([...out, ...dir, le([[0x06054b50, 4], [0, 4], [files.length, 2], [files.length, 2], [ds, 4], [at, 4], [0, 2]])], { type: 'application/zip' });
  };
  const save = (name, text, type) => {
    const a = document.createElement('a'), u = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type: type + ';charset=utf-8' }));
    a.href = u; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  };
  $('.go').onclick = async () => {
    const pick = [...box.querySelectorAll('.l input:checked')].map(x => chats[+x.dataset.i]);
    if (!pick.length) { st('하나 이상 골라줘!'); return; }
    const f = $('input[name=tpf]:checked').value, one = $('.o').checked && pick.length > 1, me = $('.n').value.trim() || '나';
    try { localStorage.setItem('tpbk_name', $('.n').value.trim()); } catch (e) {}
    const mime = { txt: 'text/plain', html: 'text/html', json: 'application/json', jsonl: 'application/octet-stream' }[f];
    const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    $('.go').disabled = true;
    const rs = [];
    let total = 0;
    try {
      for (const [i, c] of pick.entries()) {
        const r = { chat: c, messages: await messages(c.id, n => st(`(${i + 1}/${pick.length}) ${c.oc_name} ${n}${UNIT} 받는 중…`)) };
        total += r.messages.length;
        rs.push(r);
      }
      const name = c => `${fname(`${SITE}_${title(c)}`)}_${day}_${c.id.slice(0, 8)}.${f}`;
      if (pick.length === 1) save(name(pick[0]), make[f](rs, me), mime);
      else if (!one) save(`${SITE}_로그_${day}.zip`, zip(rs.map(r => [name(r.chat), make[f]([r], me)])));
      else save(`${SITE}_로그_${day}.${f}`, make[f](rs, me), mime);
      st(`다 받았어! 채팅 ${pick.length}개, ${crack ? '메시지 ' : ''}${total}${UNIT}`);
    } catch (e) { st('중간에 멈췄어: ' + e.message); }
    $('.go').disabled = false;
  };
});

  // 오른쪽 가장자리 버튼: 누르면 창 열기/닫기, 위아래로 끌면 위치 이동
  const btn = document.createElement('button');
  btn.id = 'tpbk-btn';
  btn.type = 'button';
  btn.textContent = '로그 저장';
  btn.style.cssText = 'all:initial;position:fixed;right:0;z-index:2147483646;padding:10px 7px;writing-mode:vertical-rl;background:#222;color:#fff;border-radius:10px 0 0 10px;font:bold 12px/1.2 sans-serif;cursor:pointer;opacity:.75;touch-action:none;user-select:none;-webkit-user-select:none';
  let top = 45;
  try { top = parseFloat(localStorage.getItem('tpbk_top')) || 45; } catch (e) {}
  const place = () => { btn.style.top = Math.min(88, Math.max(2, top)) + '%'; };
  place();
  let start = null, moved = false;
  btn.addEventListener('pointerdown', e => { start = { y: e.clientY, top }; moved = false; btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', e => {
    if (!start) return;
    if (Math.abs(e.clientY - start.y) > 6) moved = true;
    if (moved) { top = Math.min(88, Math.max(2, start.top + (e.clientY - start.y) / innerHeight * 100)); place(); }
  });
  const end = () => { if (start && moved) try { localStorage.setItem('tpbk_top', top); } catch (e) {} start = null; };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('click', () => { if (moved) { moved = false; return; } toggle(); });
  const mount = () => { if (document.body && !btn.isConnected) document.body.appendChild(btn); };
  mount();
  setInterval(mount, 1500);
})();
