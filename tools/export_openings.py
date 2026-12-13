"""Add doors, windows, built-ins and photo-based fixtures of a model version to docs/model.json.

Usage: python3 tools/export_openings.py docs/model.json v6
Positions are on the wall centre lines of 明湖經典4F-C戶_<version> (工具/gen_sh3d_<version>.py).
Widths checked against the OpenPlan3D scan of 2026-12-13 (front door 78, bathroom 67,
kitchen 82 + 76, living-room window 246, 和室 shoji 351) and the owner's photos (照片03-15).

Types:
  door    hinged door; side +1/-1 = swing side (normal to the left/right of start->end, plan axes)
  slide   sliding doors; style 'shoji' (wood + paper) or 'glass' (wood grid + frosted glass); panels = count
  window  glass between sill and top; the wall below the sill exists in the model
  tvwall  built-in low cabinet (height low) with shoji above it, up to top
  cabinet tall built-in glass cabinet (height top)
Fixtures (toilet, basin, shower) go into model["furniture"] with source '浴廁照片', so the page can restore them.
"""
import json
import math
import sys

COMMON_DOORS = [
    {"type": "door", "name": "大門", "x0": 952.7, "y0": 562.6, "x1": 952.7, "y1": 641.0, "side": 1, "hinge": "start", "top": 210, "src": "LiDAR"},
    {"type": "door", "name": "浴廁門", "x0": 228.7, "y0": 433, "x1": 228.7, "y1": 500, "side": 1, "hinge": "start", "top": 210, "src": "LiDAR"},
    {"type": "door", "name": "臥室1門", "x0": 290, "y0": 287.5, "x1": 330, "y1": 287.5, "side": -1, "hinge": "end", "top": 210, "src": "建築圖"},
]
WINDOWS = [
    {"type": "window", "name": "客廳臨街窗", "x0": 659.2, "y0": -7.3, "x1": 907.4, "y1": -7.3, "sill": 90, "top": 220, "src": "LiDAR"},
    {"type": "window", "name": "臥室1凸窗", "x0": 82, "y0": -73.5, "x1": 244, "y1": -73.5, "sill": 50, "top": 220, "src": "建築圖"},
]

VERSIONS = {
    "v5": COMMON_DOORS + WINDOWS + [
        {"type": "door", "name": "臥室2門", "x0": 520, "y0": 372.3, "x1": 593.5, "y1": 372.3, "side": -1, "hinge": "end", "top": 210, "src": "建築圖"},
        {"type": "door", "name": "廚房門（東）", "x0": 375, "y0": 520.8, "x1": 451, "y1": 520.8, "side": 1, "hinge": "end", "top": 210, "src": "LiDAR"},
        {"type": "door", "name": "廚房門（西）", "x0": 253.5, "y0": 520.8, "x1": 335.5, "y1": 520.8, "side": 1, "hinge": "start", "top": 210, "src": "LiDAR"},
    ],
    "v6": COMMON_DOORS + WINDOWS + [
        {"type": "slide", "style": "shoji", "name": "和室障子拉門", "x0": 345, "y0": 372.3, "x1": 593.5, "y1": 372.3, "panels": 6, "top": 262, "src": "LiDAR＋照片"},
        {"type": "tvwall", "name": "和室電視櫃＋木拉門", "x0": 593.4, "y0": 379.8, "x1": 593.4, "y1": 62, "low": 168, "top": 262, "t": 30, "panels": 3, "style": "shoji", "src": "照片＋屋主（電視 100 寬為比例尺）"},
        {"type": "cabinet", "name": "玻璃展示櫃", "x0": 593.4, "y0": 62, "x1": 593.4, "y1": 0, "top": 262, "t": 30, "src": "照片"},
        {"type": "slide", "style": "glass", "name": "廚房霧玻璃拉門（東）", "x0": 375, "y0": 520.8, "x1": 451, "y1": 520.8, "panels": 2, "top": 210, "src": "LiDAR＋照片"},
        {"type": "slide", "style": "glass", "name": "廚房霧玻璃拉門（西）", "x0": 253.5, "y0": 520.8, "x1": 335.5, "y1": 520.8, "panels": 2, "top": 210, "src": "LiDAR＋照片"},
        {"type": "window", "name": "和室窗（推估）", "x0": 440, "y0": -7.5, "x1": 560, "y1": -7.5, "sill": 90, "top": 210, "src": "照片推估"},
        {"type": "window", "name": "浴廁窗", "x0": 59.5, "y0": 365, "x1": 59.5, "y1": 445, "sill": 130, "top": 200, "src": "照片"},
    ],
}

V7_CHANGES = [  # photos 16-22 + owner: 和室 shoji = 3 movable panels; kitchen = one frame, 1 fixed + 1 sliding
    {"type": "slide", "style": "shoji", "name": "和室障子拉門", "x0": 345, "y0": 372.3, "x1": 593.5, "y1": 372.3, "panels": 3, "top": 262, "src": "LiDAR＋照片"},
    {"type": "slide", "style": "glass", "name": "廚房拉門（一固定一活動）", "x0": 253.5, "y0": 520.8, "x1": 451, "y1": 520.8, "panels": 2, "slid": [1], "top": 210, "src": "照片＋屋主"},
    {"type": "door", "name": "廚房後門（往後陽台）", "x0": 59.5, "y0": 640, "x1": 59.5, "y1": 565, "side": -1, "hinge": "start", "top": 205, "src": "照片推估"},
    # balcony railing pushed out: wide tiled ledge on the parapet, windows 35 cm further out, arched glass awning up to the wall top
    {"type": "canopy", "name": "後陽台外推窗＋採光罩", "x0": -82.5, "y0": 295, "x1": -82.5, "y1": 683, "sill": 110, "top": 220, "depth": 35, "out": 1, "src": "照片"},
]
VERSIONS["v7"] = [o for o in VERSIONS["v6"] if not o["name"].startswith(("和室障子", "廚房霧玻璃"))] + V7_CHANGES

# bathroom fixtures (photo 07): basin under the window, toilet to its left (south), shower in the north corner.
# angle pi/2: width runs along +Y; the item's back (+depth side) faces the west wall.
FIXTURES = {
    "v6": [
        {"category": "basin", "name": "洗臉盆", "x": 88, "y": 405, "w": 52, "d": 42, "h": 85},
        {"category": "toilet", "name": "馬桶", "x": 102, "y": 468, "w": 40, "d": 70, "h": 75},
        {"category": "shower", "name": "淋浴區", "x": 117, "y": 342, "w": 90, "d": 100, "h": 200},
    ],
}
# kitchen + back balcony (photos 16-20). angle: 0 = back to the party wall (+Y), pi = back to -Y, +-pi/2 = back to -X/+X
H = math.pi / 2
KITCHEN = [  # owner 12/13: every kitchen piece a separate object; counter along the party wall, stove at the west end
    {"id": "廚房-5", "category": "basecab", "name": "地櫃（西）", "x": 97, "y": 653, "w": 60, "d": 60, "h": 85, "angle": 0},
    {"id": "廚房-6", "category": "stove", "name": "瓦斯爐＋排油煙機", "x": 162, "y": 653, "w": 70, "d": 60, "h": 85, "angle": 0},
    {"id": "廚房-7", "category": "basecab", "name": "地櫃（中）", "x": 229.5, "y": 653, "w": 65, "d": 60, "h": 85, "angle": 0},
    {"id": "廚房-8", "category": "sink", "name": "水槽", "x": 307, "y": 653, "w": 90, "d": 60, "h": 85, "angle": 0},
    {"id": "廚房-9", "category": "basecab", "name": "地櫃（東）", "x": 376, "y": 653, "w": 48, "d": 60, "h": 85, "angle": 0},
    {"id": "廚房-11", "category": "wallcab", "name": "吊櫃（西）", "x": 132, "y": 665.5, "w": 130, "d": 35, "h": 70, "elev": 150, "angle": 0},
    {"id": "廚房-10", "category": "wallcab", "name": "吊櫃（東）", "x": 298.5, "y": 665.5, "w": 203, "d": 35, "h": 70, "elev": 150, "angle": 0},
    {"id": "廚房-2", "category": "fridge", "name": "冰箱", "x": 436, "y": 646, "w": 68, "d": 72, "h": 180, "angle": 0},
    {"id": "廚房-3", "category": "storage", "name": "高櫃／層架", "x": 450, "y": 575, "w": 80, "d": 40, "h": 210, "angle": -H},
    {"id": "廚房-12", "category": "rack", "name": "活動鐵架", "x": 200, "y": 552, "w": 90, "d": 45, "h": 180, "angle": math.pi},
    {"id": "陽台-1", "category": "washer", "name": "滾筒洗衣機", "x": -20, "y": 332, "w": 60, "d": 62, "h": 85, "angle": math.pi},
    {"id": "陽台-3", "category": "heater", "name": "瓦斯熱水器", "x": 30, "y": 307, "w": 40, "d": 22, "h": 60, "elev": 150, "angle": math.pi},
    {"id": "陽台-2", "category": "storage", "name": "層架（電鍋、烤箱）", "x": -55, "y": 602, "w": 80, "d": 40, "h": 120, "angle": H},
    {"id": "陽台-4", "category": "dryrack", "name": "曬衣架", "x": 30, "y": 460, "w": 120, "d": 40, "h": 190, "angle": -H},
]
FIXTURES["v7"] = FIXTURES["v6"]

# scanned "storage" boxes that are really the 和室 built-ins (drawn as openings from v6 on)
BUILTIN_DUPES = {"v6": {"客廳掃描-3", "客廳掃描-8"}, "v7": {"客廳掃描-3", "客廳掃描-8"}}

path, version = sys.argv[1], sys.argv[2]
model = json.load(open(path, encoding="utf-8"))
model["openings"] = [dict({"t": 15}, **o) for o in VERSIONS[version]]
fx = [dict(f, id=f"浴廁-{i + 1}", angle=round(math.pi / 2, 4), source="浴廁照片") for i, f in enumerate(FIXTURES.get(version, []))]
if version >= "v7":
    fx += [dict(f, angle=round(f["angle"], 4), source="照片") for f in KITCHEN]
model["furniture"] = [f for f in model.get("furniture", []) if f.get("source") not in ("浴廁照片", "照片")
                      and f["id"] not in BUILTIN_DUPES.get(version, set())] + fx
json.dump(model, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for o in model["openings"]:
    print(o["type"], o["name"], f"{abs(o['x1'] - o['x0']) + abs(o['y1'] - o['y0']):.0f} cm", o["src"])
for f in fx:
    print("fixture", f["name"])
