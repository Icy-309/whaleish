# WHALEISH PAPER · chat prompts

Copy one prompt into a new chat. Keep the repo path and paper-trading rules intact.

Project: `C:\Users\user\Desktop\WHALEISH-ORIGINAL`  
Stack: Vite + React 19 + TypeScript. Dark terminal UI in `src/App.css`.  
This is **paper trading only**. Virtual SOL. No wallets, no real orders, no deposits.

---

## 1. Perps engine and ledger

```
You are working in C:\Users\user\Desktop\WHALEISH-ORIGINAL, a Solana paper-trading terminal called WHALEISH PAPER.

Audit and harden the paper perps engine in src/perpsEngine.ts and src/usePerps.ts.

Requirements:
- Isolated margin, long and short, 1x–20x, 0.05% fee, 0.5% maintenance margin.
- Separate 100 SOL perps ledger in localStorage, keyed by account.
- Live marks from DexScreener, converted to SOL.
- Liquidation, take-profit, stop-loss, funding, add-to-position, partial close.
- Reject stale quotes, opposite-side adds, and invalid TP/SL.
- Keep spot paper trading in src/RealPractice.tsx untouched except where a shared type is required.
- No real-money, wallet, or exchange connectivity.

Return a short list of bugs found, the fixes, and any remaining risk.
```

---

## 2. Perps desk UI (desktop)

```
You are working in C:\Users\user\Desktop\WHALEISH-ORIGINAL.

Improve the desktop Perps desk in src/PerpsDesk.tsx and src/Perps.css.

Target layout at ≥1100px:
- Account strip: equity, available, used margin, unrealized, session P&L.
- Left: Futures / Memes market list with live USD marks.
- Center: chart + mark / funding stats.
- Right: order ticket with Long/Short, margin, 25/50/75/100%, leverage slider, TP/SL, size, fee, liq price.
- Bottom: Positions and Fills.

Match the existing WHALEISH PAPER look: Nunito, #0b0d12 background, #12151c panels, #6078ff accents, green longs, red shorts.
Do not invent a new visual language. Keep paper-trading labels visible.
Verify the desk at 1440px and 1100px.
```

---

## 3. Mobile UX

```
You are working in C:\Users\user\Desktop\WHALEISH-ORIGINAL.

Make the Perps desk excellent on phones.

Requirements:
- 5-tab nav stays usable: Trending, Pulse, Perps, Watchlist, Portfolio.
- Market list becomes a short horizontal/vertical picker, chart stays first-class.
- Hide the desktop ticket column. Use a sticky Long/Short bar and a bottom sheet ticket.
- Positions collapse into readable cards with Close / 50% / TP-SL.
- Respect safe-area insets, 44px tap targets, and no horizontal page scroll.
- Test 390×844 and 360×740. Fix overflow, clipped buttons, and unreadable prices.
```

---

## 4. Futures markets

```
You are working in C:\Users\user\Desktop\WHALEISH-ORIGINAL.

Extend paper futures in src/futuresMarkets.ts and the Perps desk.

Current futures: SOL, BTC, ETH, JUP, BONK, WIF as Solana mints with live DexScreener marks.
Add more liquid markets only if DexScreener returns a reliable Solana pair.
Keep meme perps as a separate tab fed by the live trending board.
Each market needs pair label (SOL-PERP), chart, mark, and the same ticket.
If a mark is missing, disable the ticket and say so. Do not fake prices.
```

---

## 5. Coin page + portfolio integration

```
You are working in C:\Users\user\Desktop\WHALEISH-ORIGINAL.

Tighten the path from spot pages into perps.

- Coin page already has Spot / Perps tabs and a compact PerpTicket.
- Portfolio already lists the perps book.
- Header shows spot SOL and perps equity.
- Search on the Perps tab should open the perp market, not the spot coin page.

Check these flows:
1. Trending → coin → Perps tab → open long → Portfolio shows the position.
2. Perps desk → open BTC-PERP short → close 50% → fills update.
3. Watchlist and Pulse still open the spot coin page.
Fix any broken route, stale selected market, or mismatched P&L.
```

---

## 6. QA, polish, and ship

```
You are working in C:\Users\user\Desktop\WHALEISH-ORIGINAL.

Do a full paper-perps QA pass and ship-quality polish.

Run the app, enter through the red pill, then verify:
- /perps loads SOL-PERP with a live mark
- Futures and Memes tabs both populate
- Long and short tickets compute size, fee, and liq price
- TP/SL, liquidation, reset, and localStorage persistence
- Desktop 1440px and mobile 390px
- Existing Trending, Pulse, Watchlist, Portfolio, and spot trading still work

Fix every UI bug you find. Keep virtual-funds labeling. Do not add real trading.
When done, summarize what you verified and what still needs a human check.
```
