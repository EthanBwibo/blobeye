# The Safari stage's scenery: where each asset comes from

`scripts/env-assets.mjs` builds every file here from the downloads (not in the repo): each model welded,
simplified (an animal's bones and movements kept), resized to 512 px WebP textures and compressed with
meshopt; each ground texture resized, its ambient occlusion multiplied into the colour and its normal and
roughness packed into one map; each sky cut to 512 by 256 with the sun clipped out. The game tints the
textures by its own colours for each time of day.

## CC BY 4.0 (credit required)

- `acacia.glb`: This work is based on "Umbrella Thorn Savannah Acacia" (https://sketchfab.com/3d-models/umbrella-thorn-savannah-acacia-6c0c434962af4be78d9d296812fc341d) by KABURA KURIA (https://sketchfab.com/KABURAKURIA) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 16,578 to about 5,800 triangles, textures resized to 512 px WebP, texture transforms baked into the coordinates, the specular and clearcoat extensions dropped, moved to stand at the origin at a height of 1, and tinted in the game.
- `thorn.glb`: This work is based on "Whistling Thorn Savannah Acacia" (https://sketchfab.com/3d-models/whistling-thorn-savannah-acacia-9e905e9c153845c5a72e55f720d44846) by KABURA KURIA (https://sketchfab.com/KABURAKURIA) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 12,642 to about 5,800 triangles, textures resized to 512 px WebP, the specular and clearcoat extensions dropped, moved to stand at the origin at a height of 1, and tinted in the game.
- `acaciaTall.glb`: This work is based on "Acacia tree" (https://sketchfab.com/3d-models/acacia-tree-bb14c2bb679b4d0bb1c578a27e2ddabf) by evolveduk (https://sketchfab.com/evolveduk) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: textures resized to 512 px WebP, moved to stand at the origin at a height of 1, and tinted in the game.
- `animal-zebra.glb`: This work is based on "Zebra" (https://sketchfab.com/3d-models/zebra-2306328d44b942efb16516cd6083e245) by victorberdugo1 (https://sketchfab.com/victorberdugo1) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: joined into one piece for each material, simplified from 8,741 to about 3,500 triangles, textures resized to 512 px WebP, turned to face +x; its head lowered to graze in the game.
- `animal-giraffe.glb`: This work is based on "Reticulated Giraffe - Rigged & Animated" (https://sketchfab.com/3d-models/reticulated-giraffe-rigged-animated-b8a7cf34d2614b8c93e76d5300f9aaaa) by Animal Animator (https://sketchfab.com/animalanimator) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: the tongue and eyes dropped, simplified from 50,541 to about 5,300 triangles, two of its five movements kept (walk, and idle ruminating) with their keyframes thinned, textures resized to 512 px WebP, turned to face +x.
- `animal-ostrich.glb`: This work is based on "Ostrich Walk Animation" (https://sketchfab.com/3d-models/ostrich-walk-animation-e504395c06d541be8ac64037170a4de5) by Nailie (https://sketchfab.com/t9831_kd42) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 51,303 to about 6,100 triangles, keyframes thinned, textures resized to 512 px WebP, turned to face +x.
- `animal-gazelle.glb`: This work is based on "Gazella" (https://sketchfab.com/3d-models/gazella-b2c70a0821ef4c6ca0c096e33bc97593) by kenchoo (https://sketchfab.com/kenchoo) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Credited too: hendrikReyneke (https://sketchfab.com/hendrikReyneke). Changed: simplified from 8,652 to about 5,200 triangles, keyframes thinned, textures resized to 512 px WebP, turned to face +x.
- `animal-wildebeest.glb`: This work is based on "Wildebeest" (https://sketchfab.com/3d-models/wildebeest-f01175538f7b4ffe8e2648d772e94c5c) by hendrikReyneke (https://sketchfab.com/hendrikReyneke) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 13,908 to about 3,500 triangles, textures resized to 512 px WebP, turned to face +x; its head lowered to graze in the game.
- `animal-zebu.glb`: This work is based on "Zebu Cattle Bull animal 3d model free" (https://sketchfab.com/3d-models/zebu-cattle-bull-animal-3d-model-free-42130d7b6a0f4d54ab4ca6027122da7a) by iRahulRajput (https://sketchfab.com/rt699448) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 19,386 to about 6,200 triangles, textures resized to 512 px WebP, turned to face +x; its head lowered to graze in the game.
- `prop-truss.glb`: This work is based on "Finish Line" (https://sketchfab.com/3d-models/finish-line-70aecb6bac234266bdebd22322396caa) by Kemal Çolak (https://sketchfab.com/kemalcolak) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: joined into one piece for each material and simplified from 29,658 to about 11,700 triangles; in the game each gantry's banner is covered by one of the project's own (START, SECTOR 1 to 3, FINISH).
- `prop-barrier.glb`: This work is based on "Metal Barrier | Game Ready | 4K" (https://sketchfab.com/3d-models/metal-barrier-game-ready-4k-3843be0d065847bc8e0b2b2002e7e46f) by bralunit (https://sketchfab.com/bral_unit) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 2,204 to about 1,100 triangles, textures resized to 512 px WebP, its roughness and metal maps dropped.
- `prop-cone.glb`: This work is based on "Traffic Cones" (https://sketchfab.com/3d-models/traffic-cones-e03b1d2dfdc0416bb8324d15573ea60c) by NotAnotherApocalypticCo. (https://sketchfab.com/notanotherapocalypticco) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: one cone of the set kept, textures resized to 512 px WebP, the clearcoat and emission dropped.

The flags, the banners' words and chequers, the tape and the herder are drawn in code by this project.

## CC0 (no credit required; credited with thanks)

From [Poly Haven](https://polyhaven.com/license) ("Our assets are all licensed as CC0."):

| File | Asset | Authors |
| --- | --- | --- |
| `ground/road-*` | [Red Dirt Mud 01](https://polyhaven.com/a/red_dirt_mud_01) | Rob Tuytel |
| `ground/laterite-*` | [Red Laterite Soil Stones](https://polyhaven.com/a/red_laterite_soil_stones) | Amal Kumar |
| `ground/grass-*` | [Withered Grass](https://polyhaven.com/a/withered_grass) | Charlotte Baglioni |
| `ground/dirt-*` | [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) | Rob Tuytel |
| `sky/dawn.hdr` | [Qwantani Sunrise (Pure Sky)](https://polyhaven.com/a/qwantani_sunrise_puresky) | Greg Zaal, Jarod Guest |
| `sky/midday.hdr` | [Qwantani Noon (Pure Sky)](https://polyhaven.com/a/qwantani_noon_puresky) | Greg Zaal, Jarod Guest |
| `sky/dusk.hdr` | [Qwantani Sunset (Pure Sky)](https://polyhaven.com/a/qwantani_sunset_puresky) | Greg Zaal, Jarod Guest |
| `sky/night.hdr` | [Qwantani Moonrise (Pure Sky)](https://polyhaven.com/a/qwantani_moonrise_puresky) | Greg Zaal, Jarod Guest |
| `rocks.glb` | [Rock 07](https://polyhaven.com/a/rock_07), [Rock 09](https://polyhaven.com/a/rock_09), [Namaqualand Boulder 03](https://polyhaven.com/a/namaqualand_boulder_03), [Namaqualand Boulder 04](https://polyhaven.com/a/namaqualand_boulder_04) | Jenelle van Heerden, Dario Barresi |
| `shrubs.glb` | [Wild Rooibos Bush](https://polyhaven.com/a/wild_rooibos_bush) | James Ray Cock, Jenelle van Heerden |
| `grass.glb` | [Grass Bermuda 01](https://polyhaven.com/a/grass_bermuda_01), made grey and laid into one clump | Rico Cilliers |
| `branches.glb` | [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) | Rico Cilliers |
