# Handover

For whoever picks this up next, including an AI coding agent such as Claude Code.
Read this first, then `docs/ROADMAP.md`.

## What this is

A fan site for the Subaru Impreza WRX STI (Blobeye: Japan November 2002 to June 2005, the United States 2004 and 2005 model years), built as a scroll-driven 3D blueprint.
It is a portfolio piece: it has to look finished, run well on a phone, and be accurate.

Reference sites for feel: lusion.co and unseen.co (scrolling and motion), oryzo.ai and poly.app (selling one object).

## Where it stands

**Working**

- Ten sheets, on a laptop and on a phone alike. The engine chapter: five sheets, scroll-driven camera, live firing order, exhaust pulses, hold-to-rev, header switch, light and dark themes.
- **Two fronts.** Sheet 1 has a Front switch, Blobeye or Hawkeye (the June 2005 facelift), kept on the device (`src/car/front.ts`; the buttons in `src/ui/frontSwitch.ts`). The car carries both noses, each a group under `front`, and shows one (`setFront` in `src/scene/carScene.ts`): the one it wears is joined into the body's draws again, about 20 ms, so the car draws no more than it did with one front. Every car made follows the choice, the game's own car and ghost included, held weakly so a dropped stage is not kept. The Hawkeye's lamps, three-part grille and STI bumper are drawn by eye (`HAWKEYE` in `src/car/model.ts`); what they show is sourced in `docs/FACTS.md`. The bonnet is shared, so the Hawkeye's new bonnet line and lower scoop opening are not drawn.
- The X-ray sheet (sheet 2), on screens wider than 760px only: the paint drains out of the body, leaving a line drawing, and a simplified drivetrain shows in gold with its six parts named.
- The rally timeline (sheet 8) and the 2004 specs table (sheet 9), on screens wider than 760px only. Every entry and figure is in `docs/FACTS.md` with its source.
- The Safari stage on sheet 10, the last thing on the page: a time trial in 3D, seen from a chase camera behind the car, with a 3-2-1 start. Three gravel stages of about a minute each, picked on the start and finish panels: Naivasha, Hell's Gate (narrow, rocky, tight, with a hairpin before the finish) and Roysambu (fast and open, three crests and a herd of zebra). Arrow keys or WASD, Space for the handbrake, dust, a clock, and a top ten for each stage (name and time).
- **Cameras.** C, or the Camera button (top right, on phones too), goes round four: close chase, far chase, bonnet and cockpit, remembered on the device (`CAMERAS`, `FAR_CHASE` and `MOUNTS` in `src/game/chase.ts`). The cockpit is the driver's seat on the right (the car is right-hand drive), with the body hidden and a flat low-poly dashboard, instrument hood, A-pillars, roof rail, mirror and bonnet with its scoop in its place, and a wheel that turns with the steering (the cockpit in `createWorld`, `src/game/world.ts`). The co-driver's key moved from C to V.
- **Handbrake and the hairpin.** Space locks the rear wheels: the tail lets go, the nose swings round faster and the car scrubs speed (`handbrake*` in `HANDLING`). Hell's Gate ends with one tight hairpin (about a 15 m radius), found from the road's shape (`hairpinBend` and `hairpinTurn` in `NOTES`) and called "Hairpin, handbrake!" with a U-turn arrow. Its medal times were reset against the scripted driver, which now takes about 77 seconds there. Times and ghosts set on Hell's Gate before the hairpin was added were set on the shorter road.
- **Ghost.** Every run is recorded every tenth of a second. G or the Ghost button picks the ghost: off, my best (the quickest run on this device for each stage) or stage record (the fastest run on the shared board that has a replay, labelled with its driver and time). Each time sent to the shared board carries its replay in `rally_times.replay`, packed by `packReplay` in `src/game/ghost.ts` (place and heading only, about 3.6 kB a minute); the table refuses one whose length does not fit its time (`supabase/migrations/`). The record's replay is fetched only while that ghost is picked, and it hugs the road: a replay keeps no heights, so the record's ghost does not leave the ground over a crest.
- **Phones.** Held upright, the stage asks to be turned and waits. Sideways, it shows the steering bottom left and a wide brake pedal and a tall throttle pedal bottom right, all partly see-through, and asks for the whole screen. The steering is a setting in the drawer, remembered on the device: a wheel (dragged left and right, it springs back to centre), tilting the phone, or two thumb-sized arrow pads. The handbrake lever shows beside the pedals only when it is turned on in the drawer (off at first), also remembered. During a run only the clock, a small rev meter with the gear, the next call and the controls are on the road; the sectors, the map, the co-driver switch and the tools are in a drawer behind a button top right. The drawer stays between the top buttons and the top of the pedals (`--pedal-top` in `src/game/rally.css`) and scrolls when its items do not fit; sideways it lays them out in two columns. The throttle pedal is 20% wider than it was (`.41` of `--ctl`). The finish screen replaces the HUD. Gear changes, knocks and landings give a short buzz where the phone supports vibration.
- **Quality.** The stage is drawn at one of three levels (`QUALITY` in `src/game/quality.ts`): standard (up to 1.5 pixels for each of the screen's, edges smoothed: what a laptop has always drawn), high (up to 2) and lite (0.85 of a pixel, no smoothing, half the bush and less dust: what every phone drew before). Every device starts on standard unless it says it is weak (4 GB of memory or less, or 4 cores or fewer: `levelFor`), so a phone now draws as a laptop does. While frames come late (slower than 18 ms) for about a second, the picture shrinks a step, down to 60% of its level's size; after a long calm it grows back a smaller step, waiting twice as long after each fall, so it does not see-saw (`stepScaling`). The setting is a button in the tools (in the drawer on a phone): Quality · Auto, High, Standard or Lite, remembered on the device. A new level builds the stage again, so it can only be changed between runs, like the stage. Not yet seen on a phone.
- On the stage: a co-driver's pace notes at the top of the screen, worked out from the road and what is on it; five hazards (rocks on the road, a ford, a narrow bridge, zebra crossing, and a crest that gets the car airborne); three split times, green or red against the player's best run on this device; bronze, silver and gold times, with a line on the end screen for each result; and dawn, midday, dusk or night light, picked at random for each run.
- **Night and headlights.** One run in four is at night, under a moon, with the stage dark (`#rally[data-light="night"]` in `src/game/rally.css`). The headlights throw two beams and a pool of light onto the road, the bush, the animals and the edge markers (`LAMP_GLSL` in `src/game/world.ts`: worked into the flat materials, as nothing on the stage is lit by three.js lights). L or the Lights button turns them on and off, remembered on the device; by day they leave only a faint wash. At the start of a night run with them off, the co-driver says "Lights!" and the count says how to turn them on.
- **Track limits.** Off the road the car is not stopped dead: grip falls away by degrees over a grass verge and into the bush, with a gentle drag (`SURFACES` in `src/game/handling.ts`, `VERGE` and `surfaceAt` in `src/game/hazards.ts`). White edge markers with reflectors line both sides, and red-and-white rumble strips sit on the outside of every corner of grade 3 or tighter (`kerbsOf` in `src/game/stage.ts`). Stuck off the road for two seconds, a Reset to road button comes up; it or R puts the car back on the road, stopped and facing up it, with the clock running on (`STUCK`, `resetToRoad`). Otherwise R still restarts.
- **Variety.** Naivasha: mud on the way down to the ford, flamingos in the shallows beside it, a fallen acacia branch and two giraffe crossing slowly. Hell's Gate: sand in two tight corners, a washout, a branch and a family of warthogs darting across. Roysambu: a cattle grid in a fence, a water splash, a sand corner, a rock field and two ostrich who race the car along the verge once it comes near. Sand slides, mud is slippery to steer and brake on, a washout jars and slows, a grid rattles. Obstacles knock the car aside and slow it; none ends a run. Each has a pace note, an icon and a spoken call (flamingos excepted: they stay in the water). All low-poly boxes and cylinders, like the zebra.
- The top ten is shared: a Supabase table, `rally_times`, read and written with `fetch` and the project's publishable key (`VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` in `.env`; see `.env.example`). Every time is also kept on the device, and when the shared board cannot be reached the device's own top ten is shown instead. Only the live site, blobeye.vercel.app, sends times: dev and preview builds read the shared board but keep their own times on the device (`sendsTimes` in `src/game/leaderboard.ts`).
- **Seasons.** The board is in season 2 (`SEASON` in `src/game/leaderboard.ts`). Every time sent carries `season: 2`, and every read asks for `season=eq.2`: the top ten, the medal benchmark taken from it, and the stage-record ghost. The table's `season` column defaults to 1, so the times set before seasons began are season 1 and no longer show (`supabase/migrations/20261119120000_rally_times_season.sql` records the column; it was already on the live table). "Season 2" shows beside the board's title. A new season is a new number in `SEASON`. The board kept on the device is not split by season.
- **Medals that follow the drivers.** Each stage's benchmark, "the pace", is the third-fastest time of the season on the shared board (the fastest with fewer than three): gold within 3% of it, silver within 8%, bronze within 15% (`PACE` and `paceTargets` in `src/game/splits.ts`, pure and tested in `medals.test.ts`). Until a stage has 5 times this season, or when the shared board cannot be reached, its fixed times in `stages.ts` stand. The times come from the top ten the board already fetches (`onTop` in `createBoardHud`), so there is no extra request; they are fixed at the moment of the finish, before the run goes on the board. The end screen shows each medal's time with a note ("Gold: within 3% of the pace", or "the stage's set time") and a line saying where they came from.
- **Share card.** After a finish a Share button sits on the end screen. The card (1080×1350, 4:5, for WhatsApp and an Instagram post) shows the stage, the time with any penalty, the medal and this visit's plate word on a yellow plate, in the theme's colours (`src/game/shareCard.ts`; the words and file name are tested). It is drawn as the run finishes, so the tap goes straight to the phone's share sheet (`navigator.share` with a file); where there is none (most desktops) the picture is saved instead. The plate word now lives in `PLATE_WORD` in `src/car/plates.ts`, shared by the drawing and the card.
- **Name filter.** A name on the shared board is checked before it is sent (`offensiveName` in `src/game/names.ts`, tested). A small blocklist in English, Swahili and Sheng, read through digits for letters (sh1t), repeated letters (fuuuck) and spacing (f u c k). Short words that hide inside ordinary names (kuma in Kumar, nazi in Nazir, malaya in Himalaya) are refused only as a whole word. A refused name keeps the box open, outlines it in gold and shows "Pick another name". It is only on the page: the table itself does not check names for this.
- **Supabase kept awake.** `.github/workflows/keep-supabase-awake.yml` reads one row of `rally_times` once a day (06:17 UTC) with the publishable key, so the free project doesn't pause after a quiet week. It can also be run by hand from the Actions tab. Repository variables `SUPABASE_URL` and `SUPABASE_KEY` override the live project's.
- **Link preview and README.** `index.html` has Open Graph and Twitter card tags, and `public/og.png` (1200×630) is the hero sheet without the dock. The README has the live link at the top, three screenshots (hero, engine, chase camera) and `docs/drive-off.gif`, all taken from the built site in headless Chrome at 1440×900 (1280×800 for the GIF) on a real graphics card, light theme. Retake them when the look changes.
- **Measuring.** `?perf` puts the frame rate, the 95th percentile frame time, the draw calls, the triangles, the picture's size, the quality level and its automatic share along the bottom of the game's screen; at the end of a `?bench` run it holds the run's result there, for a phone. `?quality=lite|standard|high` fixes the level. `?bench=naivasha&light=dusk` goes straight into a stage at a light, the scripted driver drives it, and the run's frame times go on `window.__bench`. Nothing it drives is kept or sent. `node scripts/bench.mjs` runs that in headless Chrome on the graphics card and keeps the result in `docs/perf/`; `--against <git ref>` times another commit in turns with this one. `node scripts/census.mjs` counts what the draw calls are. A benchmark always draws at its level's full size. The v1 baseline on the laptop (Ryzen 5 5625U, Radeon graphics, 1366×768): Naivasha at about 190 fps, p95 6.3 to 6.8 ms, bound by three.js's work for each of about 395 draw calls on the main thread, not by pixels. Joining the car took the draws to about 108 and Naivasha to 280 to 290 fps, against v2's 214 to 238 in the same session (`docs/perf/draw-calls.json`). The main thread still sets the pace, with the graphics card about 89% busy; a raced ghost, see-through and so drawn part by part, adds about 350 draws. A fresh Chrome builds what it paints the pace notes with the first time it needs it, which held up the first run for 100 to 450 ms, so `warmCalls` (`src/game/rally.ts`) paints them under the stage before the run; anything new drawn over the stage the first time mid-run can do the same. How to run it and read it: `docs/perf/README.md`.
- Unit tests on the engine model, the car's shape, the handling, the stage, the chase camera, the start, the scenery, the hazards, the pace notes, the splits and medals, the light, the top ten (shared and on the device) and the drivetrain. Typecheck and production build pass.
- Checked in headless Chrome at 1366×768 and 400×820: all sheets render, no page errors, no sideways scroll, controls respond.

**Not checked**

- **The animal hits have never been seen or driven by a person, or run in a browser.** They were written against their tests and the build, and `world.test.ts` draws animals knocked over and thrown up. Expect to tune the speed each costs (`HIT.cost`), the throw and tumble (`TUMBLE`, the `thrown` and `hop` sums in `knockAnimal`), the shake (`shake` in `rally.ts`) and the buzz (`BUZZ.hit`). How "Pole sana!" sounds depends on the browser's English voice.
- **The way in was run once in headless Chrome at 1366×768 (software drawing, so slow), on the dark theme, and nowhere else.** The first frame matched the sheet, the stage came through the grid, the camera swung behind the car, the count started, and Escape put the car back on the sheet. Not seen at full speed, on a phone, in the light theme, or by a person. Expect to tune `INTRO` in `src/game/intro.ts` and the edge in `REVEAL_GLSL` (`src/game/world.ts`).
- **The sound has never been heard by a person.** It was written blind. Expect to tune it (issue: "Tune the exhaust sound by ear").
- **The tyres and the wind on a stage have never been heard by a person.** Synthesised, no recordings: stones flicked up by the tyres (more with speed and with a slide), a low roll, a scrabble when sliding, softer on sand, mud, grass and bush, a wash and a splash in water, quiet in the air over a crest, and wind rising with speed. They sit under the exhaust, at `ROAD_LEVEL` in `src/audio/exhaust.ts`, go down with it for the co-driver and off with the sound button. Expect to tune every number in `ROAD` in `src/audio/roadVoice.ts` by ear. Which surface the tyres are on is `roadSoundOf` in `src/game/roadSound.ts`.
- **Hell's Gate, Roysambu, the ghost, the stage picker, the touch controls (wheel, arrow pads, pedals, handbrake, the drawer), the far chase, bonnet and cockpit cameras, the hairpin and the phone layout of the timeline and specs sheets have never been seen or used by a person, or run in a browser at all.** They were written against their tests and the build. Expect to tune the routes and medal times (`src/game/stages.ts`), the ghost's opacity (`GHOST_OPACITY` in `src/game/world.ts`), the tilt (`FULL_TILT` and `STEADY` in `src/game/touch.ts`; the sign has been worked out on paper, not on a phone), the wheel's travel (`WHEEL_REACH`), the handbrake (`handbrake*` in `HANDLING`), and the phone layout (`#rally.touch` in `src/game/rally.css`). Full screen and the landscape lock only work where the browser allows them (not on an iPhone), and only from a tap. The frame rate on a phone has not been measured.
- **The Safari stage has never been driven or seen by a person.** Its 3D view has been run from start to finish only in headless Chrome, by the scripted driver for the benchmark, with no page errors; the way in only once (see above). It was written blind against its tests and the build: a scripted driver finishes in about 64 seconds without leaving the road. Expect to tune `HANDLING` in `src/game/handling.ts`, `CHASE` in `src/game/chase.ts`, and the colours (`--sky`, `--haze`, `--hills` and the rest in `src/styles.css`) by eye. Its frame rate has been measured only in headless Chrome on one laptop (see Measuring, above).
- **Hitting an animal.** At more than 3 m/s the car knocks it aside (`knockAnimal` in `src/game/stage.ts`): the car loses a share of its speed for the animal's size (`HIT.cost` in `src/game/hazards.ts`: giraffe 50%, zebra 40%, ostrich 16%, warthog 10%), the camera shakes, the phone buzzes, the co-driver says "Pole sana!", and 5 s go on the clock (`HIT.penalty`), shown under the clock, in the middle of the screen and on the end screen. The penalty is in `trial.time` itself, so the splits, the medal, the ghost's recording and the shared board all carry it; the animals walk by `worldTime` (the clock less penalties) so they do not jump when it is added. The animal is thrown along the car's way, tumbles over once and comes to rest on its side beside the road, never on it (`knockedPose`, `TUMBLE`): zebra and giraffe stay lying there, warthogs and ostrich get up after a moment and limp off into the bush. No blood, nothing harmed shown. Each animal can be hit once a run.
- **The way in, as one shot.** As the car pulls away on the Safari sheet (`carLeaving` in `src/scene/engineScene.ts`), the drawing hands its own car to the stage (`lendCar`, `src/scene/handoff.ts`), with where its camera stood. The page's panels and dock fade (`body.rally-on`), leaving the sheet's grid. The stage's canvas is see-through at first: it opens on the drawing's shot, the car rolls up to the start line, murram and savannah spread out through the grid from the car with an ink edge (`revealed()` in `src/game/world.ts`), the sky and far hills dither in last, and the camera swings round behind the car (`src/game/intro.ts`, about 3 s). Then the 3-2-1. The same car object is driven throughout, cockpit included (`adoptCar`), and goes back to the drawing on leaving (`giveBack`). With reduced motion there is no swing: the stage cuts in as before, still with the drawing's car. Restart and the stage buttons skip the way in.
- **Medal times moved with the animal hits.** The gold times were set against the tests' scripted driver, which cannot steer round animals and used to bounce off the zebra. Measured without animals (a tidy driver misses them), it now takes Naivasha in 63.8 s and Roysambu in 73.4 s, so gold went from 64 to 62.5 and from 76 to 72; silver and bronze are unchanged. The "tidy driver" tests run with the animals taken off.
- Trees, bush rocks and edge markers cannot be hit: the car passes through them. The rocks on the road, the branches and the animals can.
- **Night, the headlights, the track limits, the new surfaces, obstacles and animals have never been seen or driven by a person, or run in a browser.** They were written against their tests and the build; `src/game/world.test.ts` builds and draws every stage's world with a stand-in renderer, so a shape that fails to build is caught, but no shader has been compiled by a real graphics card. Expect to tune: the night colours and the beams' brightness and spread (`LAMP_GLSL` and the gains passed to `litByLamps`), the car's paint at night (`exposure` in `SKIES`), the grip and drag of each surface (`SURFACES`), how far the verge reaches (`VERGE`), where everything is (`src/game/stages.ts`, `HAZARDS`), and the animals' shapes and colours. The medal times for Hell's Gate and Roysambu were reset against the scripted driver after the sand, washout, grid and splash slowed it.
- **The game's HUD and spoken co-driver have never been seen or heard by a person.** Pace-note icons (`src/game/paceIcons.ts`), the co-driver's timing and voice (`codriver.ts`, `voice.ts`), the rev meter, gear and speed (`instruments.ts`), the minimap (`minimap.ts`), the split gates, sector flashes and the wrong-way banner were checked by tests and build only. While the car stays the wrong way, the co-driver calls every 4 s, going round "Wrong way!", "Turn around!" and "Geuza!" (`WRONG_WAY.repeat` and `.lines`, `stepWrongWay` in `codriver.ts`). Each call cuts off whatever is being said. Once the car faces the right way, the calls stop, the last one is cut short, and the pace notes start again from where the car is. The drawer layout and the wrong-way calls have not been seen or heard on a phone. Expect to tune `CODRIVER.leadSeconds`, `WRONG_WAY` and the icon shapes by eye and ear. Voices differ by browser and system; with no English voice the browser's default is used.
- **The timeline and specs sheets have never been seen by a person.** They were checked by tests and build only. In particular, the camera key on the timeline sheet (`ABOVE_TIMELINE` in `src/scene/camera.ts`) tips the view down to lift the car above the timeline panel; the amount is a guess.
- **The X-ray sheet and the top ten have never been seen by a person, or run in a browser at all.** They were written against their tests and the build. Expect to tune by eye: the camera (`XRAY` in `src/scene/camera.ts`), where the names sit (`labelAt` in `src/car/drivetrain.ts`), and the list and name box (`src/game/rally.css`). The top ten was written for the top-down game and fitted to the 3D one in a merge.
- **The stage's hazards, pace notes, splits, medals, light and shared top ten have never been seen by a person, or run in a browser at all.** They were written against their tests and the build. Expect to tune by eye and by driving: where the hazards are and how hard they bite (`HAZARDS` and the numbers under it in `src/game/hazards.ts`), the medal times (`TARGETS` in `src/game/splits.ts`, set against the tests' scripted driver, not a person), when a call goes up (`NOTES` in `src/game/notes.ts`), the dawn and midday colours (`src/game/rally.css`), and the zebra, bridge and ford as drawn (`src/game/world.ts`).
- **Seasons, the pace medals and the share card have never been seen or used by a person, or run in a browser.** They were written against their tests and the build. Nobody has checked the live table's `season` column from here, sent a season-2 time, opened the share sheet on a phone, or looked at the card. Expect to tune the card's layout and type sizes (`drawCard`), and the 3/8/15% bands and the 5-time threshold (`PACE`).
- **The car's mirrors, headlamps, intake and rear bumper changed blind.** The door mirrors are now wedge-shaped housings on a short arm (`mirror.depth` and `mirror.height` in `PARTS`, `src/car/model.ts`); the headlamps' main beam and projector are about 17% larger, as large as the traced outline allows with their surrounds clear of each other and the reflector moved out to the corner (checked by `plates.test.ts`); the front bumper's central intake is filled with a diamond wire mesh (`intake.mesh`); and the paint turns satin on the rear bumper, below the bumper line and behind the rear arches, to stop the white flare there (`SATIN_BUMPER` and the patch in `paintMaterial`, `src/scene/carScene.ts`). The shader patch has not been compiled by a real graphics card. The game's cameras are 3° wider (chase 61°, bonnet 65°, cockpit 71°, in `src/game/chase.ts`): the plain and hills follow the camera, so the wider view does not reach an edge. None of this has been looked at.
- **Reading the shared board has been checked against the live table; sending a time has not.** No test row was put in it. The first real finish is the test.
- `.env` is not committed. Wherever the site is built for the public, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` there, or that build keeps its top ten on the device.
- The shared board trusts the page: anyone can send any name and any time the table allows. The table's own rules (the name's shape, 20 to 600 seconds, read and insert only) are the only guard.
- On the crest the road is drawn without depth, like everything painted on the ground, so the far side of the hump can show through its near side. In a jump the car's shadow stays on the road, but it tips with the body as the nose drops.
- No real phone, no Safari, no Firefox.
- **The name filter has not been tried in a browser**, and the link preview has not been tried in a chat app: `og:image` points at the live site, so it works only once this is deployed.
- **At 1440×900 the keys strip along the bottom of the game runs under the rev meter** (seen in `docs/screenshot-chase.png`: "Esc · leave" is partly covered). Not fixed.
- Several car facts. See `docs/FACTS.md`.

**Known issues**

- Fonts come from Google Fonts; offline the page falls back to system fonts.
- The JS bundle is about 560 kB (140 kB gzipped), nearly all Three.js.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test
npm run build
```

Node 20+. On Windows, this folder is inside OneDrive: pause sync or exclude `node_modules` before `npm install`, or OneDrive will try to upload tens of thousands of files and may lock some mid-install.

## Map of the code

```
index.html              markup for the nine sheets and the control dock
src/main.ts             wires everything together; the frame loop
src/styles.css          all styling; colour tokens at the top
src/engine/model.ts     THE source of truth: cylinders, firing, pulse timing, geometry, revs
src/engine/model.test.ts
src/scene/engineScene.ts  builds and animates the Three.js drawing
src/scene/camera.ts       camera keyframes, one per sheet, and the named sheet numbers
src/audio/exhaust.ts      the synth: filter, volume and duck, fed the engine's state once a frame
src/audio/exhaustVoice.ts the exhaust note itself, sample by sample (pure, tested)
src/audio/roadVoice.ts    the tyres and the wind on a stage, sample by sample (pure, tested)
src/audio/synth.worklet.ts runs the voices on the browser's audio thread (an AudioWorklet)
src/ui/controls.ts        dock buttons
src/ui/frontSwitch.ts     the Blobeye / Hawkeye switch on sheet 1
src/car/front.ts          which front the cars wear, kept on the device (tested)
src/ui/readouts.ts        tachometer, firing strip, pulse timeline
src/ui/scroll.ts          smooth scrolling (Lenis), a snap point per sheet, keyboard paging
src/ui/sheets.ts          which sheets are on the page at this width, and the scroll position in sheets (pure, tested)
src/ui/intro.ts           the title card with the sound choice
src/ui/rallyGate.ts       the way in to the Safari stages: fetches the game on the Safari sheet, starts it as the car pulls away and lends it the car
src/scene/handoff.ts      the drawing's car as handed to the stage, with the drawing's camera (types only)
src/game/intro.ts         the way in as one shot: the car rolling up to the line, the grid dissolving, the camera swinging round (pure, tested)
src/game/handling.ts      how the car drives on gravel (pure, tested)
src/game/roadSound.ts     what the tyres are on and how fast they go, for the sound (pure, tested)
src/game/autopilot.ts     the scripted driver the medal times were set against; the tests and the benchmark drive with it (pure)
src/game/perf.ts          frame times kept and summed up, and the ?perf, ?bench and ?quality switches (pure, tested)
src/game/quality.ts       the quality levels, the level a device starts on, and the automatic resolution (pure, tested)
src/game/bench.ts         ?bench: a stage driven by the scripted driver and timed, the result on window.__bench (see docs/perf/README.md)
src/ui/perfOverlay.ts     ?perf: the frame rate and a frame's cost along the bottom of the game's screen
src/game/stage.ts         the road, the clock, and a run along it with everything that can happen to the car (pure, tested)
src/game/stages.ts        the three stages as data: route, width, hazards, bush and medal times (pure, tested)
src/game/ghost.ts         the best run recorded every tenth of a second, played back, and stored (pure, tested)
src/game/touch.ts         the wheel, pedals and handbrake, tilt steering and the buzz (tilt, wheel and buzz are pure and tested)
src/game/hazards.ts       what lies on the road and what each does: rocks, ford, bridge, zebra, crest, and a struck animal's tumble (pure, tested)
src/game/notes.ts         the co-driver's pace notes, worked out from the road and its hazards (pure, tested)
src/game/splits.ts        checkpoints, split times against the best run, and the medal times: the season's pace, or the stage's fixed ones (pure, tested)
src/game/light.ts         dawn, midday or dusk for a run: the sun and the haze (pure, tested); the colours are in rally.css
src/game/chase.ts         the chase camera and the 3-2-1 start (pure, tested)
src/game/scenery.ts       where the trees, rocks and tufts stand (pure, tested)
src/game/world.ts         the stage in 3D: road, bush, hills, sky, the hazards, the car, its dust and its spray
src/game/leaderboard.ts   the top ten: its rules, the shared board in Supabase (this SEASON's times only), and the board on the device it falls back to (tested)
src/game/shareCard.ts     the picture to share after a finish, and handing it to the share sheet (words tested)
src/game/boardHud.ts      the top ten on the game's screen, and the box that asks for a name
src/game/rally.ts         the game's loop, keys and readouts; with world.ts a separate chunk, loaded on demand
src/car/drivetrain.ts     the X-ray sheet's drivetrain as numbers: simplified, not measured (tested)
src/scene/drivetrainScene.ts  draws it, in a pass of its own over the car
src/ui/layout.ts          phone layout: the More button on the notes, dock height, space left for the drawing
docs/FACTS.md           what is confirmed, illustrative, unverified
docs/ROADMAP.md         milestones and issues
scripts/issues.json     the same roadmap as data
scripts/github-setup.mjs  creates labels, milestones and issues on GitHub
scripts/bench.mjs         times a stage in headless Chrome on this machine's graphics card (docs/perf/README.md)
scripts/census.mjs        counts a stage's draw calls by what they draw
scripts/listen.mjs        checks the built site makes sound, in headless Chrome
scripts/chrome.mjs        what those share: a server for the build and a headless Chrome on the graphics card
```

### How a frame works

1. `stepEngine` advances rpm and crank angle.
2. `scene.render` positions pistons, rods, pulses and the camera from that state and the scroll position.
3. `updateReadouts` updates the DOM readouts from the same state.
4. `synth.update` hands rpm, throttle and headers, and on a stage `state.road`, to the audio thread, where the AudioWorklet fires the thumps and flicks the stones from them.

Add a new behaviour by putting the numbers in `model.ts` first, testing them, then drawing and sounding them.

### Things that are easy to get wrong

- **Colours live in CSS.** The scene reads `--paper`, `--ink`, `--gold`, `--fire` via `applyTheme()`. Add a colour as a token in all three theme blocks, never as a literal in TypeScript.
- **Coordinates.** +z is the front of the car, -x is the car's right, +y is up. Cylinder 1 is front right.
- **The game's coordinates.** The driving is flat: x and y seen from above, heading 0 along +x, turning right makes it grow. `world.ts` draws that as x and z with y up. Things painted on the ground do not write depth and are drawn in order, so they never flicker against each other.
- **The time of day's colours** are stage tokens set again on `#rally[data-light]` in `src/game/rally.css`. The game reads its colours from its own screen, not from the page, so a new stage colour needs a value there for dawn and midday as well as in the three theme blocks.
- **Hazards are placed by distance along the road.** Move a route in `stages.ts` and they move with it, perhaps onto a bend: check that stage's hazards again. The pace notes follow by themselves.
- **A stage's `id` is its name in the shared table** and in the keys on the device. Never change one, or its times are lost. Naivasha keeps the keys it had before there were other stages.
- **The car's own details** (number plates, headlamps, rear wing, shadow, window glass) are in `src/scene/carScene.ts`, with their sizes in `src/car/model.ts` and `src/car/plates.ts`. The plates' word is picked once for each load of the page. The paint is a lit `MeshPhysicalMaterial` with a clearcoat (and the lamp lenses, chrome bowls, gold wheels, tyres, trim, steel and the small painted parts are lit too), reflecting a CC0 Poly Haven studio HDRI (`public/hdri/`, loaded in `src/scene/studio.ts`) under ACES tone mapping; every other material has tone mapping switched off so the theme colours stay exact. The fine detail on the lit parts (grained plastic and rubber, brushed steel, cast metal) is a normal map and a roughness map made in code (`finish` in `src/scene/surfaces.ts`, no image files); the engine's moving parts and the X-ray's drivetrain use the same finishes. A finish needs texture coordinates on every part drawn in it, or the joined car drops them: `boxUv` gives each part some before `joinParts` runs, and `carScene.test.ts` checks they survive. On the X-ray sheet the shine and grain drain with the colour. The firing flashes and exhaust pulses glow (`src/scene/glow.ts`): only they are drawn again, small, blurred and added over the frame; a device that says it is weak (as `levelFor` judges it) goes without. Solid, the car is drawn a material at a time for each part that moves by itself (the body, the bonnet, each wheel): `joinParts` joins the parts into about 65 draws from 345. Fading, it is drawn part by part as before, so each part still hides what is behind it. A new part in a solid, plain material is joined without anything more; one with a shader of its own, a picture or see-through stays its own draw.
- **The drawing runs in slow motion.** `drawingRevsPerSecond` is deliberately far slower than the real rpm. The sound uses real rpm.
- **Adding a sheet** means a `<section class="view">` in `index.html`, a matching entry in `CAMERA_KEYS`, and new values for the sheet numbers below it in `src/scene/camera.ts` (`HERITAGE_SHEET`, `SPECS_SHEET`, `DRIVE_OFF_SHEET`). Renumber the "Sheet N" labels in the markup too.
- **Every sheet is on a phone too**, in the laptop's order. The long parts of the X-ray, timeline and specs sheets wait behind More. The two data sheets carry the class `data`, and `clearFraction` in `src/ui/layout.ts` skips them: they are taller than the rest and show the whole car, so measuring them would shrink the engine on every sheet. `visibleSheets` still drops a hidden sheet and keeps the others' numbers, should one ever be hidden again.
- **The X-ray sheet is an aside** (`data-aside`). It is not counted in the story and has no entry in `CAMERA_KEYS`: the story waits on sheet 0 while it is in view, and `xrayAmount` in `src/scene/camera.ts` turns the distance from it into how far the X-ray has come on. So the sheet numbers in `camera.ts` are one less than the page shows on a laptop from the X-ray on.
- **Notes on phones.** Below 760px a panel shows its heading, first sentence and live readout; anything with the class `more` waits behind a More button. Keep each panel's always-visible part short enough that the top 35% of a 360×640 screen stays clear.
- **The dive into the engine** rises first, crosses the nose at about roof height and looks down into the bay before going down (`RISEN` and `OVER_BAY` in `src/scene/camera.ts`). The numbers were worked out on paper and checked by tests, not seen. The bonnet has no stay.
- **Reduced motion** is honoured in the scene, the scrolling, the intro and CSS. Keep it that way. With it on, Lenis is not started at all.
- **Do not add `scroll-behavior: smooth` in CSS.** Lenis drives the scrolling and the two fight.

## Working agreements

- **Commits are authored by Ethan Bwibo only.** Do not add `Co-Authored-By` trailers, "Generated with" lines, session links or any AI attribution to commits, pull requests or files. Use the git identity already configured in this repo.
- Small commits with plain messages in the imperative: `Add turbo to the engine drawing`.
- `npm test` and `npm run build` pass before every commit.
- One issue per branch: `feat/12-smooth-scroll`. Reference the issue in the pull request.
- **No car fact without a source.** Add it to `docs/FACTS.md` first. If it cannot be confirmed, leave it out or label it as illustrative.
- No official logos or brand artwork. Keep the "unofficial fan project" line: it is on the intro card, the specs sheet and the game's end screen.
- **Copy.** A fan who knows the car and does not take it too seriously: dry, short, one joke per sheet at most, and no new car facts.
- Do not commit 3D models, sounds or images without recording their licence.

## What to do next, in order

1. **Listen to it.** Run it, start the engine, hold rev, switch headers. Write down what sounds wrong, then tune `src/audio/exhaustVoice.ts` (the note) and `src/audio/exhaust.ts` (the filter and volume).
2. Decide how to get the car body (licensed model or built in code). This gates all of milestone 2.
3. Carry on down `docs/ROADMAP.md`.

## Decisions already made

| Decision | Why |
| --- | --- |
| Blobeye as the hero car | It carries the 2003-era rally story. The Hawkeye is a switch on sheet 1, off at first. |
| Blueprint style, not photoreal | Makes a stylised model look deliberate, and loads fast. |
| Vite + TypeScript + Three.js, no React | The page is one canvas and a few panels; a framework adds weight without paying for itself. Revisit if the UI grows. |
| Sound synthesised, not sampled | No licensing questions, and it stays in step with the drawing. |
| Engine chapter first | It needed no licensed assets and proves the scroll, camera and sound systems every other chapter reuses. |
