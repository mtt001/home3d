# home3d — C戶 室內模型

互動 3D 模型＋平面圖：https://mtt001.github.io/home3d/

- `docs/index.html`：網頁（three.js 3D、SVG 平面圖、面積表）
- `docs/model.json`：幾何資料（房間、牆、尺寸線，單位 cm）
- `tools/export_model.py`：從 Sweet Home 3D 檔（含 Home.xml）匯出 `model.json`

更新：`python3 tools/export_model.py <model.sh3d> docs/model.json <版本>`，commit 後 push。
