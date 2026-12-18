# Home3D 電梯與樓梯散步連續性核對

2026-12-18 · 基線 ae445fc · review/living-lift-stairs-smooth · 本機 Chromium 1376 × 1032

## 路線 1 全程前後對照

數字為修改前 → 修改後，異常按更新次數計算，同一問題連續數幀會分別計數。每趟均從家出發走完回家，電梯版 2671.19 秒，樓梯版 2679.59 秒。

|路徑|取樣點合計|瑪吉跳位|莎拉跳位|鏡頭跳位|牽繩穿門|
|---|---:|---:|---:|---:|---:|
|電梯1×|222845 → 221714|72 → 0|52 → 0|21 → 0|6 → 0|
|電梯5×|260459 → 258999|56 → 0|46 → 0|22 → 0|6 → 0|
|樓梯1×|223831 → 222718|75 → 0|48 → 0|22 → 0|6 → 0|
|樓梯5×|261448 → 259981|55 → 0|45 → 0|24 → 0|6 → 0|

主人跳位、路程停滯、角色或鏡頭中心進入碰撞盒、鏡頭到主人胸部的視線遭碰撞盒遮擋、牽繩脫離皆為 0 → 0。

## 修正與時間點

- 跟隨鏡頭切換構圖時，按旅程秒數限制位移，手動轉視角和拖曳時間軸保留直接定位。定位圈距鏡頭不到 1.8 m 時隱藏，避免電梯近拍被黃圈遮蓋。
- 兩隻狗在戶外避障、回程庭院和解繩時限制單步位移，另限制橋面與地形取樣切換時的垂直速度。回程先將狗引到開門後的通行側，讓牽繩避開門片。
- 以下列出修改前各類首次發生的旅程秒數。jump1、2、3 依序為瑪吉、莎拉與鏡頭。rope 為牽繩與大廳門片相交。

- 電梯1×　jump3 indoor-walk 1.1 s、jump3 leash-attach 2.6 s、jump2 outdoor-route 61.5 s、jump3 outdoor-route 194.7 s、jump1 outdoor-route 200.1 s、rope lobby door leaf (open) 2638.2 s、jump3 entry-close 2664.4 s、jump1 leash-release 2665.2 s、jump2 leash-release 2665.2 s
- 電梯5×　jump3 indoor-walk 1.083 s、jump3 leash-attach 2.583 s、jump2 outdoor-route 61.583 s、jump3 outdoor-route 194.667 s、jump1 outdoor-route 229.417 s、rope lobby door leaf (open) 2638.25 s、jump3 entry-close 2664.417 s、jump1 leash-release 2665.25 s、jump2 leash-release 2665.25 s
- 樓梯1×　jump3 indoor-walk 1.1 s、jump3 leash-attach 2.6 s、jump2 outdoor-route 66.1 s、jump3 outdoor-route 199.3 s、jump1 outdoor-route 204.9 s、rope lobby door leaf (open) 2642.8 s、jump3 entry-close 2672.8 s、jump1 leash-release 2673.6 s
- 樓梯5×　jump3 indoor-walk 1.083 s、jump3 leash-attach 2.583 s、jump2 outdoor-route 66.167 s、jump3 outdoor-route 199.25 s、jump1 outdoor-route 234 s、rope lobby door leaf (open) 2642.917 s、jump3 entry-close 2672.833 s、jump1 leash-release 2673.667 s

## 測量方式與限制

用本機測試副本等待人物模型載入，批次推進實際 journey_player，1× 採 0.1 秒低幀率壓力步長、5× 採 1/60 秒實時步長。兩者的旅程步長分別為 100 和 83.33 ms。每次更新都以 journey_sample.mjs 在主人、雙狗和鏡頭前後座標間線性內插，點距至多 10 cm。跳位門檻依序為每次更新 65、90、90、130 cm。連續移動狀態超過六次更新路程無增量視為停滯。已接上的牽繩逐段核對管線中心及與背帶的端點誤差，容許 0.2 cm。

碰撞及遮擋只測大樓和庭院現有的導航碰撞盒。戶外仍測位移、進度及繩端，未逐三角形檢查街景，也不涵蓋所有肢體或透明材質。這是模擬檢查，並非 iPad 實機幀率或每一幀的視覺保證。

