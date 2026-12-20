// Compare at full precision before presentation rounding.
export const threshold=.05;
export function measure(points){
  return Math.abs(points.reduce((sum,[x,y],i)=>{
    const [u,v]=points[(i+1)%points.length];
    return sum+x*v-y*u;
  },0))/20000;
}
export function breakdown(rooms){
  const rows=rooms.map(r=>({...r,measured:measure(r.points)}));
  rows.push({name:'合計（不含牆）',
    area:rows.reduce((s,r)=>s+r.area,0),
    measured:rows.reduce((s,r)=>s+r.measured,0)});
  return rows.map(r=>{
    const delta=r.measured-r.area;
    return {...r,delta,warning:Math.abs(delta)>threshold+1e-10};
  });
}
export function renderAreas(table,rooms,scanned,ping){
  breakdown(rooms).forEach((r,i)=>{
    const total=!r.points, scan=scanned.has(r.name);
    const basis=total?'各房間分別取至小數兩位後加總':scan?'LiDAR 校正的模型輪廓':'建築圖轉繪的模型輪廓';
    const method=total?'各房未捨入面積加總':r.points.length+' 個頂點，以鞋帶公式算出 cm² 再除以 10,000';
    const id='area-basis-'+i;
    table.insertAdjacentHTML('beforeend',`<tr class="${r.warning?'area-warning':''}">
      <td colspan="4"><button type="button" aria-expanded="false" aria-controls="${id}">
        <span>${total?'':`<span class="sw" style="background:${r.color}"></span>`}${r.name}${r.warning?' ⚠ 差異超標':''}</span>
        <span>${total?'加總':scan?'LiDAR':'建築圖'}</span><span>${r.area.toFixed(2)}</span><span>${ping(r.area)}</span>
      </button></td></tr>
      <tr hidden id="${id}"><td colspan="4">
        <b>來源</b>　${basis}。未提供獨立權狀或官方面積，無法計算權狀差額。<br>
        <b>測量</b>　${method}，得 ${r.measured.toFixed(5)} m²。<br>
        <b>推估</b>　表列值依模型輪廓估算，受隔間位置與取位影響。坪數以表列 m² ÷ 3.305785 換算。<br>
        <b>差異</b>　模型重算減表列值為 ${r.delta>=0?'+':''}${r.delta.toFixed(5)} m²，絕對值超過 ${threshold} m² 標示警告。
      </td></tr>`);
    const detail=table.lastElementChild;
    const button=detail.previousElementSibling.querySelector('button');
    button.onclick=()=>{
      detail.hidden=!detail.hidden;
      button.setAttribute('aria-expanded',String(!detail.hidden));
    };
  });
}
