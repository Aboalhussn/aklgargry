# CLAUDE.md — Akul Karkari Habibi (اكل كركري حبيبي)

Read this first. It is the single source of truth for what this game is and how to build it.

## What it is
An original, God Field–style **multiplayer turn-based card battle game** to play with friends.
Epic high-fantasy look (NOT cartoony), **black & gold** theme, **portrait** phone layout.
Do NOT copy God Field names, art, gods or exact cards — everything is our own.

## Owner decisions (do not change without asking)
- Platforms: Android APK + web (same codebase). Portrait only.
- Multiplayer: **private rooms joined by a code**, 2–6 players, plus an offline **vs CPU** mode (1–5 bots). No public matchmaking.
- Turn-based: each player's turn is one step of the round. Last player alive wins (HP 0 = "صعد" / ascended).
- Cards: dealt randomly at game start; **every used card is replaced by a new random card** from a weighted pool. No deck building.
- Resources: HP (red), MP (blue), Gold (gold). Show them as **colored numbers only** (no "HP/MP/G" labels).
- Status effects (curse, fog, poison, …) are shown as **icons**, never text.
- Card types: attack, attack+ (stacks on a weapon), defense (blocks specific attacks/elements), magic (costs MP), gold & trading (buy/sell/swap with players), curses/statuses (some transferable), special (reflect, dodge, steal…), guardians, legendary.
- In-room chat + emoji.
- No levels, ranks, unlocks or meta-progression. Just play together.
- Languages: **Arabic (RTL) + English (LTR)** with an in-app toggle. Every user-facing string must exist in both.
- Attack animation: the **icon/art of the played card flies** from attacker to target, target shakes, damage number pops, with a **slap ("راشدي") sound** on impact.

## Stack
- Frontend: React + TypeScript + Vite, Capacitor for Android. Theme tokens only (no raw colours in components).
- Backend: Python **Flask + Flask-SocketIO** (real-time rooms) + SQL (SQLite in dev) for rooms/sessions.
- Server is authoritative: it deals cards, validates plays, resolves damage, and broadcasts state.
- Reconnect: a dropped player rejoins the same room with the code and their name/token.

## Theme tokens
| token | value |
|---|---|
| page | #0B0A08 |
| card | #16130D |
| field | #211C12 |
| line | #3A3020 |
| gold | #D4AF37 (light #F0D27A / #F6DE8D, dark #8A6A1C) |
| text | #F5ECD6 |
| muted | #B7A986 |
| hp | #C8443A (text on dark #F09A90) |
| mp | #3F86C9 (text on dark #8EC3F2) |
| curse | #7B4FB8 (text on dark #C9AEF0) |

Fonts: Aref Ruqaa (Arabic display), Cairo (Arabic UI), Cinzel (English display), plus a readable Latin UI font for English (e.g. Inter).

## Repo layout
- `design/screens/` — the approved design canvas (Claude Design `.dc.html` artboards). Open each file to read layout, copy and colours. `canvas.json` is the board index.
  - `Main` = app icon, `Theme` = tokens, `Cards` = card frame per type, `Home`, `Lobby`, `Battle`, `Defend`, `Win` = screens.
- `assets/icon.svg` — the game icon (source for launcher icons).
- `data/cards.json` — every card with stats, elements, effects (AR + EN), rarity, draw weight, art brief.
- `data/rules.md` / `data/rules.en.md` — full rules (Arabic / English). `data/sim.py` — balance simulation.
- `client/public/cards/` — card art (Blender renders, JPG), one file per card id. Blender scripts live outside the repo for now.
- `docs/` — brief and decisions.

## Live design canvas
https://claude.ai/artifact/JZj2tr3sQ7Gz3u6kqURUZN (the files in `design/screens/` are a copy of it).

## Status (v1)
- Online play is **serverless peer-to-peer** by default: `client/src/p2p.ts` — the room creator's device hosts the authoritative TS engine, guests connect over WebRTC (PeerJS broker). Site: GitHub Pages (`gh-pages` branch, `.github/workflows/pages.yml`).
- Optional dedicated server: engine (`server/engine.py`) + Flask-SocketIO (`server/app.py`), used only when a server URL is set in ⚙. Keep both engines in sync.
- Offline vs CPU (1–5 bots): `client/src/engine.ts` (TS port of the engine — keep in sync with server/engine.py) + `client/src/local.ts` (bot AI). Works with no server.
- Not yet: player-to-player trade offers (merchant buy/sell and gold cards are in), music.
