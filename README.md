# Akul Karkari Habibi · اكل كركري حبيبي

An epic-fantasy multiplayer card battle game (2–6 players, private rooms by code), Android + web, Arabic + English.

لعبة معارك بطاقات جماعية بطابع فانتازيا ملحمية، من 2 إلى 6 لاعبين بغرف خاصة بكود، للأندرويد والمتصفح، عربي وإنكليزي.

## Play
- **Website (no server needed):** https://aboalhussn.github.io/aklgargry/ — open it on several phones.
  One phone taps **Create a room** and shares the 5-letter code; the others **Join**. The creator's phone hosts the match and the
  others connect to it directly (WebRTC via the free PeerJS broker). Keep the creator's phone open during the match.
- **Android:** [`akul-karkari-habibi.apk`](https://github.com/Aboalhussn/aklgargry/releases/latest/download/akul-karkari-habibi.apk) — same online mode plus **Play vs CPU** offline.
- **Optional dedicated server:** the Flask-SocketIO server in `server/` still works (Dockerfile / `render.yaml`). Put its address in ⚙ on the home screen to use it instead of peer-to-peer.

## Develop
```bash
# server (port 5055)
cd server && pip install -r requirements.txt && PORT=5055 python app.py
# client (vite dev server proxies /socket.io to 5055)
cd client && npm install && npm run dev
# tests
cd server && python test_engine.py 300      # 300 random full games through the engine
python test_socket.py http://127.0.0.1:5055  # 3 socket bots play a match
python e2e.py ar                             # 3 browser phones play through the UI (needs Chrome + playwright)
```

## Layout
- `server/engine.py` — authoritative rules engine (`data/rules.en.md`), `server/app.py` — rooms, timers, reconnect, chat.
- `client/` — React + TypeScript + Vite, Capacitor Android. Card art in `client/public/cards/` (Blender renders).
- `data/` — 77 cards, rules (AR/EN), balance sim. `design/` — Claude Design canvas copy. See [CLAUDE.md](CLAUDE.md).
