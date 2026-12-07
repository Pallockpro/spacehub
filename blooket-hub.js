/**
 * Blooket Hub v4.0
 *
 * Architecture (learned from reverse-engineering the live app):
 *
 * NEW servers (Sep 2026+) run Colyseus:
 *   gold.blooket.com   – Gold Quest
 *   cyber.blooket.com  – Crypto / Cyber Attack
 *   Other modes may follow.
 *
 * Solo: solo.blooket.com (Next.js server actions)
 *
 * Classic: play.blooket.com or blooket.com
 *   (Firebase, React state) – fallback fiber walk still runs here.
 *
 * Key insight: Answers are graded SERVER-SIDE. The correct answer is NOT
 * in the client's state before answering. It arrives in `answerResult`
 * AFTER you submit. We intercept these messages, cache the answers, and
 * replay them on the next occurrence of the same question.
 */
(function () {
  'use strict';

  /* ── Toggle off if already open ─────────────────────────────────── */
  if (document.getElementById('bhub')) { document.getElementById('bhub').remove(); return; }

  /* ════════════════════════════════════════════════════════════════
     HOST DETECTION
  ═══════════════════════════════════════════════════════════════════ */
  const H      = location.hostname;
  const SOLO   = H.startsWith('solo.');
  const GOLD   = H.startsWith('gold.');
  const CYBER  = H.startsWith('cyber.');
  const COLY   = GOLD || CYBER; // Colyseus-based hosts

  /* ════════════════════════════════════════════════════════════════
     ANSWER CACHE  (persisted in localStorage per question set key)
  ═══════════════════════════════════════════════════════════════════ */
  const SKEY = 'bhub4';
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch {}
  function saveCache() { try { localStorage.setItem(SKEY, JSON.stringify(cache)); } catch {} }

  const norm   = s => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const qKey   = (text, ans) => norm(text) + '#' + (ans || []).map(norm).sort().join('|');

  function learnAnswer(text, answers, correct) {
    if (!text || !correct?.length) return false;
    const k = qKey(text, answers);
    const isNew = !cache[k];
    cache[k] = correct.map(String);
    saveCache();
    ui.setCached(Object.keys(cache).length);
    return isNew;
  }

  function lookupAnswer(text, answers) {
    const hit = cache[qKey(text, answers)];
    if (hit) return hit;
    /* Fuzzy: same question text, slightly different answer order */
    const pre = norm(text) + '#';
    if (!pre || pre === '#') return null;
    for (const [k, v] of Object.entries(cache)) {
      if (k.startsWith(pre) && v.some(c => answers.map(norm).includes(norm(c)))) return v;
    }
    return null;
  }

  /* ════════════════════════════════════════════════════════════════
     REACT FIBER WALK
     Needed to find the Colyseus room (held in a React context) and
     for the classic fallback.
  ═══════════════════════════════════════════════════════════════════ */
  function getRootFiber() {
    const root = document.getElementById('root') || document.querySelector('body>div');
    if (!root) return null;
    /* Newer React uses __reactContainer, older ones __reactFiber / __reactInternalInstance */
    const k = Object.keys(root).find(x =>
      x.startsWith('__reactContainer') ||
      x.startsWith('__reactFiber') ||
      x.startsWith('__reactInternalInstance')
    );
    if (!k) return null;
    const f = root[k];
    return f?.stateNode?.current || f;
  }

  function walkFibers(cb) {
    const root = getRootFiber();
    if (!root) return;
    const stack = [root];
    for (let n = 0; stack.length && n < 60000; n++) {
      const f = stack.pop();
      if (!f) continue;
      if (cb(f) === true) return;
      if (f.sibling) stack.push(f.sibling);
      if (f.child)   stack.push(f.child);
    }
  }

  /* ════════════════════════════════════════════════════════════════
     COLYSEUS ROOM HOOK
     The room lives in a React context value: { room: ColyseusRoom }
     We find it by looking for a context provider whose value.room has .send().
  ═══════════════════════════════════════════════════════════════════ */
  let hookedRoom = null, roomListeners = [];
  let curQ = null, qSeq = 0, ansSeq = -1;
  let prizeNow = null, chestsNow = null;
  let hackData  = {}; /* target -> { sets: [[...]], known: idx|null, wrong: Set } */

  function findRoom() {
    let room = null;
    walkFibers(f => {
      const v = f.type?._context && f.memoizedProps?.value;
      if (v?.room && typeof v.room.send === 'function') { room = v.room; return true; }
    });
    return room;
  }

  function hookRoom() {
    const room = findRoom();
    if (!room) { ui.setStatus('⚠ Not in a game — join one first'); return false; }
    if (hookedRoom === room) return true;

    /* Clean up old listeners */
    roomListeners.forEach(fn => { try { fn(); } catch {} });
    roomListeners = [];

    const on = (type, cb) => {
      const off = room.onMessage(type, cb);
      if (typeof off === 'function') roomListeners.push(off);
    };

    /* ── Core question flow ─────────────────────────────────────── */
    on('showQuestion', m => {
      if (!m?.text) return;
      curQ = m; qSeq++; prizeNow = null; chestsNow = null;
      ui.setStatus('❓ ' + m.text.slice(0, 55) + (m.text.length > 55 ? '…' : ''));
      /* Kick auto-answer attempts at multiple delays (buttons may not be in DOM yet) */
      if (state.autoMode) [0, 40, 100, 220, 450].forEach(ms => setTimeout(() => tryColyAnswer(), ms));
    });

    on('answerResult', m => {
      ansSeq = qSeq;
      const q   = curQ || getScreen();
      const correct = m?.correctAnswers;
      if (q?.text && Array.isArray(correct) && correct.length) {
        const fresh = learnAnswer(q.text, q.answers || [], correct);
        ui.setStatus('✓ Learned: ' + correct.slice(0, 2).join(', ') + (fresh ? '' : ' (already known)'));
      }
      if (state.autoContinue) setTimeout(clickContinue, 500 + Math.random() * 400);
    });

    /* ── Gold Quest prize messages ──────────────────────────────── */
    on('prizeSelected', m => { if (m && (m.text || m.type)) prizeNow = m; });

    on('*', (type, m) => {
      if (!m || typeof m !== 'object') return;
      /* Look for arrays of 2–4 prize objects (all chests at once) */
      for (const v of [m, ...Object.values(m)]) {
        if (!Array.isArray(v) || v.length < 2 || v.length > 4) continue;
        if (v.every(x => x && typeof x === 'object' && ('text' in x || 'type' in x))) {
          chestsNow = v; break;
        }
      }
    });

    /* ── Cyber / Crypto hack messages ───────────────────────────── */
    on('hackPasswordOptions', m => {
      if (!Array.isArray(m?.passwordIndexes) || !m.targetPlayerName) return;
      const t = hackData[m.targetPlayerName] || (hackData[m.targetPlayerName] = { sets: [], known: null, wrong: new Set() });
      t.sets.push(m.passwordIndexes);
      ui.updateHackTab();
    });

    on('passwordGuessResult', m => {
      /* Narrow down candidate list based on correct/incorrect */
      if (typeof m?.correct !== 'boolean') return;
      /* handled by game; we just refresh UI */
      ui.updateHackTab();
    });

    /* ── Intercept outgoing sends to track answered state ───────── */
    const origSend = room.send;
    room.send = function (type, msg) {
      if (type === 'playerAnswerQuestion') ansSeq = qSeq;
      if (type === 'submitPasswordGuess' && msg?.passwordIndex != null) {
        /* Will be resolved by passwordGuessResult */
      }
      return origSend.apply(this, arguments);
    };
    room.send.toString = () => origSend.toString();

    hookedRoom = room;
    ui.setStatus('🟢 Hooked ' + H);
    return true;
  }

  /* ════════════════════════════════════════════════════════════════
     SOLO FETCH HOOK
     Solo mode (solo.blooket.com) grades answers server-side via
     Next.js Server Actions. We intercept fetch, detect the action
     call by its Next-Action header, and read correctAnswers from
     the RSC response payload.
  ═══════════════════════════════════════════════════════════════════ */
  let soloHooked = false;
  function hookSolo() {
    if (soloHooked) return;
    soloHooked = true;
    const orig = window.fetch;
    window.fetch = async function (input, init) {
      let screenQ = null;
      try {
        const h = init?.headers;
        const isAct = h && (
          h['Next-Action'] || h['next-action'] ||
          (typeof h.get === 'function' && (h.get('Next-Action') || h.get('next-action')))
        );
        const body = isAct && typeof init.body === 'string' ? JSON.parse(init.body) : null;
        /* Body shape: [gameId, questionNum, answer, msTaken] */
        if (Array.isArray(body) && body.length === 4 && typeof body[1] === 'number') {
          screenQ = getScreen(); /* snapshot before React re-renders */
        }
      } catch {}
      const res = await orig.apply(this, arguments);
      if (screenQ?.text) {
        res.clone().text().then(t => {
          for (const line of t.split('\n')) {
            const j = line.slice(line.indexOf(':') + 1);
            if (!j.includes('correctAnswers')) continue;
            try {
              const correct = JSON.parse(j)?.data?.result?.correctAnswers;
              if (Array.isArray(correct) && correct.length) {
                learnAnswer(screenQ.text, screenQ.answers, correct);
              }
            } catch {}
          }
        }).catch(() => {});
      }
      return res;
    };
    ui.setStatus('🟢 Solo hook active');
  }

  /* ════════════════════════════════════════════════════════════════
     DOM SCREEN READER
     Read the current question text and answer buttons from the DOM.
  ═══════════════════════════════════════════════════════════════════ */
  function getScreen() {
    const text = document.querySelector("[class*='questionText']")?.textContent?.trim() || '';

    /* Try selectors from most-specific to most-general */
    let buttons = [...document.querySelectorAll("[class*='_answerButton_']")];
    if (!buttons.length) buttons = [...document.querySelectorAll("button[class*='answerButton']")];
    if (!buttons.length) buttons = [...document.querySelectorAll("[class*='AnswerBtn']")]
      .filter(el => el.tagName === 'BUTTON' || el.getAttribute('role') === 'button');

    const answers = buttons.map(b => {
      const t = b.querySelector("[class*='answerText']") || b.querySelector("[class*='AnswerText']");
      return (t?.textContent || b.textContent).trim();
    });

    const typing = document.querySelector(
      "[class*='typingAnswer'] input, input[placeholder='Type answer here'], input[placeholder*='answer' i]"
    );

    return { text, buttons, answers, typing };
  }

  /* ════════════════════════════════════════════════════════════════
     PRESS — proper React event dispatch
     Blooket's buttons listen for pointerdown/mousedown, not just click.
     Also find the React-event-bearing element (may be a child).
  ═══════════════════════════════════════════════════════════════════ */
  function findReactTarget(el) {
    const has = e => {
      const k = Object.keys(e).find(x => x.startsWith('__reactProps'));
      return k && (e[k]?.onClick || e[k]?.onPointerDown || e[k]?.onMouseDown);
    };
    if (has(el)) return el;
    for (const c of el.querySelectorAll('*')) if (has(c)) return c;
    return el;
  }

  function press(el) {
    if (!el) return;
    const t = findReactTarget(el);
    const opts = { bubbles: true, cancelable: true, view: window, button: 0 };
    const P = window.PointerEvent || MouseEvent;
    t.dispatchEvent(new P('pointerdown', opts));
    t.dispatchEvent(new MouseEvent('mousedown', opts));
    t.dispatchEvent(new P('pointerup', opts));
    t.dispatchEvent(new MouseEvent('mouseup', opts));
    t.click();
  }

  function setInputValue(input, value) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function pressEnter(el) {
    for (const t of ['keydown', 'keypress', 'keyup'])
      el.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
  }

  /* ════════════════════════════════════════════════════════════════
     AUTO ANSWER LOGIC (per engine)
  ═══════════════════════════════════════════════════════════════════ */
  const state = { autoMode: false, autoContinue: false, prizeEsp: false };

  function tryColyAnswer() {
    if (!hookRoom()) return false;
    if (ansSeq === qSeq) return false; /* already answered this round */
    const s = getScreen();
    const q = curQ || s;
    if (!q?.text && !s.buttons.length && !s.typing) return false;

    const correct = lookupAnswer(q.text || s.text, q.answers || s.answers);
    if (!correct) return false;

    if (s.typing) {
      const ans = correct.find(c => s.answers.some(a => norm(a) === norm(c))) || correct[0];
      setInputValue(s.typing, ans);
      pressEnter(s.typing);
      s.typing.form?.requestSubmit?.();
      ansSeq = qSeq;
      return true;
    }

    const targetAnswers = q.answers?.length ? q.answers : s.answers;
    const j = targetAnswers.findIndex(a => correct.map(norm).includes(norm(a)));
    if (j >= 0 && s.buttons[j]) {
      press(s.buttons[j]);
      ansSeq = qSeq;
      return true;
    }
    return false;
  }

  function trySoloAnswer() {
    hookSolo();
    const s = getScreen();
    if (!s.text) return false;
    const correct = lookupAnswer(s.text, s.answers);
    if (!correct) return false;

    if (s.typing) {
      setInputValue(s.typing, correct[0]);
      pressEnter(s.typing);
      s.typing.form?.requestSubmit?.();
      return true;
    }
    const j = s.answers.findIndex(a => correct.map(norm).includes(norm(a)));
    if (j >= 0 && s.buttons[j]) { press(s.buttons[j]); return true; }
    return false;
  }

  function tryClassicAnswer() {
    /* Fallback for classic blooket.com / play.blooket.com (old Firebase React) */
    let answered = false;
    walkFibers(f => {
      if (answered) return;
      const s = f.stateNode?.state;
      if (!s) return;
      const q = s.question ||
        (Array.isArray(s.questions) && s.questions[s.questionIndex ?? s.questionNum ?? 0]);
      if (q && typeof q.correctAnswer !== 'undefined') {
        const idx = Number(q.correctAnswer);
        const btns = getScreen().buttons;
        if (btns[idx]) { press(btns[idx]); answered = true; }
      }
    });
    return answered;
  }

  function tryAnswer() {
    if (SOLO)  return trySoloAnswer();
    if (COLY)  return tryColyAnswer();
    return tryColyAnswer() || tryClassicAnswer(); /* try both on main blooket.com */
  }

  function clickContinue() {
    for (const sel of [
      "[class*='goNextButton']", "[class*='nextBtn']", "[class*='continueBtn']",
      "[class*='feedbackContainer']", "[class*='resultContainer']",
    ]) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) { press(el); return true; }
    }
    return false;
  }

  /* ════════════════════════════════════════════════════════════════
     HIGHLIGHT
  ═══════════════════════════════════════════════════════════════════ */
  function highlightAnswers() {
    const s = getScreen();
    const q = curQ || s;
    const correct = lookupAnswer(q.text || s.text, q.answers || s.answers);
    clearHL();
    if (!correct) { ui.setStatus('⚠ Not learned yet — answer it once first'); return 0; }
    let n = 0;
    s.buttons.forEach((btn, i) => {
      const ok = correct.map(norm).includes(norm(s.answers[i]));
      btn.style.outline = ok ? '4px solid #00e676' : '';
      btn.style.opacity = ok ? '1' : '0.35';
      if (ok) n++;
    });
    return n;
  }

  function clearHL() {
    document.querySelectorAll('*').forEach(el => {
      if (el.style?.outline?.includes('00e676')) { el.style.outline = ''; el.style.opacity = ''; }
    });
  }

  /* ════════════════════════════════════════════════════════════════
     GOLD QUEST HELPERS
  ═══════════════════════════════════════════════════════════════════ */
  function getPlayers() {
    const room = hookedRoom || findRoom();
    const players = room?.state?.players;
    if (!players) return [];
    const me = (() => {
      const iter = typeof players.entries === 'function' ? players.entries() : Object.entries(players);
      for (const [name, p] of iter) if (p?.sessionId === room.sessionId) return name;
    })();
    const plain = typeof players.toJSON === 'function' ? players.toJSON() : players;
    return Object.entries(plain)
      .map(([name, p]) => ({ name, gold: Number(p?.gold ?? p?.score ?? 0), isMe: name === me }))
      .sort((a, b) => b.gold - a.gold);
  }

  function prizeValue(prize, myGold, topOtherGold) {
    if (!prize) return 0;
    const t = (String(prize.type || '') + ' ' + String(prize.text || '')).toLowerCase();
    const v = Math.abs(Number(prize.val || prize.amount || (t.match(/\d+(\.\d+)?/) || [0])[0]) || 0);
    if (t.includes('swap'))    return topOtherGold - myGold;
    if (t.includes('take') || t.includes('steal')) return topOtherGold * (v > 1 ? v / 100 : v || 0.25);
    if (t.includes('lose'))    return -(myGold * (v > 1 ? v / 100 : v) || v);
    if (t.includes('triple'))  return myGold * 2;
    if (t.includes('double') || t.includes('2x')) return myGold;
    if (t.includes('nothing')) return 0;
    return v;
  }

  /* ════════════════════════════════════════════════════════════════
     PRIZE ESP (Gold Quest / Crypto)
  ═══════════════════════════════════════════════════════════════════ */
  const ESP = 'bhub-esp';

  function clearEsp() { document.querySelectorAll('.' + ESP).forEach(e => e.remove()); }

  function showPrizeEsp() {
    clearEsp();
    const players = getPlayers();
    const me = players.find(p => p.isMe);
    const topOther = players.filter(p => !p.isMe)[0]?.gold || 0;

    if (chestsNow?.length) {
      /* Show a label above each chest */
      const chestEls = [...document.querySelectorAll("[class*='chest' i], [class*='choice' i]")]
        .filter(el => !el.closest('.' + ESP));
      chestsNow.forEach((prize, i) => {
        const el = chestEls[i];
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const val  = prizeValue(prize, me?.gold || 0, topOther);
        const ov   = document.createElement('div');
        ov.className = ESP;
        ov.textContent = (prize.text || prize.type || '?') + ' (' + (val >= 0 ? '+' : '') + Math.round(val) + ')';
        ov.style.cssText = [
          'position:fixed',
          'left:' + (rect.left + rect.width / 2) + 'px',
          'top:'  + (rect.top  - 38) + 'px',
          'transform:translateX(-50%)',
          'background:' + (val > 0 ? '#1a6b40' : val < 0 ? '#7a1a1a' : '#333'),
          'color:#fff', 'padding:3px 9px', 'border-radius:6px',
          'font:700 12px system-ui', 'z-index:2147483646',
          'pointer-events:none', 'white-space:nowrap',
        ].join(';');
        document.body.appendChild(ov);
      });
    } else if (prizeNow) {
      const val  = prizeValue(prizeNow, me?.gold || 0, topOther);
      const ov   = document.createElement('div');
      ov.className = ESP;
      ov.textContent = 'Prize: ' + (prizeNow.text || prizeNow.type || '?') +
                       ' (' + (val >= 0 ? '+' : '') + Math.round(val) + ')';
      ov.style.cssText = [
        'position:fixed', 'top:60px', 'left:50%', 'transform:translateX(-50%)',
        'background:rgba(0,0,0,.8)', 'color:#9fe8b0', 'padding:9px 18px',
        'border-radius:9px', 'font:700 18px system-ui', 'z-index:2147483646',
        'pointer-events:none',
      ].join(';');
      document.body.appendChild(ov);
    }
  }

  function pickBestChest() {
    if (!chestsNow?.length) { ui.setStatus('⚠ No chest prizes visible yet'); return false; }
    const players  = getPlayers();
    const me       = players.find(p => p.isMe);
    const topOther = players.filter(p => !p.isMe)[0]?.gold || 0;
    let best = 0, bestVal = -Infinity;
    chestsNow.forEach((prize, i) => {
      const v = prizeValue(prize, me?.gold || 0, topOther);
      if (v > bestVal) { bestVal = v; best = i; }
    });
    const chestEls = [...document.querySelectorAll("[class*='chest' i], [class*='choice' i]")]
      .filter(el => !el.closest('.' + ESP));
    if (chestEls[best]) {
      press(chestEls[best]);
      ui.setStatus('✓ Picked chest ' + (best + 1) + ': ' + (chestsNow[best].text || '?'));
      return true;
    }
    return false;
  }

  /* ════════════════════════════════════════════════════════════════
     PULL ANSWERS FROM API
     Blooket's API can serve the full question set (with answers)
     before the game starts. We try common endpoint patterns.
  ═══════════════════════════════════════════════════════════════════ */
  async function pullAnswers() {
    ui.setStatus('⏳ Pulling…');
    const room  = hookedRoom || findRoom();
    const state = room?.state?.toJSON?.() ?? room?.state ?? {};
    const ids   = new Set([
      ...(JSON.stringify(state).match(/\b[0-9a-f]{24}\b/g) || []),
      ...(location.pathname.match(/[0-9a-f]{24}/g) || []),
      ...[...document.querySelectorAll('a[href*="/set/"]')]
        .map(a => (a.getAttribute('href').match(/\/set\/([0-9a-f]{24})/) || [])[1])
        .filter(Boolean),
    ]);

    function harvestObj(o, depth) {
      if (!o || typeof o !== 'object' || depth > 7) return 0;
      let n = 0;
      const text = o.question ?? o.text;
      if (typeof text === 'string' && Array.isArray(o.answers) && Array.isArray(o.correctAnswers) && o.correctAnswers.length) {
        if (learnAnswer(String(text), o.answers.map(String), o.correctAnswers)) n++;
        return n;
      }
      for (const v of Array.isArray(o) ? o : Object.values(o)) n += harvestObj(v, depth + 1);
      return n;
    }

    let total = 0;
    for (const id of ids) {
      for (const url of [
        `/api/gamequestionsets?gameId=${id}`,
        `https://dashboard.blooket.com/api/games?gameId=${id}`,
      ]) {
        try {
          const r = await fetch(url, { credentials: 'include' });
          if (!r.ok) continue;
          total += harvestObj(await r.json(), 0);
          if (total) break;
        } catch {}
      }
    }
    ui.setStatus(total ? `✓ Pulled ${total} answers!` : '⚠ No API access — answers learn as you play');
    return total;
  }

  /* ════════════════════════════════════════════════════════════════
     UI
  ═══════════════════════════════════════════════════════════════════ */
  const CSS = `
#bhub{position:fixed;top:14px;right:14px;width:290px;
  background:linear-gradient(150deg,#09091a,#13132a);
  border:1.5px solid #4620a0;border-radius:14px;padding:0;
  z-index:2147483647;font-family:system-ui,-apple-system,sans-serif;
  color:#ddd;box-shadow:0 12px 48px rgba(70,32,160,.5);
  touch-action:none;overflow:hidden;}
#bhub *{box-sizing:border-box}
#bhub .hdr{display:flex;align-items:center;gap:8px;padding:11px 13px 8px;cursor:grab;background:rgba(255,255,255,.04);}
#bhub .hdr:active{cursor:grabbing}
#bhub .htitle{flex:1;font-size:14px;font-weight:700;color:#c084fc;letter-spacing:.3px}
#bhub .hmode{font-size:10px;color:#7070a0;background:#1a1a30;padding:2px 6px;border-radius:4px}
#bhub .xbtn{background:none;border:none;color:#9050e0;font-size:19px;cursor:pointer;padding:0 2px;line-height:1}
#bhub .stbar{font-size:11px;padding:4px 13px;background:rgba(255,255,255,.025);
  color:#8080b0;border-bottom:1px solid #1e1e3a;min-height:22px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#bhub .tabs{display:flex;border-bottom:1px solid #1e1e3a;}
#bhub .tab{flex:1;text-align:center;padding:7px 4px;font-size:11px;font-weight:600;color:#6060a0;
  cursor:pointer;transition:color .15s;border-bottom:2px solid transparent;user-select:none}
#bhub .tab:hover{color:#a080e0}
#bhub .tab.on{color:#c084fc;border-bottom-color:#c084fc}
#bhub .pane{display:none;padding:10px 12px 12px}
#bhub .pane.on{display:block}
#bhub .row{display:flex;gap:7px;align-items:center;margin-bottom:7px}
#bhub .row:last-child{margin-bottom:0}
#bhub .lbl{flex:1;font-size:12px}
#bhub .sub{font-size:10px;color:#7070a0}
#bhub .btn{background:#4620a0;border:none;color:#fff;border-radius:7px;
  padding:7px 11px;cursor:pointer;font-size:12px;font-weight:600;transition:filter .15s;white-space:nowrap}
#bhub .btn:hover{filter:brightness(1.3)}
#bhub .btn:active{filter:brightness(.8)}
#bhub .btn.red{background:#8b1a1a}
#bhub .btn.grn{background:#1a5a30}
#bhub .btn.w{width:100%;margin-bottom:7px}
#bhub .toggle{position:relative;width:38px;height:21px;flex-shrink:0}
#bhub .toggle input{opacity:0;width:0;height:0;position:absolute}
#bhub .tslider{position:absolute;inset:0;background:#222240;border-radius:21px;cursor:pointer;transition:background .2s}
#bhub .tslider::before{content:'';position:absolute;width:15px;height:15px;left:3px;top:3px;
  background:#888;border-radius:50%;transition:.2s}
#bhub .toggle input:checked+.tslider{background:#4620a0}
#bhub .toggle input:checked+.tslider::before{transform:translateX(17px);background:#c084fc}
#bhub .kv{display:flex;justify-content:space-between;font-size:11px;color:#8080b0;padding:2px 0}
#bhub .board{font-size:11px;max-height:90px;overflow-y:auto;border:1px solid #2a1a4a;border-radius:6px;padding:5px 7px}
#bhub .board .me{color:#c084fc;font-weight:700}
#bhub input[type=number]{background:#07071a;border:1px solid #4620a0;color:#ddd;
  border-radius:7px;padding:5px 7px;font-size:12px;width:100%}
#bhub .sep{border:none;border-top:1px solid #1e1e3a;margin:8px 0}
#bhub .foot{font-size:10px;color:#2a1a4a;text-align:center;padding:5px 0 7px}
`;

  const TABS = [
    { id: 'answer', label: '⚡ Answer' },
    { id: 'gold',   label: '🪙 Gold'  },
    { id: 'cyber',  label: '💻 Cyber' },
    { id: 'data',   label: '📦 Data'  },
  ];

  const modeLabel = GOLD ? 'gold' : CYBER ? 'cyber' : SOLO ? 'solo' : 'classic';

  const tmpl = `
<style>${CSS}</style>
<div class="hdr" id="bhub-drag">
  <span class="htitle">🚀 Blooket Hub</span>
  <span class="hmode">${modeLabel}</span>
  <button class="xbtn" id="bhub-x">✕</button>
</div>
<div class="stbar" id="bhub-status">Ready — open a game then hook</div>
<div class="tabs">
  ${TABS.map((t, i) => `<div class="tab${i === 0 ? ' on' : ''}" data-tab="${t.id}">${t.label}</div>`).join('')}
</div>

<!-- ── ANSWER TAB ─────────────────────────────────────────────── -->
<div class="pane on" id="pane-answer">
  <div class="row">
    <div class="lbl">Auto Answer <div class="sub">Learns &amp; replays answers<br>Answer once per new question to teach it</div></div>
    <label class="toggle"><input type="checkbox" id="bhub-auto"><span class="tslider"></span></label>
  </div>
  <hr class="sep">
  <div class="row">
    <div class="lbl">Auto Continue <div class="sub">Clicks feedback screen automatically</div></div>
    <label class="toggle"><input type="checkbox" id="bhub-autocont"><span class="tslider"></span></label>
  </div>
  <hr class="sep">
  <div class="row">
    <button class="btn" id="bhub-ans-now" style="flex:1">Answer Now</button>
    <button class="btn grn" id="bhub-hl" style="flex:1">Highlight</button>
  </div>
  <div class="row">
    <button class="btn w" id="bhub-hook">${COLY ? 'Hook Game Room' : SOLO ? 'Hook Solo Fetch' : 'Hook Game'}</button>
  </div>
</div>

<!-- ── GOLD TAB ───────────────────────────────────────────────── -->
<div class="pane" id="pane-gold">
  <div class="row">
    <div class="lbl">Prize ESP <div class="sub">Shows each chest's prize &amp; value</div></div>
    <label class="toggle"><input type="checkbox" id="bhub-esp"><span class="tslider"></span></label>
  </div>
  <hr class="sep">
  <div class="row">
    <button class="btn" style="flex:1" id="bhub-bestchest">Pick Best Chest</button>
    <button class="btn grn" style="flex:1" id="bhub-cont">Click Continue</button>
  </div>
  <hr class="sep">
  <div class="lbl" style="margin-bottom:5px">Gold Board</div>
  <div class="board" id="bhub-board">Not in a Gold Quest game</div>
  <div class="row" style="margin-top:7px">
    <button class="btn w" id="bhub-refresh-board">Refresh Board</button>
  </div>
</div>

<!-- ── CYBER TAB ──────────────────────────────────────────────── -->
<div class="pane" id="pane-cyber">
  <div class="row">
    <div class="lbl">Prize ESP <div class="sub">Shows box prizes before clicking</div></div>
    <label class="toggle"><input type="checkbox" id="bhub-cesp"><span class="tslider"></span></label>
  </div>
  <hr class="sep">
  <div class="lbl" style="margin-bottom:4px">Password Cracker</div>
  <div class="sub" style="margin-bottom:6px">Intersects seen password lists to find the real one</div>
  <div class="board" id="bhub-hackboard">No hack data yet — start a hack to see candidates</div>
  <hr class="sep">
  <div class="row">
    <button class="btn w" id="bhub-pickbox">Pick Best Box</button>
  </div>
</div>

<!-- ── DATA TAB ───────────────────────────────────────────────── -->
<div class="pane" id="pane-data">
  <div class="kv"><span>Cached answers</span><span id="bhub-cached">${Object.keys(cache).length}</span></div>
  <div class="kv"><span>Engine</span><span>${COLY ? 'Colyseus' : SOLO ? 'Next.js Solo' : 'Classic'}</span></div>
  <div class="kv"><span>Host</span><span style="max-width:160px;overflow:hidden;text-overflow:ellipsis">${H}</span></div>
  <hr class="sep">
  <button class="btn w" id="bhub-pull">Pull Answers from API</button>
  <button class="btn w" id="bhub-hl-cl">Clear Highlights</button>
  <button class="btn w red" id="bhub-clear">Clear Answer Cache</button>
  <hr class="sep">
  <div class="sub">Export cache to clipboard</div>
  <button class="btn w" id="bhub-export" style="margin-top:5px">Export</button>
</div>

<div class="foot">Blooket Hub v4.0</div>
`;

  const panel = document.createElement('div');
  panel.id = 'bhub';
  panel.innerHTML = tmpl;
  document.body.appendChild(panel);

  /* ── Namespace for UI callbacks ───────────────────────────────── */
  const ui = {
    setStatus(msg) {
      const el = document.getElementById('bhub-status');
      if (el) el.textContent = msg;
    },
    setCached(n) {
      const el = document.getElementById('bhub-cached');
      if (el) el.textContent = n;
    },
    updateHackTab() {
      const el = document.getElementById('bhub-hackboard');
      if (!el) return;
      const entries = Object.entries(hackData);
      if (!entries.length) { el.textContent = 'No hack data yet'; return; }
      el.innerHTML = entries.map(([target, t]) => {
        /* Intersect all sets to find candidate(s) */
        let candidates = t.sets[0] ? [...t.sets[0]] : [];
        for (const s of t.sets.slice(1)) candidates = candidates.filter(x => s.includes(x));
        candidates = candidates.filter(x => !t.wrong?.has(x));
        const best = t.known != null ? t.known : (candidates[0] ?? '?');
        return `<div><b>${target}</b>: index <b>${best}</b> (${candidates.length} candidate${candidates.length !== 1 ? 's' : ''})</div>`;
      }).join('');
    },
    updateBoard() {
      const el = document.getElementById('bhub-board');
      if (!el) return;
      const players = getPlayers();
      if (!players.length) { el.textContent = 'Not in a Gold Quest game'; return; }
      el.innerHTML = players.map(p =>
        `<div class="${p.isMe ? 'me' : ''}">${p.isMe ? '👤 ' : ''}${p.name}: ${p.gold.toLocaleString()} 🪙</div>`
      ).join('');
    },
  };

  /* ── Tabs ─────────────────────────────────────────────────────── */
  panel.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', function () {
      panel.querySelectorAll('.tab').forEach(t => t.classList.remove('on'));
      panel.querySelectorAll('.pane').forEach(p => p.classList.remove('on'));
      this.classList.add('on');
      const pane = document.getElementById('pane-' + this.dataset.tab);
      if (pane) pane.classList.add('on');
    });
  });

  /* ── Close ────────────────────────────────────────────────────── */
  document.getElementById('bhub-x').addEventListener('click', () => {
    clearEsp();
    clearHL();
    panel.remove();
  });

  /* ── Drag (mouse + touch) ─────────────────────────────────────── */
  (function setupDrag() {
    const handle = document.getElementById('bhub-drag');
    let active = false, startX = 0, startY = 0, originL = 0, originT = 0;
    function getXY(e) { const s = e.touches ? e.touches[0] : e; return { x: s.clientX, y: s.clientY }; }
    function onStart(e) {
      active = true;
      const { x, y } = getXY(e);
      startX = x; startY = y;
      const r = panel.getBoundingClientRect();
      originL = r.left; originT = r.top;
      panel.style.right = 'auto';
      panel.style.left = originL + 'px';
      panel.style.top  = originT + 'px';
      e.preventDefault();
    }
    function onMove(e) {
      if (!active) return;
      const { x, y } = getXY(e);
      panel.style.left = Math.max(0, Math.min(window.innerWidth  - panel.offsetWidth,  originL + x - startX)) + 'px';
      panel.style.top  = Math.max(0, Math.min(window.innerHeight - panel.offsetHeight, originT + y - startY)) + 'px';
      e.preventDefault();
    }
    function onEnd() { active = false; }
    handle.addEventListener('mousedown',  onStart, { passive: false });
    handle.addEventListener('touchstart', onStart, { passive: false });
    document.addEventListener('mousemove',  onMove);
    document.addEventListener('touchmove',  onMove, { passive: false });
    document.addEventListener('mouseup',  onEnd);
    document.addEventListener('touchend', onEnd);
  }());

  /* ── Auto Answer toggle ───────────────────────────────────────── */
  let autoInt = null;
  document.getElementById('bhub-auto').addEventListener('change', function () {
    state.autoMode = this.checked;
    if (this.checked) {
      if (COLY) hookRoom(); else if (SOLO) hookSolo();
      autoInt = setInterval(() => { if (COLY) tryColyAnswer(); else if (SOLO) trySoloAnswer(); else tryAnswer(); }, 400);
      ui.setStatus('⏩ Auto Answer on — answer once to teach each question');
    } else {
      clearInterval(autoInt);
      ui.setStatus('Auto Answer off');
    }
  });

  /* ── Auto Continue toggle ─────────────────────────────────────── */
  document.getElementById('bhub-autocont').addEventListener('change', function () {
    state.autoContinue = this.checked;
  });

  /* ── Answer Now ───────────────────────────────────────────────── */
  document.getElementById('bhub-ans-now').addEventListener('click', function () {
    const ok = tryAnswer();
    this.textContent = ok ? '✓ Done!' : '⚠ Not cached yet';
    setTimeout(() => { this.textContent = 'Answer Now'; }, 1600);
    if (!ok) ui.setStatus('⚠ Answer the question once manually so it gets cached');
  });

  /* ── Highlight ────────────────────────────────────────────────── */
  document.getElementById('bhub-hl').addEventListener('click', function () {
    const n = highlightAnswers();
    this.textContent = n ? '✓ Found' : '⚠ None';
    setTimeout(() => { this.textContent = 'Highlight'; }, 1600);
  });

  /* ── Hook button ──────────────────────────────────────────────── */
  document.getElementById('bhub-hook').addEventListener('click', function () {
    if (SOLO) { hookSolo(); return; }
    hookRoom();
  });

  /* ── Prize ESP toggle (Gold + Cyber both use it) ──────────────── */
  let espInt = null;
  function setupEspToggle(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', function () {
      state.prizeEsp = this.checked;
      if (this.checked) {
        hookRoom();
        espInt = setInterval(showPrizeEsp, 300);
      } else {
        clearInterval(espInt);
        clearEsp();
      }
    });
  }
  setupEspToggle('bhub-esp');
  setupEspToggle('bhub-cesp');

  /* ── Best Chest ───────────────────────────────────────────────── */
  document.getElementById('bhub-bestchest').addEventListener('click', () => { hookRoom(); pickBestChest(); });
  document.getElementById('bhub-pickbox').addEventListener('click', () => { hookRoom(); pickBestChest(); });

  /* ── Click Continue ───────────────────────────────────────────── */
  document.getElementById('bhub-cont').addEventListener('click', () => {
    const ok = clickContinue();
    ui.setStatus(ok ? '✓ Clicked continue' : '⚠ No continue button found');
  });

  /* ── Gold Board ───────────────────────────────────────────────── */
  document.getElementById('bhub-refresh-board').addEventListener('click', () => {
    hookRoom();
    ui.updateBoard();
  });

  /* ── Data tab buttons ─────────────────────────────────────────── */
  document.getElementById('bhub-pull').addEventListener('click', () => { pullAnswers(); });

  document.getElementById('bhub-hl-cl').addEventListener('click', () => {
    clearHL();
    clearEsp();
    ui.setStatus('Highlights cleared');
  });

  document.getElementById('bhub-clear').addEventListener('click', function () {
    if (this.dataset.armed) {
      cache = {};
      saveCache();
      ui.setCached(0);
      ui.setStatus('Cache cleared');
      delete this.dataset.armed;
      this.textContent = 'Clear Answer Cache';
    } else {
      this.dataset.armed = '1';
      this.textContent = 'Click again to confirm';
      setTimeout(() => { delete this.dataset.armed; this.textContent = 'Clear Answer Cache'; }, 3000);
    }
  });

  document.getElementById('bhub-export').addEventListener('click', () => {
    const json = JSON.stringify(cache, null, 2);
    navigator.clipboard?.writeText(json).then(
      () => ui.setStatus('✓ Copied ' + Object.keys(cache).length + ' answers to clipboard'),
      () => ui.setStatus('⚠ Clipboard blocked — open console to see data')
    );
    console.log('[Blooket Hub] Answer cache:', cache);
  });

  /* ── Auto-init based on host ──────────────────────────────────── */
  if (SOLO) {
    hookSolo();
  } else if (COLY || document.getElementById('root')) {
    /* Defer hook until the React app has mounted */
    setTimeout(() => {
      if (hookRoom()) {
        /* Try to pull answers immediately on load */
        pullAnswers().catch(() => {});
      }
    }, 800);
  }

})();
