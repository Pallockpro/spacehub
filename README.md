# ⚡ Blooket Hub v5

A custom cheat panel for [Blooket](https://blooket.com) with four tabs: **Answer · Gold · Tools · Data**. Run the bookmark to open it; run again to close. Fully draggable on mobile and desktop.

---

## ✅ Supported hosts & game modes

| Host | Modes |
|---|---|
| `gold.blooket.com` | Gold Quest |
| `cyber.blooket.com` | Crypto / Cyber Attack |
| `solo.blooket.com` | Solo (all question types) |
| `blooket.com` / `play.blooket.com` | Classic · Racing · Battle Royale · Cafe · Factory · Tower of Doom · Blook Rush · Monster Brawl |

---

## How it works

Blooket grades answers **server-side** — the correct answer is never in the client's state before you submit. The hub uses three interception layers:

1. **WebSocket hook** — intercepts all Colyseus frames the moment a connection opens; scans binary (msgpack) and text frames for `correctAnswers` / `correctAnswer` fields and caches them.
2. **Fetch hook** — intercepts Next.js Server Action responses (Solo mode) for the same fields.
3. **Colyseus room hook** — walks the React fiber tree to find the live game room object and attaches an `onMessage('*')` listener.

Answers **learn as you play**: answer each question once normally, the hub caches the correct answer, then auto-answers from cache every time the same question appears. The cache persists across sessions in `localStorage` (`bhub5`).

---

## Features by tab

### ⚡ Ans (all modes)
| Feature | Description |
|---|---|
| **Auto Answer** | Polls every 400 ms. Clicks the cached correct answer automatically. |
| **Auto Continue** | Automatically clicks Next / Continue / Keep Playing buttons. |
| **Highlight Ans** | Outlines the correct answer in green, fades wrong ones. |
| **Answer Now** | One-shot manual trigger from cache. |
| **Show Hint** | Shows highlight without auto-clicking. |
| **Hook Game Room** | Manually re-attempts Colyseus room hook + WS status. |
| **Status / Log** | Live display of WS hook state, cache count, current question. |

### 🪙 Gold (Gold Quest)
| Feature | Description |
|---|---|
| **Set Gold** | Type any amount and hit Set to dispatch directly into React state. |
| **Max Gold** | Sets gold to 99 999. |
| **Show Gold Board** | Lists all players and their gold from React fiber. |
| **Prize ESP** | Labels each chest with its prize value above the chest. |
| **Pick Best Chest** | Clicks the chest with the highest known prize value. |

### 🔧 Tools (all modes)
| Feature | Description |
|---|---|
| **Toggle Dark Mode** | Inverts page colors. |
| **Clear Highlights** | Removes green outlines. |
| **Auto Respawn** | Watches for Respawn button (Battle Royale) and clicks it. |
| **Fast Continue Loop** | Aggressive 300 ms continue polling. |
| **Scan Question** | Logs current question text and detected answer buttons. |
| **Last 3 WS Frames** | Shows recent WebSocket frame content for debugging. |
| **Find Gold States** | Logs React fiber states that look like gold values. |

### 📋 Data (all modes)
| Feature | Description |
|---|---|
| **Cache count** | Number of answers saved to localStorage. |
| **Pull from API** | Pre-fetches the full question set from Blooket's API (needs set ID in URL). |
| **Export Cache** | Copies cache JSON to clipboard. |
| **Clear Cache** | Two-click confirm to wipe. |
| **Recent entries** | Shows last 25 cached question → answer pairs. |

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

Go to **blooket.com**, join or start a game, then tap your bookmark. The panel opens top-right. Drag by the purple header to move it. Tap the bookmark again to close.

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

**~45 KB. All code embedded. No external requests.**
Copy the full contents of [`bookmarklet.txt`](bookmarklet.txt).

---

## Tips

- **Teaching new questions:** Auto Answer only answers questions it has seen before. Each new question you answer manually teaches the hub — after that it answers automatically.
- **Gold ESP:** You must be in-game on `gold.blooket.com` for chest prizes to show. The server sends all prizes to all clients.
- **If the panel vanishes off-screen:** Run the bookmark twice (close then reopen) to reset position to top-right.
- **WS hook says No:** Click **Hook Game Room** after joining a game — the WebSocket was opened before the bookmark ran, so click Hook to reconnect.

---

## Files

| File | Description |
|---|---|
| `blooket-hub.js` | Full source |
| `bookmarklet.txt` | Self-contained `javascript:` URL (~45 KB) |
| `bookmarklet-loader.txt` | Short 185-char loader via jsDelivr |
| `README.md` | This file |
