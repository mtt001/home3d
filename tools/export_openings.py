"""Add doors and windows of model v5 to docs/model.json.

Usage: python3 tools/export_openings.py docs/model.json
Positions are on the wall centre lines of 明湖經典4F-C戶_v5 (工具/gen_sh3d_v5.py): the door gaps and
window sill walls there. Widths checked against the OpenPlan3D scan of 2026-12-13
(front door 78, bathroom 67, kitchen 82 + 76, living-room window 246).
side: +1 / -1 = which side of the wall (normal to the left / right of start->end, plan axes) a door swings into.
"""
import json
import sys

OPENINGS = [
    # doors: x0, y0, x1, y1 along the wall centre line; top = door height
    {"type": "door", "name": "大門", "x0": 952.7, "y0": 562.6, "x1": 952.7, "y1": 641.0, "side": 1, "hinge": "start", "top": 210, "src": "LiDAR"},
    {"type": "door", "name": "臥室2門", "x0": 520, "y0": 372.3, "x1": 593.5, "y1": 372.3, "side": -1, "hinge": "end", "top": 210, "src": "建築圖"},
    {"type": "door", "name": "浴廁門", "x0": 228.7, "y0": 433, "x1": 228.7, "y1": 500, "side": 1, "hinge": "start", "top": 210, "src": "LiDAR"},
    {"type": "door", "name": "廚房門（東）", "x0": 375, "y0": 520.8, "x1": 451, "y1": 520.8, "side": 1, "hinge": "end", "top": 210, "src": "LiDAR"},
    {"type": "door", "name": "廚房門（西）", "x0": 253.5, "y0": 520.8, "x1": 335.5, "y1": 520.8, "side": 1, "hinge": "start", "top": 210, "src": "LiDAR"},
    {"type": "door", "name": "臥室1門", "x0": 290, "y0": 287.5, "x1": 330, "y1": 287.5, "side": -1, "hinge": "end", "top": 210, "src": "建築圖"},
    # windows: sill / top heights; the wall below the sill already exists in the model
    {"type": "window", "name": "客廳臨街窗", "x0": 659.2, "y0": -7.3, "x1": 907.4, "y1": -7.3, "sill": 90, "top": 220, "src": "LiDAR"},
    {"type": "window", "name": "臥室1凸窗", "x0": 82, "y0": -73.5, "x1": 244, "y1": -73.5, "sill": 50, "top": 220, "src": "建築圖"},
]

path = sys.argv[1]
model = json.load(open(path, encoding="utf-8"))
model["openings"] = [dict(o, t=15) for o in OPENINGS]
json.dump(model, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for o in OPENINGS:
    w = abs(o["x1"] - o["x0"]) + abs(o["y1"] - o["y0"])
    print(o["type"], o["name"], f"{w:.0f} cm", o["src"])
