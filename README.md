# Blobeye

**Live: [blobeye.vercel.app](https://blobeye.vercel.app)**

An interactive tribute to the Subaru Impreza WRX STI, drawn as a blueprint you can scroll through.
Open up the car, turn the flat-four engine, rev it and hear why it rumbles, then drive it on a Safari Rally stage.

![The STI driving the Naivasha stage at dusk: low sun, haze and dust over the red murram road](docs/stage-dusk.gif)

![The blue STI on a blueprint grid beside the title "Blobeye."](docs/screenshot-hero.png)

> Unofficial fan project. Not affiliated with or endorsed by Subaru Corporation.

## What it does

Ten sheets, on a laptop or a phone.

- **The car.** A 3D model of the 2004 STI on the blueprint, with real finishes: clearcoat paint, grained trim and rubber, brushed steel and cast gold wheels. A switch on the first sheet swaps its face between the Blobeye and the 2005 Hawkeye facelift. An X-ray sheet peels the paint away to show the drivetrain.
- **Scroll turns the drawing.** The engine chapter has five sheets and five camera angles: three-quarter, plan, front, underside, and one to play with.
- **The firing order plays live.** Cylinders flash and glow 1-3-2-4 and exhaust pulses travel down the pipes to the collector. The turbo, intercooler, intake manifold and timing belt cover are drawn and named around the engine.
- **Hold to rev.** The exhaust note is generated in the browser from the same model that drives the drawing.
- **Unequal or equal headers.** Switch them and watch the pulses bunch up or even out, and hear the beat change.
- **The rally years.** A timeline of Subaru's world rally titles and Safari Rally wins, every entry sourced in `docs/FACTS.md`.
- **The numbers.** The 2004 car's Japanese and United States specs side by side.
- **Drive it.** On the last sheet the car drives off the blueprint into a 3D gravel time trial, where it turns into a detailed model of a tuned Hawkeye STI. Three stages of about a minute each: Naivasha, Hell's Gate and Roysambu. Along the way there are fords, crests, bridges, a hairpin and animals on the road. You get a co-driver who calls the pace notes, split times, medals, a ghost of your best run, four cameras, and dawn, midday, dusk or night runs under a lit sky, with sun shafts, headlight beams and a reflection on the ford. The time of day is picked at random or chosen in the tools. Each stage has a top ten shared by everyone who drives it.
- **On a phone too.** Every sheet works upright on a phone. To drive, turn the phone sideways. You steer with an on-screen wheel, by tilting the phone, or with two arrow pads, and there are pedals and an optional handbrake. A gamepad works too.

![The engine sheet: the flat four drawn in blue ink beside the title "Flat four."](docs/screenshot-engine.png)

![The game from the chase camera: the STI on a red murram road, with the timer, top ten, map and rev meter around it](docs/screenshot-chase.png)

![The car driving off the last sheet: the blueprint grid dissolves into the stage, the count runs down, and the car pulls away](docs/drive-off.gif)

## How it was built

- **A traced model.** The drawing's car is numbers, not a downloaded mesh. Its outlines (the roof line, the sills, the window line, the width along its length, the wheel arches) were traced point by point from two reference drawings, a side view and a top view. They are kept as curves in car units (the car is 100 long). `src/car/model.ts` reads them, and the scene builds the body from them. The tests check the traced points and the shape between them. The game's car is the one exception: a CC BY model (see the credits), fitted to the drawn car's wheelbase by `scripts/car-model.mjs`.
- **One engine model behind the drawing and the sound.** `src/engine/model.ts` holds the firing order, the piston positions, the header delays and the revs as pure functions. The drawing uses it to move the pistons and send pulses down the pipes. The sound uses it to play a thump each time a pulse reaches the collector. Because both read the same numbers, what you see and what you hear stay in step, and switching the headers changes both at once.
- **A live leaderboard.** Each stage's top ten is a Supabase table, `rally_times`, read and written over its REST API with the publishable key. The key may only read and insert. The database checks every row: the name, a possible time, and a replay whose length fits that time. The fastest run that has a replay comes back as the stage-record ghost. When the board can't be reached, the game falls back to times kept on the device. Names are checked against a small blocklist before they are sent. A GitHub Actions job reads one row a day so the free project doesn't pause.

## What was hard

- **Making it look real without losing the drawing.** v1 was flat colour on purpose. v2 lights the stage with its own sky, grades each time of day, and adds glow, sun shafts and a reflection, all without a single image file: the ground's grain and the drawn car's finishes are made in code. The blueprint's ink lines and colour tokens stay, so the look is stylised-real rather than photographic.
- **Holding the frame rate.** The first thing v2 did was measure: a perf overlay and a scripted benchmark in a fresh Chrome (`docs/perf/`). That showed the stage was bound by draw calls, not pixels. Joining the car's parts per material and per moving frame cut Naivasha from 394 draws to 108, which paid for the light. Quality levels and automatic resolution keep phones on a level they can hold.
- **A stall nobody could see in the code.** Every first run hitched once, for up to half a second. It turned out to be Chrome building graphics pipelines the first time the pace-note panel's glow was drawn. The fix paints the stage's notes once, hidden, during the countdown, and builds every shader before the first frame.
- **Sound that matches the picture.** The exhaust is synthesised from the same engine model that moves the drawing, now on an AudioWorklet so it never stutters with the page. A test checks the worklet makes the same samples as the old ScriptProcessor version.
- **Facts.** Every claim on the page has a source in `docs/FACTS.md`, and anything drawn by eye is listed as illustrative. Writing that file corrected the Blobeye's own years.

## Run it

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server with live reload |
| `npm test` | Run the unit tests |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run preview` | Serve the built site locally |

## Where things are

| Part | Where | Notes |
| --- | --- | --- |
| Engine model | `src/engine/model.ts` | Pure functions: firing order, pulse timing, piston geometry, revs. No DOM, fully tested. |
| Car model | `src/car/` | The traced outlines and the drivetrain, as numbers. Tested. |
| Drawing | `src/scene/` | Three.js. Ink edges on paper-coloured faces, the car in a studio light. Camera blends between one keyframe per sheet. |
| Sound | `src/audio/exhaust.ts` | Web Audio. Each pulse reaching the collector triggers a short thump. |
| Controls and readouts | `src/ui/` | Plain DOM. |
| The game | `src/game/` | The stages, handling, co-driver, cameras, touch controls and the shared top ten. The rules are pure functions with tests. |
| The game's car | `public/car/`, `src/game/carModel.ts` | A CC BY model of a tuned STI, made into one compressed GLB by `scripts/car-model.mjs`. |
| Page and styles | `index.html`, `src/styles.css` | Light and dark themes from CSS variables, which the 3D scene also reads. |

Stack: Vite, TypeScript, Three.js, Vitest, Supabase. No UI framework: the page is one canvas and a few panels.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md).

## Accuracy

Car facts are tracked in [docs/FACTS.md](docs/FACTS.md) with sources. Pipe routing, timing and proportions are simplified to make the idea clear, and the page says so.

## Licence

Code is MIT licensed. See [LICENSE](LICENSE). Subaru, Impreza, WRX and STI are trademarks of Subaru Corporation.

### Credits and other licences

- The favicon, touch icon (`public/apple-touch-icon.png`, drawn from `favicon.svg`), share image, screenshots and demo clips are this project's own, under the same MIT licence.
- Studio lighting: [Studio Small 08](https://polyhaven.com/a/studio_small_08) by Sergej Majboroda, from Poly Haven, CC0 (`public/hdri/`).
- Type: Barlow, Barlow Condensed and IBM Plex Mono, under the SIL Open Font License 1.1, served from the site through the `@fontsource` packages.
- The game's car: This work is based on "Subaru Impreza WRX STi 2004 Custom" (https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-2004-custom-08296bc950364621b6174a3078bb19e0) by Mac CGI (https://sketchfab.com/MACCGI) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Moved, scaled, joined and recoloured for the game by `scripts/car-model.mjs`; the licence and the changes are in `public/car/LICENSE.txt`.
- The drawing's car, the engine, the stages and the sounds are drawn and synthesised in code: no other third-party models, and no recordings.
- No official logos or brand artwork. The number plates carry made-up words.
