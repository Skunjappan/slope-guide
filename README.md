# Slope guide

A 3D ski map with turn-by-turn directions. Say where you are, type where you want to go, and get the trails and lifts to take. No build step: the site is the `docs/` folder.

## Run it

    npm start          # then open http://localhost:8080
    npm test           # route checks
    npm install && npm run test:gps   # simulated skier with live GPS, needs Chrome (set CHROME to its path)

## Put it online

1. Push this folder to a GitHub repository.
2. In the repository: Settings, Pages, Deploy from a branch, branch `main`, folder `/docs`.
3. Open the https address on your phone, tap From, then Follow my GPS, and allow location.

Location only works over https (or localhost).

## Family sharing

1. At console.firebase.google.com create a project (the free Spark plan is enough), then Build, Realtime Database, Create database, locked mode.
2. In its Rules tab paste `pipeline/family-rules.json` and publish.
3. Put the database address in `<meta name="family-db" content="">` in `docs/index.html`, run `npm run stamp`, and push.

Planning help only. Signs, ropes and ski patrol always win.
