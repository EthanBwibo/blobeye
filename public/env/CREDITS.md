# The Safari stage's scenery: where each asset comes from

`scripts/env-assets.mjs` builds every file here from the downloads (not in the repo): each model welded,
simplified, resized to 512 px WebP textures and compressed with meshopt; each ground texture resized, its
ambient occlusion multiplied into the colour and its normal and roughness packed into one map; each sky cut to
512 by 256 with the sun clipped out. The game tints the textures by its own colours for each time of day.

## CC BY 4.0 (credit required)

- `acacia.glb`: This work is based on "Umbrella Thorn Savannah Acacia" (https://sketchfab.com/3d-models/umbrella-thorn-savannah-acacia-6c0c434962af4be78d9d296812fc341d) by KABURA KURIA (https://sketchfab.com/KABURAKURIA) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 16,578 to about 5,800 triangles, textures resized to 512 px WebP, texture transforms baked into the coordinates, the specular and clearcoat extensions dropped, moved to stand at the origin at a height of 1, and tinted in the game.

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
