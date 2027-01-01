# Real engine and surface audio: free sources

Research date: 2026-12-31. Nothing has been downloaded. All facts below come from each sound's own page (URL given). FS = Freesound.

## Licence rules for this project

| Source | Licence | Fits a public free web game? |
|---|---|---|
| Freesound CC0 | Public domain dedication: "copy, modify, distribute and perform the sound, even for commercial purposes" without permission (shown on each CC0 page, e.g. https://freesound.org/people/t33kno/sounds/369797/) | **Yes.** Best option. |
| Freesound CC BY 3.0/4.0 | Share and remix with credit to the author (e.g. https://freesound.org/people/MilanKovanda/sounds/625702/) | **Yes**, credit in an in-game/README credits list. |
| Freesound CC BY-NC 4.0 | Credit, and no commercial use (e.g. https://freesound.org/people/Debsound/sounds/449893/) | **Only while Blobeye stays non-commercial** (no ads, no paid tier). Flagged below as NC. |
| Sonniss GDC bundles | "worldwide, non-exclusive, royalty-free license", "personal and commercial projects without attribution"; "Games, films, videos, podcasts, apps and interactive projects all count". You may not "distribute, publish, sub-license or otherwise supply the sound effects as sound effects", and "Re-designed and manipulated sounds remain licensed material" (https://sonniss.com/gdc-bundle-license/) | **Usable in the game, but not as loose files in a public git repo.** A web game serves its audio files to anyone; mixed/edited loops inside the game are fine, a public repo of raw WAVs is risky. Also no AI-training use. |
| Pixabay | Free, no attribution; "You cannot sell or distribute Content ... on a Standalone basis" (https://pixabay.com/service/license-summary/) | Usable inside the game; same raw-file caution as Sonniss. Pixabay's Subaru sounds are mirrors of Freesound CC0 uploads by "freesound_community" (https://pixabay.com/sound-effects/search/subaru/), so cite the Freesound original instead. |
| BBC Sound Effects (RemArc) | Secondary sources say "personal, educational or research purposes", no commercial use, credit the BBC; an ad-supported site can count as commercial (https://cdm.link/bbc-gives-away-16k-wav-sound-effects-disallows-using/, https://techradar.com/news/the-bbc-is-letting-you-download-more-than-16000-free-sound-effect-samples) | **Reject.** A public game is not personal/educational/research use. The licence page itself (https://sound-effects.bbcrewind.co.uk/licensing) could not be fetched; unverified first-hand. |
| OpenGameArt | Per-asset. No real Subaru/flat-four recordings found; engine loops found were synthetic or CC-BY/GPL (search results only; the site returned 403 to fetches). | Not useful for the engine. |

**Download access:** every Freesound page checked says "Login to download" for the original file. A free account is enough (no payment). HQ previews are public without login: ~128 kbps MP3 / ~192 kbps OGG (https://freesound.org/docs/api/resources_apiv2.html). Previews are lossy; for pitch-shifted engine loops use the original WAV. **Someone must create a Freesound account and download the originals** (not done here).

Search-result "(n)" numbers on Freesound list pages are not durations; durations below are from each sound's page.

## Need 1: engine start-up

| Rank | Sound | Author | Licence | Length / format | Car (uploader) | Mic | Covers | Notes |
|---|---|---|---|---|---|---|---|---|
| **1** | subaru impreza start up-idle-launch limiter.wav https://freesound.org/people/t33kno/sounds/369797/ | t33kno | **CC0** | 0:29.097, WAV 44.1 kHz/16-bit stereo | "2003 Impreza" | not stated | start-up, idle, launch rev limiter | Closest match: 2003 Impreza (GD, EJ20/EJ25 family; trim not stated). Gives crank+catch+idle in one take. Quality not described; listen before committing. |
| 2 | 1991 Subaru Liberty Start.wav https://freesound.org/people/digifishmusic/sounds/21764/ | digifishmusic | CC BY 4.0 | 0:05.997, WAV 44.1/16 stereo | 1991 Subaru Liberty (Legacy, non-turbo EJ) | ~40 cm from exhaust, Edirol R-09 internal mics, semi-enclosed carport | start | Clean, close exhaust perspective. Carport reflections. Good backup or layer for the crank. |
| 3 | WRX - Exhaust sounds https://freesound.org/people/ulose2piranha/sounds/273334/ | ulose2piranha | **CC0** | 0:35.207, WAV 44.1/16 stereo | 2003 Impreza WRX, 3" turbo-back exhaust | not stated (exhaust) | idle, revs at various RPM, turbo whistle | No start. Uploader: "somewhat muffled and muddy", rattles from unidentified parts. Very popular (2,209 downloads). |

Not found: any free EJ257 (STI) start-up. MilanKovanda's STI pack has no start-up; "start from idling" means pulling away (see Need 2).

## Need 2: engine loops (idle, revs, load, decel, turbo)

### Subaru EJ / Impreza

| Rank | Sound | Licence | Length / format | Car | Covers | Notes |
|---|---|---|---|---|---|---|
| **1** | Subaru Impreza STI idling https://freesound.org/people/MilanKovanda/sounds/625702/ | CC BY 4.0 | 0:08.057, WAV 48 kHz/24-bit stereo | Impreza STI (year not stated) | steady idle | **Only free real STI recording found.** Idle-loop source for the crossfade bottom layer. No description/mic info. |
| 2 | Subaru Impreza STI start from idling https://freesound.org/people/MilanKovanda/sounds/625585/ | CC BY 4.0 | 0:27.527, WAV 48/24 stereo | Impreza STI | idle → pull away (on-load acceleration) | Probably exterior; may give a short on-load sweep to slice. |
| 3 | Subaru Impreza STI drive around to the left https://freesound.org/people/MilanKovanda/sounds/625572/ and ... near drive around to the right https://freesound.org/people/MilanKovanda/sounds/625569/ | CC BY 4.0 | 0:08.323 (left), WAV 48/24 stereo | Impreza STI | exterior drive-bys | Doppler/pass-by, useful for replays/third-person only. Pack: https://freesound.org/people/MilanKovanda/packs/34624/ |
| 4 | WRX - Exhaust sounds (above) https://freesound.org/people/ulose2piranha/sounds/273334/ | **CC0** | 0:35.207 | 2003 WRX (EJ205) | idle + free revs + turbo spool | Best CC0 source for rev slices; muddy. |
| 5 | t33kno Impreza (above) https://freesound.org/people/t33kno/sounds/369797/ | **CC0** | 0:29.097 | 2003 Impreza | idle, limiter | Limiter burst usable as high-RPM layer/launch effect. |

### Other flat-fours (closest alternatives)

| Sound | Licence | Length / format | Car | Covers | Notes |
|---|---|---|---|---|---|
| DynoJet Scion FR-S https://freesound.org/people/dezoris/sounds/183654/ | **CC0** | 0:35.201, WAV 48/16 stereo | stock Scion FR-S (Subaru FA20 flat-four, NA) | full dyno pull (on-load sweep) | Tascam DR-40 at rear exhaust + Sennheiser ME-66 in engine bay. Commenter: natural decay cut off. **Best clean on-load sweep to slice into RPM bands.** FA20 has no unequal-length rumble. |
| FR-S BRZ GT-86 Vortech Supercharged Dyno Run https://freesound.org/people/dezoris/sounds/191194/ | CC BY 4.0 | 0:49.516, MP3 320 kbps 44.1 | GT-86, supercharged | through the gears, then 3000→7200 rpm in 4th | Exhaust + engine + interior mics mixed. "Not perfect". MP3 source; supercharger whine. |
| Subaru Engine Sound 2013 Outback 2.5L https://freesound.org/people/Tom_Kaszuba/sounds/825222/ | CC BY 4.0 | 28:47, WAV 48/24 stereo, 474 MB | 2013 Outback 2.5 (FB25, NA) | long drive (cruise, on/off load) | MixPre-3 II + two AT ES943/C mics; positions not given. Long take = lots of steady-RPM cruise to mine. |
| Subaru forester - Engine sound https://freesound.org/people/Ykropiw/sounds/397351/ | **CC0** | 0:25.927, MP3 320 kbps | Forester (year not stated) | unspecified | No description. |
| engine_subaru_forester_1989c.wav https://freesound.org/people/mario1298/sounds/181240/ (and siblings 181233/4/9, 181235/7/8 in https://freesound.org/search/?q=subaru) | **CC0** | 1:08.499, WAV 48/32 stereo | "Forester 1989" | engine, unspecified | Label is doubtful: the Forester did not exist in 1989. Treat as "some old Subaru". |

### Rally / turbo extras

| Sound | Licence | Length / format | Notes |
|---|---|---|---|
| Turbo Spooling and Blow Off.WAV https://freesound.org/people/EwanPenman11/sounds/659544/ | **CC0** | 0:05.272, WAV 44.1/16 stereo | Pass-by with audible blow-off (Doppler). Car not named. Only free BOV found; FS searches for "turbo flutter" and "blow off valve turbo" returned 0 results. |
| Interior Rally Racing Car.wav https://freesound.org/people/efksound/sounds/193679/ | CC BY 3.0 | 3:25.532, WAV 48/24 stereo | Onboard rally car, Edirol R09HR, car not named. Good cockpit-bed reference; 12 positive comments. |
| Rally Car Idle Loop 05.wav https://freesound.org/people/Debsound/sounds/278189/ (also 278188, 278186) | **CC BY-NC 4.0** | 0:02.301, WAV 96/24 mono | Rally Sprint event, car not named. NC: only while non-commercial. |
| Rally Car High Revving 05.wav https://freesound.org/people/Debsound/sounds/449893/ | **CC BY-NC 4.0** | 0:04.082, WAV 96/24 stereo | Car not named. NC. |

Paid only (not usable, budget zero): Sonniss "Subaru Impreza WRX" 7-channel onboard library with constant-RPM, accel/decel, start/stop, $119 (https://sonniss.com/sound-effects/subaru-impreza-wrx/). Not found in any free GDC bundle list (unverified; no per-file bundle index was reachable).

## Need 3: surfaces and wind

| Rank | Sound | Licence | Length / format | What | Notes |
|---|---|---|---|---|---|
| **Gravel roll 1** | Car driving at fast speed on dirt road ... through the window https://freesound.org/people/felix.blume/sounds/685233/ | **CC0** | 3:09.752, WAV 96/24 stereo | fast dirt/gravel road, "loud muffled wind, motor and wheel" | Mic through window, Schoeps MS. Long steady take: tyre-on-gravel bed with wind. Engine is mixed in (not a Subaru). |
| Gravel roll 2 | Car driving in exterior, Toyota Landcruiser ... gravel, puddle mud ... https://freesound.org/people/felix.blume/sounds/668552/ | **CC0** | 11:18.923, WAV 48/24 stereo | dirt, gravel, puddles, mud | Outside-window MKH MS pair. Also a source for small water splashes. |
| Gravel roll 3 | 4 mins of driving wav.wav https://freesound.org/people/Gmoney25/sounds/419737/ | **CC0** | 4:16.000, WAV 44.1/16 stereo | 2004 Subaru Outback on dirt road (interior) | Includes window up/down with "heavy wind", glove box, stop-and-go: needs editing. |
| Gravel pass-by | Car Drives Over Gravel Left to Right https://freesound.org/people/loganzsound/sounds/874835/ | **CC0** | 0:14.884, WAV 48/24 stereo | exterior gravel pass | "heavily denoised" (RX 11); clean. |
| **Gravel skid** | auto car or van stop brake skid gravel short.flac https://freesound.org/people/kyles/sounds/637161/ | **CC0** | 0:01.126, FLAC 48/24 mono | braking skid on gravel | One-shot; 2,860 downloads, comment "Nice sliding stop!". |
| Gravel drift | drifting around a corner pass 3.wav https://freesound.org/people/tim.kahn/sounds/593824/ | **CC BY-NC 4.0** | 0:15.204, WAV 48/24 stereo | drift on pavement with some gravel | NC. MKH8020. |
| **Tarmac roll** | inside car 90 km asphalt 190710_0056.wav https://freesound.org/people/klankbeeld/sounds/612011/ | CC BY 4.0 (credit "klankbeeld" + freesound.org; not for stock libraries) | 1:40.000, WAV 96/24 stereo | 2017 Yaris Hybrid, constant 90 km/h on asphalt, interior | Hybrid = little engine, mostly tyre/road roar. Good steady tarmac bed. MKH 30/50 MS. |
| **Water splash 1** | Car_Drive_Splash_02.wav https://freesound.org/people/BenDrain/sounds/487826/ (also _01, 487825) | **CC0** | 0:08.666, WAV 48/24 stereo | car driving through water | No description; listen first. |
| Water splash 2 | Car driving through burst water main on Wilton Way https://freesound.org/people/bengomori/sounds/381698/ | **CC0** | 0:09.757, MP3 323 kbps | car through flowing water | Comment: "Mostly wind." Weak. |
| Water (ford) | WATRSplsh Kersey watersplash - three cars https://freesound.org/people/ermine/sounds/790290/ | **CC BY-NC 4.0** | 3:24.000, FLAC 44.1/16 stereo | real ford, cars at 0:53, 1:39, 3:02 | NC; uploader: not for royalty-free stock. Birds in background. Closest real "ford" recording. |
| **Wind** | Wind Whipping By.wav https://freesound.org/people/FunWithSound/sounds/361487/ | **CC0** | 0:27.679, WAV 44.1/16 stereo | mic close to car window while driving | Very loud; fade-out at end; recorded on a voice recorder. 86 ratings, 3,013 downloads. |

## Recommended set

| Slot | Pick | Licence |
|---|---|---|
| Start-up (crank → catch → idle) | t33kno 369797 (primary); digifishmusic 21764 as crank layer/backup | CC0; CC BY |
| Idle loop | MilanKovanda 625702 (STI idle) | CC BY |
| Rev bands (crossfade) | Slice steady segments from dezoris 183654 (FA20 dyno sweep, on-load) for mid/high, and ulose2piranha 273334 (WRX revs) for EJ character; optionally Tom_Kaszuba 825222 for cruise bands | CC0; CC0; CC BY |
| On-load pull-away | MilanKovanda 625585 | CC BY |
| Turbo / BOV | ulose2piranha 273334 (spool), EwanPenman11 659544 (BOV, de-Doppler'd) | CC0 |
| Limiter | t33kno 369797 | CC0 |
| Gravel roll | felix.blume 685233 | CC0 |
| Gravel skid | kyles 637161 | CC0 |
| Tarmac roll | klankbeeld 612011 | CC BY |
| Water | BenDrain 487826 / 487825 | CC0 |
| Wind | FunWithSound 361487 | CC0 |

Credits needed (CC BY): MilanKovanda, digifishmusic, klankbeeld (+ "freesound.org"), Tom_Kaszuba and dezoris (191194) if used. CC0 credit optional but recommended. Avoid the NC items unless the project stays non-commercial; then credit Debsound, tim.kahn, ermine.

## Gaps and open points

- **No clean steady-RPM EJ loops exist for free.** The only real STI audio is an 8 s idle and short exterior clips (MilanKovanda pack). Mid/high bands must be sliced from swept recordings (dezoris FR-S dyno pull, ulose2piranha WRX revs), then pitch-matched. The FR-S is a Subaru flat-four but lacks the EJ unequal-length rumble; the WRX clip has it but is muddy.
- **No free decel/overrun (off-load) recording** of a Subaru was found. Option: reverse-envelope a rev drop from 273334, or use the Outback drive (825222) lift-off moments.
- **Turbo flutter**: none found free. BOV only as a Doppler pass-by (659544).
- **No onboard/exhaust-mic Subaru loops** free; the paid Sonniss WRX library has exactly this ($119).
- **Mic positions** are not stated for most Subaru clips (MilanKovanda, t33kno, ulose2piranha, Ykropiw). Quality must be judged by listening to the public previews before downloading.
- **Downloads need a free Freesound login**; this research did not log in or download. Someone must do so and keep each file's page URL and licence beside it (e.g. `public/audio/CREDITS.md`).
- **Unresolved**: BBC licence page and Wikimedia Commons search (returned "Search is currently too busy") could not be read; OpenGameArt pages returned 403; Sonniss GDC bundle file lists not checked for Subaru content.
- Freesound pages show some CC BY sounds as "Attribution 4.0"; efksound 193679 is CC BY 3.0. Credit wording should follow each page.
