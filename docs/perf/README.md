# The stage's frame rate

Two switches in the address measure the Safari stage, on any build:

- `?perf` shows a line along the bottom of the game's screen: frames per second and the 95th percentile frame time over the last 120 frames, then the last frame's draw calls, triangles and size in pixels, the quality level and the share of that level's size it is drawn at (the automatic resolution, `src/game/quality.ts`). It is written twice a second.
- `?bench=<stage>&light=<dawn|midday|dusk|night>` goes straight into that stage at that light, with no drive off the sheet. The scripted driver (`src/game/autopilot.ts`) drives from the start to the finish. Only the run is timed, not the build or the count. At the finish the result is on `window.__bench` and on the console as one line starting `BENCH `, and with `?perf` the overlay holds it: fps, p50, p95, p99 and worst frame, the mean draw calls, and the size and level drawn at. The stages are `naivasha`, `hells-gate` and `roysambu`. A run by the scripted driver goes on no board, is never sent, and leaves no ghost or best run on the device. It is drawn at the device's own quality level, always at that level's full size: the automatic resolution is off, and the setting cannot be changed during it.
- `?quality=<lite|standard|high>` draws at that level, whatever the setting on the device. With `?bench` it says which level is timed.

`scripts/bench.mjs` runs `?bench` in Chrome on this machine and keeps the result here.

## Run the benchmark

```bash
node scripts/bench.mjs                    # builds, then 3 runs each of naivasha at dusk and at night
node scripts/bench.mjs --runs 5 --label after-grass
node scripts/bench.mjs --no-build --size 683x384 --case naivasha:dusk --case roysambu:midday
node scripts/bench.mjs --runs 5 --against v2 --label draw-calls  # this build and v2's, in turns
node scripts/bench.mjs --runs 5 --fresh --label stall              # a new Chrome for every run
node scripts/bench.mjs --quality lite --label lite                 # ?quality=lite
```

It builds the site (unless `--no-build`), serves `dist` with `vite preview`, and opens a headless Chrome on a profile of its own with these flags: `--headless=new --use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist --disable-gpu-vsync --disable-frame-rate-limit`. The page is `--size` (1366x768 if left out) at a pixel ratio of 1. The cases take turns, so warming up and drift favour neither. `--against <git ref>` checks that commit out in a worktree of its own (borrowing this checkout's `node_modules` through a link), builds it, serves it beside this build and takes turns between the two, swapping which goes first each run. `--fresh` opens a new Chrome on a new profile for every run, so every run is a browser's first (see the stall, below). `--port <n>` serves and talks to Chrome on ports from `n` up, instead of any that are free. It prints a table and writes `docs/perf/<label>.json` (`baseline-v1` if left out), with every run in it. Give every run after the baseline a `--label` of its own, or it writes over `baseline-v1.json`.

It stops with an error when:

- Chrome draws in software (SwiftShader, llvmpipe and the like): that measures the CPU, not the graphics card.
- A run sends a time, keeps a board, ghost or best run on the device, or throws.
- The page is not the size asked for, or a run is not the stage, light or quality asked for, or was drawn at less than its level's full size.
- A run does not finish in 300 s.

To compare a change, run it at least 5 times before and after, on the same machine, plugged in. A difference smaller than the spread between runs (below) is no difference.

## Read ?perf on a phone

1. Open the site with `?perf` at the end of the address, such as `https://<preview>.vercel.app/?perf`.
2. Scroll to the Safari sheet and start the stage, as usual.
3. Read the line along the bottom edge, between the wheel and the pedals.

A phone holds the frame rate to its screen's, 60 or 120 a second, so the fps reads 60 or 120 when it keeps up. Watch the p95 instead. On a 60 Hz screen, a p95 over 16.7 ms means more than one frame in twenty came late. A phone draws the lighter stage (fewer pixels, half the bush), so its draw calls and triangles are not the laptop's.

For a run that is the same every time, open `?bench=naivasha&light=dusk&perf`. The line shows during the run, and at the finish it changes to the whole run's result, starting `Run:`, which stays up with the end screen. Add `&quality=high` (or `lite`, `standard`) to time another level. The console's `BENCH` line, through `chrome://inspect` on a computer, has the rest.

## Baseline: v1, before any change to the look

Laptop, plugged in: AMD Ryzen 5 5625U with its built-in Radeon graphics, Windows 11, Chrome 159. 5 runs of each case, taking turns, at 1366x768 and a pixel ratio of 1. Every run took the scripted driver 75.125 s on the stage's clock: 65.1 s of driving and 10 s of penalties for hitting a zebra and a giraffe. The frames' own time came to 65.1 s each run, so the timing covers the whole run. Kept in [`baseline-v1.json`](baseline-v1.json), at commit `8431e84`.

| Naivasha | fps, median (range) | p95 ms, median (range) | p99 ms | draw calls | triangles |
| --- | --- | --- | --- | --- | --- |
| dusk | 191 (175 to 195) | 6.8 (6.4 to 7.8) | 8.1 | 395 | 141k |
| night | 194 (185 to 197) | 6.3 (6.2 to 6.8) | 7.2 | 395 | 141k |

WebGL reported `ANGLE (AMD, AMD Radeon (TM) Graphics (0x000015E7) Direct3D11 vs_5_0 ps_5_0, D3D11)`.

The phone: a Samsung S23+ in Chrome, held sideways, `?bench=naivasha&light=dusk&perf` read off the overlay by eye at three points in one run. A tap on the stage picker during the count switched it to Hell's Gate (the picker is now hidden while measuring), so this is Hell's Gate at dusk:

| Hell's Gate, S23+ | fps | p95 ms | draw calls | triangles | drawn at |
| --- | --- | --- | --- | --- | --- |
| 13 s, 37 s, 71 s | 60 | 16.8 | 384 to 402 | 114k to 118k | 707x326 |

60 fps with a p95 of one 60 Hz refresh means the phone is held at the browser's cap: this shows it is never late, not how much room it has. It draws 707x326 on a 2340x1080 screen, about 9% of its pixels and with no edge smoothing, because every touch screen got the lite drawing. That, not the frame rate, is why the phone looked jagged. Since the quality levels it starts on standard, as a laptop does.

## Quality levels: standard draws what v1 drew

The quality levels (`src/game/quality.ts`) keep the laptop's drawing as standard, so the baseline above still stands for it. Checked with `node scripts/bench.mjs --runs 5 --against v2 --quality standard --label quality-standard`: this build and v2's, 5 runs of each case, taking turns, on the same laptop and Chrome as the baseline, at commit `fc296cb`. Kept in [`quality-standard.json`](quality-standard.json).

| Naivasha | build | fps, median (range) | p95 ms, median (range) | p99 ms | draw calls |
| --- | --- | --- | --- | --- | --- |
| dusk | quality levels | 209 (206 to 246) | 6.1 (5.7 to 6.2) | 7.2 | 395 |
| dusk | v2 | 214 (169 to 247) | 5.8 (5.4 to 8.1) | 6.9 | 395 |
| night | quality levels | 217 (168 to 242) | 5.8 (5.7 to 8.4) | 7.1 | 395 |
| night | v2 | 213 (208 to 240) | 5.8 (5.8 to 7.0) | 7.1 | 395 |

No measurable difference: the gaps are 2 to 3%, and runs of the same build differ by up to 30%. Both ran faster than the baseline did on the same laptop (about 210 fps against 191): the machine, not the code, which is why a change is timed in turns with the build before it (`--against`) and not against an old table. The draw calls and triangles are the same.

## What limits it: the main thread, not the pixels

These checks ran on the same build and machine, in runs that are not part of the baseline.

- **Fewer pixels buy little.** At 683x384, a quarter of the pixels, dusk ran at 220 fps (212 to 226) with a p95 of 5.7 ms (5.6 to 6.4), over 5 runs. That is 15% more frames for 75% fewer pixels, so pixels cost under 1 ms of the 5.2 ms frame. Kept in [`baseline-v1-683x384.json`](baseline-v1-683x384.json). These runs came straight after the baseline, not in turns with it.
- **The page's main thread never rests.** Chrome's own counters (`Performance.getMetrics`) had it busy 99.6% of 30 s of a dusk run: 77% in script, 6% working out styles, 4% in layout.
- **The script is three.js going through the scene.** In a CPU profile of 10 s of that run, the game's own code is not near the top: its busiest function takes 1.2%. Most of the time is three.js work for each object and each draw: matrix updates (`updateMatrixWorld`, `multiplyMatrices`), the test of each object against the view, setting up each draw (`renderBufferDirect`, `bindVertexArray`, `uniformMatrix4fv`), and the browser's own work behind it. A frame has about 395 draw calls.
- **The graphics card has a little room.** Windows put its 3D engine at about 80% busy in the bench's Chrome during a run.

So on this laptop the frame rate follows the number of objects and draw calls, not pixels or triangles (141k). A change that adds objects costs frames about in proportion. A change that only shades pixels harder has room here. A phone may be bound the other way (a guess): measure it there too.

## What the draw calls are

`node scripts/census.mjs` runs a bench on the development server. Every 4 s of the run it has the world draw its view again, with each draw counted by what was drawn: whose it is, its material and its kind of object (`census` in `src/game/world.ts`, development only). On Naivasha at dusk, 1366x768, 16 samples over the run: 394 draws a frame (381 to 431).

| whose | draws | triangles |
| --- | --- | --- |
| the car | 349 | 74k |
| the stage | 35 | 64k |
| the animals | 7 | 0.7k |
| the sky and the hills | 4 | 1.9k |

The car is 89% of them. Each of its 345 parts is an object of its own, drawn on its own:

- **Lines: 104 draws**, all in one material: 61 loops, 28 open lines and 15 sets of edges.
- **The wheels: about 160 draws**, 41 for each. Each of the ten spokes is drawn twice, its gold faces and its darker sides. Then there are five nuts, a cap, a rim, a tyre, two discs and seven rings of line. Gold and its darker side alone are 98 draws.
- **The rest of the body**: dark 42 (frames, wells, openings), chrome 36, the paint 23, glass 8, metal 7, the flat shades 5, the projector, tail and glow 6, and one each for the outline, the shadow, the intake's mesh and the two plates.
- **The lenses** are see-through and seen from both sides, so three draws each twice, its back and then its front: 4 draws for each 2.

The stage is already drawn a material at a time: the grass, the tufts, the rocks, the markers and the reflectors are each one draw. What is left are the banks (6 objects, 4 of them in view), the gates (ink, gold, rail, post and paper, about 20 objects in 7 draws) and the trees' trunks and canopies. Its see-through ground is drawn twice like the lenses: the ruts (4 draws for 2) and the puddle (2 for 1).

The triangles are 141k a frame: the tufts 24k, the car's paint 16k and its tyres 14k. As above, the time goes on objects and draws, not on them.

## Fewer draw calls: the car joined

The solid car is now drawn a material at a time for each part that moves by itself (the body, the bonnet, each wheel), and the see-through ground in one pass. Measured with `node scripts/bench.mjs --runs 5 --against v2 --fresh --label draw-calls`: this build at commit `31855f1` and v2 at `5ce6f25`, taking turns, each run in a Chrome of its own, so every run is a browser's first. Kept in [`draw-calls.json`](draw-calls.json).

| Naivasha | build | fps, median (range) | p95 ms, median (range) | p99 ms | slowest frame ms, median (range) | draw calls |
| --- | --- | --- | --- | --- | --- | --- |
| dusk | joined | 281 (245 to 311) | 5.3 (4.9 to 6.0) | 6.6 | 16.6 (14.3 to 23.9) | 113 |
| dusk | v2 | 238 (176 to 243) | 5.7 (5.6 to 8.4) | 8.0 | 180 (176 to 303) | 395 |
| night | joined | 290 (217 to 319) | 5.1 (4.9 to 7.0) | 6.5 | 13.8 (13.0 to 18.6) | 113 |
| night | v2 | 214 (164 to 250) | 6.2 (5.5 to 8.1) | 8.5 | 269 (179 to 301) | 395 |

The draws fell by 71%, and the median frame rate rose 18% at dusk and 35% at night. Runs of one build differ by up to 30% on this laptop, so the pairs say more than the medians: of the 10 pairs of runs made one after the other, this build was faster in 9, by 18 to 77%, and 7% slower in 1. The p95 and p99 fall a little. In all 10 of v2's runs the slowest frame was the stall at 8.3 s, below. In this build's runs it was 13 to 24 ms.

What limits it is still the main thread, but only just. From 10 s to 40 s of a dusk run it was busy 99.4% of the time against v2's 99.6%, with the script's share down from 79% to 71%. The graphics card's 3D engine went from 85% to 89% busy. It is nearly full, so more cuts in draws will buy less from here, and pixels start to count.

That commit still drew the wheel nuts' ends and a small piece of the body in a white of three's own instead of chrome and paint, as 5 draws of their own. The next commit, `9389541`, puts them in their own materials, and the car is 108 draws a frame in the bench. A second set of 5 runs of each, at `9389541`, ran while another program kept the graphics card and two of the CPU's cores busy. Everything ran at about half the speed and the slowest frames there say nothing, but the gain held: 167 and 170 fps against v2's 118 and 121, faster in all 10 pairs by 38 to 45%. Kept in [`draw-calls-under-load.json`](draw-calls-under-load.json).

The pictures are the same. In one task, a frame was drawn both this build's way and v2's way (the car part by part, the ground in two passes), at the same moment from the same camera. All 1,049,088 pixels were the same, at 4 moments: Naivasha at dusk (8 s and 30 s) and at night (20 s), and Hell's Gate at dusk (23 s).

A raced ghost is see-through, so it is still drawn part by part: about 350 draws more while it is shown.

The census after it, the same way: 105 draws a frame (93 to 133). The car is 65 of them. The four wheels take 28, 7 each: tyre, rim and spokes, their darker sides, chrome, metal, dark and their lines. The body and bonnet take 16, a draw for each material. Left as they were: the glass 8 (a shader of its own), the lenses 8 (see-through, two draws each), two sets of edges on parts that stay, the plates and the shadow. The stage is 34, the animals 5 and the sky and hills 4.

## One stall in a fresh browser, and its cause

The first run after Chrome starts had one frame of 180 to 300 ms. On Naivasha at 1366x768 it came at 8.3 s on the stage's clock (236 m in), in all 8 such runs. At 683x384 it came at 4.3 s, and on Hell's Gate at 23.1 s. Later runs in the same Chrome had no such frame. It was not the fonts, the co-driver's voice, garbage collection or Chrome's shader caches on disk.

It was Chrome painting the pace notes. Chrome's own painter (Skia's Graphite, on Dawn and Direct3D 11 here) builds a pipeline for each way of painting the first time a page needs it. It does this in the graphics process, and the stage's WebGL waits behind it. A trace over the stall (the `gpu.dawn` category) shows one pipeline built then, taking 220 to 340 ms in Direct3D's shader compiler: `AnalyticRRectRenderStep + RadialGradient4`, the soft dark glow behind a call, painted off whole pixels. The calls are centred by moving them back half their width, so the glow lands halfway between pixels whenever that width is odd. On Naivasha that first happens when the first call with a call after it comes up, at 8.16 s ("Rocks · keep left" after an amber corner). Hiding the call after it took the stall away, and so did drawing it larger. Turning off its fading or its shadows did not.

So `warmCalls` (`src/game/rally.ts`) paints the stage's fullest call before the run, alone and with a call after it, each on whole pixels and between them, under the stage where it is not seen. It takes them away when the run starts. Chrome builds the pipelines while the 3-2-1 counts, and the warm calls cannot be seen: a capture where the calls go is the same with them there and hidden. In 8 fresh Chromes after this, no frame after the start took over 40 ms: Naivasha at 1366x768 three times and at 683x384 twice, Hell's Gate twice and Roysambu once. Before it, every first run stalled. A whole Naivasha run now builds three more small pipelines (21 ms, 32 ms and one at once), and none of them holds a frame up.

## Real finishes on the car, the engine and the X-ray

The car's trim, steel, wheels and tyres became lit materials with a normal and a roughness map made in code (`src/scene/surfaces.ts`), the engine and the X-ray's drivetrain became lit metal, and the firing flashes and pulses glow (`src/scene/glow.ts`). The solid car is still 65 draws (`node scripts/census.mjs`, Naivasha at dusk, before and after).

The game, with `node scripts/bench.mjs --runs 5 --against afc8ab6 --fresh --label car-materials`: this build at commit `a4999c8` and its base, taking turns. Kept in [`car-materials.json`](car-materials.json).

| case | fps, base | fps, this | p95 ms, base | p95 ms, this |
| --- | --- | --- | --- | --- |
| Naivasha dusk | 306 (294-310) | 299 (291-304) | 5.0 | 5.0 |
| Naivasha night | 309 (307-313) | 294 (282-302) | 4.8 | 5.0 |

A frame costs about 0.1 ms more at dusk and 0.2 ms more at night: the car's lit materials, on the main thread as much as on the graphics card. The site's own page, timed with a script of its own in headless Chrome at 1366x768, dark theme, 8 s on each sheet, three rounds taking turns: the engine sheet went from 431-455 fps (median frame 2.2 ms) to 352-376 fps (2.6-2.7 ms), and the X-ray sheet from 318-323 fps (3.0-3.1 ms) to 301-312 fps (3.1-3.3 ms). Against a build without the glow (2.4-2.5 ms), about 0.25 ms of that is the metal and 0.15 ms the glow.

## The stage lit: sun, sky, grain, grade and glow

Units 1 and 2 of the stage's light (`src/game/post.ts`, `src/game/light.ts`, `src/game/world.ts`) light the ground, road and stage with the sun and their own sky, and draw the picture through a glow, sun shafts and a grade. Timed with `node scripts/bench.mjs --runs 5 --against afc8ab6 --fresh --label stage-light`, and again with `--quality lite`: this build and the commit before the light, 5 runs of each case, taking turns, each in a fresh Chrome, on the laptop of the baseline. The bench's car has its lights off, so the beams and the lamps' glow are not in it; the sun shafts at dusk and the ford's reflection are. Kept in [`stage-light.json`](stage-light.json) and [`stage-light-lite.json`](stage-light-lite.json).

| Naivasha, standard | build | fps, median (range) | p95 ms, median (range) | p99 ms | draw calls |
| --- | --- | --- | --- | --- | --- |
| dusk | lit | 137 (123 to 152) | 10.2 (9.7 to 11.4) | 13.2 | 134 |
| dusk | before | 255 (223 to 299) | 5.4 (4.9 to 6.3) | 6.5 | 108 |
| night | lit | 143 (136 to 160) | 9.9 (9.4 to 10.4) | 12.5 | 133 |
| night | before | 252 (225 to 285) | 5.8 (5.1 to 6.1) | 7.0 | 108 |

| Naivasha, lite (1161x652) | build | fps, median (range) | p95 ms, median (range) | p99 ms | draw calls |
| --- | --- | --- | --- | --- | --- |
| dusk | lit | 251 (229 to 257) | 6.5 (6.4 to 7.1) | 7.6 | 109 |
| dusk | before | 366 (347 to 371) | 4.0 (3.9 to 4.2) | 5.1 | 108 |
| night | lit | 251 (245 to 254) | 6.4 (6.4 to 6.4) | 7.5 | 109 |
| night | before | 356 (335 to 365) | 4.1 (4.0 to 4.4) | 5.2 | 108 |

The light costs about 3.4 ms a frame on standard and 1.2 ms on lite, on this laptop at a pixel ratio of 1. Lite draws the same number of times as before, so its cost is the pixels: the ground's grain and the sky's light in every pixel, and one more pass for the grade. Standard adds the edge smoothing into a picture of half floats, the glow's ten small passes, the shafts, the sun's shadow and, near the ford, the scene drawn again from under the water at a quarter of the size. The p99 on standard, 13.2 ms, is inside the 16.7 ms of a 60 Hz frame; a screen at 125% or 150% draws more pixels than this, and the automatic resolution is what holds it there.

In these runs every fresh Chrome had one frame of 120 to 600 ms at 8.6 to 10 s: shaders being built the first time the animals came into view and the picture's steps were first drawn, which `compile` had not done for things hidden at the start. Commits `d4ddd71` and `500444c` build them all before the run and draw the water's reflection once, and in one fresh Chrome of each case after it the slowest frame was 38 ms at dusk and 16 ms at night, at 161 and 165 fps. Kept in [`stall-check.json`](stall-check.json).

## How this differs from a visitor's screen

- Headless Chrome draws at a pixel ratio of 1. A laptop set to 125% or 150% draws more pixels: the stage goes up to 1.5.
- Nothing holds the frame rate to the screen's here. In a normal window it is held to the screen's 60 a second, so 191 fps means a frame takes about a third of the 16.7 ms it has.
- The page is built behind the stage but not drawn, as when it is played. The stage drives its own car, the model of the STI (`src/game/carModel.ts`), waited for before the run, with no drive off the sheet.
- The top ten reads the shared board once a run, as it does in play.

## The sound on its own thread

The exhaust moved from a `ScriptProcessorNode`, which ran on the main thread, to an AudioWorklet on the audio thread, and a `?bench` run now plays it, as a player has it. Measured with `node scripts/bench.mjs --runs 5 --against afc8ab6 --fresh --label audio-worklet`: this build at `7236006`, with the sound playing, against `afc8ab6` before it, silent (it had no way to start the sound in a benchmark). Kept in [`audio-worklet.json`](audio-worklet.json).

| Naivasha | build | fps, median (range) | p95 ms, median (range) | p99 ms | slowest frame ms |
| --- | --- | --- | --- | --- | --- |
| dusk | worklet, sound on | 257 (212 to 309) | 5.6 (5.0 to 6.9) | 6.7 | 13.9 |
| dusk | before, silent | 221 (166 to 306) | 6.7 (5.2 to 8.7) | 8.1 | 19.1 |
| night | worklet, sound on | 267 (220 to 300) | 6.0 (5.2 to 6.3) | 7.3 | 15.9 |
| night | before, silent | 226 (206 to 315) | 6.3 (5.1 to 6.9) | 7.5 | 14.6 |

No cost shows: playing the sound, this build was faster in 7 of the 10 pairs (by 1 to 28%) and slower in 3 (by 2 to 5%), within the 30% that runs of one build differ by on this laptop. The medians' gap is that spread, not a gain. A set with less spread could still find a few percent.

## The tyres and the wind

The road's sound is a second processor on the audio thread, fed from the game once a frame. Two sets of 5 runs of each, taking turns, each run in a Chrome of its own, at `b1bc37b` (the same code as `caa6df7`, before a rebase):

| Naivasha | build | fps, median (range) | p95 ms, median | Kept in |
| --- | --- | --- | --- | --- |
| dusk | tyres and wind | 287 (280 to 296) | 5.0 | [`gravel-wind-vs-worklet.json`](gravel-wind-vs-worklet.json) |
| dusk | exhaust only (`c1b0780`) | 288 (280 to 290) | 5.1 | |
| night | tyres and wind | 283 (265 to 286) | 5.2 | |
| night | exhaust only (`c1b0780`) | 275 (264 to 285) | 5.2 | |
| dusk | tyres and wind | 281 (264 to 286) | 5.1 | [`gravel-wind.json`](gravel-wind.json) |
| dusk | before, silent (`afc8ab6`) | 288 (256 to 291) | 5.1 | |
| night | tyres and wind | 268 (244 to 295) | 5.5 | |
| night | before, silent (`afc8ab6`) | 286 (271 to 308) | 5.3 | |

Against the exhaust alone the tyres and wind cost nothing that shows: faster in 5 pairs, slower in 5, all within 8%. Against the silent build before the worklet, this set ran quieter than the one above, and the sound on cost a little: slower in 9 of 10 pairs, by 1 to 13%, a median of about 2% at dusk and 6% at night. That is the price of playing sound at all in this headless Chrome, not of the road's part of it. The old synth could not be timed playing (a benchmark could not start it), so how it compared on the main thread is not measured.

### Two fronts (issue 19)

The car carries the Blobeye and the Hawkeye noses and joins the one it wears into the body's draws. The solid car is still 65 draws in the game with the Blobeye and 64 with the Hawkeye (Naivasha at dusk, the census with the front set on the device first), as on `v2`. The unworn nose adds about 50 objects to each car's scene graph: about 10 µs a frame more to update, timed in Node.

The game, with `node scripts/bench.mjs --runs 3 --against v2 --fresh --label hawkeye --port 4341`, this build at commit `944c426`. Kept in [`hawkeye.json`](hawkeye.json).

| case | fps, v2 | fps, this | p95 ms, v2 | p95 ms, this |
| --- | --- | --- | --- | --- |
| Naivasha dusk | 292 (292-295) | 278 (275-282) | 5.0 | 5.1 |
| Naivasha night | 296 (293-297) | 273 (271-274) | 5.0 | 5.3 |

The same script timing `v2` against itself (no change at all) gave "this" 285 and 286 fps against 298 and 299: the build timed as "this" comes out about 4.5% slower on this machine whichever it is. Allowing for that, the switch costs at most a few percent, and the draws and triangles are the same.

### The stage's car from a model (issue 108)

The stage draws the model of the STI (`src/game/carModel.ts`) instead of the drawing's car: 77k triangles in 21 draws (eight for the body, three for each wheel, the shadow under it), and on Standard and High a shadow map from the sun that the body, windows, bumpers and tyres draw into (about 40k triangles in 7 draws more). Timed with `node scripts/bench.mjs --runs 5 --against origin/v2 --quality standard --case naivasha:dusk --label car-model`, and again with `--quality lite --label car-model-lite`: this build at `be361af` and v2 at `ebffb33`, taking turns, on the laptop of the baseline. Kept in [`car-model.json`](car-model.json) and [`car-model-lite.json`](car-model-lite.json).

| Naivasha dusk | build | fps, median (range) | p50 ms | p95 ms, median (range) | p99 ms | draw calls | triangles, mean (most) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| standard | model | 134 (131 to 146) | 5.9 | 15.4 (11.9 to 16.1) | 30.3 | 92 | 205k (325k) |
| standard | v2 | 127 (124 to 131) | 7.6 | 12.2 (11.7 to 12.5) | 15.2 | 133 | 155k (273k) |
| lite, 1161x652 | model | 282 (253 to 345) | 3.6 | 5.8 (4.7 to 6.2) | 7.3 | 67 | 122k (126k) |
| lite, 1161x652 | v2 | 220 (216 to 234) | 4.3 | 7.6 (7.0 to 7.8) | 8.8 | 109 | 116k (120k) |

Faster in all 5 pairs of runs on lite (by 16 to 54%) and in all 5 on standard (by 1 to 11%), with 41 or 42 fewer draws. The model is 7k triangles more than the drawing's car; on standard the shadow map and the car in the ford's reflection put the most in one frame at 325k.

On standard the p95 and p99 are worse even so. The slow frames are spread over the whole run, not at one place on it, and at 683x384, a quarter of the pixels, there are none (p95 about 5.6 ms all the way): with 41 fewer draws the main thread now runs ahead of the graphics card and waits for it in bursts, which this bench, with no vsync and no frame cap, counts as long frames. Timed without the shadow map, or with it drawn only once, the slow frames were the same.

The first version drew the four wheels as one `InstancedMesh` for each look, and ran at about 70 fps here. Writing its matrices every frame, as the wheels turned, made each frame wait for the graphics card to finish the one before, about 7 ms a frame: with the wheels never moved it ran at 126 to 148 fps. Marking the matrices as dynamic did not help (73 to 76 fps), and nor did drawing front faces only, a model with half the triangles, or an unlit car, which ruled out the drawing itself. The wheels are now plain objects, placed by their own matrices like everything else that moves.

The one stall of a lite run, at 8.6 s, was 38 to 160 ms here against v2's 20 to 55 ms. Instrumented, it is shaders being built for things first seen then (and again at 10 s), the same ones in both builds; `compile` does not reach them, before or after this change.
