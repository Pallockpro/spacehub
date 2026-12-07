# 🚀 Blooket Hub v4.0

A cheat panel for [Blooket](https://blooket.com) with four tabs:
**Answer · Gold · Cyber · Data**. Run the bookmark to open it; run again to close.

---

## ✅ Supported hosts & game modes

| Host | Modes |
|---|---|
| `gold.blooket.com` | Gold Quest |
| `cyber.blooket.com` | Crypto / Cyber Attack |
| `solo.blooket.com` | Solo (all question types) |
| `blooket.com` / `play.blooket.com` | Classic / Racing / Battle Royale / Cafe / Factory / Tower of Doom / Blook Rush / Monster Brawl |

---

## How it actually works (v4 architecture)

**Old broken approach (v2/v3):** Read `correctAnswer` from React state.  
**Why it failed:** Blooket grades answers **server-side**. The correct answer is never in the client's state before you submit.

**New approach:**
- **Colyseus hosts** (`gold.`, `cyber.`): Find the Colyseus game room through the React fiber tree → hook `onMessage` → listen for `answerResult` (which contains `correctAnswers`) → cache the answer → replay it next time the same question appears. Also intercept `prizeSelected` / chest arrays for Prize ESP.
- **Solo** (`solo.`): Hook `window.fetch`, intercept Next.js Server Action responses with `correctAnswers` in the RSC payload.
- **Classic fallback**: React fiber walk for the old Firebase state shape.

Answers **learn as you play** — answer each question at least once to teach the hub, then it answers automatically from then on. The cache is saved to `localStorage` so answers carry over across sessions.

---

## Features by tab

### ⚡ Answer (all modes)
| Feature | Description |
|---|---|
| **Auto Answer** | Polls every 400 ms. Answers known questions instantly. Unknown ones are skipped (you answer, it learns). |
| **Auto Continue** | Automatically clicks the feedback/result screen so the game keeps moving |
| **Answer Now** | One-shot manual trigger |
| **Highlight** | Outlines the correct answer in green, fades wrong ones |
| **Hook Game** | Manually connects to the Colyseus room or Solo fetch interceptor |

### 🪙 Gold (Gold Quest only)
| Feature | Description |
|---|---|
| **Prize ESP** | Shows each chest's prize and its gold value above the chest before you click |
| **Pick Best Chest** | Automatically clicks the highest-value chest |
| **Click Continue** | Skips the prize reveal screen |
| **Gold Board** | Lists all players and their gold amounts live |

### 💻 Cyber (Crypto / Cyber Attack)
| Feature | Description |
|---|---|
| **Prize ESP** | Shows box prizes |
| **Password Cracker** | Collects `hackPasswordOptions` messages per target, intersects the lists to narrow down the real password index |
| **Pick Best Box** | Clicks the highest-value prize box |

### 📦 Data (all modes)
| Feature | Description |
|---|---|
| **Cached answers** | Count of answers saved to localStorage |
| **Pull Answers from API** | Tries to pre-fetch the full question set before the game starts |
| **Clear Highlights** | Removes green outlines |
| **Clear Cache** | Wipes the answer cache (two-click confirm) |
| **Export** | Copies cache JSON to clipboard |

---

## Installing in Safari

### 🖥 Mac Safari

1. **View → Show Favorites Bar** (⇧⌘B)
2. Bookmark any page (⌘D), save to Favorites Bar
3. Right-click that bookmark → **Edit Address**
4. Select all, delete, paste **one of the codes below**
5. Click Done

### 📱 iPhone / iPad Safari

1. Open any page → Share (□↑) → **Add to Bookmarks** → Save
2. Tap the **Bookmarks icon** → find it → tap **Edit**
3. Clear the URL field → paste the code → Done

### Running it

Go to **blooket.com**, join a game, then tap your bookmark. The panel opens top-right. Tap again to close.

---

## 📋 Option A — Short loader bookmark (recommended)

**185 chars. Auto-updates when the script improves.**
Copy from [`bookmarklet-loader.txt`](bookmarklet-loader.txt):

```
javascript:(function(){var s=document.createElement("script");s.src="https://cdn.jsdelivr.net/gh/Pallockpro/spacehub@main/blooket-hub.js?_="+Date.now();document.body.appendChild(s)})();
```

Requires a network connection (loads the latest script from jsDelivr CDN).

---

## 📋 Option B — Self-contained bookmark (offline-capable)

**43 KB. All code embedded. No external requests.**
Copy the full contents of [`bookmarklet.txt`](bookmarklet.txt).

---

## Tips

- **Teaching new questions:** Auto Answer only answers questions it has seen before. Each new question you answer normally teaches the hub — after that it answers automatically.
- **Gold ESP:** You must be in-game on `gold.blooket.com` for chest prizes to show. The server sends all prizes to all clients (this is the actual exploit).
- **Password crack:** The correct password index appears in every `hackPasswordOptions` message for the same target. After 2–3 hacks the intersection narrows to 1 candidate.
- **If the panel vanishes off-screen:** Run the bookmark twice (close then reopen) to reset position.

---

## Files

| File | Description |
|---|---|
| `blooket-hub.js` | Full annotated source |
| `bookmarklet.txt` | Self-contained `javascript:` URL (~43 KB) |
| `bookmarklet-loader.txt` | Short 185-char loader via jsDelivr |
| `README.md` | This file |
