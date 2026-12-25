# Asset licenses

> Scope: third-party assets currently included in this project.
> Updated: 2026-12-14

## `docs/assets/avatar.glb`

| Field | Value |
| --- | --- |
| Asset | Male Casual, from Animated Men Pack |
| Original creator | Quaternius |
| License | CC0 1.0 Universal; attribution is not required |
| Official source and license evidence | [Quaternius Animated Men Pack](https://quaternius.com/packs/animatedmen.html) (official page marks CC0 and identifies the pack); [Quaternius FAQ](https://quaternius.com/faq.html) (license is specified per pack and attribution is optional); [CC0 1.0 legal text](https://creativecommons.org/publicdomain/zero/1.0/) |
| Source package | [Quaternius official download folder](https://drive.google.com/drive/folders/17LibivOaUidsQhSkcxP3YYvDr0n7wIwu?usp=sharing); original pack page lists FBX, OBJ and Blend formats |
| GLB distribution / conversion provenance | [CodePawl Quaternius GLB dataset](https://huggingface.co/datasets/codepawl/quaternius-glb), file `engine/animatedmen__Male_Casual/animatedmen__Male_Casual.glb`; dataset states each model was converted from the pack's FBX to GLB with Blender and that geometry, materials and animation clips were kept. This project uses the uncompressed engine-tier output, without further conversion or edits. |
| SHA-256 | `21fac554ed9e8589bfc18ed673ba927aadf61a19be4aae6cd229f48cd88a2af3` |
| File size | 549,592 bytes (0.52 MiB), below 3 MB |
| Embedded appearance data | One self-contained GLB; six embedded PBR material definitions (Skin, Eyes, Hair, Shirt, Pants, Socks), no external texture/image files |
| Animation clips | `Man_Clapping`, `Man_Death`, `Man_Idle`, `Man_Jump`, `Man_Punch`, `Man_Roll`, `Man_Run`, `Man_RunningJump`, `Man_Sitting`, `Man_Standing`, `Man_SwordSlash`, `Man_Walk` |
| Rig / orientation | 31 skin joints; Y-up and faces +Z in the rest pose. Joint names and hierarchy were recorded in `/tmp/HOME3D-GLTF-bones.txt`. |
| Appearance | Stylized adult male in casual shirt and pants; no weapon mesh. The source includes combat/action animation clips as listed above. |

The source pack page describes the assets as free for personal and commercial projects and displays CC0. The converted GLB is redistributed here with the source and conversion chain recorded for review; no Mixamo assets or animations are used.

## Avatar outfit additions (procedural, no new asset file)

Round 1 of the avatar work (2026-12-19) adds a grey baseball cap, a black hiking day pack with straps and belt, a re-cut shirt and trousers, and a head fitting group. They are generated in code by `docs/avatar_outfit.js` (lofted and lathed primitives, vertex colours). No mesh, texture or image file was added or copied, and the owner's reference photos were only looked at locally to choose colours and shapes; none of their pixels are used. `docs/assets/avatar.glb` is unchanged (SHA-256 above). Triangle budget for the whole dressed avatar: about 20.6k, under the 25k cap.

## `docs/assets/dogs/maji-sculpt-v2.glb` (瑪吉 sculpted coat)

| Field | Value |
| --- | --- |
| Asset | Photo-matched sculpt of 瑪吉, split into rig parts (body with harness, head, tail, four legs) |
| Creator | This project: made 2026-12-19 by a Codex worker (task HOME3D-TRIPO-ASTRA) for the owner |
| License | Original work of this project; no third-party mesh, texture or pretrained model weights |
| Method | Anatomical landmarks set by hand from the owner's own photos and video frames (viewed locally, never uploaded, not used as textures), NumPy implicit surface → scikit-image marching cubes → fast-simplification; fur tufts and colours are procedural vertex colours |
| Tools | NumPy, SciPy, scikit-image (BSD), trimesh, fast-simplification (MIT) |
| Rejected alternatives | Tripo AI free plan (export locked behind a paid plan), Stable Fast 3D and TripoSR (quality below the coded dog), so nothing from those services ships |
| SHA-256 | `5e802af3cdfa9dfa47093e064a96645cb72517029d297aae0acb694d0925b4d1` |
| File size | 674352 bytes |
| Budget | 13,165 triangles, one vertex-colour material, no skin; `docs/dog_rig.js` attaches the parts to its own pivots and keeps the coded dog as the fallback |

## `docs/assets/dogs/sara-sculpt-v2.glb` (莎拉 sculpted coat)

| Field | Value |
| --- | --- |
| Asset | Photo-matched sculpt of 莎拉, split into rig parts (body with lime/pink harness, head, tail, four legs) |
| Creator | This project: made 2026-12-19 by a Codex worker (task HOME3D-TRIPO-ASTRA-SARA) for the owner, same method as 瑪吉 |
| License | Original work of this project; no third-party mesh, texture or pretrained model weights |
| SHA-256 | `a0643279f3118953ba2352d4c01858cbb85b84cd5a020c1744d83260f7971599` |
| File size | 617580 bytes |
| Budget | 13,207 triangles, one vertex-colour material, no skin |

## `docs/assets/dogs/maji-sculpt-v3.glb` (瑪吉 wire coat R3)

| Field | Value |
| --- | --- |
| Asset | Original sculpt of 瑪吉 with combed coat, shaded toe grooves, whisker follicles and eye highlights |
| Creator | Home3D, 2026-12-19 |
| License | Original project work, no third-party mesh, photo texture or pretrained weights |
| SHA-256 | `60f7f03a43f537d07b0c1f395952218331f4b1dd2f617b5b66047b0902fc9555` |
| File size | 797616 bytes |
| Budget | 12,961 triangles, one vertex-colour material, seven rigid parts |

## `docs/assets/dogs/sara-sculpt-v3.glb` (莎拉 wire coat R3)

| Field | Value |
| --- | --- |
| Asset | Original sculpt of 莎拉 with combed coat, shaded toe grooves, whisker follicles and eye highlights |
| Creator | Home3D, 2026-12-19 |
| License | Original project work, no third-party mesh, photo texture or pretrained weights |
| SHA-256 | `9d1d295238b5647ae5964f71df513f7e1847652bc1f291eb2becb5a091886c14` |
| File size | 906488 bytes |
| Budget | 13,481 triangles, one vertex-colour material, seven rigid parts |

## Living home · 2026-12-20

Home3D original procedural geometry and HUD icon in owner_life_pose.js and fpv_hud.js.
Mug, newspaper, plant, watering can, cookware, chopsticks, bowl, remote, keyboard,
stool and folding table use Three.js primitives without external assets.

### FPV toys and dog voices
Original Home3D work. The tennis ball, seam, striped tug rope and knots are generated
at runtime from Three.js primitives. Dog recordings are listed below. No external
meshes or textures are used for the toys.

### owner-wash.webp · Home3D original (2026-12-20)

Original painted skin washes for the owner's avatar, approved for public display by the owner. No photo pixels, model weights or third-party artwork are distributed. Local measurements used MediaPipe Face Landmarker (MediaPipe SDK, Apache-2.0). Palette and washes were authored with NumPy and SciPy (BSD-3-Clause) and Pillow (HPND). No new runtime library.

## Meshopt derivatives · 2026-12-20

`avatar.opt.glb` derives from the CC0 avatar above. The four
`dogs/{maji,sara}-sculpt-v{2,3}.opt.glb` files derive from the corresponding
original Home3D dog sculptures. No new artwork or images. Rebuild with
`npm ci --prefix tools/pack && node tools/pack/build.mjs` and verify with
`node tools/pack/build.mjs --check` (byte equality and Three r160 decode).

## Home weather · 2026-12-20

Original procedural artwork and audio by the Home3D project in `home_weather.js` and
`room_rain_audio.js` include glass streaks, water beads, lunar shading, the simplified
night skyline, headlight pools and filtered thunder. No external media files.
Weather data from [Open-Meteo](https://open-meteo.com/) under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), rounded and classified for the HUD.

## HOME3D-ASTRA-STREET2 · 金湖路近景

Original procedural geometry and materials in `world/layers/jinhu_detail.js` and
`world/layers/street_life.js`, 2026-12-20. The fittings use existing project
observations and model coordinates. No additional images, fonts or external assets.

### Walk3D neighbourhood outings

Original Home3D procedural animation and camera effects. The neighbourhood
reuses the Home3D E1 pedestrian, scooter, street lamp, tree and synthesized
audio modules. Route points derive from the existing OpenStreetMap road
and walk data (© OpenStreetMap contributors, ODbL). No recorded audio,
photographs or new external assets.

## iPad transfer variants (2026-12-20)

`assets/packed/*.bin` are lossless gzip wrappers of the three existing Meshopt
models above (CC0 avatar and original 瑪吉 / 莎拉 v3). See `packed_models.js`
for the exact source mapping. Regenerate with `node tools/pack_ipad.mjs`.
No additional geometry, photos or textures.
### WORLD3 · Walk3D park approach

Original procedural awnings, painted sun and ripple shop plaques, fictional
shop names, pavement details and planting. The shapes reuse Home3D street
and lane modules. Positions follow the existing OpenStreetMap-derived data
(© OpenStreetMap contributors, ODbL) and local written street observations.
No street-view pixels, real logos or owner media are included.
## RENDER3 · 2026-12-20

Original Home3D procedural light probes, contact gradients and height-field reflections in
`room_probes.js` and `indoor_light.js`. Generated locally without external imagery.
### LIFE3 · Household routine
Original procedural Home3D work in life_kitchen.js, life_story.js,
life_companions.js and owner_life_pose.js. Includes the articulated door
and drawer props, milk bottle, table, planters, water, dishes, feed bag,
kibble and animation curves. No external models, textures or recordings.
The sink mixer control and sponge finish animation in life_kitchen.js and life_sink_finish.js are original procedural Home3D work.
The plate dividers and dish placement in life_plates.js are original procedural Home3D work.
The roll-up draining mat in life_drain.js is original procedural Home3D geometry.
The hollow ceramic bowl and rice insert in life_carry.js are original procedural Home3D geometry.
The stir-fry wok, turner, vegetables and clip-on feeding cups are original procedural Home3D props.

### WORLD3 · Lakeside garden

Original Home3D procedural grass, slatted benches, path lamps, play ball,
fetch motion and path edging. Walkers and their companion reuse the existing
E1 pedestrian models. Rain uses the local weather module. The approach
follows the existing OpenStreetMap footway (© OpenStreetMap contributors,
ODbL). Garden furniture and the secondary walking path are estimates.

RENDER3 phase 2 uses original procedural timber normals, woven sheen, plaster and
brushed sink shading. Reference photos remain local and supply no texture pixels.
LIFE3 night props in life_night.js (toothbrush, rinse cup, cloth sleep mask, pillow and
paired dog beds) and recline animation are original Home3D procedural work.

RENDER3 phase 3 adds original real-time fur, skin and rim lighting in
`room_portrait.js` with no external media.
### WORLD3 · Lane greeting and street sounds

Original Home3D procedural neighbour, cap, companion dog and lead in
walk3d/neighbour.js. Collar tones, scooter pass and park calls are synthesized
locally in world/journey_audio.js with Web Audio. No samples or external art.

### WORLD3 · Fetch close-up

Original procedural brass leash swivels (walk3d/leash_clips.js) and updated
fetch motion for the existing Home3D ball. No external textures or models.

### WORLD3 · Meadow ball motion

Original procedural ivory bands on the fetch ball, rebound and rolling motion.
The ball reuses Walk3D’s existing radial contact shadow. No new image files.

### WORLD3 · Dahu cove

Original procedural duck family, wakes, reeds and glints in walk3d/lake_family.js.
The swimming path and wildlife are illustrative. The existing lake outline
comes from OpenStreetMap contributors (ODbL). No external images or recordings.

### WORLD3 · Dahu lake surface

Original wind field, weather tint and duck contact shading generated by
walk3d/lake_surface.js. The 128 × 128 map is generated locally from a fixed
seed and uses no external images.

### WORLD3 · Dabbling

Original articulated neck, feeding animation and water-contact rings for the
procedural Dahu duck family. No additional external files.

### LIFE3 reading book
Original procedural paw cover, bookmark and flexible paper in life_read.js.
No external models, images or fonts.
### WORLD3 · Fetch meadow

Original procedural grass tufts and seven-petal wildflowers in walk3d/meadow.js.
Vertex colours only, no external textures or models.

### LIFE3 morning coffee

Original procedural stoneware mug, glazed rim, liquid and steam curves
in life_sip.js. No external artwork or textures.

### LIFE3 coffee saucer

Original turned ceramic saucer and matching glazed edge generated in
life_saucer.js. No external assets or textures.

### LIFE3 balcony watering

Original procedural watering can, rose, blossoms, water stream, splash
and damp soil created in life_pour.js. No external models or textures.

### LIFE3 watering spout

Original curved tube, hollow outlet and inset bore generated by life_spout.js.
No external assets or textures.
### WORLD3 · Lakeside path

Original procedural staggered paving, stone grain and edging in walk3d/park_paving.js.
Generated locally on canvas, using the existing footway alignment. No external image.

### WORLD3 · Garden lighting

Original procedural canopy, bench and lantern shadow mask, and lamp falloff in
walk3d/garden_shade.js. No external textures, models or photographs.

### LIFE3 bedtime brushing

Original toothbrush, bristle tufts, foam, rinse tumbler and liquid surface
generated in life_brush.js. No imported textures, photos or models.

### WORLD3 · Park fittings

Original canvas wood grain, brass fasteners, armrests and lamp fittings in
walk3d/park_craft.js. Generated in code without external textures or models.

### LIFE3 daybed pillow

Original procedural cotton pillow, contrasting piping and compression morph
in life_rest.js. No external textures, photos or models.
### WORLD3 · Cove flowers

Original procedural notched lily pads, layered flowers and folding petal
animation in walk3d/lake_lilies.js. No external imagery or meshes.

### WORLD3 · Cove shower

Original procedural raindrop impact rings and splash animation in
walk3d/lake_rain.js. No imported artwork or texture files.
### LIFE3 morning milk

Original procedural milk bottle, label, open rim and marked screw cap in
life_milk.js. No external textures, photos or models.

### WORLD3 · Folded plumage and bills

Original procedural geometry and vertex colours in `walk3d/lake_family.js`.
Wing coverts, blue speculum, tail fan, duckling eye stripes and bill details use no external assets.
Original procedural dinner morsel and garnish in life_bite.js. No external assets.

### WORLD3 · Duckling glances

Original procedural neck animation in `walk3d/lake_family.js` and matching
water silhouettes in `walk3d/lake_surface.js`. Reuses the existing duckling mesh and colours.

### WORLD3 · Lily skimmers

Original procedural dragonfly meshes, wing animation, projected shadows
and flight paths in `walk3d/lake_dragonflies.js`. No external assets.
Original procedural paw canister, two feeding cups with integral flared feet and kibble in life_feed.js. No external assets.

### WORLD3 · Lily close-up

Original procedural leaf veins and faceted dew in `walk3d/lake_lilies.js`.
No external models or textures.
Original procedural leaf droplets in life_pour.js, generated in place with no external assets.

### WORLD3 · Rain on lily pads

Original procedural droplets, splash crowns, runoff paths and impact rings
in `walk3d/lake_runoff.js`. No external assets.

### WORLD3 · Cove fireflies

Original procedural flight curves, pulsing glows and view-dependent water
glints in `walk3d/lake_fireflies.js`. No texture, photo or external model.

### WORLD3 · Fetch reactions

Original procedural waiting steps, head tilts and wag timing in
`walk3d/park_game.js`. Uses the existing dog rig without new meshes or textures.
Original procedural TV remote, keypad and status light in life_remote.js. No external assets.
Original procedural padded armrest, wooden tray and felt remote supports in life_remote.js. No external assets.

### WORLD3 · Underarm fetch throw

Original mirrored arm targets, grip timing and release interpolation in
`walk3d/fetch_throw.js`. Reuses the existing avatar, ball and leash meshes.

### WORLD3 · Fetch gaze

Original procedural head and neck tracking in `walk3d/fetch_focus.js`.
Reuses the existing skeleton and motion springs. No external assets.

### WORLD3 · Leash wrist loops

Original procedural wrist webbing, piping and brass eyes in
`walk3d/leash_cuffs.js`. No external assets.
### LIFE3 Desk typing

Original procedural keyboard, key travel, cursor and abstract monitor document in life_typing.js. No external assets or user content.

### LIFE3 Desk mouse
Original procedural mouse, support pad, selection highlight and pointer in life_mouse.js. No external assets or user content.
### WORLD3 · Fetch ball paw print

Original procedural paw pads, ivory stripes and grip pattern generated by
`walk3d/fetch_print.js`. No external artwork or brand marks.

### LIFE3 Walk note
Original procedural 5-by-7 lettering and sunrise and sunset landscape in life_note.js. No third-party fonts, photos or documents.
### WORLD3 · Swivelling leash hardware

Original procedural brass snap, steel gate, thumb lever and swivel collars in
`walk3d/leash_clips.js`. No external assets.

### LIFE3 Trail
Original procedural walker, two dogs and moving trail in life_trail.js. No external images or animation data.
### WORLD3 · Woven dog leads

Original herringbone, tracer thread and safety stitches generated by
`walk3d/leash_weave.js`. No external textures.

### WORLD3 · Harness name patches

Original fitted panels, stitched borders and paw motifs generated in
`walk3d/harness_names.js`. Dog names use the device font. No font is bundled.

### LIFE3 Cold shelf
Original procedural jars, fruit, shelf trims and cabinet lighting in life_cold.js. No external assets.
### WORLD3 · Night stitching

Original stitch mask generated alongside the braid in `walk3d/leash_weave.js`.
The harness print is reused for low-light contrast. No external assets.

### WORLD3 · Wet tracks

Original paw pads and chevron sole impressions drawn procedurally in
`walk3d/rain_tracks.js`. No external assets.
### LIFE3 stove utensil crock
Original procedural glazed ceramic vessel and bands in `life_crock.js`. No external assets.

### WORLD3 · Rain on stone

Original procedural wet stone, sky tint and expanding drop rings in
`walk3d/park_paving.js`. No external images or environment maps.
### LIFE3 refrigerator pull
Original procedural handle, mounting posts and trim rings in `life_pull.js`. No external assets.

### LIFE3 watering can side grip
Original procedural shaft, curved mounts and collars in `life_pour.js`. No external assets.

### WORLD3 · Foot splashes

Original procedural water beads and landing trajectories in
`walk3d/step_splash.js`. No external assets.
### LIFE3 twin-grip kibble dispenser
Original procedural pivot hubs, curved rails and grips in `life_feed_handles.js`. No external assets.

### LIFE3 porcelain bowl
Original turned porcelain profile and cobalt floral glaze in `life_porcelain.js`. No external assets.

### LIFE3 dinner chopsticks
Original procedural tapered wood and lacquer geometry in `life_chopsticks.js`. No external assets.

### LIFE3 steamed rice
Original procedural grain texture and rice surface in `life_rice.js`, with original procedural rice grains on the chopsticks in `life_rice_bite.js`. No external assets.

### LIFE3 wok vegetables
Original procedural carrot, zucchini and bell pepper cuts in `life_vegetables.js`, also served by `life_supper.js`. No external assets.

### LIFE3 wok steam
Original procedural radial opacity map and vapour motion in `life_steam.js`. No external assets.

### LIFE3 measured portions
Original procedural dispenser trim and interior pellet arrangement in `life_portions.js`, reusing the LIFE3 kibble mesh and material. No external assets.

### LIFE3 feeding flap
Original procedural hinged lid, pin and raised paw in `life_feed_lid.js`. No external assets.

### WORLD3 · Pedestrian signals
Original procedural signal housings, seven-segment digits, standing and
walking figures in `walk3d/crossing_signal.js`. No external assets.

### WORLD3 · Junction lights
Original procedural LED lenses and bezels in `walk3d/vehicle_signal.js`.
No external assets.

### V7 owner portrait · fifth hair pass

[owner-v7-r5.bin](owner-v7-r5.bin) contains a modified, subdivided [MediaPipe canonical face mesh](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) © The MediaPipe Authors, under [Apache 2.0](owner-v7-Apache-2.0.txt). The head shape, skull, vertex colours, eyelid and smile morphs were modified for this avatar. Hair and shading are procedural. The binary contains no photographs.

## Owner-selected dog recordings · 2026-12-25

The owner approved these recordings and selected the final clips on 2026-12-25.
All sources are CC0. The supplied MP3s are included unchanged. Playback applies
short gain fades and level adjustment. Panting uses a faded 1.55-second excerpt.
Barks use the complete single or double clips, with a gap before the third bark.

| Files | Source | Author | License |
|---|---|---|---|
| maji-single.mp3 | [Single bark](https://freesound.org/people/haulaway/sounds/630648/) | haulaway | CC0 |
| maji-double-1.mp3 | [Dog Double Bark](https://freesound.org/people/Jace/sounds/155309/) | Jace | CC0 |
| maji-double-2.mp3 | [Barking Dog 1](https://freesound.org/people/SpaceJoe/sounds/483183/) | SpaceJoe | CC0 |
| sara-single.mp3, sara-double.mp3 | [Barking Dog 2](https://freesound.org/people/SpaceJoe/sounds/483182/) | SpaceJoe | CC0 |
| pant.mp3 | [Small Dog Panting](https://freesound.org/people/RavenWolfProds/sounds/476900/) | RavenWolfProds | CC0 |
| squeak.mp3 | [Squeaky Toy #4](https://freesound.org/people/Breviceps/sounds/483922/) | Breviceps | CC0 |

### Additional pant and toy recordings · 2026-12-25

Owner approved rotation on 2026-12-25. Credit **Joseph SARDIN - BigSoundBank.com**.
Sources are BigSoundBank recordings 1547, 0879, 0427, 3331, 3332, 3333,
3334 and 3336, available at https://bigsoundbank.com/ under terms permitting
use, sharing and adaptation. Two pant excerpts and six toy excerpts were
converted to mono MP3, leveled and faded. Playback adds short fades and
rotates without immediate repeats. Original selected recordings remain included.

## `docs/assets/dog_voices.mp3` (growl, grunt, whines) · 2026-12-22
- Growl: "dog growl" by bonebrah, OpenGameArt, https://opengameart.org/content/dog-growl
- Grunt: "dog grunt" by qubodup, OpenGameArt, https://opengameart.org/content/dog-grunt
- Whines: "Sad Dog 1.wav" from "dog sounds" by pauliuw, OpenGameArt, https://opengameart.org/content/dog-sounds
- License: CC0 for all three. Downloaded 2026-12-22 with the owner's approval.
- Changes: trimmed, high-passed, noise-reduced (whines), peak-normalised, joined into one mono 64 kbps MP3. `jrt_voice.js` plays each clip by offset; 莎拉 plays at a higher rate.

## `docs/assets/couplet_2027.webp` (2027 spring couplet 八方吉羊) · 2026-12-24
- Source: picture supplied by the owner of the spring couplet given out by the Office of the President, Republic of China (Taiwan). Calligraphy, signatures and emblem belong to their makers; shown here unchanged as the owner's own wall decoration.
- Changes: cropped to the couplet; plain red paper restored where envelopes covered it.
- `docs/assets/card_2027.webp`: the 2027 New Year card with three sheep from the same picture, cropped and enlarged.
