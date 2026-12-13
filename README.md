# home3d — C戶 室內模型

互動 3D 模型＋平面圖：https://mtt001.github.io/home3d/

- `docs/index.html`：網頁（three.js 3D、SVG 平面圖、面積表）
- `docs/model.json`：幾何資料（房間、牆、尺寸線，單位 cm）
- `tools/export_model.py`：從 Sweet Home 3D 檔（含 Home.xml）匯出 `model.json`

正式版本為網頁：`tools/export_openings.py` 產生 `docs/model.json`，由 `docs/index.html` 呈現；`.sh3d` v8 僅存檔，不再回寫或製作 `gen_sh3d_v9`。

## 家具

- `tools/export_furniture.py <scan plan.json> docs/model.json <掃描名稱>`：把 OpenPlan3D 掃描到的家具加進 `model.json`（同名稱重跑會取代）。
- 網頁上每件家具是獨立物件：點選、拖曳移動、旋轉、複製、移除，也可以從目錄加入新的（椅子、餐桌、書桌、沙發、床、櫃子、電視櫃、冰箱、魚缸、盆栽）。
- 版面存在瀏覽器 localStorage（每台裝置各自一份）；「匯出版面 JSON」可備份，「匯入」可帶到另一台。

## 門窗

- `tools/export_openings.py docs/model.json v6`：把該版本的門窗、拉門、和室隔間（電視櫃＋障子、玻璃展示櫃）和浴廁設備寫進 `model.json`。
- 3D：門片（開 70°）、門框、門楣；窗框、玻璃、窗楣，會跟著牆高滑桿調整。平面圖：門的開啟弧線、窗的三線符號。
- 家具清單有「↶ 復原」（也可按 ⌘Z）和「放回」：可以單獨恢復誤刪的掃描家具。

## 更新流程（v7，歷史流程僅供查閱）

```
python3 ../明湖經典4F-C戶/工具/gen_sh3d_v8.py ../明湖經典4F-C戶/明湖經典4F-C戶_v7.sh3d   # 不會覆蓋舊檔
python3 tools/export_model.py ../明湖經典4F-C戶/明湖經典4F-C戶_v8.sh3d docs/model.json v8
python3 tools/export_furniture.py ../明湖經典4F-C戶/LiDAR掃描/openplan3d_20261213/plan.json docs/model.json 客廳掃描
python3 tools/export_openings.py docs/model.json v8
```

## 實景掃描（Gaussian Splat）
- `docs/scan.html`：用 Spark 2.4（three.js 0.180）讀 `docs/scan/jinhu.spz`（Scaniverse 匯出的 SPZ，39 萬個 splat，原檔備份於 `~/3D建模/參考資料/Scaniverse掃描/`）。
- 新掃描：匯出 SPZ → 放進 `docs/scan/`，在 scan.html 改檔名。
