# 🚀 Blooket Hub v3.0

A drag-able cheat panel for [Blooket](https://blooket.com).  
Run the bookmark once to open it, again to close it.

---

## ✅ Supported game modes

Gold Quest · Racing · Battle Royale · Cafe · Factory · Tower of Doom · Blook Rush · Monster Brawl · Deceptiv-o · Classic

---

## Features

| Feature | Details |
|---|---|
| **Auto Answer** | Polls every 350 ms, reads the correct answer index from React state, clicks it |
| **Gold / Tokens / Bank / Coins** | Calls `setState()` on the live React component — UI actually updates |
| **Show Answers** | Outlines the correct answer button in green |
| **Answer Now** | One-shot manual trigger |
| **Log State** | Dumps full game state to the browser console (F12) |
| **Clear Highlights** | Removes green outlines |
| **Draggable** | Mouse *and* touch — works cleanly on iPhone/iPad |
| **Toggle** | Re-run the bookmark to close the panel |

---

## How it works

Blooket is a React app. The hub walks the React fiber tree starting from
`document.getElementById('root')`, locates the game component (class-based
or hooks-based), reads `question.correctAnswer`, and either calls
`.click()` on the right button or calls `setState()` with the patched
gold value. No external scripts loaded, no network requests.

---

## 📋 Bookmarklet — copy the FULL line below

> The code is in [`bookmarklet.txt`](bookmarklet.txt). Copy every character  
> (it starts with `javascript:` and is one long line).

---

## Safari — step by step

### Mac

1. **View → Show Favorites Bar** (or ⇧⌘B) so you can see the bar
2. Bookmark *any* page with **⌘D**, save it to the Favorites Bar
3. Right-click the new bookmark → **Edit Address**
4. **Select all** in the address field and **delete** it
5. **Paste** the entire contents of `bookmarklet.txt`
6. Click **Done**

### iPhone / iPad

1. Open any page → tap **Share** (□↑) → **Add to Bookmarks** → Save
2. Tap the **Bookmarks icon** (open book) → find the bookmark → tap **Edit**
3. Tap the URL field, **Select All**, **Delete**
4. **Paste** the code from `bookmarklet.txt`
5. Tap **Done**

### How to run

Go to **blooket.com**, join or start a game, then tap your **Blooket Hub**
bookmark. The panel appears in the top-right corner (draggable on both
mouse and touch). Tap the bookmark again to close it.

---

## Tips

- **Gold:** Join a game first, *then* click Set. The number goes into every
  gold/token/bank/coins field React is tracking and triggers a re-render.
- **Auto Answer:** Enable it before the question appears. It fires every
  350 ms and clicks as soon as it sees a question with a `correctAnswer`.
- **Log State:** Use this to find key names if gold isn't applying — check
  the console for fields like `myGold`, `tokens`, `bank`, etc.
- If the panel goes off-screen, re-run the bookmark to close + reopen it
  at the default position.

---

## Files

| File | Description |
|---|---|
| `blooket-hub.js` | Full annotated source (read this) |
| `bookmarklet.txt` | Paste-ready `javascript:` URL |
| `README.md` | This file |
