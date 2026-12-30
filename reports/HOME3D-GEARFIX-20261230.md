# HOME3D-GEARFIX · R2

## Scope

Merged 7365dc59040c65f6edcb3642c45ead21578c15be into review/q-gearhands. No browser, push or deployment. The model and free-hands files were untouched after the merge.

## Evidence

| Check | Before | Last measured result |
|---|---|---|
| Stow lead | Prior report up to 8 cm offset; baseline test fails on mixed-side geometry | Split once by side and material. Lead continuity test passed in the revised suite. |
| Short pack-on | Baseline thumb-tip test 3.62 cm, fingers 0.18 cm | Revised suite 2.54 cm thumb, 0.15 cm fingers. Latest grip change unverified. |
| Forearm at hook | Prior report described crossing at both ends | Revised suite detected 11 sampled crossing frames. Latest overhead approach unverified. |
| Short departure | Baseline door test 0.8 cm from a leg | Revised suite 14.0 cm at 30 Hz. A 60 Hz diagnostic measured about 10.5 cm before the final changes. The 15 cm target remains open. |
| Hand pace | Prior report ≤2.5 cm per 60 Hz frame in named acts | Existing pace tests passed on the revised suite. |

## Changes

The rail drawing is split once at construction. Hands approach the rail earlier, and the lead settles during stow. The short departure starts clearing the dogs during clipping. Pack grip orientation and elbow direction change near the hook. Pocket reaches begin on the approach.

## Verification and open work

The revised full run used 145 files and reported 900 tests, 893 passed, 6 failed and 1 skipped. Failures included short dog clearance, pack contact, forearm clearance, the hip reference, and two short-walk motion checks. Earlier runs verified the duration and hand-pace checks after restoring the original stow duration. The final hook approach was changed after the revised full run and has not been measured. The diagnostic remained queued behind another host job and was cancelled before execution. The final revision is not a passing gate. Recheck the listed failures and rerun the requested suite when the host admits it.
