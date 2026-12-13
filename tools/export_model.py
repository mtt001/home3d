"""Export a Sweet Home 3D (.sh3d with Home.xml) to docs/model.json for the web page.

Usage: python3 tools/export_model.py <model.sh3d> docs/model.json <version label>
Only geometry is exported (rooms, walls, dimension lines) - no address or photos.
"""
import json
import sys
import zipfile
import xml.etree.ElementTree as ET

src, dest, label = sys.argv[1], sys.argv[2], sys.argv[3]
home = ET.fromstring(zipfile.ZipFile(src).read("Home.xml"))


def num(e, k, d=0.0):
    v = e.get(k)
    return float(v) if v is not None else d


rooms = []
for r in home.iter("room"):
    pts = [[num(p, "x"), num(p, "y")] for p in r.iter("point")]
    a = abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]))) / 2 / 1e4
    col = r.get("floorColor", "FFDDDDDD")[-6:]
    rooms.append({"name": r.get("name", ""), "points": pts, "area": round(a, 2), "color": "#" + col})

walls = [{"x0": num(w, "xStart"), "y0": num(w, "yStart"), "x1": num(w, "xEnd"), "y1": num(w, "yEnd"),
          "t": num(w, "thickness", 15), "h": num(w, "height", num(home, "wallHeight", 280))}
         for w in home.iter("wall")]
dims = [{"x0": num(d, "xStart"), "y0": num(d, "yStart"), "x1": num(d, "xEnd"), "y1": num(d, "yEnd")}
        for d in home.iter("dimensionLine")]

json.dump({"version": label, "units": "cm", "wallHeight": num(home, "wallHeight", 280),
           "rooms": rooms, "walls": walls, "dims": dims},
          open(dest, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(dest, len(rooms), "rooms", len(walls), "walls", len(dims), "dims")
