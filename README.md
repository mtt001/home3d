# home3d — C戶 室內模型

互動 3D 模型＋平面圖：https://mtt001.github.io/home3d/

- `docs/index.html`：網頁（three.js 3D、SVG 平面圖、面積表）
- `docs/model.json`：幾何資料（房間、牆、尺寸線，單位 cm）
- `tools/export_model.py`：從 Sweet Home 3D 檔（含 Home.xml）匯出 `model.json`

更新：`python3 tools/export_model.py <model.sh3d> docs/model.json <版本>`，commit 後 push。

## 家具

- `tools/export_furniture.py <scan plan.json> docs/model.json <掃描名稱>`：把 OpenPlan3D 掃描到的家具加進 `model.json`（同名稱重跑會取代）。
- 網頁上每件家具是獨立物件：點選、拖曳移動、旋轉、複製、移除，也可以從目錄加入新的（椅子、餐桌、書桌、沙發、床、櫃子、電視櫃、冰箱、魚缸、盆栽）。
- 版面存在瀏覽器 localStorage（每台裝置各自一份）；「匯出版面 JSON」可備份，「匯入」可帶到另一台。
