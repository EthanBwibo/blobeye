# Free 3D models of the GD Impreza: what's available

Researched 2026-12-31. Read-only: nothing was downloaded and no account was used. All figures come from each listing's public Sketchfab API record (`https://api.sketchfab.com/v3/models/<uid>`) or from the listing page. "Triangles" is Sketchfab's `faceCount`, which counts triangles. All quality judgements come from the listing's single preview thumbnail only. Nothing was inspected in 3D.

**Short answer:** there is no free, cleanly licensed, realistic **blobeye road car**. The best clean option is a **2004 hawkeye STI** (CC-BY, original author). The best-looking GD overall is a **2004 WRC car under CC-BY-NC**. The only blobeye models that are free to download are either game rips or have doubtful provenance.

## Facts that apply to every Sketchfab model

- **Downloading needs a free Sketchfab account.** Every Sketchfab download needs a login. No account was created for this research.
- **Formats:** Sketchfab offers every downloadable model as an auto-converted glTF and GLB, plus USDZ and the author's source file. The search API lists GLB archives for each candidate below.
- **Licences:**
  - **CC-BY 4.0** requires credit: author, title, link and licence.
  - **CC-BY-NC** adds "non-commercial".
  - **Sketchfab "Free Standard"** is Sketchfab's own licence, not Creative Commons. It allows use "commercially or not, and in all types of derivative works" under basic restrictions.
- **Separate wheels and interior are not exposed by the API.** These are **unverified** for every candidate. They can be checked without downloading, using the Model Inspector in the Sketchfab web viewer, or after downloading by opening the file in Blender.

## Ranked candidates

| Rank | Model | Licence | Body | Triangles | Textures (GLB) | Fits phone budget? |
|---|---|---|---|---|---|---|
| **1 (recommended)** | Subaru Impreza WRX STi 2004 Custom, by MACULTARTS | CC Attribution | 2004 STI sedan, **hawkeye**, tuned | 77,062 | 1 × 1024 | Needs a light decimation, about 25% (77k → under 60k) |
| 2 (non-commercial) | Subaru Impreza WRX STI 2004 sedan, by jeandiz ("SpatialNeglect") | **CC Attribution-NonCommercial** | 2004 WRC sedan, hawkeye face, Monte Carlo livery | 84,868 | 7 × up to 2048 | Needs decimation; textures within budget |
| 3 (conditional) | Subaru Impreza GD WRC 2001 Obj, by bastien | CC Attribution (provenance doubtful) | 2001 WRC sedan, **blobeye** | 57,108 (GLB: 63,050) | 1 × 2048 | Yes |
| 4 | Subaru Impreza WRX STI GDB 2004, by szymonpasterczyk | CC Attribution | 2004 GDB sedan with rally parts | 531,211 | 0 (86 materials) | No: needs about 90% decimation |
| 5 | Subaru Impreza, by its_la_ozan | CC Attribution | Hawkeye sedan, body shell only | 15,410 | 0 (1 material) | Yes, but incomplete |

### 1. Subaru Impreza WRX STi 2004 Custom: MACULTARTS (recommended)

- **URL:** https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-2004-custom-08296bc950364621b6174a3078bb19e0
- **Licence:** "CC Attribution". The API states "Author must be credited. Commercial use is allowed."
- **Counts:** 77,062 triangles, 43,657 vertices, 21 materials, 1 texture at max 1024 px (GLB archive).
- **Description:** "Had this model laying in the drive abandoned, decided to free it. Enjoy." / "Subaru Impreza WRX STI 2004 Tuned."
- **Provenance:** The author's other uploads are described as made in Blender (for example M4 F82, Camaro Z28 and Taurus SHO, one of which is "part of a Blender Market collection"). There is no note about ripping or a game source. Source: https://api.sketchfab.com/v3/models?user=MACULTARTS
- **From the preview (rear three-quarter view):**
  - Correct 2004–05 STI tail lights, big STI wing, gold wheels.
  - The trunk lid shows no badge.
  - It is "tuned": aftermarket exhaust, rear diffuser, tow hook, aero side skirts and canards.
  - Clean, believable mid-poly shading.
  - The best realism-per-triangle among the clean candidates.
- **Unverified:** separate wheels, interior, and the front fascia. The front was not seen in the preview; hawkeye is inferred from "2004" and the tail lights.
- **Why #1:** It is the only candidate that combines all of these:
  - a clean CC-BY licence,
  - an author who appears original,
  - credible quality,
  - near-budget size,
  - a single small texture.

  Using it would mean removing or toning down the tuning parts (wing, diffuser, canards) to get a near-stock look. A blobeye face would need a custom front clip (bumper, headlights, grille, hood) modelled on top of it.

### 2. Subaru Impreza WRX STI 2004 sedan: jeandiz (non-commercial)

- **URL:** https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-2004-sedan-2236d2d7bcde4ae590f821d1ccabadfd
- **Licence:** "CC Attribution-NonCommercial". Blobeye is non-commercial, so this licence works, but it rules out ever monetising.
- **Counts:** 84,868 triangles, 42,685 vertices, 10 materials, 6 textures in the model record (GLB archive: 7, max 2048).
- **Description:** "Rally car Subaru Impreza Rally Monte Carlo 2004 livery." It links an ArtStation scene. Tags include `noai`.
- **From the preview:**
  - The highest quality of everything found.
  - Accurate WRC body and wheels, a visible roll-cage interior with seats.
  - **The whole livery is official trademarks**: SUBARU, the Pleiades stars, STI, Motul, Pirelli and others. The paint textures would need to be repainted, not just have badges deleted.
  - The WRC body (wide arches, roof vent, wing) is not the road car.
- **Why #2:** Best visuals, but it is NC, it is a rally car, and it would need a livery repaint.

### 3. Subaru Impreza GD WRC 2001 Obj: bastien (blobeye, provenance doubtful)

- **URL:** https://sketchfab.com/3d-models/subaru-impreza-gd-wrc-2001-obj-aaa746305b8c415ea1a336d63c143f5f
- **Licence:** "CC Attribution". Description is empty; no tags; created in 2016.
- **Counts:** 57,108 triangles (GLB archive: 63,050), 33,881 vertices, 10 materials, 1 texture at max 2048.
- **From the preview:** the **blobeye WRC 2001** shape is right (round lights, WRC bumper and hood scoop, wing), plain grey with no livery. Quality is moderate.
- **Provenance concern:**
  - The uploader's account mixes unrelated assets: Naruto, Boeing 747, A380, Earth, Peugeot 206, Supra. Source: https://api.sketchfab.com/v3/models?user=bastien
  - CGTrader has a free model with the same title, "subaru impreza gd wrc 2001". Search snippets describe it as "originally created with Sketchup 8" under an **Editorial** licence: https://www.cgtrader.com/3d-models/car/sport-car/subaru-impreza-gd-wrc-2001
  - If the Sketchfab upload is a re-upload of that model, the CC-BY label is not valid.
  - CGTrader blocked automated fetching, so this could not be confirmed. **Do not ship this model until the original author is confirmed.**

### 4. Subaru Impreza WRX STI GDB 2004: szymonpasterczyk

- **URL:** https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-gdb-2004-36954e8d23f645eab86168e29c498c8b
- **Licence:** "CC Attribution". Counts: 531,211 triangles, 86 materials, 0 textures.
- **From the preview (rear only):**
  - White and untextured, with a rally wing, antennas and a display plinth.
  - A "WRX" badge is modelled on the trunk.
  - Too heavy and rough for this game.
- **Same author's other GD uploads (also CC-BY):**
  - *Subaru Impreza MK2 GD 2000-2007*, 541,658 triangles: https://sketchfab.com/3d-models/subaru-impreza-mk2-gd-2000-2007-2e9e36f019cc4f64bb97a3d2737bc1fa. The preview shows a widebody hawkeye with broken transparent hood geometry.
  - A wagon version, 278,091 triangles, described as "Version Wagon": https://sketchfab.com/3d-models/subaru-impreza-mk2-gd-2000-2007-1ce31ceba9544ca7804b971704c91e42

### 5. Subaru Impreza: its_la_ozan

- **URL:** https://sketchfab.com/3d-models/subaru-impreza-c30e6551a671409380890066c3c300b5
- **Licence:** "CC Attribution". Counts: 15,410 triangles, 1 material, 0 textures. Description: "just an impreza".
- **From the preview (front):**
  - A hawkeye sedan body shell with clean proportions.
  - No glass and no visible wheels.
  - Possibly usable as a base mesh only.

### Fallback (wrong face, but clean)

**2006 Subaru Impreza WRX STI, by iammoney45**, CC Attribution, 18,735 triangles, 0 textures.
- Described as "modle made for Creative Seminar at RPI", so it is original student work.
- The 2006–07 face is wrong for this project.
- URL: https://sketchfab.com/3d-models/2006-subaru-impreza-wrx-sti-d2a7a11fec074476a797fec81ac4b0e8

## Rejected

| Model | URL | Reason |
|---|---|---|
| 2003 Subaru Impreza STi Version S (adrianaflak09, CC-BY, 16.6k triangles, **blobeye**) | https://sketchfab.com/3d-models/2003-subaru-impreza-sti-version-s-b34527fad0d3470a8cd39ff9356147d7 | Probably a game rip. This account's other uploads name their source games: Need for Speed Heat, Real Racing 3, Drift Spirits, Rebel Racing (https://api.sketchfab.com/v3/models?user=adrianaflak09). It is the best-looking blobeye found, so this rejection is painful. |
| 2002 Subaru Impreza WRX STi Extreme (Game_mode, CC-BY-NC) | https://sketchfab.com/3d-models/2002-subaru-impreza-wrx-sti-extreme-e84cf42740db4624b50f47fab26c9dfc | The description says it is a car "appearing in WRC2", i.e. a game asset. |
| Subaru Impreza WRX STi (SidewalkNZ, a series of about 23k-triangle variants) | https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-e3be726805794c258f7b67a5422cc151 | The description is "Need for Speed: ProStreet". Game rip. |
| subaru impreza wrx sti special edition (amogusstrikesback2; a copy also exists from AbrasiveLamp8505) | https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-special-edition-52e2cdb39ce9410ca7b9c291f0bb53b9 | Tagged `asphalt-8`. Game rip. |
| Asphalt 8 – Subaru Impreza WRX STI; [Dirt 2] … Spec-C; NFS ProStreet … Drag Spec | search results at https://api.sketchfab.com/v3/search?type=models&q=impreza&downloadable=true | The game is named in the title. |
| ddiaz-design 2006 / S204 / NFS Mobile, and re-uploads (tangwang920, heynic/vecarz) | https://sketchfab.com/3d-models/2006-subaru-impreza-wrx-sti-e1486bac59734e188401721aa3efd59f | The description says it was built from a Need for Speed Heat model (tag `need-for-speed-heat`). It is also CC-BY-NC-SA and has the 2006 face. |
| Subaru Impreza WRX STi (GDB) (Car2022) and 2007 … "Hawkeye" (GDB) (supercarmodels) | https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-gdb-0e51cd4c51274256b658ee4b423610cf | Both are the same 9,668-triangle mesh on two accounts. The descriptions read like a game data sheet ("Class: C … Size: Small"), and Car2022 has a model titled "(NFS Unbound)". Provenance is unknown. The face is actually 2006–07. |
| Subaru Impreza WRX STi (racingcarz, 19.7k) | https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-3e9da4b08d6541ebb5a4c55eb1cf7ea8 | A bulk account with game-asset-like uploads and no descriptions (https://api.sketchfab.com/v3/models?user=racingcarz). Provenance is unknown. |
| David_Holiday uploads (STI Unmarked, UK Police, Interceptor, Subaru Impreza) | https://sketchfab.com/3d-models/subaru-impreza-sti-unmarked-d17b6ba23d03407c98f2a7f2e407798b | The descriptions are pasted upload-UI text and the tags don't match (`truck`, `chevy_silverado`, `range rover`). Probably re-uploads. "Unmarked" is actually a GR hatchback. |
| Subaru Impreza WRC 2003 (riccardolot) | https://sketchfab.com/3d-models/subaru-impreza-wrc-2003-b3892d3ad56f4b008d1a37d00ac08a0d | A photogrammetry scan of a die-cast toy on its plinth, with logos baked into the texture. |
| Subaru impreza WRC 2004 (AlexanderChen394) | https://sketchfab.com/3d-models/subaru-impreza-wrc-2004-3e518b48c74d4e9797abe62643b8347f | A rough untextured blockout. |
| 02+ Impreza (grupogreen) | https://sketchfab.com/3d-models/02-impreza-947d16e483b148f7bb406e28fdb52a36 | A blobby untextured wagon, 513k triangles. |
| Subaru Impreza WRX STI Version 7 (unofficial) (Alborz, Free Standard) | https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-version-7-unofficial-3f8b1a08526c4d38b41a0132dbe3683e | Despite the title, the description is a single 17×7.5 wheel. 656k triangles, tagged `createdwithai`. Not a car. |
| Kit Card – 2004 Subaru Impreza – WRX (Blob-Eye) | https://sketchfab.com/3d-models/kit-card-2004-subaru-impreza-wrx-blob-eye-e866ce95dd5040199d6e07b789c666db | A "kit card" (a flat card-style model), not a car model. |
| Subaru Impreza WRX STi (2004) (marksform, about 1M triangles) | https://sketchfab.com/3d-models/subaru-impreza-wrx-sti-2004-65aee1b007954e5eb3776d6b5b536778 | Not downloadable; no licence. |
| CGTrader "2002 subaru impreza wrx widebody" | https://www.cgtrader.com/3d-models/vehicle/other/2002-subaru-impreza-wrx-widebody | Search snippet: a conversion of an Assetto Corsa mod. |
| CGTrader free GD WRC 2001 / 2006; Free3D "subaru impreza wrx sti 2007" | https://www.cgtrader.com/3d-models/car/sport-car/subaru-impreza-gd-wrc-2006 , https://free3d.com/3d-model/subaru-impreza-wrx-sti-2007-7372.html | **Editorial** licence (per search snippets). A game is not editorial use. Free3D's 2007 model is also the wrong face. |

## Other sources checked

- **Poly Pizza:** no Subaru or Impreza results. https://poly.pizza/search/subaru
- **OpenGameArt:** the site returned 403 to automated fetching, and web search surfaced no Impreza. **Unresolved.**
- **BlendSwap:** only a 1996 GC8 WRX (https://www.blendswap.com/blend/21835) and a 22B, both GC8. No GD found.
- **TurboSquid:** every GD-era listing surfaced was paid ($30–$159). No free GD found.
- **CGTrader:** blocked automated fetching. Free GD listings found through search are Editorial-licensed (see the Rejected table). **Unresolved:** a manual check of CGTrader's "free" filter.
- **3D Warehouse (SketchUp):** a 2004 WRX is referenced via ModelNet (https://modelnet.cs.princeton.edu/data/car/car_000000968/car_000000968_detail.html). Not checked: neither its licence (3D Warehouse's own terms) nor its quality.

## Recommendation

**Use #1, MACULTARTS "Subaru Impreza WRX STi 2004 Custom" (CC-BY).**

Reasons:
- The licence is clean and the author appears to be the original creator.
- It is the best quality among the clean candidates.
- It has one 1024 px texture.
- It only needs a light decimation to get under 60k triangles.

Plan for it:
- Strip the tuning parts for a stock look.
- Treat the blobeye face as a custom front clip to model (round headlights, bumper, grille, hood scoop).
- Record the credit as: "Subaru Impreza WRX STi 2004 Custom" by MACULTARTS, CC BY 4.0, with the URL above.

If the project accepts NC and a rally car, #2 (jeandiz) looks better, but its livery textures must be repainted to remove the trademarks.

## Still open

1. **Separate wheels and interior** are unverified for every candidate. Check them in the Sketchfab Model Inspector, or in Blender after downloading.
2. **#1's front fascia** was not seen. The only preview is a rear view.
3. **#3's provenance:** does bastien's upload match the CGTrader Editorial model "created with Sketchup 8"?
4. **Badges and logos:** apart from what the previews showed, it is unknown whether badges are modelled geometry or texture decals.
5. **CGTrader free filter, OpenGameArt and 3D Warehouse** need a manual check by someone with a browser. All three blocked or limited automated access.
