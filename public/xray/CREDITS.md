# The X-ray sheet's drivetrain: where each model comes from

`scripts/xray-assets.mjs` builds `drivetrain.glb` from the downloads (not in the repo). Each model is baked flat,
centred, joined into one shape for each look it is drawn in, welded, simplified and compressed with meshopt. Its
textures, texture coordinates, normals and colours are dropped: the site works out the normals again and draws
every part in its own metal finishes and colours. On the site each is fitted into the place `src/car/drivetrain.ts`
gives it; the differential is drawn three times and the shaft five times, stretched to each shaft's length.

The licences cover the models only. Subaru, Impreza, WRX and STI are trademarks of Subaru Corporation; this is an
unofficial fan project, not affiliated with or endorsed by Subaru, or by any maker named in a model's title.

## CC BY 4.0 (credit required)

- `engine`: This work is based on "Subaru EJ257 Flat-Four Boxer Engine" (https://sketchfab.com/3d-models/subaru-ej257-flat-four-boxer-engine-55e22b0e48f440c8a00ea1385e2c09ab) by ilvskf (https://sketchfab.com/ilvskf) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 318,911 to about 41,000 triangles, its ten materials sorted into four looks and recoloured, its normals worked out again.
- `turbo`: This work is based on "Basic Turbo Charger" (https://sketchfab.com/3d-models/basic-turbo-charger-414dd8615bb24b798807fd187cedfe73) by Angus Whitburn (https://sketchfab.com/AngusWhitburn) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 13,249 to about 5,000 triangles, its textures dropped and recoloured.
- `shaft`: This work is based on "Driveshaft" (https://sketchfab.com/3d-models/driveshaft-09b38796c78e49d6bbaf6b7fa63b856f) by PolyPhantom (https://sketchfab.com/PolyPhantom) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 17,326 to about 2,500 triangles, its textures dropped and recoloured, stretched to each shaft.
- `differential`: This work is based on "Jaguar differential by 3D scan to CAD" (https://sketchfab.com/3d-models/jaguar-differential-by-3d-scan-to-cad-0d212a2b3d2345fbb24bc94470b478b5) by peel-3d.com (https://sketchfab.com/peel-3d.com) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/). Changed: simplified from 394,126 to about 9,000 triangles, its texture dropped and recoloured, drawn at three sizes for the front, centre and rear differentials.
