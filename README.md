# Sky Ferry: Dusk Run

A courier flight over a volcanic archipelago as the light goes: three legs, three strips, one
aircraft. Built for make.fun's *best flight game* bounty — plain static files under `game/`,
three.js vendored, no build step and no network request at run time.

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zhensmarks/sky-ferry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zhensmarks/sky-ferry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

## Flying it

    node serve.ts --port 8091

Then open <http://127.0.0.1:8091/index.html>. Keyboard only:

| key | what it does |
| --- | --- |
| `W` / `S` | pitch down / up |
| `A` / `D` | roll left / right |
| `Q` / `E` | rudder |
| `Shift` / `Ctrl` | throttle up / down |
| `Space` | flaps |
| `R` | restart the leg |
| `Enter` | release the brakes, or move on |

## The three legs

1. **Dusk delivery** — lift the mail off the coast strip at Harbour Isle, thread the harbour gate,
   and set down on the Ash Ridge strip under the volcano.
2. **Storm crossing** — a squall line sits across the strait. Climb over the cells, fly the strait
   gate, then land on Windward Cay in the crosswind.
3. **Night landing** — one approach on runway lights alone, with what fuel is left, to Lantern Isle.

Airspeed is bought with throttle and spent in turns: below 55 kt the wing stops lifting, a banked
turn costs you altitude, and hard touchdowns cost cargo integrity. Fuel is the clock.

## Layout

    game/index.html        canvas, HUD, title / briefing / result screens
    game/src/main.js       the loop, the leg state machine, staged screenshot moments
    game/src/world.js      height field, islands, sea, runways, gates, weather
    game/src/aircraft.js   the aircraft model and the flight model
    game/src/missions.js   what each leg asks, and how an approach is judged
    game/src/hud.js        airspeed, altimeter, compass tape, attitude, fuel, cargo
    game/src/input.js      keyboard
    game/src/render.js     sky, lights, chase camera
    game/src/audio.js      engine and wind, synthesised with WebAudio
    game/src/config.js     physics and palette constants
    game/vendor/           three.js r160 (MIT), vendored as a minified build

`main.ts` is the hand-in: it copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with `vendor/makefun-game.ts`.

`shots.json` records the query each screenshot was staged with (`?shot=approach|runway|storm|night`).

## Licence

MIT. three.js is MIT and vendored unchanged under `game/vendor/`.
