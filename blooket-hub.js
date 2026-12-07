/* Blooket Hub v5 — Custom GUI + Working Cheats */
(function () {
  if (window.__bhub) { window.__bhub.toggle(); return; }

  /* ───── CONSTANTS ───── */
  const CACHE_KEY = 'bhub5';
  const C = {
    bg:      '#0d0d1a',
    panel:   '#161628',
    card:    '#1e1e35',
    card2:   '#252540',
    accent:  '#8b5cf6',
    accent2: '#a78bfa',
    green:   '#10b981',
    red:     '#f43f5e',
    yellow:  '#fbbf24',
    text:    '#e2e8f0',
    muted:   '#64748b',
    border:  '#2e2e50',
  };

  /* ───── STATE ───── */
  const S = {
    cache:    JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'),
    wsLog:    [],
    curQ:     null,
    autoAns:  false,
    autoCont: false,
    autoHint: false,
    prizeEsp: false,
    prizeMap: {},
    wsHooked: false,
  };
  const save = () => localStorage.setItem(CACHE_KEY, JSON.stringify(S.cache));
  const nq   = s => String(s).toLowerCase().trim().replace(/\s+/g, ' ');
  const log  = msg => {
    const el = document.getElementById('bhub-log');
    if (!el) return;
    const d = document.createElement('div');
    d.textContent = new Date().toLocaleTimeString('en', {hour12:false}) + ' ' + msg;
    el.prepend(d);
    while (el.children.length > 60) el.removeChild(el.lastChild);
  };

  /* ───── WEBSOCKET HOOK
     Runs at injection time — hooks all future WebSocket connections.
     Colyseus uses msgpack (binary frames). We scan decoded bytes for
     JSON-like patterns containing correctAnswer / correctAnswers.
  */
  const _WS = window.WebSocket;
  window.WebSocket = function (url, protos) {
    const ws = protos ? new _WS(url, protos) : new _WS(url);
    S.wsHooked = true;
    ws.addEventListener('message', async e => {
      try { await parseFrame(e.data); } catch (_) {}
    });
    return ws;
  };
  Object.assign(window.WebSocket, _WS);
  window.WebSocket.prototype = _WS.prototype;

  async function parseFrame(data) {
    let text = '';
    if (typeof data === 'string') {
      text = data;
    } else {
      const buf = data instanceof Blob ? await data.arrayBuffer() : data;
      text = new TextDecoder('utf-8', {fatal: false}).decode(new Uint8Array(buf));
    }
    if (!text) return;
    S.wsLog.unshift({ text: text.slice(0, 400), t: Date.now() });
    if (S.wsLog.length > 30) S.wsLog.pop();
    onGameMessage(text);
  }

  function onGameMessage(text) {
    const m1 = text.match(/"correctAnswers"\s*:\s*\[([^\]]+)\]/);
    const m2 = text.match(/"correctAnswer"\s*:\s*"([^"]+)"/);
    const ans = m1
      ? m1[1].replace(/"/g, '').split(',')[0].trim()
      : m2 ? m2[1].trim() : null;
    if (ans && S.curQ) {
      S.cache[nq(S.curQ)] = ans;
      save();
      log('Learned: ' + ans.slice(0, 40));
      if (S.autoHint) highlight(ans);
    }
    // Gold Quest / Cyber prizes
    const pm = text.match(/"prizes"\s*:\s*(\[[^\]]+\])/);
    if (pm) {
      try {
        const prizes = JSON.parse(pm[1]);
        prizes.forEach((p, i) => { S.prizeMap[i] = p; });
      } catch (_) {}
    }
  }

  /* ───── FETCH HOOK (Solo / Next.js RSC) ───── */
  const _fetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await _fetch.apply(this, args);
    try {
      const clone = res.clone();
      const text  = await clone.text();
      if (text.includes('correctAnswer')) onGameMessage(text);
    } catch (_) {}
    return res;
  };

  /* ───── DOM HELPERS ───── */
  function qText() {
    const SELS = [
      '[class*="question" i] p',
      '[class*="questionText" i]',
      '[class*="Question" i] > span',
      '[class*="questionTxt" i]',
    ];
    for (const s of SELS) {
      const el = document.querySelector(s);
      if (el && el.textContent.trim().length > 3) return el.textContent.trim();
    }
    for (const el of document.querySelectorAll('h2, p')) {
      const t = el.textContent.trim();
      if (t.length > 8 && t.length < 400 && el.offsetParent) return t;
    }
    return null;
  }

  function ansButtons() {
    const SELS = [
      '[class*="answerBtn" i]',
      '[class*="answer" i] button',
      '[class*="choiceBtn" i]',
      '[class*="optionBtn" i]',
      '[class*="choice" i] button',
    ];
    for (const s of SELS) {
      const els = document.querySelectorAll(s);
      if (els.length >= 2) return Array.from(els);
    }
    const allBtns = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent);
    if (allBtns.length >= 2 && allBtns.length <= 6) return allBtns;
    return [];
  }

  function highlight(answer) {
    ansButtons().forEach(b => {
      const match = nq(b.textContent).includes(nq(answer));
      b.style.outline = match ? `3px solid ${C.green}` : '';
      b.style.opacity = match ? '1' : '0.35';
    });
  }

  function clearHL() {
    ansButtons().forEach(b => { b.style.outline = ''; b.style.opacity = ''; });
  }

  /* ───── AUTO ANSWER / CONTINUE ───── */
  let _aaId, _acId;

  function tickAutoAns() {
    const q = qText();
    if (!q) return;
    S.curQ = q;
    const ans = S.cache[nq(q)];
    if (!ans) return;
    for (const b of ansButtons()) {
      if (nq(b.textContent).includes(nq(ans))) { b.click(); log('Auto: ' + ans.slice(0,30)); return; }
    }
  }

  function tickAutoCont() {
    const WORDS = ['next', 'continue', 'done', 'play again', 'keep playing'];
    for (const btn of document.querySelectorAll('button')) {
      if (!btn.offsetParent) continue;
      if (WORDS.some(w => btn.textContent.toLowerCase().includes(w))) { btn.click(); return; }
    }
  }

  function setAutoAns(on)  { S.autoAns  = on; on ? (_aaId = setInterval(tickAutoAns,  400)) : clearInterval(_aaId); }
  function setAutoCont(on) { S.autoCont = on; on ? (_acId = setInterval(tickAutoCont, 700)) : clearInterval(_acId); }

  /* ───── REACT FIBER ───── */
  function fiberRoot() {
    const root = document.getElementById('root') || document.getElementById('__next');
    if (!root) return null;
    const k = Object.keys(root).find(k => k.startsWith('__reactFiber') || k.startsWith('__reactContainer'));
    return k ? root[k] : null;
  }

  function walkFiber(cb, fiber, depth) {
    fiber = fiber ?? fiberRoot();
    depth = depth ?? 0;
    if (!fiber || depth > 180) return;
    cb(fiber);
    walkFiber(cb, fiber.child,   depth + 1);
    walkFiber(cb, fiber.sibling, depth);
  }

  function findGoldDispatch() {
    const dispatches = [];
    walkFiber(fiber => {
      let hook = fiber.memoizedState;
      while (hook) {
        const v = hook.memoizedState;
        if (typeof v === 'number' && v >= 0 && v < 999999 && hook.queue?.dispatch) {
          dispatches.push({ dispatch: hook.queue.dispatch, value: v });
        }
        hook = hook.next;
      }
    });
    return dispatches;
  }

  function setGold(amount) {
    const hits = findGoldDispatch();
    if (!hits.length) { log('No gold state found in fiber'); return; }
    hits.forEach(h => { try { h.dispatch(amount); } catch (_) {} });
    log('Set ' + hits.length + ' state(s) → ' + amount);
  }

  function getPlayers() {
    const players = [];
    walkFiber(fiber => {
      const p = fiber.memoizedProps;
      if (p && p.players && typeof p.players === 'object') {
        Object.entries(p.players).forEach(([name, data]) => {
          if (data && typeof data.gold === 'number') players.push({ name, gold: data.gold });
        });
      }
    });
    return players;
  }

  function hookColyseusRoom(room) {
    if (!room || room.__bhubHooked) return false;
    room.__bhubHooked = true;
    try {
      room.onMessage('*', (type, msg) => {
        log('[room] ' + type);
        if (msg?.correctAnswers?.length && S.curQ) {
          S.cache[nq(S.curQ)] = msg.correctAnswers[0];
          save();
          log('Learned: ' + msg.correctAnswers[0].slice(0, 40));
          if (S.autoHint) highlight(msg.correctAnswers[0]);
        }
        if (msg?.prizes) msg.prizes.forEach((p, i) => { S.prizeMap[i] = p; });
      });
    } catch (_) { return false; }
    return true;
  }

  function hookGame() {
    let found = 0;
    Object.keys(window).forEach(k => {
      const v = window[k];
      if (v && typeof v === 'object' && typeof v.onMessage === 'function') {
        if (hookColyseusRoom(v)) { found++; log('Hooked window.' + k); }
      }
    });
    walkFiber(fiber => {
      const p = fiber.memoizedProps;
      if (p?.room?.onMessage && hookColyseusRoom(p.room)) found++;
      let h = fiber.memoizedState;
      while (h) {
        const v = h.memoizedState;
        if (v && typeof v === 'object' && typeof v.onMessage === 'function' && hookColyseusRoom(v)) found++;
        h = h.next;
      }
    });
    log('Hook done. Rooms: ' + found + ' WS: ' + S.wsHooked);
  }

  /* ───── GUI HELPERS ───── */
  function el(tag, styles, attrs) {
    const e = document.createElement(tag);
    if (styles) Object.assign(e.style, styles);
    if (attrs)  Object.assign(e, attrs);
    return e;
  }

  function toggleBtn(onFn) {
    let on = false;
    const b = el('button', {
      padding:'4px 14px', borderRadius:'20px', border:'none', cursor:'pointer',
      fontSize:'11px', fontWeight:'600', background: C.card2, color: C.muted,
      transition:'all .15s',
    }, { textContent: 'OFF' });
    b.onclick = () => {
      on = !on;
      b.style.background = on ? C.green : C.card2;
      b.style.color = on ? '#fff' : C.muted;
      b.textContent = on ? 'ON' : 'OFF';
      onFn(on, b);
    };
    return b;
  }

  function actionBtn(label, fn, color) {
    const b = el('button', {
      display:'block', width:'100%', padding:'9px 12px', marginBottom:'6px',
      borderRadius:'8px', border:`1px solid ${C.border}`, background: C.card,
      color: C.text, cursor:'pointer', fontSize:'12px', fontWeight:'600',
      textAlign:'left', transition:'all .12s',
    }, { textContent: label });
    b.onmouseenter = () => { b.style.background = color || C.accent; b.style.borderColor = color || C.accent; };
    b.onmouseleave = () => { b.style.background = C.card; b.style.borderColor = C.border; };
    b.onclick = fn;
    return b;
  }

  function rowItem(label, right) {
    const d = el('div', {
      display:'flex', alignItems:'center', justifyContent:'space-between',
      padding:'9px 11px', background: C.card, borderRadius:'8px', marginBottom:'6px',
    });
    const lbl = el('span', { color: C.text, fontSize:'13px' }, { textContent: label });
    d.appendChild(lbl); d.appendChild(right);
    return d;
  }

  function secLabel(text) {
    return el('div', {
      color: C.muted, fontSize:'10px', fontWeight:'700', textTransform:'uppercase',
      letterSpacing:'1.2px', marginBottom:'5px', marginTop:'10px', paddingLeft:'2px',
    }, { textContent: text });
  }

  /* ───── TABS ───── */
  function tabAnswer() {
    const d = document.createElement('div');
    d.appendChild(secLabel('Auto'));
    d.appendChild(rowItem('Auto Answer',  toggleBtn(on => setAutoAns(on))));
    d.appendChild(rowItem('Auto Continue',toggleBtn(on => setAutoCont(on))));
    d.appendChild(rowItem('Highlight Ans',toggleBtn(on => { S.autoHint = on; if (!on) clearHL(); })));
    d.appendChild(secLabel('Manual'));
    d.appendChild(actionBtn('▶  Answer Now', () => {
      const q = qText();
      if (!q) { log('No question visible'); return; }
      S.curQ = q;
      const ans = S.cache[nq(q)];
      if (!ans) { log('Not cached — answer once to teach'); return; }
      for (const b of ansButtons()) {
        if (nq(b.textContent).includes(nq(ans))) { b.click(); log('▶ ' + ans.slice(0,40)); return; }
      }
      log('Cached: ' + ans + ' — button not found');
    }));
    d.appendChild(actionBtn('💡 Show Hint', () => {
      const q = qText(); if (!q) return;
      S.curQ = q;
      const ans = S.cache[nq(q)];
      ans ? (highlight(ans), log('Hint: ' + ans)) : log('Not cached yet');
    }));
    d.appendChild(actionBtn('🔗 Hook Game Room', () => hookGame()));

    const stat = el('div', {
      padding:'9px 11px', background: C.card, borderRadius:'8px', marginBottom:'6px',
      fontSize:'11px', lineHeight:'1.7', color: C.muted,
    });
    stat.id = 'bhub-stat';
    d.appendChild(stat);

    const logEl = el('div', {
      padding:'7px 9px', background: C.card, borderRadius:'8px',
      fontSize:'10px', fontFamily:'monospace', color: C.muted,
      maxHeight:'110px', overflowY:'auto', lineHeight:'1.5',
    });
    logEl.id = 'bhub-log';
    logEl.innerHTML = '<div>Hub v5 loaded</div>';
    d.appendChild(logEl);

    setInterval(() => {
      const s = document.getElementById('bhub-stat');
      if (!s) return;
      const q = S.curQ;
      const cached = q && S.cache[nq(q)];
      s.innerHTML =
        `WS: <b style="color:${S.wsHooked ? C.green : C.red}">${S.wsHooked ? 'Yes' : 'No'}</b> &nbsp;|&nbsp; ` +
        `Cache: <b style="color:${C.accent2}">${Object.keys(S.cache).length}</b><br>` +
        `Q: <b style="color:${cached ? C.green : C.muted}">${q ? q.slice(0,36)+'…' : 'none'}</b>`;
    }, 800);

    return d;
  }

  function tabGold() {
    const d = document.createElement('div');
    d.appendChild(secLabel('Gold Quest'));
    const wrap = el('div', { display:'flex', gap:'6px', marginBottom:'6px' });
    const inp = el('input', {
      flex:'1', padding:'8px 10px', background: C.card, border:`1px solid ${C.border}`,
      borderRadius:'8px', color: C.text, fontSize:'13px',
    }, { type:'number', placeholder:'Amount', value:'9999' });
    const setB = el('button', {
      padding:'8px 16px', background: C.accent, border:'none', borderRadius:'8px',
      color:'#fff', cursor:'pointer', fontSize:'12px', fontWeight:'700',
    }, { textContent:'Set' });
    setB.onclick = () => setGold(parseInt(inp.value) || 0);
    wrap.appendChild(inp); wrap.appendChild(setB);
    d.appendChild(wrap);
    d.appendChild(actionBtn('💰 Max Gold (99 999)', () => setGold(99999)));
    d.appendChild(actionBtn('📊 Show Gold Board', () => {
      const players = getPlayers();
      if (!players.length) { log('No player data in fiber'); return; }
      players.sort((a,b) => b.gold - a.gold).forEach((p,i) => log(i+1+'. '+p.name+': '+p.gold));
    }));
    d.appendChild(secLabel('Chests / Prizes'));
    d.appendChild(rowItem('Prize ESP', toggleBtn(on => { S.prizeEsp = on; on ? startESP() : stopESP(); })));
    d.appendChild(actionBtn('🎁 Pick Best Chest', () => {
      const chests = document.querySelectorAll('[class*="chest" i]');
      if (!chests.length) { log('No chests visible'); return; }
      let best = 0, bestV = -1;
      chests.forEach((_, i) => {
        const v = typeof S.prizeMap[i] === 'number' ? S.prizeMap[i] : 0;
        if (v > bestV) { bestV = v; best = i; }
      });
      chests[best].click(); log('Clicked chest ' + best);
    }));
    return d;
  }

  function tabTools() {
    const d = document.createElement('div');
    d.appendChild(secLabel('Visual'));
    d.appendChild(actionBtn('🌙 Toggle Dark Mode', () => {
      document.body.style.filter = document.body.style.filter ? '' : 'invert(1) hue-rotate(180deg)';
    }));
    d.appendChild(actionBtn('✨ Clear Highlights', () => { clearHL(); log('Cleared'); }));
    d.appendChild(secLabel('Game'));
    let _respawnId;
    d.appendChild(actionBtn('🔄 Auto Respawn (Battle Royale)', () => {
      clearInterval(_respawnId);
      _respawnId = setInterval(() => {
        document.querySelectorAll('button').forEach(b => {
          if (b.offsetParent && b.textContent.toLowerCase().includes('respawn')) b.click();
        });
      }, 1200);
      log('Auto-respawn watching');
    }));
    d.appendChild(actionBtn('⚡ Fast Continue Loop', () => {
      setInterval(tickAutoCont, 300);
      log('Fast continue watching');
    }));
    d.appendChild(secLabel('Debug'));
    d.appendChild(actionBtn('🔍 Scan Question Now', () => {
      const q = qText();
      log(q ? 'Q: ' + q.slice(0,80) : 'No question found');
      const btns = ansButtons();
      log('Buttons: ' + btns.length + ' — ' + btns.map(b=>b.textContent.slice(0,12)).join(' | '));
    }));
    d.appendChild(actionBtn('📡 Last 3 WS Frames', () => {
      S.wsLog.slice(0,3).forEach(m => log(m.text.slice(0,100)));
      if (!S.wsLog.length) log('No WS frames captured yet');
    }));
    d.appendChild(actionBtn('📸 Find Gold States', () => {
      const hits = findGoldDispatch();
      hits.forEach(h => log('Gold-like state: ' + h.value));
      if (!hits.length) log('Nothing found in fiber');
    }));
    return d;
  }

  function tabData() {
    const d = document.createElement('div');
    const counter = el('div', {
      textAlign:'center', padding:'14px', background: C.card, borderRadius:'8px', marginBottom:'6px',
    });
    counter.innerHTML =
      `<div style="font-size:30px;font-weight:800;color:${C.accent2}">${Object.keys(S.cache).length}</div>` +
      `<div style="font-size:11px;color:${C.muted}">Cached Answers</div>`;
    d.appendChild(counter);

    d.appendChild(actionBtn('🌐 Pull from Blooket API', async () => {
      const u = new URL(location.href);
      const id = u.searchParams.get('id') || u.searchParams.get('setId');
      if (!id) { log('No set ID in URL'); return; }
      log('Fetching set ' + id + '...');
      try {
        const r = await _fetch('https://api.blooket.com/api/questions/set?id=' + id);
        const data = await r.json();
        const qs = data.questions || data.set?.questions || [];
        qs.forEach(q => {
          if (!q.question) return;
          const ans = q.correctAnswer || q.answers?.find(a=>a.correct)?.answer;
          if (ans) S.cache[nq(q.question)] = ans;
        });
        save();
        log('Pulled ' + qs.length + ' Q — cache: ' + Object.keys(S.cache).length);
      } catch (e) { log('API error: ' + e.message); }
    }));

    d.appendChild(actionBtn('📋 Export Cache', () => {
      const json = JSON.stringify(S.cache, null, 2);
      navigator.clipboard?.writeText(json)
        .then(() => log('Copied ' + Object.keys(S.cache).length + ' entries'))
        .catch(() => log('Export: ' + json.slice(0,200)));
    }));

    let cc = 0;
    const clrBtn = actionBtn('🗑  Clear Cache  (click twice)', () => {
      if (++cc >= 2) { S.cache = {}; save(); log('Cache cleared'); cc = 0; clrBtn.textContent = '🗑  Clear Cache  (click twice)'; }
      else { clrBtn.textContent = '⚠️ Confirm clear?  Click again'; }
    }, C.red);
    d.appendChild(clrBtn);

    d.appendChild(secLabel('Recent entries'));
    const view = el('div', {
      maxHeight:'140px', overflowY:'auto', background: C.card, borderRadius:'8px',
      padding:'8px', fontSize:'10px', fontFamily:'monospace', color: C.muted, lineHeight:'1.6',
    });
    const entries = Object.entries(S.cache).reverse().slice(0, 25);
    entries.length
      ? entries.forEach(([k,v]) => {
          const line = document.createElement('div');
          line.innerHTML = `<span style="color:${C.text}">${k.slice(0,32)}</span> → <span style="color:${C.green}">${v}</span>`;
          view.appendChild(line);
        })
      : (view.textContent = 'No cached answers yet.');
    d.appendChild(view);
    return d;
  }

  /* ───── PRIZE ESP ───── */
  let _espId;
  function startESP() {
    _espId = setInterval(() => {
      document.querySelectorAll('[class*="chest" i]').forEach((el, i) => {
        if (el.dataset.bhubEsp) return;
        el.dataset.bhubEsp = '1';
        const lbl = document.createElement('div');
        Object.assign(lbl.style, {
          position:'absolute', bottom:'100%', left:'50%', transform:'translateX(-50%)',
          background:'#7c3aed', color:'#fff', fontSize:'11px', fontWeight:'700',
          padding:'2px 7px', borderRadius:'5px', pointerEvents:'none',
          zIndex:'9999', whiteSpace:'nowrap', marginBottom:'3px',
        });
        lbl.textContent = S.prizeMap[i] ?? '?';
        el.style.position = 'relative';
        el.appendChild(lbl);
      });
    }, 400);
  }
  function stopESP() { if (_espId) { clearInterval(_espId); _espId = null; } }

  /* ───── DRAGGABLE ───── */
  function makeDraggable(wrapper, handle) {
    let ox, oy, sl, st, dragging = false;
    handle.addEventListener('pointerdown', e => {
      dragging = true; handle.style.cursor = 'grabbing';
      const r = wrapper.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY; sl = r.left; st = r.top;
      wrapper.style.right = 'auto';
      wrapper.style.left = sl + 'px';
      wrapper.style.top  = st + 'px';
      e.preventDefault();
    });
    document.addEventListener('pointermove', e => {
      if (!dragging) return;
      wrapper.style.left = Math.max(0, Math.min(innerWidth  - wrapper.offsetWidth,  sl + e.clientX - ox)) + 'px';
      wrapper.style.top  = Math.max(0, Math.min(innerHeight - wrapper.offsetHeight, st + e.clientY - oy)) + 'px';
    });
    document.addEventListener('pointerup', () => { dragging = false; handle.style.cursor = 'grab'; });
  }

  /* ───── BUILD GUI ───── */
  function buildGUI() {
    const wrapper = el('div', {
      position:'fixed', top:'14px', right:'14px', width:'310px',
      zIndex:'2147483647', fontFamily:"'Segoe UI',system-ui,sans-serif",
      fontSize:'13px', color: C.text, userSelect:'none', WebkitUserSelect:'none',
    });
    wrapper.id = 'bhub-wrapper';

    const header = el('div', {
      background:'linear-gradient(135deg, #6d28d9, #9333ea 60%, #c026d3)',
      borderRadius:'11px 11px 0 0', padding:'10px 14px',
      display:'flex', alignItems:'center', justifyContent:'space-between',
      cursor:'grab', boxShadow:'0 4px 24px rgba(109,40,217,.5)',
    });
    header.innerHTML =
      `<span style="font-weight:800;font-size:14px;letter-spacing:.4px">` +
      `<span style="background:linear-gradient(90deg,#fff,#ddd6fe);-webkit-background-clip:text;color:transparent">⚡ Blooket Hub</span>` +
      `<sup style="font-size:9px;vertical-align:super;opacity:.7"> v5</sup></span>` +
      `<button id="bhub-x" style="background:rgba(255,255,255,.18);border:none;color:#fff;width:22px;height:22px;border-radius:50%;cursor:pointer;font-size:12px;line-height:1;padding:0;font-weight:700">✕</button>`;

    const tabBar = el('div', { display:'flex', background: C.card, borderBottom:`1px solid ${C.border}` });
    const TABS = ['⚡ Ans', '🪙 Gold', '🔧 Tools', '📋 Data'];
    const builders = [tabAnswer, tabGold, tabTools, tabData];
    const tabBtns = [];
    let activeTab = 0;

    TABS.forEach((label, i) => {
      const b = el('button', {
        flex:'1', padding:'9px 2px', background:'none', border:'none',
        color: i === 0 ? C.accent2 : C.muted, fontSize:'11px',
        fontWeight: i === 0 ? '700' : '400', cursor:'pointer',
        borderBottom: i === 0 ? `2px solid ${C.accent2}` : '2px solid transparent',
        transition:'all .12s', whiteSpace:'nowrap',
      }, { textContent: label });
      b.onclick = () => {
        const prev = tabBtns[activeTab];
        prev.style.color = C.muted; prev.style.fontWeight = '400'; prev.style.borderBottom = '2px solid transparent';
        activeTab = i;
        b.style.color = C.accent2; b.style.fontWeight = '700'; b.style.borderBottom = `2px solid ${C.accent2}`;
        content.innerHTML = '';
        content.appendChild(builders[i]());
      };
      tabBtns.push(b);
      tabBar.appendChild(b);
    });

    const content = el('div', { padding:'10px', maxHeight:'430px', overflowY:'auto', background: C.panel });
    content.appendChild(tabAnswer());

    const panel = el('div', {
      background: C.panel, borderRadius:'0 0 11px 11px',
      border:`1px solid ${C.border}`, borderTop:'none',
      boxShadow:'0 10px 40px rgba(0,0,0,.55)', overflow:'hidden',
    });
    panel.appendChild(tabBar);
    panel.appendChild(content);
    wrapper.appendChild(header);
    wrapper.appendChild(panel);
    document.body.appendChild(wrapper);

    document.getElementById('bhub-x').onclick = () => window.__bhub.toggle();
    makeDraggable(wrapper, header);
    return wrapper;
  }

  /* ───── INIT ───── */
  window.__bhub = {
    gui: null, visible: false,
    toggle() {
      if (!this.gui) {
        this.gui = buildGUI();
        this.visible = true;
        hookGame();
      } else if (this.visible) {
        this.gui.style.display = 'none';
        this.visible = false;
      } else {
        this.gui.style.display = '';
        this.visible = true;
      }
    },
  };

  window.__bhub.toggle();
})();
