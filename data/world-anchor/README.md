# Home3D 世界地圖離線資料

維護項目 Home3D 世界座標與路網資料

資料來源 © OpenStreetMap contributors

授權 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)

署名與授權說明 [OpenStreetMap copyright](https://www.openstreetmap.org/copyright)

## 範圍與座標

經度 121.590–121.614、緯度 25.068–25.098。以緯度 25.083
分為南北兩片，南片原始資料再以經度 121.602 分為西、東兩份。
下載範圍可能包含跨界道路及其節點。原始南片整區請求因節點數過多失敗，
沒有使用該回應。

`docs/model.json` 的 `worldOrigin` 與 `docs/walk3d/world.json` 的
`origin` 同為經度 121.6042、緯度 25.0738。世界座標以東為 x、向上為 y、
向南為 z。室內模型使用公分，步行世界使用公尺。

`buildingCore.outdoor.home` 是健行路線在側街的起終點，與
`docs/walk3d/outdoor.js` 的 `home` 相同，並非建物中心或室內入口。
`homePlan` 是建物平面中的對應側街位置。保留既有入口及路線幾何。

## 來源與重建

原始 OSM API 0.6 map 回應的 SHA-256 如下。網址中的 bbox 順序為
西、南、東、北。

| 原檔 | bbox | SHA-256 |
| --- | --- | --- |
| north.osm | 121.590,25.083,121.614,25.098 | `08b603fa6efc1dd427a685b896b94666c67e40c6de78ed0509d68f7cb1340239` |
| southwest.osm | 121.590,25.068,121.602,25.083 | `42cda96d6bca1c8d4ceb8e3d1b5f8b92b48c917ed5a108d1ee407421cc1309bf` |
| southeast.osm | 121.602,25.068,121.614,25.083 | `8789c5870fc8a77d1c67b430e3623030f194c39db6555fdcb4c66e1059dc3862` |

原始請求使用 `https://api.openstreetmap.org/api/0.6/map?bbox=` 加上表中範圍。
下列工具只讀本機檔案，不連線。

```sh
python3 tools/convert_world_anchor.py build --north /local/north.osm \
  --southwest /local/southwest.osm --southeast /local/southeast.osm
python3 tools/convert_world_anchor.py check
```

輸出為 `north.osm.gz`、`south.osm.gz`，雜湊列於 `SHA256SUMS`。
依元素類型與 ID 去重，保留最高版本，版本相同但內容衝突時停止。
保留幾何、版本、時間、授權與地圖標籤，移除貢獻者帳號、變更集、
地址、聯絡、描述及備註等欄位。壓縮時間固定，以利重現。
