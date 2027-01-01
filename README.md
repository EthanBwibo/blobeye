# Hawkeye

**Live: [blobeye.vercel.app](https://blobeye.vercel.app)**

The site was called Blobeye until it moved on to the 2005 facelift. The address, the repository and the keys the game keeps on your device (`blobeye.*`) keep the old name, so the link still works and nobody loses their times.

An interactive tribute to the Subaru Impreza WRX STI, drawn as a blueprint you can scroll through.
Open up the car, turn the flat-four engine, rev it and hear why it rumbles, then drive it on a Safari Rally stage.

![The STI driving the Naivasha stage at dusk: low sun, haze and dust over the red murram road](docs/stage-dusk.gif)

![The blue Hawkeye STI on a blueprint grid beside the title "Hawkeye."](docs/screenshot-hero.png)

> Unofficial fan project. Not affiliated with or endorsed by Subaru Corporation.

## What it does

Ten sheets, on a laptop or a phone.

- **The car.** A detailed 3D model of a tuned Hawkeye STI (the 2005 facelift) on the blueprint, in clearcoat blue with gold wheels, lit by a studio. An X-ray sheet turns the body to its outlines to show the drivetrain inside, from CC BY models: the flat-four and its turbo, the gearbox, three differentials and the shafts, turning with the revs, with the torque's 41/59 split glowing along them. The dive into the engine goes through the same X-ray.
- **Scroll turns the drawing.** The engine chapter has five sheets and five camera angles: three-quarter, plan, front, underside, and one to play with.
- **The firing order plays live.** Cylinders flash and glow 1-3-2-4 and exhaust pulses travel down the pipes to the collector. The turbo, intercooler, intake manifold and timing belt cover are drawn and named around the engine.
- **Hold to rev.** The engine is recordings of a real STI, played at the revs of the same model that drives the drawing.
- **Unequal or equal headers.** Switch them and watch the pulses bunch up or even out, and hear the beat change.
- **The rally years.** A timeline of Subaru's world rally titles and Safari Rally wins, every entry sourced in `docs/FACTS.md`.
- **The numbers.** The Hawkeye's Japanese and United States specs side by side.
- **Drive it.** On the last sheet the car drives off the blueprint into a 3D gravel time trial, the same car it was on the sheets. Three stages of about a minute each: Naivasha, Hell's Gate and Roysambu. Along the way there are fords, crests, bridges, a hairpin and animals on the road. You get a co-driver who calls the pace notes, split times, medals, a ghost of your best run, four cameras, and dawn, midday, dusk or night runs under a lit sky, with sun shafts, headlight beams and a reflection on the ford. The time of day is picked at random or chosen in the tools. Each stage has a top ten shared by everyone who drives it.
- **On a phone too.** Every sheet works upright on a phone. To drive, turn the phone sideways. You steer with an on-screen wheel, by tilting the phone, or with two arrow pads, and there are pedals and an optional handbrake. A gamepad works too.

![The engine sheet: the flat four drawn in blue ink beside the title "Flat four."](docs/screenshot-engine.png)

![The game from the chase camera: the STI on a red murram road, with the timer, top ten, map and rev meter around it](docs/screenshot-chase.png)

![The car driving off the last sheet: the blueprint grid dissolves into the stage, the count runs down, and the car pulls away](docs/drive-off.gif)

## How it was built

- **One car, in one frame.** The car is a CC BY model (see the credits), put into the project's own frame by `scripts/car-model.mjs`: the car is 100 long, its axles where `src/car/model.ts` says they are. The engine, the X-ray's drivetrain and the stage's handling are all placed in that frame, so the same car sits on the sheets and drives the stage. The sheets used to draw a car built in code from traced outlines; the model replaced it.
- **One engine model behind the drawing and the sound.** `src/engine/model.ts` holds the firing order, the piston positions, the header delays and the revs as pure functions. The drawing uses it to move the pistons and send pulses down the pipes. The sound follows the same revs and throttle, so what you see and what you hear stay in step.
- **A live leaderboard.** Each stage's top ten is a Supabase table, `rally_times`, read and written over its REST API with the publishable key. The key may only read and insert. The database checks every row: the name, a possible time, and a replay whose length fits that time. The fastest run that has a replay comes back as the stage-record ghost. When the board can't be reached, the game falls back to times kept on the device. Names are checked against a small blocklist before they are sent. A GitHub Actions job reads one row a day so the free project doesn't pause.

## What was hard

- **Making it look real without losing the drawing.** v1 was flat colour on purpose. v2 lights the stage with its own sky, grades each time of day, and adds glow, sun shafts and a reflection, all without a single image file: the ground's grain and the engine's finishes are made in code. The blueprint's ink lines and colour tokens stay, so the look is stylised-real rather than photographic.
- **Holding the frame rate.** The first thing v2 did was measure: a perf overlay and a scripted benchmark in a fresh Chrome (`docs/perf/`). That showed the stage was bound by draw calls, not pixels. Joining the car's parts per material and per moving frame cut Naivasha from 394 draws to 108, which paid for the light. Quality levels and automatic resolution keep phones on a level they can hold.
- **A stall nobody could see in the code.** Every first run hitched once, for up to half a second. It turned out to be Chrome building graphics pipelines the first time the pace-note panel's glow was drawn. The fix paints the stage's notes once, hidden, during the countdown, and builds every shader before the first frame.
- **A real engine from a handful of free recordings.** No free recording holds an EJ steady at each speed, the way a racing game's engine is usually built. So `scripts/sounds.mjs` finds the engine's speed through each slice of free revs from the spacing of its harmonics, plays the slice faster where the engine slowed and slower where it sped up until the pitch holds still, evens out the swell of each rev, and loops it where it joins itself best. Six loops, from a real STI's idle to 6,300 rpm, are cross-faded by the revs and played in stretches that never reach a loop's own join, after the recorded start: crank, catch and settle. The tyres are placed where the wheels are, as the camera hears them.
- **Facts.** Every claim on the page has a source in `docs/FACTS.md`, and anything drawn by eye is listed as illustrative. Writing that file corrected the earlier face's own years.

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
| Sound | `src/audio/` | Web Audio, from recordings in `public/sound/` (made by `scripts/sounds.mjs`). The numbers are pure and tested (`mix.ts`). |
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

On the site, every credit below is on one page, `credits.html` (linked from the intro card, the specs sheet's footer and the game's end screen), built from the records beside the assets: `public/car/LICENSE.txt`, `public/xray/CREDITS.md`, `public/env/CREDITS.md` and `public/sound/CREDITS.md`.

- The favicon, touch icon (`public/apple-touch-icon.png`, drawn from `favicon.svg`), share image, screenshots and demo clips are this project's own, under the same MIT licence.
- Studio lighting: [Studio Small 08](https://polyhaven.com/a/studio_small_08) by Sergej Majboroda, from Poly Haven, CC0 (`public/hdri/`).
- Type: Barlow, Barlow Condensed and IBM Plex Mono, under the SIL Open Font License 1.1, served from the site through the `@fontsource` packages.
- The car, on the sheets and in the game: This work is based on "Subaru Impreza WRX STi 2004 Custom" (https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-2004-custom-08296bc950364621b6174a3078bb19e0) by Mac CGI (https://sketchfab.com/MACCGI) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Moved, scaled, joined and recoloured by `scripts/car-model.mjs`; the licence and the changes are in `public/car/LICENSE.txt`.
- The X-ray sheet's drivetrain (`public/xray/drivetrain.glb`, made by `scripts/xray-assets.mjs`; `public/xray/CREDITS.md` has what was changed in each):
  - This work is based on "Subaru EJ257 Flat-Four Boxer Engine" (https://sketchfab.com/3d-models/subaru-ej257-flat-four-boxer-engine-55e22b0e48f440c8a00ea1385e2c09ab) by ilvskf (https://sketchfab.com/ilvskf) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
  - This work is based on "Basic Turbo Charger" (https://sketchfab.com/3d-models/basic-turbo-charger-414dd8615bb24b798807fd187cedfe73) by Angus Whitburn (https://sketchfab.com/AngusWhitburn) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
  - This work is based on "Driveshaft" (https://sketchfab.com/3d-models/driveshaft-09b38796c78e49d6bbaf6b7fa63b856f) by PolyPhantom (https://sketchfab.com/PolyPhantom) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
  - This work is based on "Jaguar differential by 3D scan to CAD" (https://sketchfab.com/3d-models/jaguar-differential-by-3d-scan-to-cad-0d212a2b3d2345fbb24bc94470b478b5) by peel-3d.com (https://sketchfab.com/peel-3d.com) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
- The Safari stage's thorn trees: This work is based on "Umbrella Thorn Savannah Acacia" (https://sketchfab.com/3d-models/umbrella-thorn-savannah-acacia-6c0c434962af4be78d9d296812fc341d) by KABURA KURIA (https://sketchfab.com/KABURAKURIA) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Simplified, resized and tinted by `scripts/env-assets.mjs`.
- The stage's other thorn trees: This work is based on "Whistling Thorn Savannah Acacia" (https://sketchfab.com/3d-models/whistling-thorn-savannah-acacia-9e905e9c153845c5a72e55f720d44846) by KABURA KURIA (https://sketchfab.com/KABURAKURIA) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). This work is based on "Acacia tree" (https://sketchfab.com/3d-models/acacia-tree-bb14c2bb679b4d0bb1c578a27e2ddabf) by evolveduk (https://sketchfab.com/evolveduk) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Simplified, resized and tinted by `scripts/env-assets.mjs`.
- The stage's animals, simplified, resized and turned by `scripts/env-assets.mjs` (rigged ones keep their bones and movements):
  - This work is based on "Zebra" (https://sketchfab.com/3d-models/zebra-2306328d44b942efb16516cd6083e245) by victorberdugo1 (https://sketchfab.com/victorberdugo1) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
  - This work is based on "Reticulated Giraffe - Rigged & Animated" (https://sketchfab.com/3d-models/reticulated-giraffe-rigged-animated-b8a7cf34d2614b8c93e76d5300f9aaaa) by Animal Animator (https://sketchfab.com/animalanimator) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
  - This work is based on "Ostrich Walk Animation" (https://sketchfab.com/3d-models/ostrich-walk-animation-e504395c06d541be8ac64037170a4de5) by Nailie (https://sketchfab.com/t9831_kd42) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
  - This work is based on "Gazella" (https://sketchfab.com/3d-models/gazella-b2c70a0821ef4c6ca0c096e33bc97593) by kenchoo (https://sketchfab.com/kenchoo) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Credited too: hendrikReyneke (https://sketchfab.com/hendrikReyneke).
  - This work is based on "Wildebeest" (https://sketchfab.com/3d-models/wildebeest-f01175538f7b4ffe8e2648d772e94c5c) by hendrikReyneke (https://sketchfab.com/hendrikReyneke) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
  - This work is based on "Zebu Cattle Bull animal 3d model free" (https://sketchfab.com/3d-models/zebu-cattle-bull-animal-3d-model-free-42130d7b6a0f4d54ab4ca6027122da7a) by iRahulRajput (https://sketchfab.com/rt699448) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
- The stage's race furniture, simplified and resized by `scripts/env-assets.mjs`; the gantry's banners are the project's own:
  - This work is based on "Finish Line" (https://sketchfab.com/3d-models/finish-line-70aecb6bac234266bdebd22322396caa) by Kemal Çolak (https://sketchfab.com/kemalcolak) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
  - This work is based on "Metal Barrier | Game Ready | 4K" (https://sketchfab.com/3d-models/metal-barrier-game-ready-4k-3843be0d065847bc8e0b2b2002e7e46f) by bralunit (https://sketchfab.com/bral_unit) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
  - This work is based on "Traffic Cones" (https://sketchfab.com/3d-models/traffic-cones-e03b1d2dfdc0416bb8324d15573ea60c) by NotAnotherApocalypticCo. (https://sketchfab.com/notanotherapocalypticco) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).
- The stage's ground, rocks, shrubs, grass, branches and skies: CC0 from [Poly Haven](https://polyhaven.com), by Rob Tuytel, Amal Kumar, Charlotte Baglioni, Greg Zaal, Jarod Guest, Jenelle van Heerden, Dario Barresi, James Ray Cock and Rico Cilliers. `public/env/CREDITS.md` lists each file, its source and what was changed.
- The engine is drawn in code.
- Sound, from [freesound.org](https://freesound.org), trimmed, looped and filtered (`public/sound/CREDITS.md` has each file and what was cut):
  - [Subaru Impreza STI idling](https://freesound.org/people/MilanKovanda/sounds/625702/) by MilanKovanda, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  - [inside car 90 km asphalt 190710_0056.wav](https://freesound.org/people/klankbeeld/sounds/612011/) by [klankbeeld](https://freesound.org/people/klankbeeld/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  - CC0, credited anyway: [subaru impreza start up-idle-launch limiter.wav](https://freesound.org/people/t33kno/sounds/369797/) by t33kno, [WRX - Exhaust sounds](https://freesound.org/people/ulose2piranha/sounds/273334/) by ulose2piranha, [Car driving at fast speed on dirt road](https://freesound.org/people/felix.blume/sounds/685233/) by felix.blume, [Car_Drive_Splash_02.wav](https://freesound.org/people/BenDrain/sounds/487826/) by BenDrain, [auto car or van stop brake skid gravel short.flac](https://freesound.org/people/kyles/sounds/637161/) by kyles and [Wind Whipping By.wav](https://freesound.org/people/FunWithSound/sounds/361487/) by FunWithSound.
- No official logos or brand artwork. The share card's number plate carries a made-up word.
