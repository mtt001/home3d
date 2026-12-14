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
