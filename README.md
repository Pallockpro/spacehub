# 🚀 Blooket Hub — Bookmarklet

A drag-able cheat panel for [Blooket](https://blooket.com) with auto-answer, gold setter, answer highlighter and state inspector.

---

## Features

| Feature | What it does |
|---|---|
| **Auto Answer** | Polls every 300 ms and clicks the correct answer automatically |
| **Gold / Tokens / Bank** | Sets your in-game currency to any number during a live game |
| **Show Answers** | Outlines every correct answer in green so you can see them at a glance |
| **Answer Now** | One-shot manual trigger for the auto-answer logic |
| **Log State** | Dumps the full React game state to the browser console (F12) |
| **Clear HL** | Removes all green answer highlights |
| Panel is **draggable** | Click and drag the title bar anywhere |
| **Toggle off** | Run the bookmarklet again to close the panel |

---

## How to add it in Safari (iPhone / iPad / Mac)

### Mac Safari

1. **Show the Bookmarks Bar** — View → Show Favorites Bar (or ⇧⌘B)
2. Bookmark *any* page (⌘D) → save it somewhere easy to find, e.g. the Favorites Bar
3. Right-click the new bookmark → **Edit Address**
4. **Delete** everything in the address field
5. **Paste** the entire code block below (it starts with `javascript:`)
6. Save — the bookmark is now your bookmarklet

### iPhone / iPad Safari

1. Open any webpage and tap **Share → Add to Bookmarks** → Save
2. Tap the **Bookmarks icon** (open book) → find the bookmark you just saved → **Edit**
3. Clear the URL field entirely
4. **Paste** the code below
5. Tap Done

### How to run it

Navigate to **blooket.com**, join or start a game, then tap/click your **Blooket Hub** bookmark.  
The panel appears in the top-right corner. Run the bookmark again to close it.

---

## 📋 Bookmarklet Code

> Copy **everything** below — the whole line starting with `javascript:` — and paste it as the bookmark URL.

```
javascript:(function(){'use strict';const%20existing=document.getElementById('bhub');if(existing){existing.remove();return;}function getRFiber(el){if(!el)return null;for(const k of Object.keys(el)){if(k.startsWith('__reactFiber')||k.startsWith('__reactInternalInstance'))return el[k];}return null;}function walkFiber(fiber,cb,depth){depth=depth||0;if(!fiber||depth>70)return;cb(fiber);walkFiber(fiber.child,cb,depth+1);walkFiber(fiber.sibling,cb,depth+1);}function getRootFiber(){const root=document.getElementById('root');return root?getRFiber(root):null;}function tryAutoAnswer(){let answered=false;document.querySelectorAll('*').forEach(function(el){if(answered)return;let f=getRFiber(el);while(f){const p=f.memoizedProps||{};if(p.correct===true||p.isCorrect===true||p.answer===true){el.click();answered=true;break;}f=f.return;}});if(!answered){walkFiber(getRootFiber(),function(fiber){if(answered||!fiber.memoizedState)return;let s=fiber.memoizedState;while(s){const ms=s.memoizedState;if(ms&&typeof ms==='object'&&ms.question){const ca=ms.question.correctAnswer;if(typeof ca!=='undefined'){const btns=document.querySelectorAll('[class*="answer"],[class*="Answer"],[class*="btn"]');if(btns[ca]){btns[ca].click();answered=true;}}}s=s.next;}});}return answered;}function setGold(amount){let count=0;walkFiber(getRootFiber(),function(fiber){if(!fiber.memoizedState)return;let s=fiber.memoizedState;while(s){const ms=s.memoizedState;if(ms&&typeof ms==='object'&&!Array.isArray(ms)){if('gold'in ms){ms.gold=amount;count++;}if('tokens'in ms){ms.tokens=amount;count++;}if('bank'in ms){ms.bank=amount;count++;}if('coins'in ms){ms.coins=amount;count++;}}s=s.next;}});return count;}function highlightAnswers(){let count=0;document.querySelectorAll('*').forEach(function(el){let f=getRFiber(el);while(f){const p=f.memoizedProps||{};if(p.correct===true||p.isCorrect===true){el.style.outline='4px solid #00ff88';el.style.boxShadow='0 0 16px rgba(0,255,136,.65)';count++;break;}f=f.return;}});return count;}function clearHighlights(){document.querySelectorAll('*').forEach(function(el){if(el.style.outline.includes('00ff88')){el.style.outline='';el.style.boxShadow='';}});}function dumpState(){const data={};walkFiber(getRootFiber(),function(fiber){if(!fiber.memoizedState)return;let s=fiber.memoizedState;while(s){const ms=s.memoizedState;if(ms&&typeof ms==='object'&&!Array.isArray(ms))Object.assign(data,ms);s=s.next;}});return data;}const panel=document.createElement('div');panel.id='bhub';panel.innerHTML=['<style>','#bhub{position:fixed;top:20px;right:20px;width:275px;background:linear-gradient(145deg,#0d0d1a,#1a1a2e);border:2px solid #533483;border-radius:14px;padding:14px;z-index:2147483647;font-family:system-ui,sans-serif;color:#e0e0e0;box-shadow:0 8px 40px rgba(83,52,131,.55);user-select:none}','#bhub h2{margin:0 0 12px;font-size:16px;color:#e94560;display:flex;justify-content:space-between;align-items:center}','#bhub .drag{cursor:move;flex:1}','#bhub .x{background:none;border:none;color:#e94560;font-size:19px;cursor:pointer;padding:0;line-height:1}','#bhub .card{background:#1a1a2e;border:1px solid #2d2d50;border-radius:9px;padding:10px;margin-bottom:8px}','#bhub .lbl{font-size:10px;color:#8892b0;text-transform:uppercase;letter-spacing:.6px;margin-bottom:6px}','#bhub .st{font-size:11px;color:#8892b0;margin-top:5px;min-height:14px}','#bhub button.b{background:#533483;border:none;color:#fff;border-radius:7px;padding:7px 10px;cursor:pointer;font-size:12px;font-weight:600;transition:filter .15s}','#bhub button.b:hover{filter:brightness(1.25)}','#bhub button.red{background:#e94560}','#bhub button.grn{background:#1a7a45}','#bhub input[type=number]{background:#0d0d1a;border:1px solid #533483;color:#e0e0e0;border-radius:6px;padding:6px 8px;font-size:12px;width:100%;box-sizing:border-box}','#bhub .row{display:flex;gap:6px;align-items:center}','#bhub .row input{flex:1}','#bhub .grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}','#bhub label{display:flex;align-items:center;gap:7px;cursor:pointer;font-size:12px}','#bhub input[type=checkbox]{width:14px;height:14px;cursor:pointer;accent-color:#533483}','#bhub .footer{font-size:10px;color:#3a2b55;text-align:center;margin-top:2px}','</style>','<h2><span class="drag" id="bhub-drag">🚀 Blooket Hub</span><button class="x" id="bhub-x">✕</button></h2>','<div class="card"><div class="lbl">Auto Answer</div><label><input type="checkbox" id="bhub-auto"> Enable (polls every 300 ms)</label><div class="st" id="bhub-auto-st">Status: Off</div></div>','<div class="card"><div class="lbl">Gold / Tokens / Bank</div><div class="row"><input type="number" id="bhub-gold" value="99999" min="0" max="9999999"><button class="b red" id="bhub-gold-btn">Set</button></div><div class="st" id="bhub-gold-st">Enter amount and click Set</div></div>','<div class="card"><div class="lbl">Actions</div><div class="grid"><button class="b" id="bhub-ans-now">Answer Now</button><button class="b grn" id="bhub-show-ans">Show Answers</button><button class="b" id="bhub-dump">Log State</button><button class="b" id="bhub-clr">Clear HL</button></div></div>','<div class="footer">Blooket Hub v2.0</div>'].join('');document.body.appendChild(panel);let drag=false,ox=0,oy=0;document.getElementById('bhub-drag').addEventListener('mousedown',function(e){drag=true;ox=e.clientX-panel.offsetLeft;oy=e.clientY-panel.offsetTop;panel.style.right='auto';});document.addEventListener('mousemove',function(e){if(!drag)return;panel.style.left=Math.max(0,e.clientX-ox)+'px';panel.style.top=Math.max(0,e.clientY-oy)+'px';});document.addEventListener('mouseup',function(){drag=false;});document.getElementById('bhub-x').onclick=function(){panel.remove();};var autoInt=null;document.getElementById('bhub-auto').addEventListener('change',function(){var st=document.getElementById('bhub-auto-st');if(this.checked){autoInt=setInterval(tryAutoAnswer,300);st.textContent='Status: Running ✓';st.style.color='#00ff88';}else{clearInterval(autoInt);st.textContent='Status: Off';st.style.color='#8892b0';}});document.getElementById('bhub-gold-btn').onclick=function(){var amt=parseInt(document.getElementById('bhub-gold').value)||99999;var n=setGold(amt);var st=document.getElementById('bhub-gold-st');st.textContent=n?'✓ Applied to '+n+' state(s)!':'⚠ Join a game first';st.style.color=n?'#00ff88':'#ffaa00';};document.getElementById('bhub-ans-now').onclick=function(){var ok=tryAutoAnswer();this.textContent=ok?'✓ Done!':'⚠ Not found';var self=this;setTimeout(function(){self.textContent='Answer Now';},1600);};document.getElementById('bhub-show-ans').onclick=function(){var n=highlightAnswers();this.textContent=n?'✓ Found '+n:'⚠ None yet';var self=this;setTimeout(function(){self.textContent='Show Answers';},1600);};document.getElementById('bhub-dump').onclick=function(){var data=dumpState();console.log('[Blooket Hub] State:',data);var keys=Object.keys(data);alert('State logged to console (F12)\n\n'+keys.length+' keys:\n'+keys.slice(0,25).join(', ')+(keys.length>25?'…':''));};document.getElementById('bhub-clr').onclick=clearHighlights;})();
```

> **Tip — the full proper bookmarklet** is in [`bookmarklet.txt`](bookmarklet.txt).  
> The README version above is slightly un-encoded for readability; use `bookmarklet.txt` for the real one.

---

## Tips

- **Gold hack only works mid-game** — Blooket stores currency in its React state during a live session. Join a game first, then click Set.
- **Auto Answer** works best on Gold Quest, Racing, and Café game modes where answers are shown one at a time.
- If the panel goes off-screen, run the bookmarklet again (closes) then again (reopens at top-right).
- Open the browser console (F12 on desktop) after **Log State** to explore every game variable.

---

## Files

| File | Description |
|---|---|
| `blooket-hub.js` | Readable annotated source |
| `bookmarklet.txt` | Paste-ready `javascript:` URL for your bookmark |
| `README.md` | This file |
