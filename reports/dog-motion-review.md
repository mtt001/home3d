# Dog movement review

| Field | Value |
|---|---|
| Work | HOME3D-DOGMOVE-20261226 |
| Date | 2026-12-26 |
| Scope | Movement only |
| Baseline | 116f257 |
| Review | Claude Lead, iPad visual review pending |

The complete activity tables are in [before](dog-motion-before.md) and [after](dog-motion-after.md). Run `node tools/dog_motion_audit.mjs --bench` with the local Three.js module environment variables from the task.

The audit samples the procedural rig at 60 Hz. It uses brain-held actions for posture and clips, the real sofa visit controller for furniture, and deterministic commands for gait and turns. Contact travel sums horizontal pad movement when the lowest leg point is within 0.8 cm of the surface on consecutive frames. This is a contact proxy, not a direct measurement of load. The joint columns measure quaternion changes at the four hips, head, body and tail. Frozen means the local rotation remained unchanged for over one second. Jerk is the maximum finite difference of body-centre acceleration. Furniture surface height is approximated by the approach edge. These measurements do not include individual baked ear or hock deformation.

## Results

- Added acceleration-dependent weight transfer, a small spine response during pivot turns, differentiated ear and tail springs, and a smaller walking head nod.
- The gait and head changes passed existing gates. The audit records the largest frame changes but does not establish that every change is explained by its neighbours.
- 莎拉 maximum per-paw contact travel improved from 7.5 to 1.3 cm for sitting and from 1.9 to 1.7 cm for lying. 瑪吉 sitting improved from 21.7 to 15.6 cm and remains above the 2 cm target. These totals include all contact intervals in the four-second sample.
- Weight transfer currently reacts to acceleration. A separate pre-start anticipation cue and a verified 0.2–0.4 s settling interval remain unimplemented.
- The staged landing redesign was reverted after the jump test failed for 莎拉. The sofa ascent never settled within the test window and the chair ascent exceeded its settling limit. The existing 1.4 s descent limit is unchanged.
- The paired benchmark alternated baseline and candidate for eight 10,000-update runs per dog after warm-up. Median time for both dogs was 126.54 ms baseline and 125.14 ms candidate. Single-run timings vary.
- All 69 named test files passed. No browser or simulator was used.

## Visual review

Watch each dog independently on a pivot, a walking turn, a run-to-stop, and a sit-to-lie transition. Inspect 莎拉’s forepaws when lying and both dogs’ hind paws when sitting. Check sofa landings and the return to the floor, especially shoulder compression and the first planted paw. Watch ear and tail follow-through and the awake resting pose over a longer interval.
