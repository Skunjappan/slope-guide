# Slope guide: handoff

Goal: on any Ikon Pass mountain, open a 3D model, know where the skier is (GPS or input), type a destination, and get exact directions by trail and lift. Deer Valley first. The first version ran as a Claude artifact, which blocks location. It moves to GitHub Pages so live GPS works.

## Layout

- `docs/` is the whole site, plain files with no bundler
  - `index.html`: markup and styles. On phones the map fills the screen and `#side` is a drag-up panel with three heights (`snap('peek'|'half'|'full')` in app.js); `fit()` measures it and `lens()` shifts the camera so routes stay in the visible part of the map. From 820px wide it is a fixed sidebar. While guiding, `#turn` shows the current step and any warning
  - `router.js`: route finding, no page code, also loads in Node
  - `app.js`: 3D map, search, guide, GPS, closures, GPX stats
  - `family.js`: family groups, encryption and syncing, no page code, also loads in Node. The screens for it are in `app.js`
  - `voice.js`: how steps sound and matching spoken place names, no page code, also loads in Node. Speaking and the `#to=` link are in `app.js`
  - `sw.js`: offline copy. Run `npm run stamp` after any change in `docs/` outside `data/`, or phones keep the old version; `npm test` checks this
  - `vendor/`: three.js r128, MapControls and the Overpass font, kept locally for offline use
  - `data/<id>.json` and `.jpg`: one mountain each
- `pipeline/`: `fetch.sh` downloads sources, `build.py` writes `docs/data/`, `status_dv.py` holds Deer Valley ratings and closures, `apply_status.py` puts them into the data without a rebuild
- `pipeline/family-rules.json`: security rules for the Firebase database
- `pipeline/alta.py` and `status_alta.py`: Alta, from OpenStreetMap, USGS 3DEP and NLCD instead of a ready-made pack. Run `python3 pipeline/alta.py && python3 pipeline/build.py alta`
- `tests/`: `voice.js` (what Siri might hear, and what it should find), `family.js` (sharing and privacy; `node tests/family.js serve` runs the site with a made-up family), `connectivity.js` (can every lift reach every lift), `routes.js` (prints real routes to eyeball), `gps.js` (fake skier in Chrome)

Rebuild one mountain: `pip install -r pipeline/requirements.txt && sh pipeline/fetch.sh && python3 pipeline/build.py deer-valley`

## Data format

Local metres, x east, y north, from `utm: [zone, easting, northing]`. `nodes` [x,y,z]. `runs` {n name, d difficulty 1 green, 2 blue, 3 double blue, 4 black, 5 double black, g groomed, p node list going downhill, c closed, u not in the resort report}. `lifts` {n, t type, p [bottom, top], c closed}. `links` [from, to] short skates between runs and lifts. `places` {n, x, y, p nodes}. `grid` is a height grid, base64 uint16, tenths of a metre above z0, first row south.

## How routing works

Dijkstra over edges, not nodes, so changing trail costs 40 s and routes have fewer turns. A lift ride costs 240 s extra for the line. Displayed times leave lines out. If nothing open works, it raises the difficulty, then allows closed runs at a heavy penalty and says which ones.

## Voice and Siri

A Siri Shortcut opens `#to=<spoken words>`; `wished()` reads it, `ask()` shows the match, and one tap on Start turns on speech and location (`set()`), then `grant()` starts guiding on the first position. The tap is needed: iPhones only let a page speak after one. If a sentence never starts, `speak()` asks for a tap. Steps are spoken by `speakStep()` and again shortly before a turn by `headsUp()`. Never start guiding by voice through something closed or harder than the chosen level: say so and wait. A link opens in Safari, whose storage is separate from the home screen copy.

## Family sharing

A family code makes both the room address and an AES key (HKDF), so the Firebase Realtime Database holds only scrambled text and a time. Never log the code or put it in a query string; invites carry it after `#`, which browsers do not send. The database address goes in `<meta name="family-db">` in `index.html`; empty hides the feature. Destinations, level and closures stay on each phone. Riding a lift is detected from steady movement up its line, and then the start or destination is the lift's top. Always show how old a location is.

New groups have a first and last day (up to 32 days), held in the code itself: 15 random letters, 3 for the first day counted from Jan 1, 2026, 1 for the length, 1 check letter. Changing them makes a different room, so nobody can stretch a group. `Family.when()` gives before, on or over; `step()` starts and ends sharing. This is enforced by the app on each phone, not by the database rules. After the last day a phone removes its own place and forgets the code the next time it is open with signal. Older 16-letter codes have no end and still work.

## Tested

- Family: three simulated people against a stand-in database, and two people on the real Firebase in a desktop browser, not yet real phones

- Deer Valley: all 1,122 lift-to-lift pairs connect with everything open; routes to every place read through
- Voice: about 40 spoken phrases and every Deer Valley and Alta name; whole simulated trips with the sentences recorded. Never heard on a real iPhone, with AirPods, or from a real shortcut
- Alta: all 132 lift pairs connect, about 20 main routes read through, not checked by anyone who skis there. 18 of 136 trails cannot be reached, mostly hike-to chutes and closed areas
- GPS: simulated positions only (follows steps, reroutes when off route). Never tried on snow
- GPX: tested with a made-up track, not a real Slopes export
- The other nine mountains load, but routes were not reviewed. Known gaps: Crystal (65 of 139 trails unreachable), Snowbird (53 of 205), some lifts at Big Sky, Copper, Snowmass and Steamboat

## Known limits

- A web page cannot send location with the phone locked or the app in the background. Family then see the last place and its age
- Closures are updated by hand: edit `pipeline/status_dv.py` (statuses, `CLOSED`, `AS_OF`, `NOTE`), then run `python3 pipeline/apply_status.py` and the tests. A status the report does not explain counts as closed. "Upper", "Mid" and "Lower" status is split by elevation, which is approximate. Alta has only its longer closures (`CLOSED` in `status_alta.py`, then rebuild); alta.com shows every run closed until about 9 am
- Not mapped at Deer Valley: Ottobahn, Four Ply, Gumby Glade, DT's Trees, Son of Rattler, Short Line, Pirate King, Deertrail
- Offline works only after a mountain has been opened once with signal and the footer says it is saved. iPhones may clear it after a while unused

## Next, in order

1. GitHub Pages, then try GPS on a real phone
2. Try offline use and the screen staying awake on a real phone (built, only tested in a desktop browser)
3. Closures that refresh themselves. The report page shows status as icons. Check its terms first, or ask the resort for a feed. Always show the report's time
4. GPS polish: snap the dot to the current run or lift (fixes worse than 60 m are already ignored)
5. Slopes: it has GPX export; no public live feed was found, so look into Apple Health or Strava for a smoother import
6. More Ikon mountains, reviewed one at a time

Never show a route through a closed trail without saying so. Keep the line that signs, ropes and patrol win.
