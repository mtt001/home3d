"""Build the handoff table from the saved 30 fps measurements."""
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
def read(name):
    return json.loads((root / name).read_text())

before, after = read("before.json"), read("after.json")
mb, ma = read("mesh-before.json"), read("mesh-after.json")
lb, la = read("life-before.json"), read("life-after.json")
tb, ta = read("transitions-before.json"), read("transitions-after.json")
rows = []

def add(name, b, a, surface=False):
    if not all(s in b and s in a for s in ("l", "r")):
        return
    keys = ("flare", "extension", "extensionNonfloor", "side", "twist",
            "backward", "height", "slide", "jump")
    def value(data, side, key):
        if key in ("height", "slide") and not surface:
            return None
        item = data[side].get(key)
        return item[0] if isinstance(item, list) else None
    def cell(key):
        def pair(data):
            vals = [value(data, s, key) for s in ("l", "r")]
            return "/".join("—" if v is None else f"{v:.2f}" for v in vals)
        return pair(b) + " → " + pair(a)
    score = 0
    for s in ("l", "r"):
        for key, limit in (("flare", 30), ("extension", 85 if name in floor else 60),
                           ("extensionNonfloor", 60), ("side", 25), ("twist", 80),
                           ("backward", 1), ("height", .8), ("slide", .6), ("jump", 2.5)):
            n = value(a, s, key)
            if n is not None:
                score = max(score, n / limit)
    rows.append((score, name, [cell(k) for k in keys]))

floor = {"pushup", "plank", "yoFloor", "pushup-out", "pushup-return",
         "plank-out", "plank-return"}
for name in before:
    b, a = (mb[name], ma[name]) if name in mb and name in ma else (before[name], after[name])
    has_floor = name in floor
    add(name, b, a, has_floor or name in mb)
for name in lb:
    add("life/" + name, lb[name], la[name])
for name in tb:
    add(name, tb[name], ta[name], name in floor)

print("""# HOME3D PALMS · R1 measurement report

**Status** The planted plank hold improved. The complete owner request remains
open. Other movements and airborne wrist limits still need work. No hand mesh,
weights, finger curls, shirt, arm geometry, dog code or model data changed.

## Measurements

Values are left/right maxima, before → after. Angles are degrees, height and
slide are centimetres, jump is the ratio of wrist speed to the mean of its
neighbours. Speed is measured in cm/s at 30 fps, with a 1 cm/s denominator
floor. Rows are ordered by the largest normalized after-limit violation.
Flare is the outward upper-arm angle relative to the torso plane. The 30°
ranking reference for flare is a sorting aid only. No backwards elbow is
permitted. The backward column uses the signed hinge-plane test.

Extension covers the whole sample. The separate nonfloor column uses the
60° limit. Planted floor contact uses 85°. Side is limited to 25°, twist to
80°, palm height to 0.8 cm, contact slide to 0.6 cm, and speed ratio to 2.5.

For floor contacts, height uses the rig's palm-face point and slide uses its
horizontal displacement during a continuous intended plant. For adductor and
八段錦 sway, the mesh run uses the nearest point on the skinned trousers and
tracks that point in the thigh's frame. Other self/prop contacts have no
verified surface measurement here, shown as —. The raw pose sampler detects
explicit floor/thigh intent only. The seated and life samples record joint
angles and speed, not object or seat surface clearance. These are evidence gaps.
The kneeling sample is a representative reach. Life samples use the durations
in life.mjs and are not a proof of every possible daily schedule.

| Movement | Flare L/R | Extension L/R | Nonfloor L/R | Side L/R | Twist L/R | Backward L/R | Height L/R | Slide L/R | Jump L/R |
|---|---|---|---|---|---|---|---|---|---|""")
for _, name, cells in sorted(rows, key=lambda r: (-r[0], r[1])):
    print("| " + name + " | " + " | ".join(cells) + " |")
print("""
## Scope and outstanding work

- Plank hold and its coached entry/return were revised. The hold test passes.
  The entry/return still exceeds the 60° nonfloor limit and has sampled speed
  ratios above 2.5 in some runs. It is not a fully compliant movement.
- Push-up, floor walk-out/stand-up, yoga floor work, adductor and 八段錦 sway
  remain open. The table shows their measured violations.
- Knee taps, triceps, upper-back, shoulder and chest stretches, hip flexors,
  yoga folds and the remaining 八段錦/太極 forms were sampled as candidates.
  Their self-contact height and slide require surface-specific verification.
- Kneeling reach, sitting down/standing up, seated rests on thighs or seat,
  towel wiping and washing remain open. The life rows include representative
  TV, music, reading, pad, desk and eating poses. Prop/seat contact surfaces
  and all choreography variants remain unverified.
- Other raw rows are included for coverage. A row alone does not establish
  that a palm is in contact. No edits were made to the protected hand actions.

## Evidence

The adjacent before/after JSON files contain maxima and their sample times.
mesh-before/after use PALM_MESH=1. transitions-before/after cover the coached
floor paths and a kneeling reach. life-before/after cover the life samples.
baseline-test.log and candidate-test.log contain the focused test results.
""")
