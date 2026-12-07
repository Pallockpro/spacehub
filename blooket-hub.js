/**
 * Blooket Hub v3.0
 * Works on: Gold Quest, Racing, Battle Royale, Cafe, Factory,
 *           Tower of Doom, Blook Rush, Monster Brawl, Deceptiv-o, Classic
 */
(function () {
  'use strict';

  /* ── toggle off if already open ─────────────────────────────────────── */
  const existing = document.getElementById('bhub');
  if (existing) { existing.remove(); return; }

  /* ════════════════════════════════════════════════════════════════════
     REACT INTERNALS
     Blooket is a React app. We get game state by walking the fiber tree
     from the root DOM node. Class components expose .stateNode.state
     and can be patched with .stateNode.setState(). Hook-based components
     expose a linked list at fiber.memoizedState.
  ═══════════════════════════════════════════════════════════════════════ */

  function getFiberKey(el) {
    return Object.keys(el).find(k =>
      k.startsWith('__reactFiber') ||
      k.startsWith('__reactInternalInstance')
    );
  }

  function getFiber(el) {
    if (!el) return null;
    const k = getFiberKey(el);
    return k ? el[k] : null;
  }

  function getRootFiber() {
    return getFiber(document.getElementById('root'));
  }

  /* Walk every fiber node breadth-first up to maxDepth */
  function walkFiber(fiber, cb, maxDepth) {
    maxDepth = maxDepth || 80;
    const queue = [{ f: fiber, d: 0 }];
    while (queue.length) {
      const { f, d } = queue.shift();
      if (!f || d > maxDepth) continue;
      cb(f);
      if (f.child)   queue.push({ f: f.child,   d: d + 1 });
      if (f.sibling) queue.push({ f: f.sibling, d: d + 1 });
    }
  }

  /* Return the first value that passes the test, found anywhere in the tree */
  function findInFibers(test) {
    let found = null;
    walkFiber(getRootFiber(), function (fiber) {
      if (found) return;
      const result = test(fiber);
      if (result !== null && result !== undefined && result !== false) found = result;
    });
    return found;
  }

  /* ════════════════════════════════════════════════════════════════════
     QUESTION FINDER
     Blooket stores the current question (with .correctAnswer index) in
     the state of the top-level game class component, OR in a hook state.
     We scan both paths.
  ═══════════════════════════════════════════════════════════════════════ */

  function extractQuestion(obj) {
    if (!obj || typeof obj !== 'object') return null;
    /* Direct question object: { correctAnswer: N, answers: [...] } */
    if (typeof obj.correctAnswer !== 'undefined') return obj;
    /* Nested under .question */
    if (obj.question && typeof obj.question.correctAnswer !== 'undefined') return obj.question;
    /* Array of questions with an index */
    if (Array.isArray(obj.questions) && typeof obj.questionIndex === 'number') {
      const q = obj.questions[obj.questionIndex];
      if (q && typeof q.correctAnswer !== 'undefined') return q;
    }
    if (Array.isArray(obj.questions) && typeof obj.questionNum === 'number') {
      const q = obj.questions[obj.questionNum];
      if (q && typeof q.correctAnswer !== 'undefined') return q;
    }
    return null;
  }

  function getCurrentQuestion() {
    return findInFibers(function (fiber) {
      /* Class components */
      if (fiber.stateNode && fiber.stateNode.state) {
        const q = extractQuestion(fiber.stateNode.state);
        if (q) return q;
      }
      /* Hook-based (useState / useReducer linked list) */
      let hook = fiber.memoizedState;
      while (hook) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && !Array.isArray(ms)) {
          const q = extractQuestion(ms);
          if (q) return q;
        }
        hook = hook.next;
      }
      return null;
    });
  }

  /* ════════════════════════════════════════════════════════════════════
     AUTO ANSWER
     1. Get the correct answer index from the question object
     2. Click the nth answer button on the page

     Blooket renders answer buttons with CSS module class names like
     "AnswerBtn_container__XXXXX" — we match the prefix.
  ═══════════════════════════════════════════════════════════════════════ */

  /* Collect answer button elements visible right now */
  function getAnswerButtons() {
    const selectors = [
      '[class*="AnswerBtn"]',
      '[class*="answerBtn"]',
      '[class*="answer-btn"]',
      '[class*="answerContainer"]',
      '[class*="choiceContainer"]',
      '[class*="option"]',
    ];
    for (const sel of selectors) {
      const els = Array.from(document.querySelectorAll(sel));
      /* Keep only leaf-ish nodes that are actually clickable */
      const clickable = els.filter(function (el) {
        return el.tagName === 'BUTTON' ||
               el.getAttribute('role') === 'button' ||
               typeof el.onclick === 'function' ||
               el.style.cursor === 'pointer';
      });
      if (clickable.length >= 2) return clickable;
      if (els.length >= 2) return els;
    }
    return [];
  }

  function tryAutoAnswer() {
    const q = getCurrentQuestion();
    if (!q) return false;

    const idx = Number(q.correctAnswer);
    if (isNaN(idx)) return false;

    /* Try clicking by index */
    const btns = getAnswerButtons();
    if (btns[idx]) {
      btns[idx].click();
      return true;
    }

    /* Fallback: match by answer text */
    if (Array.isArray(q.answers) && q.answers[idx] != null) {
      const target = String(q.answers[idx]).trim().toLowerCase();
      const all = document.querySelectorAll('button, [role="button"]');
      for (const el of all) {
        if (el.textContent.trim().toLowerCase() === target) {
          el.click();
          return true;
        }
      }
    }

    return false;
  }

  /* ════════════════════════════════════════════════════════════════════
     GOLD / TOKEN SETTER
     We walk the fiber tree looking for class component stateNodes that
     hold gold-like state keys and call setState() — this triggers a real
     React re-render so the UI updates.
     We also patch hook-based states via their queue.dispatch.
  ═══════════════════════════════════════════════════════════════════════ */

  const GOLD_KEYS = ['gold', 'myGold', 'tokens', 'token', 'bank', 'coins', 'money', 'blooks'];

  function setGold(amount) {
    let count = 0;

    walkFiber(getRootFiber(), function (fiber) {
      /* Class component path */
      if (fiber.stateNode && typeof fiber.stateNode.setState === 'function' && fiber.stateNode.state) {
        const s = fiber.stateNode.state;
        const patch = {};
        GOLD_KEYS.forEach(function (k) { if (k in s) patch[k] = amount; });
        if (Object.keys(patch).length) {
          try { fiber.stateNode.setState(patch); count++; } catch (e) {}
        }
      }

      /* Hook path — patch memoizedState value and dispatch to trigger render */
      let hook = fiber.memoizedState;
      while (hook) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && !Array.isArray(ms)) {
          const keys = GOLD_KEYS.filter(function (k) { return k in ms; });
          if (keys.length && hook.queue && typeof hook.queue.dispatch === 'function') {
            const next = Object.assign({}, ms);
            keys.forEach(function (k) { next[k] = amount; });
            try { hook.queue.dispatch(next); count++; } catch (e) {}
          }
        }
        hook = hook ? hook.next : null;
      }
    });

    return count;
  }

  /* ════════════════════════════════════════════════════════════════════
     HIGHLIGHT CORRECT ANSWERS
     Walk DOM, check React props for correctAnswer index, outline buttons.
  ═══════════════════════════════════════════════════════════════════════ */

  function highlightAnswers() {
    const q = getCurrentQuestion();
    if (!q) {
      /* Fallback: green-outline any element whose React props say correct */
      let n = 0;
      document.querySelectorAll('*').forEach(function (el) {
        const f = getFiber(el);
        if (!f) return;
        let cur = f;
        while (cur) {
          const p = cur.memoizedProps || {};
          if (p.correct === true || p.isCorrect === true || p.rightAnswer === true) {
            el.style.outline = '4px solid #00ff88';
            el.style.boxShadow = '0 0 16px rgba(0,255,136,.6)';
            n++;
            break;
          }
          cur = cur.return;
        }
      });
      return n;
    }

    const idx = Number(q.correctAnswer);
    const btns = getAnswerButtons();
    if (btns[idx]) {
      btns[idx].style.outline = '4px solid #00ff88';
      btns[idx].style.boxShadow = '0 0 16px rgba(0,255,136,.6)';
      return 1;
    }
    return 0;
  }

  function clearHighlights() {
    document.querySelectorAll('*').forEach(function (el) {
      if (el.style && el.style.outline.includes('00ff88')) {
        el.style.outline = '';
        el.style.boxShadow = '';
      }
    });
  }

  /* ════════════════════════════════════════════════════════════════════
     STATE DUMP (debug helper)
  ═══════════════════════════════════════════════════════════════════════ */

  function dumpState() {
    const data = {};
    walkFiber(getRootFiber(), function (fiber) {
      /* Class */
      if (fiber.stateNode && fiber.stateNode.state) {
        Object.assign(data, fiber.stateNode.state);
      }
      /* Hooks */
      let hook = fiber.memoizedState;
      while (hook) {
        const ms = hook.memoizedState;
        if (ms && typeof ms === 'object' && !Array.isArray(ms)) Object.assign(data, ms);
        hook = hook ? hook.next : null;
      }
    });
    return data;
  }

  /* ════════════════════════════════════════════════════════════════════
     UI
  ═══════════════════════════════════════════════════════════════════════ */

  const css = `
#bhub{
  position:fixed;top:16px;right:16px;width:270px;
  background:linear-gradient(150deg,#0a0a16,#141430);
  border:1.5px solid #4b2d9e;border-radius:14px;padding:14px;
  z-index:2147483647;font-family:system-ui,-apple-system,sans-serif;
  color:#ddd;box-shadow:0 10px 44px rgba(75,45,158,.5);
  touch-action:none;
}
#bhub *{box-sizing:border-box}
#bhub .hdr{
  display:flex;justify-content:space-between;align-items:center;
  margin-bottom:12px;cursor:grab;
}
#bhub .hdr:active{cursor:grabbing}
#bhub .title{font-size:15px;font-weight:700;color:#e040fb;letter-spacing:.3px}
#bhub .xbtn{
  background:none;border:none;color:#e040fb;font-size:20px;
  cursor:pointer;padding:0 2px;line-height:1;
}
#bhub .card{
  background:#0e0e22;border:1px solid #2a1e5e;border-radius:9px;
  padding:10px;margin-bottom:8px;
}
#bhub .lbl{
  font-size:10px;color:#7070a0;text-transform:uppercase;
  letter-spacing:.6px;margin-bottom:7px;
}
#bhub .st{font-size:11px;color:#7070a0;margin-top:5px;min-height:14px}
#bhub .btn{
  background:#4b2d9e;border:none;color:#fff;border-radius:7px;
  padding:7px 10px;cursor:pointer;font-size:12px;font-weight:600;
  transition:filter .15s;
}
#bhub .btn:hover{filter:brightness(1.3)}
#bhub .btn:active{filter:brightness(.85)}
#bhub .red{background:#c0392b}
#bhub .grn{background:#1a6b40}
#bhub input[type=number]{
  background:#07071a;border:1px solid #4b2d9e;color:#ddd;
  border-radius:7px;padding:6px 8px;font-size:12px;width:100%;
}
#bhub .row{display:flex;gap:6px;align-items:center}
#bhub .row input{flex:1}
#bhub .grid2{display:grid;grid-template-columns:1fr 1fr;gap:5px}
#bhub label{display:flex;align-items:center;gap:7px;cursor:pointer;font-size:12px}
#bhub input[type=checkbox]{width:14px;height:14px;accent-color:#e040fb;cursor:pointer}
#bhub .foot{font-size:10px;color:#2d1e5e;text-align:center;padding-top:2px}
`;

  const html = `
<style>${css}</style>
<div class="hdr" id="bhub-drag">
  <span class="title">🚀 Blooket Hub</span>
  <button class="xbtn" id="bhub-x">✕</button>
</div>

<div class="card">
  <div class="lbl">Auto Answer — all game modes</div>
  <label>
    <input type="checkbox" id="bhub-auto">
    Enable (fires every 350 ms)
  </label>
  <div class="st" id="bhub-auto-st">Status: Off</div>
</div>

<div class="card">
  <div class="lbl">Gold / Tokens / Bank / Coins</div>
  <div class="row">
    <input type="number" id="bhub-gold-val" value="99999" min="0" max="99999999">
    <button class="btn red" id="bhub-gold-btn">Set</button>
  </div>
  <div class="st" id="bhub-gold-st">Join a game then click Set</div>
</div>

<div class="card">
  <div class="lbl">Actions</div>
  <div class="grid2">
    <button class="btn" id="bhub-ans-now">Answer Now</button>
    <button class="btn grn" id="bhub-show">Show Answers</button>
    <button class="btn" id="bhub-dump">Log State</button>
    <button class="btn" id="bhub-clr">Clear HL</button>
  </div>
</div>

<div class="foot">Blooket Hub v3.0</div>
`;

  const panel = document.createElement('div');
  panel.id = 'bhub';
  panel.innerHTML = html;
  document.body.appendChild(panel);

  /* ── Close ─────────────────────────────────────────────────────────── */
  document.getElementById('bhub-x').addEventListener('click', function () { panel.remove(); });

  /* ── Drag — works on both mouse and touch ───────────────────────────── */
  (function setupDrag() {
    const handle = document.getElementById('bhub-drag');
    let active = false, startX = 0, startY = 0, originL = 0, originT = 0;

    function getPos(e) {
      const src = e.touches ? e.touches[0] : e;
      return { x: src.clientX, y: src.clientY };
    }

    function onStart(e) {
      active = true;
      const pos = getPos(e);
      startX = pos.x; startY = pos.y;
      const rect = panel.getBoundingClientRect();
      originL = rect.left; originT = rect.top;
      panel.style.right = 'auto';
      panel.style.left = originL + 'px';
      panel.style.top  = originT + 'px';
      e.preventDefault();
    }

    function onMove(e) {
      if (!active) return;
      const pos = getPos(e);
      const dx = pos.x - startX, dy = pos.y - startY;
      panel.style.left = Math.max(0, Math.min(window.innerWidth  - panel.offsetWidth,  originL + dx)) + 'px';
      panel.style.top  = Math.max(0, Math.min(window.innerHeight - panel.offsetHeight, originT + dy)) + 'px';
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

  /* ── Auto answer toggle ─────────────────────────────────────────────── */
  var autoInt = null;
  document.getElementById('bhub-auto').addEventListener('change', function () {
    var st = document.getElementById('bhub-auto-st');
    if (this.checked) {
      autoInt = setInterval(tryAutoAnswer, 350);
      st.textContent = 'Running ✓ — waiting for question…';
      st.style.color = '#00e676';
    } else {
      clearInterval(autoInt);
      st.textContent = 'Status: Off';
      st.style.color = '#7070a0';
    }
  });

  /* ── Gold button ────────────────────────────────────────────────────── */
  document.getElementById('bhub-gold-btn').addEventListener('click', function () {
    var amt = parseInt(document.getElementById('bhub-gold-val').value, 10);
    if (isNaN(amt) || amt < 0) amt = 99999;
    var n = setGold(amt);
    var st = document.getElementById('bhub-gold-st');
    if (n) {
      st.textContent = '✓ Set ' + amt.toLocaleString() + ' on ' + n + ' state(s)';
      st.style.color = '#00e676';
    } else {
      st.textContent = '⚠ Not in-game yet — join first';
      st.style.color = '#ffa726';
    }
  });

  /* ── Answer Now ─────────────────────────────────────────────────────── */
  document.getElementById('bhub-ans-now').addEventListener('click', function () {
    var ok = tryAutoAnswer();
    this.textContent = ok ? '✓ Done!' : '⚠ No question';
    var self = this;
    setTimeout(function () { self.textContent = 'Answer Now'; }, 1600);
  });

  /* ── Show Answers ───────────────────────────────────────────────────── */
  document.getElementById('bhub-show').addEventListener('click', function () {
    var n = highlightAnswers();
    this.textContent = n ? '✓ Found ' + n : '⚠ Not found';
    var self = this;
    setTimeout(function () { self.textContent = 'Show Answers'; }, 1600);
  });

  /* ── Log State ──────────────────────────────────────────────────────── */
  document.getElementById('bhub-dump').addEventListener('click', function () {
    var data = dumpState();
    var keys = Object.keys(data);
    console.log('[Blooket Hub v3] Full state:', data);
    alert('Logged to console (open DevTools → Console)\n\n' +
          keys.length + ' keys:\n' + keys.slice(0, 30).join(', ') +
          (keys.length > 30 ? '…' : ''));
  });

  /* ── Clear highlights ───────────────────────────────────────────────── */
  document.getElementById('bhub-clr').addEventListener('click', clearHighlights);

})();
