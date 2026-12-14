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
    # Photo 2: cabinet run is 285 cm total. Widths sum exactly to 285; preserved object IDs.
    {"id": "廚房-5", "category": "basecab", "name": "地櫃（西）", "x": 130.5, "y": 653, "w": 55, "d": 60, "h": 82, "angle": 0},
    {"id": "廚房-6", "category": "stove", "name": "瓦斯爐＋排油煙機", "x": 188, "y": 653, "w": 60, "d": 60, "h": 82, "angle": 0},
    {"id": "廚房-7", "category": "basecab", "name": "地櫃（中）", "x": 248, "y": 653, "w": 60, "d": 60, "h": 82, "angle": 0},
    {"id": "廚房-8", "category": "sink", "name": "水槽", "x": 314, "y": 653, "w": 72, "d": 60, "h": 82, "angle": 0},
    {"id": "廚房-9", "category": "basecab", "name": "地櫃（東）", "x": 369, "y": 653, "w": 38, "d": 60, "h": 82, "angle": 0},
    {"id": "廚房-11", "category": "wallcab", "name": "吊櫃（西）", "x": 170, "y": 665.5, "w": 100, "d": 35, "h": 62, "elev": 160, "angle": 0},
    {"id": "廚房-10", "category": "wallcab", "name": "吊櫃（東）", "x": 324, "y": 665.5, "w": 128, "d": 35, "h": 62, "elev": 160, "angle": 0},
    # photos 26/27: fridge AND pantry stand against the east wall, fronts facing west
    {"id": "廚房-14", "category": "fridge", "name": "冰箱（法式對開）", "x": 435.5, "y": 647, "w": 60, "d": 80, "h": 180, "angle": H},
    {"id": "廚房-13", "category": "pantry", "name": "咖啡櫃（木作＋開放層）", "x": 449, "y": 570, "w": 84, "d": 50, "h": 85, "angle": H},
    {"id": "廚房-12", "category": "rack", "name": "活動鐵架", "x": 200, "y": 552, "w": 90, "d": 45, "h": 180, "angle": math.pi},
    # back balcony (photos 28-33). north wall face y=295, east wall face x=52, party wall face y=683, parapet face x=-75
    {"id": "陽台-5", "category": "washer", "name": "Toshiba 滾筒洗衣機", "x": -5, "y": 331, "w": 64, "d": 72, "h": 100, "angle": math.pi},
    {"id": "陽台-6", "category": "heater", "name": "櫻花 16L 瓦斯熱水器", "x": 31, "y": 304, "w": 35, "d": 18, "h": 55, "elev": 135, "angle": math.pi},
    {"id": "陽台-8", "category": "gasmeter", "name": "瓦斯錶", "x": -35, "y": 302, "w": 26, "d": 14, "h": 32, "elev": 140, "angle": math.pi},
    {"id": "陽台-9", "category": "wallshelf", "name": "木層板（電動工具）", "x": -30, "y": 306, "w": 80, "d": 22, "h": 3, "elev": 128, "angle": math.pi},
    {"id": "陽台-10", "category": "wallfan", "name": "壁掛循環扇", "x": -58, "y": 306, "w": 32, "d": 22, "h": 32, "elev": 200, "angle": math.pi},
    {"id": "陽台-11", "category": "toolshelf", "name": "工具層板（三層）", "x": 40, "y": 420, "w": 100, "d": 24, "h": 85, "elev": 90, "angle": -H},
    {"id": "陽台-15", "category": "petbed", "name": "狗墊", "x": 36, "y": 395, "w": 70, "d": 32, "h": 25, "angle": -H},
    {"id": "陽台-12", "category": "dryrack", "name": "曬衣桿", "x": -5, "y": 480, "w": 140, "d": 40, "h": 190, "angle": -H},
    {"id": "陽台-13", "category": "vacuums", "name": "Dyson 吸塵器壁掛×2", "x": 10, "y": 673, "w": 60, "d": 20, "h": 120, "elev": 50, "angle": 0},
    {"id": "陽台-14", "category": "duct", "name": "排油煙機風管", "x": -5, "y": 671, "w": 115, "d": 22, "h": 22, "elev": 228, "angle": 0},
    {"id": "陽台-7", "category": "cookrack", "name": "木層架（電鍋、快煮壺、烤箱）", "x": -53, "y": 638, "w": 75, "d": 40, "h": 95, "angle": H},
    # 和室 interior (photos 34/35): room x 345-593.5, y 7.5-365; west wall face x=345, street wall face y=7.5
    {"id": "和室-3", "category": "platform", "name": "木地台", "x": 469, "y": 186, "w": 248, "d": 357, "h": 18, "angle": 0},
    {"id": "和室-1", "category": "wallcab", "name": "吊櫃（6 門）", "x": 367.5, "y": 217, "w": 296, "d": 45, "h": 75, "elev": 200, "angle": H},
    {"id": "和室-2", "category": "windowac", "name": "窗型冷氣", "x": 405, "y": 16, "w": 62, "d": 18, "h": 44, "elev": 172, "angle": math.pi},
    {"id": "和室-4", "category": "futon", "name": "單人床墊", "x": 470, "y": 205, "w": 100, "d": 195, "h": 12, "elev": 18, "angle": 0},
    {"id": "和室-6", "category": "curtain", "name": "窗簾", "x": 500, "y": 14, "w": 150, "d": 6, "h": 135, "elev": 82, "angle": math.pi},
    {"id": "和室-5", "category": "laptray", "name": "小摺疊桌（筆電）", "x": 520, "y": 55, "w": 55, "d": 35, "h": 25, "elev": 18, "angle": math.pi},
]
# defaults that moved or were split: saved layouts drop these ids and pick up the replacements
RETIRED = ["客廳掃描-2", "客廳掃描-6", "客廳掃描-7", "客廳掃描-11", "餐廳-1", "玄關-1", "客廳掃描-1", "客廳掃描-4", "廚房-1", "廚房-2", "廚房-3", "廚房-4", "陽台-1", "陽台-2", "陽台-3", "陽台-4"]
FIXTURES["v7"] = FIXTURES["v6"]

# v8 (photos 36-43): bay window sill at desk height, both bay sides glazed (left side is a casement)
VERSIONS["v8"] = [dict(o, sill=78) if o["name"] == "臥室1凸窗" else o for o in VERSIONS["v7"]] + [
    {"type": "window", "name": "凸窗西側窗", "x0": 74.5, "y0": -66, "x1": 74.5, "y1": 0, "sill": 78, "top": 220, "src": "照片"},
    {"type": "window", "name": "凸窗東側窗", "x0": 251.5, "y0": 0, "x1": 251.5, "y1": -66, "sill": 78, "top": 220, "src": "照片"},
]
VERSIONS["v8"] = [dict(o, hinge="end", style="entry", src="LiDAR＋照片") if o["name"] == "大門" else o for o in VERSIONS["v8"]]  # photo 46: lock on the north side
VERSIONS["v8"] = [dict(o, style="panel", src="LiDAR＋照片") if o["name"] == "浴廁門" else o for o in VERSIONS["v8"]]  # photos 08/14: white arched-panel door
FIXTURES["v8"] = FIXTURES["v7"]
# v9 (photos 07/08/14/16/18/28/32): bathroom mirror/window and balcony tool shelf.
# Window width/height and shelf elevation are photo-scaled estimates; wall location follows plan.
VERSIONS["v9"] = [
    dict(o, y0=369, y1=453, sill=168, top=242, style="aluminum_double", src="照片估算（07、32；牆位依平面）") if o["name"] == "浴廁窗" else
    dict(o, hinge="end", side=1, openAngle=87, src="照片08、14") if o["name"] == "浴廁門" else
    dict(o, x0=59.5, y0=620, x1=59.5, y1=545, hinge="end", side=-1, openAngle=90, style="aluminum", src="照片＋平面；尺寸估算") if o["name"] == "廚房後門（往後陽台）" else o
    for o in VERSIONS["v8"]
]
VERSIONS["v10"] = VERSIONS["v9"]
# Photo 1 calibration: 55 cm table datum; side cabinets rise 92 cm above it.
VERSIONS["v11"] = [
    dict(o, side=1, hinge="end", openAngle=90, style="aluminum",
         src="照片1、3＋平面；尺寸估算") if o["name"] == "廚房後門（往後陽台）" else
    dict(o, tableTop=55, cabinetHeight=92, leftPlatformW=75, leftCabinetW=65,
         nicheW=104, nicheH=72, rightCabinetW=73.8, headerBoardH=20,
         tvW=95, tvH=60, panels=5,
         src="屋主＋照片1；螢幕/凹槽依箭頭") if o["type"] == "tvwall" else
    dict(o, kickHeight=22, threshold=True, src="照片05") if o["type"] == "slide" and o["name"] == "和室障子拉門" else
    dict(o, shelves=5, src="照片1、02、04") if o["type"] == "cabinet" and o["name"] == "玻璃展示櫃" else
    dict(o)
    for o in VERSIONS["v10"]
]
VERSIONS["v12"] = [
    dict(o, style="living_street") if o["name"] == "客廳臨街窗" else o
    for o in VERSIONS["v11"]
]
VERSIONS["v13"] = []
for _opening in VERSIONS["v12"]:
    if _opening["name"] == "客廳臨街窗":
        VERSIONS["v13"].append(dict(_opening, style="living_street", upperBandRatio=1/3, middleRail=10,
                                    src="LiDAR＋照片03、02（revision 2）"))
    elif _opening["type"] == "tvwall" and _opening["name"] == "和室電視櫃＋木拉門":
        VERSIONS["v13"].append(dict(_opening, y1=124, panels=5, src="屋主＋照片1；螢幕/凹槽依箭頭；轉角校正",
            tableTop=55, cabinetHeight=92, leftPlatformW=13, leftCabinetW=65, nicheW=104, nicheH=72,
            rightCabinetW=73.8, headerBoardH=20, tvW=95, tvH=60))
    elif _opening["type"] == "cabinet" and _opening["name"] == "玻璃展示櫃":
        VERSIONS["v13"].append(dict(_opening, y0=124, y1=62, src="照片1、02、04；轉角校正", shelves=5))
    elif _opening["type"] == "slide" and _opening["name"] == "和室障子拉門":
        VERSIONS["v13"].append(dict(_opening, src="照片05", kickHeight=22, threshold=True))
    else:
        VERSIONS["v13"].append(dict(_opening))
VERSIONS["v13"].append({"type":"pier", "name":"客廳高櫃旁白色轉角牆柱",
                        "x0":578.4, "y0":-14.8, "x1":644.2, "y1":46.2,
                        "src":"照片01、02、03、04；實心白牆填滿轉角並接窗側"})
FIXTURES["v9"] = [dict(f, mirrorW=62, mirrorH=63, mirrorY=46.5) if f["category"] == "basin" else f
                   for f in FIXTURES["v8"]]
FIXTURES["v10"] = [dict(f, wallMount=True, faucet=True, basinStyle="oval") if f["category"] == "basin" else f
                    for f in FIXTURES["v9"]]
FIXTURES["v11"] = FIXTURES["v10"]
FIXTURES["v12"] = FIXTURES["v11"]
FIXTURES["v13"] = FIXTURES["v12"]
PHOTO_NOTES_V9 = [
    {"item": "浴廁門", "basis": "照片08、14、22", "note": "南端鉸鏈，向浴廁內開87度；SVG開啟弧與3D門扇採相同角度。"},
    {"item": "鏡子", "basis": "照片07", "note": "鏡面約62×63 cm，底高100、頂高163 cm；估算高度低於窗台168 cm，不遮窗。含薄框與底托。"},
    {"item": "浴廁窗", "basis": "照片07、32", "note": "牆位與後陽台東牆對應；開口寬84 cm（y369–453），窗台168、窗頂242 cm，比例估算；雙扇鋁框，牆段保留窗下牆。"},
    {"item": "後陽台封窗", "basis": "照片16、28", "note": "位於外推邊界；實際分格和弧形採光罩依既有照片近似。"},
    {"item": "工具層架", "basis": "照片32", "note": "靠東牆，層板朝西供人面東觀看；中心y390、寬110 cm，三板離地約76、118、160 cm，背柱貼牆。"},
    {"item": "廚房後門", "basis": "照片18、28", "note": "位於廚房西端 y545–620 cm；北鉸外開90度至後陽台，避開電鍋架；鋁框、橫檔、霧玻璃、把手與門檻。尺寸依平面估算，照片未提供正視量尺；牆段同步切口。"},
]
R1 = math.pi / 2
KITCHEN += [  # 臥室1 (photos 36-43): room x 0-330, y 0-280; door at the east end of the south wall
    {"id": "臥室1-1", "category": "windowac", "name": "LG 窗型冷氣", "x": 9, "y": 42, "w": 70, "d": 18, "h": 42, "elev": 178, "trim": "#f1eee6", "angle": R1},
    {"id": "臥室1-2", "category": "studydesk", "name": "書桌（凸窗）", "x": 163, "y": -36, "w": 125, "d": 50, "h": 76, "angle": math.pi},
    {"id": "臥室1-3", "category": "woodchair", "name": "木椅", "x": 170, "y": 28, "w": 42, "d": 45, "h": 88, "angle": 0},
    {"id": "臥室1-4", "category": "curtain", "name": "凸窗窗簾（西）", "x": 96, "y": -60, "w": 32, "d": 6, "h": 205, "elev": 15, "angle": math.pi},
    {"id": "臥室1-5", "category": "curtain", "name": "凸窗窗簾（東）", "x": 214, "y": -60, "w": 62, "d": 6, "h": 205, "elev": 15, "angle": math.pi},
    {"id": "臥室1-6", "category": "rack", "name": "推車層架", "x": 30, "y": 22, "w": 45, "d": 35, "h": 110, "angle": R1},
    {"id": "臥室1-7", "category": "wardrobe", "name": "滑門衣櫃", "x": 185, "y": 250, "w": 185, "d": 60, "h": 200, "angle": 0},
    {"id": "臥室1-8", "category": "suitcase", "name": "行李箱 ×2", "x": 68, "y": 255, "w": 45, "d": 28, "h": 70, "angle": 0},
    {"id": "臥室1-9", "category": "wirerack", "name": "鐵力士架（西）", "x": 24, "y": 170, "w": 90, "d": 45, "h": 180, "load": "hats", "angle": R1},
    {"id": "臥室1-10", "category": "wirerack", "name": "鐵力士架（東）", "x": 307, "y": 72, "w": 90, "d": 45, "h": 185, "load": "drone", "angle": -R1},
    {"id": "臥室1-11", "category": "garmentrack", "name": "曬衣架（銀）", "x": 262, "y": 82, "w": 100, "d": 45, "h": 160, "angle": -R1},
    {"id": "臥室1-12", "category": "wallshelf", "name": "牆層架（上）", "x": 316, "y": 175, "w": 92, "d": 28, "h": 3, "elev": 205, "load": "rc", "angle": -R1},
    {"id": "臥室1-13", "category": "wallshelf", "name": "牆層架（下）", "x": 316, "y": 165, "w": 110, "d": 28, "h": 3, "elev": 150, "load": "clothes", "angle": -R1},
    {"id": "臥室1-14", "category": "dehumid", "name": "除濕機", "x": 313, "y": 200, "w": 32, "d": 24, "h": 58, "angle": -R1},
    {"id": "臥室1-15", "category": "fan", "name": "立扇", "x": 235, "y": 165, "w": 40, "d": 35, "h": 115, "angle": -R1},
    {"id": "臥室1-16", "category": "cliphanger", "name": "圓形曬衣夾", "x": 310, "y": 200, "w": 40, "d": 40, "h": 40, "elev": 100, "angle": 0},
    {"id": "臥室1-17", "category": "coathooks", "name": "掛鉤（西裝）", "x": 326, "y": 250, "w": 45, "d": 8, "h": 95, "elev": 85, "angle": -R1},
    # 玄關 (photos 44-46): main door on the east wall y 562-641; shoe cabinet runs north-south west of the entry tiles, doors face the entry
    {"id": "玄關-4", "category": "shoecab", "name": "鞋櫃", "x": 846, "y": 590, "w": 95, "d": 45, "h": 105, "angle": R1},
    {"id": "玄關-5", "category": "storebox", "name": "白色收納箱（鞋櫃上）", "x": 850, "y": 612, "w": 48, "d": 34, "h": 40, "elev": 105, "angle": R1},
    # the two dogs in the living room (owner 12/13)
    {"id": "狗-1", "category": "dog", "name": "瑪吉", "coat": "brown", "x": 770, "y": 255, "w": 24, "d": 58, "h": 42, "angle": 2.4},
    {"id": "狗-2", "category": "dog", "name": "沙拉", "coat": "tan", "x": 835, "y": 300, "w": 23, "d": 55, "h": 40, "angle": -2.6},
    # living room (photos 1, 03, 11, 23) — replace the scanned boxes 客廳掃描-2/-6/-7/-11, same spots and angles
    {"id": "客廳-1", "category": "armchair", "name": "扶手椅（格子被）", "x": 785, "y": 100, "w": 71, "d": 77, "h": 80, "angle": 0.73},
    {"id": "客廳-2", "category": "daybed", "name": "沙發床", "x": 896, "y": 163, "w": 98, "d": 191, "h": 60, "angle": 0.0},
    {"id": "客廳-3", "category": "foldchair", "name": "折疊椅＋按摩枕", "x": 820, "y": 218, "w": 44, "d": 53, "h": 90, "angle": 1.79},
    {"id": "客廳-4", "category": "lvtable", "name": "客廳桌", "x": 679, "y": 162, "w": 122, "d": 84, "h": 52, "angle": -1.5708},
    {"id": "客廳-5", "category": "sidetable", "name": "黑色小邊桌", "x": 740, "y": 22, "w": 55, "d": 35, "h": 65, "angle": 0.0},
    # main-door decorations, each its own object on the closed leaf (room face x≈950.5); photo 46
    {"id": "大門-1", "category": "doordeco", "style": "plate", "text": "蔡孟達|Mengta Tsai", "name": "名牌", "x": 950.4, "y": 606, "w": 30, "d": 1, "h": 10, "elev": 176, "angle": -R1},
    {"id": "大門-2", "category": "doordeco", "style": "diamond", "text": "Give me 馬尼!", "name": "菱形貼紙（Give me 馬尼）", "x": 950.4, "y": 606, "w": 26, "d": 1, "h": 26, "elev": 132, "angle": -R1},
    {"id": "大門-3", "category": "doordeco", "style": "couplet", "text": "祥樂豐足", "name": "春聯（祥樂豐足）", "x": 950.4, "y": 603, "w": 25, "d": 1, "h": 52, "elev": 50, "angle": -R1},
    {"id": "大門-4", "category": "doordeco", "style": "couplet", "text": "七喜春來", "name": "春聯（七喜春來）", "x": 950.4, "y": 626, "w": 15, "d": 1, "h": 54, "elev": 88, "angle": -R1},
    {"id": "大門-5", "category": "doordeco", "style": "couplet", "text": "馬祥享運", "name": "春聯（馬祥享運）", "x": 950.4, "y": 626, "w": 14, "d": 1, "h": 42, "elev": 42, "angle": -R1},
    # dining west wall + desk (photos 47-50)
    {"id": "餐廳-6", "category": "hutch", "name": "內建櫃（地櫃＋霧玻璃拉門＋上櫃）", "x": 509, "y": 598, "w": 164, "d": 45, "h": 245, "angle": R1},
    {"id": "餐廳-2", "category": "painting", "name": "向日葵油畫", "x": 488, "y": 575, "w": 30, "d": 2, "h": 40, "elev": 188, "angle": R1},
    {"id": "餐廳-3", "category": "wallclock", "name": "電子鐘", "x": 488, "y": 575, "w": 30, "d": 4, "h": 19, "elev": 166, "angle": R1},
    {"id": "餐廳-4", "category": "mobilecab", "name": "推車層架（木，有小輪子）", "x": 520, "y": 548, "w": 58, "d": 45, "h": 92, "angle": R1},
    {"id": "餐廳-5", "category": "dogstroller", "name": "狗推車", "x": 590, "y": 605, "w": 52, "d": 88, "h": 100, "angle": R1},
    {"id": "書桌-1", "category": "workdesk", "name": "書桌（螢幕×2、筆電、iPad）", "x": 700, "y": 648, "w": 120, "d": 66, "h": 76, "angle": 0},
    {"id": "書桌-2", "category": "wallshelf", "name": "書桌上方層架（WAVESHARE）", "x": 668, "y": 670, "w": 125, "d": 25, "h": 3, "elev": 172, "load": "waveshare", "angle": 0},
    {"id": "書桌-3", "category": "pegboard", "name": "壓克力洞洞板（鑰匙、工具）", "x": 742, "y": 682, "w": 45, "d": 2, "h": 62, "elev": 122, "angle": 0},
    {"id": "書桌-4", "category": "painting", "style": "map", "name": "地圖", "x": 622, "y": 682, "w": 40, "d": 1, "h": 62, "elev": 95, "angle": 0},
    {"id": "玄關-2", "category": "wirerack", "name": "鐵力士架（玄關）", "x": 846, "y": 662, "w": 70, "d": 40, "h": 200, "load": "entry", "angle": 0},
    {"id": "玄關-3", "category": "shoes", "name": "鞋子", "x": 905, "y": 668, "w": 30, "d": 28, "h": 12, "angle": 0},
    {"id": "臥室1-18", "category": "pullup", "name": "引體向上單槓", "x": 310, "y": 276, "w": 78, "d": 30, "h": 6, "elev": 196, "angle": 0},
    # v10: seven photo-matched refinements (photos 1, 18/19/47, 36-43, 11-15/23-25, 44-46, 07, 33).
]
# Apply v9 overrides after the full photo-based furniture catalog has been assembled.
KITCHEN_V9 = [dict(f, x=40, y=390, w=110, elev=76, h=84, angle=-H) if f["id"] == "陽台-11" else f for f in KITCHEN]
KITCHEN_V10 = KITCHEN_V9 + [
    {"id": "客廳-6", "category": "curtain", "name": "臨街窗右側落地窗簾", "x": 849, "y": 6, "w": 112, "d": 7, "h": 205, "elev": 14, "angle": 0},
    {"id": "陽台-16", "category": "washerboard", "name": "洗衣機木工作台", "x": -5, "y": 331, "w": 68, "d": 75, "h": 3, "elev": 101, "angle": math.pi},
]
KITCHEN_V11 = [
    dict(f, x=559, y=552, angle=H) if f["id"] == "餐廳-4" else
    dict(f, x=580, y=615, angle=H) if f["id"] == "餐廳-5" else dict(f)
    for f in KITCHEN_V10
]
# photo-based final kitchen dimensions (kept as separate movable objects with their existing IDs)
KITCHEN_V11 = [dict(f) for f in KITCHEN_V11]
# v11 supplement (photo 06): freestanding U-shaped dog gate with hanging basket, bowls, towel and clip lamp.
KITCHEN_V11 += [
    {"id": "狗食-1", "category": "doggate", "name": "白色U形圍網＋雙琺瑯碗", "x": 510, "y": 470,
     "w": 92, "d": 52, "h": 80, "angle": -math.pi / 2, "source": "照片06估算"},
]
KITCHEN_V12 = [dict(f, h=280, elev=0, style="floral") if f["id"] == "客廳-6" else dict(f) for f in KITCHEN_V11]
KITCHEN_V13 = []
for f in KITCHEN_V12:
    n = dict(f)
    if n["id"] == "臥室1-7": n.update(x=144.5, y=250)
    elif n["id"] == "臥室1-8": n.update(x=25, y=250)
    elif n["id"] == "臥室1-10": n.update(x=317, y=47.5, w=65, d=26, h=170, angle=-R1)
    elif n["id"] == "臥室1-12": n.update(name="東牆木層架（上）", x=317, y=136, w=98, d=26, h=3, elev=207, angle=-R1); n.pop("load",None)
    elif n["id"] == "臥室1-13": n.update(name="東牆木層架（下）", x=317, y=136, w=112, d=26, h=3, elev=151, angle=-R1); n.pop("load",None)
    elif n["id"] == "臥室1-14": n.update(x=291, y=174, angle=-R1)
    elif n["id"] == "臥室1-16": n.update(name="吊桿衣夾與毛巾", x=296, y=150, w=78, d=26, h=72, elev=72, angle=-R1)
    elif n["id"] == "臥室1-17": n.update(x=250, y=250, w=42, d=8, h=90, elev=105, angle=R1, name="衣鉤（西裝）")
    elif n["id"] == "臥室1-18": n.update(x=288, y=232, w=84, d=8, h=6, elev=220, angle=0)
    KITCHEN_V13.append(n)
KITCHEN_V13 += [
    {"id":"臥室1-19","category":"shelfcustom","name":"透明把手展示收納箱","x":317,"y":136,"w":46,"d":26,"h":35,"elev":211,"style":"case","angle":-R1,"source":"照片2、4、5"},
    {"id":"臥室1-20","category":"shelfcustom","name":"摺衣與布品收納","x":317,"y":136,"w":88,"d":25,"h":28,"elev":155,"style":"folds","angle":-R1,"source":"照片4、5"},
    {"id":"臥室1-21","category":"shelfcustom","name":"下方吊桿衣架與毛巾","x":317,"y":136,"w":90,"d":26,"h":77,"elev":73,"style":"hang","angle":-R1,"source":"照片4、5"},
]
# scanned "storage" boxes that are really the 和室 built-ins (drawn as openings from v6 on)
BUILTIN_DUPES = {"v6": {"客廳掃描-3", "客廳掃描-8"}, "v7": {"客廳掃描-3", "客廳掃描-8"}, "v8": {"客廳掃描-1", "客廳掃描-2", "客廳掃描-3", "客廳掃描-4", "客廳掃描-6", "客廳掃描-7", "客廳掃描-8", "客廳掃描-11"}}
BUILTIN_DUPES["v9"] = BUILTIN_DUPES["v8"]
BUILTIN_DUPES["v10"] = BUILTIN_DUPES["v8"]
BUILTIN_DUPES["v11"] = BUILTIN_DUPES["v10"]

path, version = sys.argv[1], sys.argv[2]
model = json.load(open(path, encoding="utf-8"))
input_calibration_notes = list(model.get("calibrationNotes", []))
model["version"] = version
version_number = int(version.removeprefix("v"))
if version_number >= 9:
    # Keep the real wall runs in sync with the bathroom window sill and rear-door opening.
    template = next(w for w in model["walls"] if abs(w["x0"] - 59.5) < 0.1 and abs(w["x1"] - 59.5) < 0.1)
    model["walls"] = [w for w in model["walls"] if not (
        abs(w["x0"] - 59.5) < 0.1 and abs(w["x1"] - 59.5) < 0.1
        and min(w["y0"], w["y1"]) < 698 and max(w["y0"], w["y1"]) > 287.5
    )]
    for y0, y1, h in ((287.5, 369, 280), (369, 453, 168), (453, 545, 280), (620, 698, 280)):
        model["walls"].append(dict(template, x0=59.5, y0=y0, x1=59.5, y1=y1, h=h))
model["openings"] = [dict({"t": 15}, **o) for o in VERSIONS[version]]
if version_number >= 11:
    for opening in model["openings"]:
        if opening["type"] == "tvwall":
            opening.pop("low", None)  # old field was incorrectly interpreted as height from the floor
fx = [dict(f, id=f"浴廁-{i + 1}", angle=round(math.pi / 2, 4), source="浴廁照片") for i, f in enumerate(FIXTURES.get(version, []))]
if version_number >= 7:
    kitchen = KITCHEN_V10 if version_number >= 10 else KITCHEN_V9 if version_number >= 9 else KITCHEN
    if version_number >= 12:
        kitchen = KITCHEN_V12
    elif version_number >= 11:
        kitchen = KITCHEN_V11
    if version_number >= 13: kitchen = KITCHEN_V13
    fx += [dict(f, angle=round(f["angle"], 4), source="照片") for f in kitchen]
    if version_number >= 13:
        bedroom = next((r for r in model.get("rooms", []) if r.get("name") == "臥室1"), None)
        if bedroom:
            bedroom["points"] = [[0,0],[330,0],[330,365],[236.2,365],[236.2,280],[0,280]]
            bedroom["area"] = 10.04
        hallway = next((r for r in model.get("rooms", []) if r.get("name") == "走道"), None)
        if hallway:
            hallway["points"] = [[236.2,379.8],[486.5,379.8],[486.5,513.3],[236.2,513.3]]
            hallway["area"] = 3.34
        # Keep the bedroom/bath partition on its original line, then use only the short return at the relocated door.
        horizontal = [w for w in model["walls"] if abs(w["y0"]-w["y1"])<.1 and
                      (abs(w["y0"]-287.5)<.1 or abs(w["y0"]-372.3)<.1)]
        template = next((w for w in horizontal if w.get("x0", 0) < 0 and w.get("x1", 0) >= 228.7),
                        horizontal[0] if horizontal else {"t":15,"h":280})
        def old_bedroom_door_wall(w):
            return (abs(w["y0"]-w["y1"])<.1 and
                    ((abs(w["y0"]-287.5)<.1 and w["x0"]<0 and w["x1"]>228.7) or
                     (abs(w["y0"]-372.3)<.1 and w["x0"]<0 and w["x1"]>228.7) or
                     (abs(w["y0"]-372.3)<.1 and abs(w["x0"]-228.7)<.1 and abs(w["x1"]-246)<.1) or
                     (abs(w["y0"]-287.5)<.1 and abs(w["x0"]-330)<.1 and abs(w["x1"]-337.5)<.1) or
                     (abs(w["y0"]-372.3)<.1 and abs(w["x0"]-330)<.1 and abs(w["x1"]-337.5)<.1)))
        model["walls"] = [w for w in model["walls"] if not old_bedroom_door_wall(w) and not w.get("r1DoorReturn")]
        model["walls"].append(dict(template,x0=-15,y0=287.5,x1=228.7,y1=287.5))
        model["walls"].append(dict(template,x0=228.7,y0=372.3,x1=246,y1=372.3))
        # The existing x330..345 wall closes the east side; do not recreate an overlapping segment.
        if not any(abs(w["x0"]-330)<.1 and abs(w["x1"]-345)<.1 and abs(w["y0"]-372.3)<.1 and abs(w["y1"]-372.3)<.1 for w in model["walls"]):
            model["walls"].append(dict(template,x0=330,y0=372.3,x1=345,y1=372.3))
        door=next(o for o in model["openings"] if o["name"]=="臥室1門")
        door.update(x0=246,x1=330,y0=372.3,y1=372.3,side=-1,hinge="end",top=210,style="bedroom1",openAngle=90,src="照片1、2＋共同座標")
model["furniture"] = [f for f in model.get("furniture", []) if f.get("source") not in ("浴廁照片", "照片")
                      and f["id"] not in BUILTIN_DUPES.get(version, set())] + fx
if version_number >= 12:
    for item in model["furniture"]:
        if item["id"] == "客廳-6":
            item["style"] = "floral"
if version_number >= 11:
    # Photo 8/9: shift only the still-default scan chair east of the paired cart and stroller.
    scan_chair = next((f for f in model["furniture"] if f["id"] == "客廳掃描-9"), None)
    if scan_chair:
        scan_chair["x"], scan_chair["y"] = 637, 548
if version_number >= 7:
    model["retired"] = RETIRED
if version_number >= 9:
    model["calibrationNotes"] = PHOTO_NOTES_V9
if version_number >= 10:
    # Photo 44: terrazzo entry strip at the door, ending beside the shoe cabinet.
    model["floorFinishes"] = [{
        "name": "玄關磨石子", "color": "#c8c4b8", "aggregate": "#77766e",
        "points": [[870, 552], [945.2, 552], [945.2, 648], [870, 648]],
        "basis": "照片44–46；界線依鞋櫃與木地板交界估算"
    }]
if version_number >= 13:
    model["calibrationNotes"] = PHOTO_NOTES_V9 + [
        {"item":"客廳臨街窗簾與窗框", "basis":"照片1", "note":"窗框採三分格；右側新增落地褶簾與軌道，梁下仍保留冷氣位置。"},
        {"item":"廚房櫃面與五金", "basis":"照片18、19、47", "note":"木紋面板分層並增加金屬把手，保留分段櫃體與現有走道。"},
        {"item":"臥室1凸窗書桌", "basis":"照片36–43", "note":"桌面前緣加柔和弧角，窗台與桌面高度維持接近。"},
        {"item":"和室電視櫃弧形檯面", "basis":"照片11–15、23–25", "note":"既有外凸端改為更順滑的圓弧收邊，障子與低牆高度不變。"},
        {"item":"玄關磨石子地坪", "basis":"照片44–46", "note":"入口至鞋櫃旁增加獨立地面飾片，邊界止於既有通道側，不改房間面積。"},
        {"item":"浴室懸空弧盆與龍頭", "basis":"照片07", "note":"改為薄型弧形盆體、壁掛金屬支架與龍頭，鏡子仍低於窗台。"},
        {"item":"後陽台洗衣機木台", "basis":"照片33", "note":"洗衣機上方木板獨立呈現，與機身頂面微留縫。"},
    ]
if version_number >= 11:
    model["calibrationNotes"] = [n for n in model["calibrationNotes"] if n.get("item") != "廚房後門"]
    model["calibrationNotes"] += [
        {"item":"客廳電視、凹槽與木作玻璃櫃", "basis":"照片1＋屋主尺寸；照片01、02、04", "note":"電視外框95×60 cm（含架）、對角110 cm；桌面離地約55 cm估值。104×72 cm凹槽自桌面起算，上緣為桌面+72；其上20 cm木橫板接到側櫃頂。兩側木框2列×3排霧玻璃櫃均由桌面起，高92 cm（頂高約147 cm），電視腳架落在桌面，螢幕為獨立 tvScreen mesh。左側玻璃櫃寬65 cm，牆端剩約75 cm為低平台；凹槽左緣至右側霧玻璃櫃末端約178 cm。上方紙拉門只從側櫃頂以上開始。最右落地透明高櫃為雙列、約6層，含背板、空腔和可見層板。"},
        {"item":"和室紙門腰板與門檻", "basis":"照片05", "note":"走道旁落地和室障子拉門底部增加22 cm木腰板與橫向分格；地面加木門檻雙凸軌及中間軌槽。此門檻只隨落地拉門，電視牆上方紙門不加地面軌道。深紅木地板保持既有地面。"},
        {"item":"廚具與咖啡櫃", "basis":"照片2、3＋屋主尺寸", "note":"廚具連續長285 cm；地櫃79 cm加檯面3 cm，吊櫃底高160 cm、檯面至吊櫃淨空約77–78 cm。20 cm地磚作比例參考。咖啡櫃高85、深50 cm，與冰箱並列；各櫃沿原牆分段排布並保留原ID。"},
        {"item":"冰箱尺寸估值", "basis":"照片2、3＋屋主箭頭", "note":"正面寬採60 cm，側深採80 cm，機身高沿既有估值180 cm。照片3的80 cm箭頭沿可見機身前後方向跨過側面，60 cm箭頭落在門框/側板相接的局部投影，並非完整側深的正投影；故以80 cm作整機深度估值、60 cm作正面寬，另保留側向60標記的歧義。依原東側牆位佈置後，60×80 cm footprint 與285 cm廚具及85×50 cm咖啡櫃不重疊。"},
        {"item":"廚房後門開啟方向與鋁門", "basis":"照片1、3", "note":"北端 y545 鉸鏈，門片向廚房東側內開90度；洞口估75 cm（y545–620），扣除兩側框後3D門片與平面開啟弧同為71 cm有效長度。窄鋁框、約六成灰霧玻璃、下部直溝鋁板與中橫檔接縫相連；雙面球鎖與鎖座中心離地約87.5 cm、靠近橫檔，開啟時走道面仍可見，另有明鉸鏈與門檻。修正先前錯誤的向西外開註記。"},
        {"item":"狗食圍網與配件（狗食-1）", "basis":"照片06＋平面估算", "note":"既有狗食-1擴為92×52×80 cm U形圍網，約5 cm白色方格；沿用中心、角度與ID。加掛網籃、白/米白長方琺瑯碗（端把手）、米色毛巾及左側夾燈。舊預設只更新高度與造型；自訂位置/角度、隱藏與刪除狀態保留。"},
        {"item":"廚房櫃、爐具、排油煙機與冰箱", "basis":"照片2、3、6", "note":"木櫃黑色圓鈕、抽屜分縫、深色檯面、雙口爐與旋鈕、弧斜罩雙濾網、水槽龍頭、白磁磚和壁掛瀝水架；冰箱正面向西，以無字紅色菱形/長飾片及少量抽象磁鐵呈現，頂部紙箱不含可讀字樣或人像。細節為照片比例估算。"},
        {"item":"餐廳活動櫃、狗推車與折疊椅", "basis":"照片8、9", "note":"從內建櫃往東看依序為餐廳-4活動櫃 (x559,y552)、餐廳-5狗推車 (x580,y615)、客廳掃描-9黑色折疊椅 (x637,y548)；三者朝向/原角度保留，折疊椅位於較東側前方。三件間淨距經有向矩形核驗，與內建櫃及書桌不相交。活動櫃亮綠箱、開放層、藍雙抽、小輪；推車粉米布籃、黑色內襯開口、黑骨架、棕色弧把、下網籃與輪組均已建模。"},
        {"item":"椅子坐墊", "basis":"照片7、8與掃描-5、-9", "note":"沿用客廳掃描-9黑色X折疊椅與客廳掃描-5書桌木椅；前者灰色圓窩墊，後者深藍花紋坐墊。掃描-9僅在未移動、未旋轉且可見時由舊預設遷移至 x637、y548；自訂位置、角度、隱藏與刪除狀態保留。掃描-5維持原位，未新增或改動全屋通用椅子。"},
    ]
if version_number >= 12:
    model["calibrationNotes"] += [{
        "item":"客廳臨街窗與窗外景觀",
        "basis":"窗外景觀2026-12照片01–05；revision 2 照片02、03",
        "note":"沿用LiDAR 248 cm窗寬（x659.2–907.4），距客廳右角約38 cm；窗台90、窗頂220 cm，下方保留90 cm白牆。下段兩扇推拉窗，上段約占窗高1/3並分兩格，中間10 cm厚鋁橫框；左下霧玻璃、右下透明。百葉依照片視為抬起；窗框、橫框、大梁、百葉與右上分離式室內機按同一牆高比例連動顯示，70%可見，100%呈現實際模型尺寸。大梁寬248、高36 cm，梁底與窗頂同高，前臉較窗面入室36 cm；室內機背面底邊中心距窗中右73、窗頂上3、窗面內36 cm，均依照片估值。右側天花到地花布簾、外側方格花台欄杆與綠盆保留。可用「門窗」開關切換門窗構件以查看模型。窗外以低模庭院、三株樹和四棟立體街景呈現，樓層落差約11–12 m。"
    }]
if version_number < 10:
    model.pop("floorFinishes", None)
if version_number >= 13:
    # Keep DIMS calibration notes authored on the source model while refreshing generated notes.
    prior = {n.get("item"): n for n in input_calibration_notes if n.get("item")}
    generated = model.get("calibrationNotes", [])
    merged = []
    seen = set()
    for note in generated:
        item = note.get("item")
        merged.append(note if item == "客廳臨街窗與窗外景觀" else prior.get(item, note))
        if item:
            seen.add(item)
    merged.extend(n for n in input_calibration_notes if n.get("item") not in seen)
    for note in merged:
        if note.get("item") == "客廳電視、凹槽與木作玻璃櫃":
            note["note"] = "電視外框95×60 cm（含架）、對角110 cm；桌面離地約55 cm估值。104×72 cm凹槽自桌面起算，上緣為桌面+72；其上20 cm木橫板接到側櫃頂。兩側木框2列×3排霧玻璃櫃均由桌面起，高92 cm（頂高約147 cm），電視腳架落在桌面，螢幕為獨立 tvScreen mesh；弧形檯面深26 cm，避開客廳桌並保留約3 cm平面淨距。轉角校正後低平台寬13 cm、左玻璃櫃65 cm、凹槽104 cm、右玻璃櫃73.8 cm，總長255.8 cm；上方紙拉門只從側櫃頂以上開始。最右落地透明高櫃沿可見面接右櫃，位於y=62..124，寬62 cm、雙列約6層；高櫃旁為實心白色轉角牆柱，平面x=578.4..644.2、y=-14.8..46.2，隨牆高調整並連續接窗側與高櫃端，取代多餘木塊。高櫃玻璃按木框淨空尺寸並嵌入約0.5 cm，不留橫框漏縫。"
    model["calibrationNotes"] = merged
json.dump(model, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for o in model["openings"]:
    print(o["type"], o["name"], f"{abs(o['x1'] - o['x0']) + abs(o['y1'] - o['y0']):.0f} cm", o["src"])
for f in fx:
    print("fixture", f["name"])
