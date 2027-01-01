# Game design note: the Safari Rally time trial

The car from the drawing drives off the last sheet and onto a rally stage in Kenya, where it becomes a detailed model of a tuned Hawkeye STI. It is a time trial: one car, one stage, the clock. The note was meant to come before the code. It was written after v1 shipped, so it records what was built and what was left out on purpose.

## The idea

The page explains why the flat-four sounds and drives the way it does. The game lets you feel it. Each run is short enough to try "one more time" and long enough to learn the corners. The fun comes from learning a stage until you can drive it flat out, then shaving tenths off against your own ghost and the board.

## The stages

Three stages, picked between runs. Each has bronze, silver and gold times.

| Stage | Character | Gold / silver / bronze |
| --- | --- | --- |
| Naivasha | The lake shore: rocks, a ford, a bridge, zebra and a crest | 62.5 / 70 / 80 s |
| Hell's Gate | A narrow, rocky gorge with a stream, a plank bridge and a hairpin for the handbrake | 76 / 82 / 92 s |
| Roysambu | Fast and open, with crests and animals | 72 / 83 / 93 s |

The stages are built in code from a list of points (`src/game/stages.ts`): the road, the banks, the bush, the hazards and the pace notes all come from that. A new stage is a new list, not a new model.

## How it plays

- **Driving.** The arrow keys or WASD, Space for the handbrake. On a phone you steer with a wheel, by tilting, or with two arrow pads, and the handbrake lever can be shown. A gamepad works too: the left stick steers, the right trigger drives, the left trigger brakes and the bottom button (A, or Cross) is the handbrake; the triggers are as gentle as they are pressed. The car runs in fixed steps, so a run is the same on a slow screen as on a fast one.
- **The co-driver.** Pace notes come up ahead of each corner and hazard, spoken if the voice is on.
- **Hazards.** Rocks, water, crests that lift the car, and animals that cross the road. Hitting an animal puts 5 seconds on the clock.
- **Getting back.** If the car leaves the road, R puts it back on.
- **Cameras.** Close chase, far chase and bonnet (C).
- **Time of day.** Each run gets a random time of day: dawn, midday, dusk or night, unless the Time of day button in the controls fixes one. At night the headlights light the road (L).
- **The car.** Always the same car: a model of a Hawkeye STI tuned by its author (wing, gold wheels), kept as he built it, under CC BY 4.0 (`public/car/`): the same car the sheets show. If the model cannot be loaded, the game drives a plain stand-in (`standInCar` in `src/game/carModel.ts`).
- **Sound.** Recorded, not synthesised. The engine is six loops of real Subarus, from an STI's idle to about 6,300 rpm, cross-faded by the revs and played faster between them; off the throttle it goes quieter and duller. Turning the sound on plays a real start first: the crank fades in, the catch brings it to full volume at about 0.4 s (a little different each time), and it settles into the loops. Under it, well below the engine: gravel crunch, the roar of a smooth road on the bridge and the cattle grid, softer on sand, mud and the verge, a wash and a splash in water, a scrabble when the car slides, and wind rising with speed. The tyres are heard from where the wheels are, so they move with the camera: ahead and below in the chase, either side from the bonnet. Each tyre recording drifts a little in pitch and level, and comes in with a short attack when the surface changes. How the recordings were cut: `scripts/sounds.mjs`; who made them: `public/sound/CREDITS.md`.

## What you race against

- **Splits.** Each stage is cut into sectors, and every sector time is shown against your best.
- **Medals.** Gold, silver or bronze against the stage's times.
- **The ghost.** Your best run on the stage, or the stage record from the shared board, driven beside you (G).
- **The board.** The top ten for each stage, kept on the device and shared through Supabase. It runs in seasons, so the board can start fresh. Only the live site sends times. Every replay sent with a time is checked by the database against its length.

## Out of scope, on purpose

- **Other cars or opponents on the road.** It is a time trial.
- **Damage, tyre wear, weather.** They add rules without adding learning.
- **A career, unlocks or currency.** The three stages are open from the start.
- **Accounts.** The board takes a name, nothing more.
- **Paid models, recordings or brand artwork.** The game's car is a free CC BY model, credited in the README and beside it in `public/car/LICENSE.txt`. The sound is free recordings, CC0 and CC BY 4.0 (`public/sound/CREDITS.md`). The stage's ground, skies, trees, animals and race furniture are free CC0 and CC BY 4.0 models (`public/env/CREDITS.md`). The gantries' banners are our own words (START, SECTOR 1 to 3, FINISH), with no one's logo on them.

## Scope

The plan was roughly two weeks of evenings for one stage, the board and touch controls. v1 grew to three stages, ghosts, seasons, four cameras and a co-driver. v2 changes the look, not the rules: see `docs/perf/` for what it costs to draw.
