# Environment assets for the Safari stage (issue 116)

Goal: replace the flat, card-like bush, rocks, ground and animals with real, free assets, so the stage stops reading as "a 2D rendition of trees, stones, animals". Free only, and each licence must allow a public, non-commercial fan web game with attribution: CC0 first, CC BY 4.0 where nothing CC0 fits. Researched 2027-01-01.

Downloads live outside the repo in `C:/Users/enbwi/Documents/blobeye-assets/env/<category>/<asset>/`. Each folder holds a `LICENSE.txt` with the source page, the authors, the licence quoted from the licence page, and the download URL. All 23 folders passed a check (`verify.py` below): 124 files, 0 bad. Every image decodes at the size its name says, every `.hdr` has a Radiance header at the stated size, every `.gltf` parses and its buffers and images are present at the declared byte lengths, and the ambientCG zip passes its CRC check.

## Licences, cited

- **Poly Haven** (all textures, HDRIs and models below with a `polyhaven.com/a/...` link). From https://polyhaven.com/license: "Our assets are all licensed as CC0." and "You do not need to give credit or attribution when using them (although it is appreciated)."
- **ambientCG** (Rock029). From https://docs.ambientcg.com/license/: "All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License." and "You don't need to give credit but I would of course appreciate it, if you did it anyways."
- **Sketchfab picks** are all "CC Attribution" (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/) as the Sketchfab API reports for each model (`license.label`). Each needs a credit line: title, author, link, licence and "changed" if we decimate or retexture, as `public/car/LICENSE.txt` already does for the car. Check the licence on the model page again at download time.

Rejected on licence or provenance: fan uploads of film characters (the "Marty" zebras from *Madagascar*, the *Zootopia* gazelles, *Kung Fu Panda* antelope), Halo "Warthog" vehicles, anything "CC Attribution-NonCommercial" (hendrikReyneke's dinosaurs, for example), and planeta-elefante's animals with empty descriptions. That uploader labels one of its models "(Zoo Tycoon 2)", a game rip, so its other models' origin is unclear.

## 1. PBR textures

All Poly Haven textures were downloaded at 1K and 2K as JPG: `diff` (albedo, sRGB), `nor_gl` (OpenGL normal, which is what three.js expects), `arm` (AO in R, roughness in G, metalness in B, which plugs straight into `aoMap`, `roughnessMap` and `metalnessMap`), and `rough`. The 1K set also has `disp`. Sizes are on disk. "Fit" is my judgement from the renders.

| Use | Asset | Author | Licence | 1K set / 2K set | Fit |
| --- | --- | --- | --- | --- | --- |
| **Road, top pick** | [red_dirt_mud_01](https://polyhaven.com/a/red_dirt_mud_01) | Rob Tuytel | CC0 | 3.4 MB / 11 MB | Orange-red packed earth with loose gravel. The closest to murram. Tagged "road, village". |
| Road, alternate | [red_laterite_soil_stones](https://polyhaven.com/a/red_laterite_soil_stones) | Amal Kumar | CC0 | 4.7 MB / 16 MB | Literally laterite. Darker and browner, more stones. Good for the verge or the ruts. |
| Road, alternate | [red_mud_stones](https://polyhaven.com/a/red_mud_stones) | Rob Tuytel | CC0 | 2.8 MB / 9.7 MB | Smoother and redder. Good for the ford's banks and the bridge gully. |
| **Savanna ground, top pick** | [withered_grass](https://polyhaven.com/a/withered_grass) | Charlotte Baglioni | CC0 | 5.1 MB / 19 MB | Straw-coloured dead grass. Reads as dry-season savanna. |
| Ground, alternate | [dry_ground_rocks](https://polyhaven.com/a/dry_ground_rocks) | Rob Tuytel | CC0 | 3.0 MB / 12 MB | Brown dirt and pebbles. Good for bare patches, blended in by a noise mask. |
| Ground, alternate | [cracked_red_ground](https://polyhaven.com/a/cracked_red_ground) | Amal Kumar | CC0 | 3.4 MB / 12 MB | Cracked red earth. Good for the shoulder between the road and the grass. |
| **Rock, top pick** | [tiger_rock](https://polyhaven.com/a/tiger_rock) | Dario Barresi | CC0 | 3.7 MB / 14 MB | Brown weathered boulder surface from South Africa (Namaqualand). For the far hills and for retexturing rock meshes. |
| Rock, alternate | [rock_face](https://polyhaven.com/a/rock_face) | Greg Zaal, Dario Barresi | CC0 | 2.8 MB / 9.3 MB | Same collection. Smoother and more even. |
| Rock, alternate | [Rock029](https://ambientcg.com/view?id=Rock029) | ambientCG | CC0 | 2K zip 30 MB + extracted | Orange desert cliff. Tagged "desert, red". Has `NormalGL`, `Roughness`, `AmbientOcclusion`. The zip also holds `.blend`, `.usdc`, `.mtlx` and `.tres` files. Ignore them and never ship them. |

Looked at and not taken: Poly Haven `terrain_red_01` (too dark and black), `red_sand` (no grain), `sparse_grass` and `grass_ground` (too green for dry season; keep in mind for a green-season variant), and ambientCG `Gravel025` (round orange pebbles, not murram). There is also the aerial set (`aerial_ground_rock`, `dirt_aerial_03`, 8K), meant for terrain seen from far off. Not needed.

## 2. Sky

Recommendation: keep the procedural sky dome (`skyMaterial` in `world.ts`) for what the player sees. It already carries the sun disc, the glow and the haze colours per time of day that `rally.css` and the grade expect, and it costs 1 draw. Use HDRIs for **lighting and reflections**: `scene.environment` for the car's paint, and `envMap` for the stage. Today the world builds these with `pmrem.fromScene(skyBox)` from the flat dome. A real sky gives the car real reflections (clouds and a horizon band) and gives the ground's PBR maps believable ambient light. A 1K HDR per time of day is about 1 MB and costs nothing per frame once PMREM-filtered.

If the build agent wants a photographic backdrop after all, the same files can be drawn on the dome. The `puresky` variants have no ground in them, so the game's own ground and hills still meet the horizon. Downloaded, 1K and 2K `.hdr` each:

| Time of day | Asset | Author | Licence | 1K / 2K | Notes |
| --- | --- | --- | --- | --- | --- |
| **Dawn** | [qwantani_sunrise_puresky](https://polyhaven.com/a/qwantani_sunrise_puresky) | Greg Zaal, Jarod Guest | CC0 | 1.0 / 4.1 MB | Sun on the horizon, clear. Qwantani is in South Africa, so the light is African highveld light. |
| **Midday** | [qwantani_noon_puresky](https://polyhaven.com/a/qwantani_noon_puresky) | Greg Zaal, Jarod Guest | CC0 | 1.1 / 4.1 MB | High sun, clear, hard shadows. |
| **Dusk** | [qwantani_sunset_puresky](https://polyhaven.com/a/qwantani_sunset_puresky) | Greg Zaal, Jarod Guest | CC0 | 1.0 / 4.1 MB | Low sun, a few clouds, warm band. |
| **Night** | [qwantani_moonrise_puresky](https://polyhaven.com/a/qwantani_moonrise_puresky) | Greg Zaal, Jarod Guest | CC0 | 1.2 / 4.8 MB | Moon fairly low, clear. The game's night has a moon (`SKIES.night.sun`). Scale the intensity down hard: the preview is exposed up. |
| Alternate, dusk | [dikhololo_sunset](https://polyhaven.com/a/dikhololo_sunset) | Greg Zaal | CC0 | 1.4 / 5.9 MB | Shot in South African bushveld: flat-topped trees and a dirt track on the horizon. Has ground in it, so use it for lighting only, or for the car's reflection, where it looks right. |
| Alternate, night | [dikhololo_night](https://polyhaven.com/a/dikhololo_night) | Greg Zaal | CC0 | 1.7 / 6.9 MB | Same place at night, with the Milky Way. Lighting or reflection only. |

Not taken: `qwantani_night_puresky` (a town's light on the horizon), `kloppenheim_02_puresky` (European), and Poly Haven's 8K tonemapped JPGs (about 20 MB each). If a JPG equirect is wanted for the dome, tonemap the 2K HDR down to a 2048x1024 JPG in a script (about 300 KB).

## 3. 3D models

### 3a. Downloaded (Poly Haven, CC0, glTF with 1K JPG textures)

Triangle counts were measured from the downloaded glTF index buffers (`verify.py`), not taken from the site.

| Use | Asset | Author | Tris | Size | Fit |
| --- | --- | --- | --- | --- | --- |
| **Rock, top pick** | [rock_07](https://polyhaven.com/a/rock_07) | Jenelle van Heerden | 14,844 | 2.2 MB | Brown, iron-stained, angular. Photoscan. Decimate to about 800 tris (gltf-transform `simplify`). The normal map keeps the detail. |
| Rock | [rock_09](https://polyhaven.com/a/rock_09) | Jenelle van Heerden | 12,416 | 1.9 MB | Same family. A second shape to instance. |
| Boulder | [namaqualand_boulder_04](https://polyhaven.com/a/namaqualand_boulder_04) | Jenelle van Heerden | 59,066 | 3.6 MB | Rounded orange granite boulder from South Africa. Good for kopjes (rock outcrops) set back from the road. Decimate to about 1.5k. |
| Boulder | [namaqualand_boulder_03](https://polyhaven.com/a/namaqualand_boulder_03) | Jenelle van Heerden, Dario Barresi | 64,826 | 3.7 MB | Blocky tan boulder. |
| Rock, cheapest | [moon_rock_02](https://polyhaven.com/a/moon_rock_02) | Rico Cilliers, Greg Zaal, Jenelle van Heerden | 3,304 | 1.5 MB | Grey-white and dusty, a "moon" rock. Only with its albedo tinted toward the murram. The Lite fallback for rocks. |
| **Shrub, top pick** | [wild_rooibos_bush](https://polyhaven.com/a/wild_rooibos_bush) | James Ray Cock, Jenelle van Heerden | 27,519 in 5 meshes | 2.4 MB | Five dry, olive-brown shrubs of different sizes from the South African Karoo, about 5.5k tris each. Alpha-cut leaves. The nearest free photoscan to East African scrub. |
| Dead wood | [dry_branches_medium_01](https://polyhaven.com/a/dry_branches_medium_01) | Rico Cilliers | 16,803 in 3 meshes | 3.2 MB | Fallen branches for the verge. |
| Dead trunk | [dead_quiver_trunk](https://polyhaven.com/a/dead_quiver_trunk) | James Ray Cock, Dario Barresi, Rico Cilliers | 17,978 | 2.2 MB | A pale dead trunk lying down. Occasional verge detail. |

Poly Haven has **no acacia and no animals**. Its trees (`jacaranda_tree` 312k, `island_tree_*` millions) are far too heavy and the wrong species. Its Namaqualand shrubs `searsia_lucida` and `searsia_burchellii` look right but are 0.8M and 1.4M tris. Not downloaded.

### 3b. Sketchfab picks (CC BY 4.0, need a login to download)

Triangle counts, animation counts and licences come from `api.sketchfab.com/v3/models/<uid>`. Texture sizes and download sizes are hidden without a login, so they are listed as unknown except where the author states them. Thumbnails were checked for every pick.

**Acacia (flat-topped umbrella thorn)**

| Rank | Model | Author | Tris | Fit |
| --- | --- | --- | --- | --- |
| **1** | [Umbrella Thorn Savannah Acacia](https://sketchfab.com/3d-models/umbrella-thorn-savannah-acacia-6c0c434962af4be78d9d296812fc341d) | KABURAKURIA (Kabura Kuria, a Kenyan creator) | 16,578 | The right silhouette: a flat, wide canopy on a forked trunk with buttress roots. "Flat-topped savannah acacia tree with spreading branches and buttress roots." Use it as the near LOD, with an impostor beyond about 60 m. |
| 2 | [Whistling Thorn Savannah Acacia](https://sketchfab.com/3d-models/whistling-thorn-savannah-acacia-9e905e9c153845c5a72e55f720d44846) | KABURAKURIA | 12,642 | Same author, a smaller whistling thorn with galls. A second species to mix in. |
| 3 | [Acacia tree](https://sketchfab.com/3d-models/acacia-tree-bb14c2bb679b4d0bb1c578a27e2ddabf) | evolveduk | 8,123 | Airy, feathery canopy. Made in Tree It. The cheapest realistic option. Lighter canopy, less "umbrella". |

Also seen: [Acacia (from Tree It)](https://sketchfab.com/3d-models/acacia-from-tree-it-350e77196b424ebc8d28b8e7fc7b509e) by paul_sketch, 3,853 tris (autumn-coloured, needs a green retint), and [Acacia](https://sketchfab.com/3d-models/acacia-6ebb011b88ce43e6b7f8b21ac3a6af96) by scadl, 9,172 tris (hand-painted, more like a broadleaf).

**Dry grass clumps**

| Rank | Model | Author | Tris | Fit |
| --- | --- | --- | --- | --- |
| **1** | [Dry grass](https://sketchfab.com/3d-models/dry-grass-d1484537470441b999d37077aeb9b47a) | Pixel-bit | 112 | "A few clumps of dry grass." Alpha-cut cards, about 525 likes. Straw colour. Ideal to instance thousands of times in place of today's cone tufts (24k tris now). |

**Animals.** The game has zebra, giraffe, warthog, ostrich and flamingo (`hazards.ts`). Gazelle, wildebeest and cattle are listed for the cattle grid and for variety.

| Animal | Rank | Model | Author | Tris | Rig / anims | Fit |
| --- | --- | --- | --- | --- | --- | --- |
| Zebra | **1** | [Zebra](https://sketchfab.com/3d-models/zebra-2306328d44b942efb16516cd6083e245) | victorberdugo1 | 8,741 | none | The most realistic stripes and proportions. Static: animate it in code (it slides and turns today anyway) or add a simple bob. |
| Zebra | 2 | [Zebra - Rigged](https://sketchfab.com/3d-models/zebra-rigged-5d6ff2749afc438b9989f91ecb242574) | NoaSeller | 12,306 | rigged, 17 anims | "Hand sculpted", with a walk among its animations. **Provenance caution**: [this upload](https://sketchfab.com/3d-models/zebra-animation-4115e9d4d8c94ec885b79acf148e6c25) by moizmuhammad373 has the same triangle, vertex and animation counts (12,306 / 6,187 / 17) and was published earlier (2023-06-02, against 2023-11-28), so it is unclear who made it. Use it only if the logged-in page settles that. Otherwise use rank 1 and animate in code. |
| Zebra | 3 | [Zebra](https://sketchfab.com/3d-models/zebra-bd7258ee007b4e0fb521abb74bfa99d0) | dirdim (Direct Dimensions) | 15,200 | none | A zebra foal from photogrammetry. Very real, but a foal. |
| Giraffe | **1** | [Giraffe](https://sketchfab.com/3d-models/giraffe-522c042aad9f4348a74c2985ec3f99f9) | BlueMesh | 3,932 | rigged, 1 anim | Low-poly but textured realistically: "Giraffe Lowpoly animated and rigged ... 1 texture 2048". The best budget fit. |
| Giraffe | 2 | [walking Girraffe](https://sketchfab.com/3d-models/walking-girraffe-ae8ab6d89522497db4a7802c8a24cf86) | majidakbarimoganjogi | 12,866 | 1 anim (walk) | More realistic pattern, with a walk. |
| Giraffe | 3 | [Reticulated Giraffe - Rigged & Animated](https://sketchfab.com/3d-models/reticulated-giraffe-rigged-animated-b8a7cf34d2614b8c93e76d5300f9aaaa) | animalanimator | 58,915 | 5 anims | The best looking, but decimate to about 10k. Reticulated is the Kenyan giraffe. |
| Warthog | **1** | [Warthog](https://sketchfab.com/3d-models/warthog-40bb70024bf14b8b8e8eebe6dc608cfe) | planeta-elefante | 1,342 | 14 anims | The only free animal warthog found. **Provenance caution**: empty description, from an uploader that also posted a labelled Zoo Tycoon 2 rip. Use only if the model page, once logged in, shows it as original. Otherwise keep the game's own warthog. |
| Ostrich | **1** | [Ostrich Walk Animation](https://sketchfab.com/3d-models/ostrich-walk-animation-e504395c06d541be8ac64037170a4de5) | t9831_kd42 (Tana) | 51,303 | 1 anim (walk) | A realistic ostrich with a walk. Decimate to about 6k. |
| Ostrich | 2 | [Low Poly Animals](https://sketchfab.com/3d-models/low-poly-animals-4e5d0b71c2de49189dfa81476f4ae203) | Edwin3D | 14,058 for the set | none | Stylised diorama (ostrich, giraffe, rhino, acacias). A fallback only. It will not match photoscanned ground. |
| Flamingo | **1** | [Flamingo](https://sketchfab.com/3d-models/flamingo-20c4121ec33842c79f2cb651e05efdbc) | Limoonzz | 6,166 | none | Clean, realistic pink flamingo. Static is fine: flamingos stand in the shallows. |
| Flamingo | 2 | [Flamingosf](https://sketchfab.com/3d-models/flamingosf-1e3177972173413c9533f59395bd4910) | kenchoo | 13,588 | 1 anim | A rebuild of SAVIA_Colombia's CC BY flamingo. Credit both. |
| Gazelle | **1** | [Gazella](https://sketchfab.com/3d-models/gazella-b2c70a0821ef4c6ca0c096e33bc97593) | kenchoo | 8,652 | 1 anim | "Rebuilt & simple animation for this gazella 'Gazelle' by hendrikReyneke". Realistic Thomson's-type gazelle. Credit kenchoo and hendrikReyneke. |
| Gazelle | 2 | [Gazelle](https://sketchfab.com/3d-models/gazelle-4afbf4bd95764e32b8a29168cb2549da) | hendrikReyneke | 8,652 | none | The original of the above. |
| Wildebeest | **1** | [Wildebeest](https://sketchfab.com/3d-models/wildebeest-f01175538f7b4ffe8e2648d772e94c5c) | hendrikReyneke | 13,908 | none | Same author and style as the gazelle, so the herd matches. Static. |
| Cattle | **1** | [Zebu Cattle Bull](https://sketchfab.com/3d-models/zebu-cattle-bull-animal-3d-model-free-42130d7b6a0f4d54ab4ca6027122da7a) | rt699448 (iRahulRajput) | 19,386 | none | A humped zebu: what Kenyan (Boran) cattle look like, unlike a Holstein. Decimate to about 8k. |
| Cattle | 2 | [Zebu Bull](https://sketchfab.com/3d-models/zebu-bull-8de29dda35fb4b4296a60908c9ff97c4) | MilySonaManohar | 23,376 | 4 anims | Humped, with animations. |
| Cattle | 3 | [Farm Cow Animated Dairy cattle](https://sketchfab.com/3d-models/farm-cow-animated-dairy-cattle-0e780cb5ab6d457198ded7d4e191a03e) | rukh3d | 9,546 | 5 anims | Well made and animated, but a Holstein dairy cow. Wrong breed for a Kenyan pastoral herd. Use only if animation matters more than breed. |

### 3c. Other sources checked

- **Quaternius and Kenney** (CC0): stylised low-poly (the Ultimate Nature and Animated Animal packs, Kenney's Nature Kit). Realistic options exist for every category above, and flat-shaded models would clash with photoscanned ground, so none were downloaded. Keep them in mind only as a Lite fallback if the Sketchfab animals cannot be used.
- **Smithsonian 3D and NASA**: not searched in depth. Their open-access holdings are specimens and skulls, not game-ready whole animals.
- **OpenGameArt**: not used. Licences vary per upload, and Sketchfab had better-fitting CC BY picks.

## Still to download (login needed)

On Sketchfab, pick **Download 3D Model → glTF** (the "Autoconverted format"). Unzip each into `C:/Users/enbwi/Documents/blobeye-assets/env/<category>/<asset>/` beside a `LICENSE.txt` copied from the model page's licence box. Priority order:

1. https://sketchfab.com/3d-models/umbrella-thorn-savannah-acacia-6c0c434962af4be78d9d296812fc341d (trees)
2. https://sketchfab.com/3d-models/dry-grass-d1484537470441b999d37077aeb9b47a (grass)
3. https://sketchfab.com/3d-models/zebra-2306328d44b942efb16516cd6083e245 (zebra, static)
4. https://sketchfab.com/3d-models/zebra-rigged-5d6ff2749afc438b9989f91ecb242574 (zebra, animated)
5. https://sketchfab.com/3d-models/giraffe-522c042aad9f4348a74c2985ec3f99f9 (giraffe)
6. https://sketchfab.com/3d-models/flamingo-20c4121ec33842c79f2cb651e05efdbc (flamingo)
7. https://sketchfab.com/3d-models/ostrich-walk-animation-e504395c06d541be8ac64037170a4de5 (ostrich)
8. https://sketchfab.com/3d-models/whistling-thorn-savannah-acacia-9e905e9c153845c5a72e55f720d44846 (second tree)
9. https://sketchfab.com/3d-models/acacia-tree-bb14c2bb679b4d0bb1c578a27e2ddabf (cheap tree)
10. https://sketchfab.com/3d-models/zebu-cattle-bull-animal-3d-model-free-42130d7b6a0f4d54ab4ca6027122da7a (cattle)
11. https://sketchfab.com/3d-models/gazella-b2c70a0821ef4c6ca0c096e33bc97593 (gazelle)
12. https://sketchfab.com/3d-models/wildebeest-f01175538f7b4ffe8e2648d772e94c5c (wildebeest)
13. https://sketchfab.com/3d-models/walking-girraffe-ae8ab6d89522497db4a7802c8a24cf86 (giraffe alternate)
14. https://sketchfab.com/3d-models/warthog-40bb70024bf14b8b8e8eebe6dc608cfe (warthog: only if the page shows it as original)

## Integration plan for the build agent

Today's budget, from `docs/perf/README.md` (Naivasha dusk, the STI model in): about 92 draws and 205k triangles a frame on Standard, 67 draws and 122k on Lite. The stage is about 34 draws and 64k triangles, of which the tufts are 24k. The laptop is bound by draw calls and main-thread work, not triangles. Keep the stage's draws flat and let triangles grow moderately.

**Budgets (proposed).** Stage on Standard ≤ 45 draws and ≤ 150k triangles in view. On Lite ≤ 35 draws and ≤ 70k. Per asset, after decimation: tree near LOD ≤ 5k, impostor 2 tris. Shrub ≤ 1.5k. Rock ≤ 800, boulder ≤ 1.5k. Grass clump ≤ 120. Animal ≤ 8k (≤ 3k on Lite).

1. **An asset script, as `scripts/car-model.mjs` is for the car.** `scripts/env-assets.mjs` reads each folder in `blobeye-assets/env` and writes `public/env/*.glb` and `public/env/*.jpg`, with each `LICENSE.txt` copied through. It uses the `@gltf-transform` and `meshoptimizer` packages already in `package.json`: `weld` → `simplify` (MeshoptSimplifier, target ratio per asset from the budgets above) → `prune` → `meshopt`. Textures resize to 512 for models and 1K for ground (Lite 512). The pipeline is then re-runnable and reviewable, not hand-edited.
2. **Ground (`SURFACES` and `ground()` in `world.ts`).** Keep the shader hook, but sample real maps: the road takes `red_dirt_mud_01` (diff + nor_gl + arm), tiled by world position about every 4 m. Add a second, larger-scale sample (about 37 m) multiplied in, or use the existing `revealNoise`, to kill visible tiling. The ruts and verge take `red_laterite_soil_stones`. The savannah takes `withered_grass`, blended to `dry_ground_rocks` by the existing coarse noise. Keep the "flat past 70 m" rule by fading the normal map with `surfaceNear()`. Set `anisotropy` to 4 on Standard and 1 on Lite. This adds no draws: same meshes, new maps.
3. **Trees (`many(...)` for trunks and canopies in `world.ts`).** Replace the cylinder trunk and crown with the KABURAKURIA acacia as one `InstancedMesh` per material (trunk and leaves: 2 draws), placed from `growScenery`'s `trees`. Beyond about 60 m, swap to an **impostor**: render the acacia once at load from 8 angles into a 2048x256 atlas (or use a single camera-facing billboard, since the camera stays near eye level) and draw all far trees as one instanced quad mesh (1 draw). Split near from far per frame on the CPU, or simply by chunk, but do not rewrite instance matrices every frame for moving objects: the perf notes show that stalled the GPU for the car's wheels. Trees are static. Set their matrices once and only change `count` or visibility per chunk.
4. **Shrubs, rocks and grass.** The `wild_rooibos_bush` 5 variants, `rock_07`/`rock_09`, and 2 boulders each become one `InstancedMesh` per variant, each with its own 512 texture set. Pack the variants' textures into one atlas, or use `BatchedMesh` (three r159+, the repo is on r187) to draw all rock variants in 1 draw and all shrub variants in 1. The Pixel-bit grass clump replaces the cone tufts one for one (`bush.tufts`), as one `InstancedMesh` with `alphaTest` 0.5. That is fewer triangles than today's cones at the same count.
5. **Animals (`zebraShapes`, `giraffeShapes`, ... and `kinds` in `world.ts`).** Load each animal `.glb` once, then `SkeletonUtils.clone` it per animal for rigged ones (one `AnimationMixer` each, updated only when on screen and within about 120 m), or share one static mesh. Herds are small (8 zebra, 3 warthogs, 2 ostriches), so plain objects at 1 draw per animal per material are fine. Keep `roll` and `lift` for knocked-over animals by parenting the model under today's `Group`. Recolour nothing: the real textures replace `--zebra`, `--giraffe` and the rest in `rally.css`.
6. **Sky and light (`applyTheme`, `relight`, `skyBox` in `world.ts`).** Load the 1K HDR for the run's time of day with `HDRLoader` (already used in `src/scene/studio.ts`). PMREM it once into `scene.environment` for the car and into the stage's `envMap` in place of `pmrem.fromScene(skyBox)`. Keep `SKIES[light].skylight` as the intensity knob. Keep the procedural dome for the visible sky (sun disc, glow and haze match the fog). Lite: skip the HDR and keep today's `fromScene` path, about 1 MB less to load.
7. **The far hills.** Retexture the dithered hill silhouettes with `tiger_rock` at 512 (triplanar or a simple world-XZ projection) so they read as rock, not flat colour.
8. **Lite fallback (`QUALITY.lite`).** Add `assets: 'lite'` to `QualitySpec`. Lite loads 512 ground maps, draws no normal map on the savannah (albedo + roughness only), keeps trees as impostors only (no near mesh), keeps half the bush as today (`bush: 0.5`), uses `moon_rock_02` tinted for rocks, and uses static animal meshes with no mixers. Standard and High get everything above.
9. **Loading.** About 6 to 9 MB over the wire for Standard after meshopt and 1K/512 JPG (ground 3 maps x 3 surfaces at 1K ≈ 4 MB, models ≈ 2 to 3 MB, HDR ≈ 1 MB). Preload during the drive-off sheet, as the car model is loaded today, and draw today's procedural bush until the assets arrive, so a slow phone never waits on a blank stage.
10. **Credits.** Add `public/env/CREDITS.md` listing every CC BY model (title, author, link, "CC BY 4.0", what was changed) and, as a courtesy, the Poly Haven and ambientCG authors. Link it from the game's existing credits, where `public/sound/CREDITS.md` and `public/car/LICENSE.txt` are.

Verify with the existing tools: `node scripts/census.mjs` for draws and triangles by owner, and `node scripts/bench.mjs --runs 5 --against origin/v2 --quality standard` and `--quality lite` for frame time, as the perf README does for every change.

## How this was checked

- Search: Poly Haven's public API (`api.polyhaven.com/assets?t=textures|hdris|models`, then `/files/<id>`), ambientCG's `api/v2/full_json`, and Sketchfab's public search API (`api.sketchfab.com/v3/search?downloadable=true&license=cc0|by`) with `/v3/models/<uid>` for each pick's licence, triangle count, animations and description. Candidates were compared on contact sheets of their official thumbnails.
- Download: `dl.py` (Poly Haven `/files` URLs and `ambientcg.com/get?file=`), with zip entries checked for path traversal before extraction. Nothing downloaded was executed.
- Verification: `verify.py` decodes every image (PIL `verify`), checks each HDR header, parses each glTF and checks its buffers' byte lengths and images, and CRC-tests the zip. Result: 124 OK, 0 bad. The scripts, the verify log and the contact sheets are in `C:/Users/enbwi/Documents/blobeye-assets/tools/`. The build agent can fold them into `scripts/env-assets.mjs`.
