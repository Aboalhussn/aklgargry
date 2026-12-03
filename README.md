# Akul Karkari Habibi · اكل كركري حبيبي

An epic-fantasy multiplayer card battle game (2–6 players, private rooms by code), Android + web, Arabic + English.

لعبة معارك بطاقات جماعية بطابع فانتازيا ملحمية، من 2 إلى 6 لاعبين بغرف خاصة بكود، للأندرويد والمتصفح، عربي وإنكليزي.

## Play
1. **Deploy the server (one time):** [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Aboalhussn/aklgargry)
   It builds the `Dockerfile` (web client + Flask-SocketIO server) on Render's free plan. Open the URL it gives you — that is the web version of the game.
2. **Android:** download `akul-karkari-habibi.apk` from the [latest release](https://github.com/Aboalhussn/aklgargry/releases/latest).
   The APK connects to `https://akul-karkari-habibi.onrender.com` by default. If your Render URL is different, set the repo variable
   `SERVER_URL` (Settings → Secrets and variables → Actions → Variables) and re-run the "Android APK" workflow, or change it in the app (⚙ on the home screen).
3. One player taps **Create a room**, shares the 5-letter code, the others **Join**, the host starts.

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
