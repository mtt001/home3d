"""Add the furniture found by an OpenPlan3D (RoomPlan) scan to docs/model.json.

Usage: python3 tools/export_furniture.py <scan plan.json> docs/model.json <scan label>
Scan metres -> plan cm with the transform fitted for the living-room scan (2026-12-13):
    X = 945 - (y*100 + 347),  Y = x*100 + 447
A direction (cos a, sin a) in scan axes becomes (-sin a, cos a) in plan axes.
Running it again replaces the furniture from the same scan label.
"""
import json
import math
import sys

scan_path, model_path, label = sys.argv[1], sys.argv[2], sys.argv[3]
scan = json.load(open(scan_path, encoding="utf-8"))
model = json.load(open(model_path, encoding="utf-8"))

NAMES = {"bed": "床／沙發", "chair": "椅子", "table": "桌子", "storage": "櫃子", "sofa": "沙發",
         "television": "電視", "refrigerator": "冰箱", "stove": "爐具", "sink": "水槽", "toilet": "馬桶",
         "bathtub": "浴缸", "washerDryer": "洗衣機", "dishwasher": "洗碗機", "oven": "烤箱", "fireplace": "壁爐",
         "stairs": "樓梯"}


def to_plan(x, y):
    return 945 - (y * 100 + 347), x * 100 + 447


items = []
for i, f in enumerate(scan.get("furniture", [])):
    c = f["center"]
    X, Y = to_plan(c["x"], c["y"])
    a = f["angle"]
    plan_angle = math.atan2(math.cos(a), -math.sin(a))     # direction of the item's width in plan axes
    items.append({"id": f"{label}-{i + 1}", "category": f["category"], "name": NAMES.get(f["category"], f["category"]),
                  "x": round(X, 1), "y": round(Y, 1), "angle": round(plan_angle, 4),
                  "w": round(f["width"] * 100, 1), "d": round(f["depth"] * 100, 1), "h": round(f["height"] * 100, 1),
                  "source": label})

kept = [f for f in model.get("furniture", []) if f.get("source") != label]
model["furniture"] = kept + items
json.dump(model, open(model_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for f in items:
    print(f["id"], f["name"], f"({f['x']:.0f},{f['y']:.0f})", f"{f['w']:.0f}x{f['d']:.0f}x{f['h']:.0f}",
          f"{math.degrees(f['angle']):.0f}°")
