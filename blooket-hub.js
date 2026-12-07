(function () {
  'use strict';

  // Toggle panel off if already open
  const existing = document.getElementById('bhub');
  if (existing) { existing.remove(); return; }

  // ── React fiber helpers ──────────────────────────────────────────────────
  function getRFiber(el) {
    if (!el) return null;
    for (const k of Object.keys(el)) {
      if (k.startsWith('__reactFiber') || k.startsWith('__reactInternalInstance')) return el[k];
    }
    return null;
  }

  function walkFiber(fiber, cb, depth) {
    depth = depth || 0;
    if (!fiber || depth > 70) return;
    cb(fiber);
    walkFiber(fiber.child, cb, depth + 1);
    walkFiber(fiber.sibling, cb, depth + 1);
  }

  function getRootFiber() {
    const root = document.getElementById('root');
    return root ? getRFiber(root) : null;
  }

  // ── Core Blooket actions ─────────────────────────────────────────────────

  function tryAutoAnswer() {
    let answered = false;

    // Pass 1 – look for correct=true / isCorrect=true in React props of any element
    document.querySelectorAll('*').forEach(function (el) {
      if (answered) return;
      let f = getRFiber(el);
      while (f) {
        const p = f.memoizedProps || {};
        if (p.correct === true || p.isCorrect === true || p.answer === true) {
          el.click();
          answered = true;
          break;
        }
        f = f.return;
      }
    });

    // Pass 2 – dig into React state for question.correctAnswer index
    if (!answered) {
      walkFiber(getRootFiber(), function (fiber) {
        if (answered || !fiber.memoizedState) return;
        let s = fiber.memoizedState;
        while (s) {
          const ms = s.memoizedState;
          if (ms && typeof ms === 'object' && ms.question) {
            const ca = ms.question.correctAnswer;
            if (typeof ca !== 'undefined') {
              const btns = document.querySelectorAll('[class*="answer"],[class*="Answer"],[class*="btn"]');
              if (btns[ca]) { btns[ca].click(); answered = true; }
            }
          }
          s = s.next;
        }
      });
    }

    return answered;
  }

  function setGold(amount) {
    let count = 0;
    walkFiber(getRootFiber(), function (fiber) {
      if (!fiber.memoizedState) return;
      let s = fiber.memoizedState;
      while (s) {
        const ms = s.memoizedState;
        if (ms && typeof ms === 'object' && !Array.isArray(ms)) {
          if ('gold'   in ms) { ms.gold   = amount; count++; }
          if ('tokens' in ms) { ms.tokens = amount; count++; }
          if ('bank'   in ms) { ms.bank   = amount; count++; }
          if ('coins'  in ms) { ms.coins  = amount; count++; }
        }
        s = s.next;
      }
    });
    return count;
  }

  function highlightAnswers() {
    let count = 0;
    document.querySelectorAll('*').forEach(function (el) {
      let f = getRFiber(el);
      while (f) {
        const p = f.memoizedProps || {};
        if (p.correct === true || p.isCorrect === true) {
          el.style.outline   = '4px solid #00ff88';
          el.style.boxShadow = '0 0 16px rgba(0,255,136,.65)';
          count++;
          break;
        }
        f = f.return;
      }
    });
    return count;
  }

  function clearHighlights() {
    document.querySelectorAll('*').forEach(function (el) {
      if (el.style.outline.includes('00ff88')) {
        el.style.outline = '';
        el.style.boxShadow = '';
      }
    });
  }

  function dumpState() {
    const data = {};
    walkFiber(getRootFiber(), function (fiber) {
      if (!fiber.memoizedState) return;
      let s = fiber.memoizedState;
      while (s) {
        const ms = s.memoizedState;
        if (ms && typeof ms === 'object' && !Array.isArray(ms)) Object.assign(data, ms);
        s = s.next;
      }
    });
    return data;
  }

  // ── UI ───────────────────────────────────────────────────────────────────
  const panel = document.createElement('div');
  panel.id = 'bhub';
  panel.innerHTML = [
    '<style>',
    '#bhub{position:fixed;top:20px;right:20px;width:275px;background:linear-gradient(145deg,#0d0d1a,#1a1a2e);border:2px solid #533483;border-radius:14px;padding:14px;z-index:2147483647;font-family:system-ui,sans-serif;color:#e0e0e0;box-shadow:0 8px 40px rgba(83,52,131,.55);user-select:none}',
    '#bhub h2{margin:0 0 12px;font-size:16px;color:#e94560;display:flex;justify-content:space-between;align-items:center}',
    '#bhub .drag{cursor:move;flex:1}',
    '#bhub .x{background:none;border:none;color:#e94560;font-size:19px;cursor:pointer;padding:0;line-height:1}',
    '#bhub .card{background:#1a1a2e;border:1px solid #2d2d50;border-radius:9px;padding:10px;margin-bottom:8px}',
    '#bhub .lbl{font-size:10px;color:#8892b0;text-transform:uppercase;letter-spacing:.6px;margin-bottom:6px}',
    '#bhub .st{font-size:11px;color:#8892b0;margin-top:5px;min-height:14px}',
    '#bhub button.b{background:#533483;border:none;color:#fff;border-radius:7px;padding:7px 10px;cursor:pointer;font-size:12px;font-weight:600;transition:filter .15s}',
    '#bhub button.b:hover{filter:brightness(1.25)}',
    '#bhub button.red{background:#e94560}',
    '#bhub button.grn{background:#1a7a45}',
    '#bhub input[type=number]{background:#0d0d1a;border:1px solid #533483;color:#e0e0e0;border-radius:6px;padding:6px 8px;font-size:12px;width:100%;box-sizing:border-box}',
    '#bhub .row{display:flex;gap:6px;align-items:center}',
    '#bhub .row input{flex:1}',
    '#bhub .grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}',
    '#bhub label{display:flex;align-items:center;gap:7px;cursor:pointer;font-size:12px}',
    '#bhub input[type=checkbox]{width:14px;height:14px;cursor:pointer;accent-color:#533483}',
    '#bhub .footer{font-size:10px;color:#3a2b55;text-align:center;margin-top:2px}',
    '</style>',

    '<h2>',
    '  <span class="drag" id="bhub-drag">🚀 Blooket Hub</span>',
    '  <button class="x" id="bhub-x">✕</button>',
    '</h2>',

    '<div class="card">',
    '  <div class="lbl">Auto Answer</div>',
    '  <label><input type="checkbox" id="bhub-auto"> Enable (polls every 300 ms)</label>',
    '  <div class="st" id="bhub-auto-st">Status: Off</div>',
    '</div>',

    '<div class="card">',
    '  <div class="lbl">Gold / Tokens / Bank</div>',
    '  <div class="row">',
    '    <input type="number" id="bhub-gold" value="99999" min="0" max="9999999">',
    '    <button class="b red" id="bhub-gold-btn">Set</button>',
    '  </div>',
    '  <div class="st" id="bhub-gold-st">Enter amount and click Set</div>',
    '</div>',

    '<div class="card">',
    '  <div class="lbl">Actions</div>',
    '  <div class="grid">',
    '    <button class="b" id="bhub-ans-now">Answer Now</button>',
    '    <button class="b grn" id="bhub-show-ans">Show Answers</button>',
    '    <button class="b" id="bhub-dump">Log State</button>',
    '    <button class="b" id="bhub-clr">Clear HL</button>',
    '  </div>',
    '</div>',

    '<div class="footer">Blooket Hub v2.0 — use responsibly</div>',
  ].join('');

  document.body.appendChild(panel);

  // ── Drag ─────────────────────────────────────────────────────────────────
  let drag = false, ox = 0, oy = 0;
  document.getElementById('bhub-drag').addEventListener('mousedown', function (e) {
    drag = true; ox = e.clientX - panel.offsetLeft; oy = e.clientY - panel.offsetTop;
    panel.style.right = 'auto';
  });
  document.addEventListener('mousemove', function (e) {
    if (!drag) return;
    panel.style.left = Math.max(0, e.clientX - ox) + 'px';
    panel.style.top  = Math.max(0, e.clientY - oy) + 'px';
  });
  document.addEventListener('mouseup', function () { drag = false; });

  // ── Close ─────────────────────────────────────────────────────────────────
  document.getElementById('bhub-x').onclick = function () { panel.remove(); };

  // ── Auto answer toggle ────────────────────────────────────────────────────
  var autoInt = null;
  document.getElementById('bhub-auto').addEventListener('change', function () {
    var st = document.getElementById('bhub-auto-st');
    if (this.checked) {
      autoInt = setInterval(tryAutoAnswer, 300);
      st.textContent = 'Status: Running ✓'; st.style.color = '#00ff88';
    } else {
      clearInterval(autoInt);
      st.textContent = 'Status: Off'; st.style.color = '#8892b0';
    }
  });

  // ── Gold button ───────────────────────────────────────────────────────────
  document.getElementById('bhub-gold-btn').onclick = function () {
    var amt = parseInt(document.getElementById('bhub-gold').value) || 99999;
    var n   = setGold(amt);
    var st  = document.getElementById('bhub-gold-st');
    st.textContent = n ? '✓ Applied to ' + n + ' state(s)!' : '⚠ Join a game first';
    st.style.color = n ? '#00ff88' : '#ffaa00';
  };

  // ── Answer now ────────────────────────────────────────────────────────────
  document.getElementById('bhub-ans-now').onclick = function () {
    var ok = tryAutoAnswer();
    this.textContent = ok ? '✓ Done!' : '⚠ Not found';
    var self = this;
    setTimeout(function () { self.textContent = 'Answer Now'; }, 1600);
  };

  // ── Show answers ──────────────────────────────────────────────────────────
  document.getElementById('bhub-show-ans').onclick = function () {
    var n = highlightAnswers();
    this.textContent = n ? '✓ Found ' + n : '⚠ None yet';
    var self = this;
    setTimeout(function () { self.textContent = 'Show Answers'; }, 1600);
  };

  // ── Log state ─────────────────────────────────────────────────────────────
  document.getElementById('bhub-dump').onclick = function () {
    var data = dumpState();
    console.log('[Blooket Hub] State:', data);
    var keys = Object.keys(data);
    alert('State logged to console (F12 → Console)\n\n' + keys.length + ' keys found:\n' + keys.slice(0, 25).join(', ') + (keys.length > 25 ? '…' : ''));
  };

  // ── Clear highlights ──────────────────────────────────────────────────────
  document.getElementById('bhub-clr').onclick = clearHighlights;

})();
