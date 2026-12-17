export function captureLight(date,minute,sky,lamp,reading){
  return {date,minute,sky,lamp,reading:reading?{...reading}:null};
}
export function comparisonControls(panel,capture,apply){
  const box=document.createElement('details');
  box.innerHTML='<summary style="padding:8px 0;cursor:pointer">同視角比較採光</summary>';
  for(const key of ['甲','乙']){
    const save=document.createElement('button'),view=document.createElement('button');
    save.textContent='記錄'+key;view.textContent='尚未記錄';view.disabled=true;
    view.style.margin='3px';view.style.fontSize='14px';
    let sample;
    save.onclick=()=>{
      const value=capture();if(!value.date)return;
      sample=value;
      const hhmm=[Math.floor(value.minute/60),value.minute%60].map(n=>String(n).padStart(2,'0')).join(':');
      view.textContent=key+' '+value.date.slice(5)+' '+hhmm+' '+({rain:'雨',overcast:'陰',cloudy:'多雲',sunny:'晴'})[value.sky]+(value.lamp?' 💡':'');
      view.disabled=false;
    };
    view.onclick=()=>apply(sample);
    box.append(save,view,document.createElement('br'));
  }
  panel.append(box);
}
