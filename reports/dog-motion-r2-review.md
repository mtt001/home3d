# Dog movement round 2

| Field | Value |
|---|---|
| Work | HOME3D-DOGMOVE-20261226 |
| Baseline | 36a1954 |
| Scope | Floor posture and start/stop timing |

The [activity baseline](dog-motion-r2-before.md) and [candidate](dog-motion-r2-after.md) use the existing height-only audit. The posture trace also records the rig's swing phase, which distinguishes a moving, lightly lifted paw from a planted one.

The original sitting rule moved the hip toward the desired print and then constrained the hip. In the trace, 瑪吉's two hind paws moved together at 444.96 cm/s at 1.533 s while marked planted. 莎拉's largest sitting motion occurred during a swing. Both dogs used the same hip translation rule. 瑪吉's rig is 42 cm high and 59.16 cm long, while 莎拉's is 40 cm high and 57.75 cm long. The old seated targets therefore reach the hip constraint at different points. 莎拉's trace places more of the near-floor motion in the swing interval. The earlier floor rule's largest added hip displacement was 10.48 cm before the attachment constraint. The new floor rule rotates and scales from the attached hip and adds zero hip displacement.

The round 1 get-up readings of 22.0 and 20.7 cm included the initial fold because the audit started with a down pose on frame zero. The revised audit warms the dog into a down pose before measuring the rise. The trace separates low swinging travel from planted travel.

The shared floor rule alternates diagonal pairs with a 2.7 cm nominal lift. The trace measures actual sole height, including the correction for the rotated leg. Sofa landing choreography remains unchanged.

The explicit play-move command has a 0.16 s backward preparation. Other navigation retains its existing timing. A stop uses one 0.30 s forward-and-return pulse. The test checks command latency and settling. The new regression checks each paw during sit, lie and get up.

## Evidence

The trace command `node tools/dog_posture_trace.mjs` prints time, height, horizontal speed, rig phase and added hip displacement for each paw. The compressed traces are [before](dog-posture-r2-before.csv.gz) and [after](dog-posture-r2-after.csv.gz).

The tables below sum horizontal travel between consecutive planted frames below 0.8 cm. Swing travel below the same height is reported separately. The old rig's phase is inferred from its posture interpolation, while the new rig explicitly marks the diagonal swing interval.

| Dog | Action | Paw | Before planted cm | Before low swing cm | After planted cm | After low swing cm | Peak lift cm | Hip shift before/after cm |
|---|---|---|---:|---:|---:|---:|---:|---:|
| 瑪吉 | sit | FL | 1.33 | 0.11 | 0.00 | 0.16 | 2.73 | 0.00 / 0.00 |
| 瑪吉 | sit | FR | 1.13 | 0.09 | 0.00 | 0.65 | 2.70 | 0.00 / 0.00 |
| 瑪吉 | sit | HL | 15.85 | 0.00 | 0.00 | 2.28 | 2.76 | 8.65 / 0.00 |
| 瑪吉 | sit | HR | 15.58 | 0.00 | 0.00 | 7.14 | 2.62 | 10.32 / 0.00 |
| 瑪吉 | lie | FL | 0.60 | 5.05 | 0.00 | 0.64 | 2.79 | 0.00 / 0.00 |
| 瑪吉 | lie | FR | 0.42 | 2.15 | 0.00 | 2.30 | 2.68 | 0.00 / 0.00 |
| 瑪吉 | lie | HL | 1.62 | 0.41 | 0.00 | 1.37 | 2.70 | 0.00 / 0.00 |
| 瑪吉 | lie | HR | 0.77 | 0.34 | 0.00 | 0.57 | 2.79 | 0.00 / 0.00 |
| 瑪吉 | get up | FL | 2.33 | 5.75 | 0.23 | 3.34 | 2.83 | 0.00 / 0.00 |
| 瑪吉 | get up | FR | 0.53 | 2.52 | 0.24 | 2.38 | 2.88 | 0.00 / 0.00 |
| 瑪吉 | get up | HL | 3.44 | 0.49 | 0.24 | 1.47 | 2.83 | 0.00 / 0.00 |
| 瑪吉 | get up | HR | 0.81 | 1.36 | 0.23 | 1.65 | 2.79 | 0.00 / 0.00 |
| 莎拉 | sit | FL | 1.13 | 0.15 | 0.00 | 0.24 | 2.65 | 0.00 / 0.00 |
| 莎拉 | sit | FR | 0.91 | 0.09 | 0.00 | 0.70 | 2.73 | 0.00 / 0.00 |
| 莎拉 | sit | HL | 1.48 | 0.00 | 0.00 | 3.25 | 2.82 | 8.83 / 0.00 |
| 莎拉 | sit | HR | 0.95 | 0.00 | 0.00 | 10.53 | 2.56 | 10.48 / 0.00 |
| 莎拉 | lie | FL | 1.57 | 0.18 | 0.00 | 1.94 | 2.68 | 0.00 / 0.00 |
| 莎拉 | lie | FR | 0.72 | 0.07 | 0.00 | 0.47 | 2.80 | 0.00 / 0.00 |
| 莎拉 | lie | HL | 0.64 | 0.83 | 0.00 | 0.62 | 2.86 | 0.00 / 0.00 |
| 莎拉 | lie | HR | 0.44 | 1.00 | 0.00 | 1.70 | 2.74 | 0.00 / 0.00 |
| 莎拉 | get up | FL | 2.06 | 1.56 | 0.00 | 2.18 | 2.90 | 0.00 / 0.00 |
| 莎拉 | get up | FR | 1.21 | 0.26 | 0.00 | 2.24 | 2.80 | 0.00 / 0.00 |
| 莎拉 | get up | HL | 2.02 | 1.27 | 0.00 | 5.19 | 2.86 | 8.80 / 0.00 |
| 莎拉 | get up | HR | 0.21 | 1.20 | 0.00 | 6.36 | 2.79 | 10.21 / 0.00 |

## Verification

All 70 named test files passed. The paired walking benchmark measured 130.22 ms baseline and 131.24 ms candidate for 10,000 updates per dog, a 0.8% increase. A separate single seated run measured 112.1 and 119.0 ms for one dog, a 6.2% increase. These measurements do not meet a strict zero-overhead requirement. The transition solver performs additional work while stepping.

The largest planted travel in the new trace was 0.24 cm and the highest swing was 2.90 cm. Some swing travel still occurs below 0.8 cm, reaching 10.53 cm cumulatively for one paw. The requested lift-before-horizontal-motion behavior is therefore only partly achieved.

The angular limiter bounds floor-posture hip rotation to 38.2 degrees per 60 Hz frame. This still permits a fast swing. The height-only audit can count low swinging paws as contact travel, so use the phase-aware table above for planted travel.

## Review on screen

Inspect the diagonal support during sit, lie and get up for both dogs. Check the first movement after a command and the single forward settle after stopping. Visual review remains with the Lead.
