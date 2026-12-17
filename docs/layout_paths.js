import * as navigation from './fpv_nav.js';
import * as routing from './fpv_map_path.js';

// Keep destinations fixed even when a plan moves the furniture out of the way.
export const paths=[
  ['主人散步 · 玄關到沙發旁',914,538,800,277],
  ['主人散步 · 餐區到窗前',680,490,718,76],
  ['狗狗來回撿球 · 客廳',800,277,650,340,true],
];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function measure(M,items,[,x,y,gx,gy,back]){
  const nav=navigation.createNav?.(M,()=>items);
  if(!nav||!routing.findMapPath)throw Error('請重新載入網站以取得導航工具');
  const start={x,y},end={x:gx,y:gy};
  const blocked=(reason,point)=>({reason,point,line:[]});
  if(!nav.free(x,y))return blocked('起點被擋住',start);
  if(!nav.free(gx,gy))return blocked('終點被擋住',end);
  const route=routing.findMapPath?.(nav,start,end,M);
  if(!route?.length||distance(route.at(-1),end)>1){
    // Show the first obstruction on the direct sightline, never snap into a different room.
    const n=Math.ceil(distance(start,end)/2);
    for(let i=1;i<=n;i++){
      const p={x:x+(gx-x)*i/n,y:y+(gy-y)*i/n};
      if(!nav.free(p.x,p.y))return blocked('無法通行 · 圈出直線首個障礙',p);
    }
    return blocked('沒有可通行路線',end);
  }
  const line=[start,...route];
  let length=0,radius=64,point=start;
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],d=distance(a,b);
    if(!d)continue;
    length+=d;
    const dx=(b.x-a.x)/d,dy=(b.y-a.y)/d;
    // Largest centred corridor normal to the segment, including the FPV collision radius.
    for(let s=0;s<=d;s+=4){
      const px=a.x+s*dx,py=a.y+s*dy;
      for(let r=2;r<=radius;r+=2){
        if(!nav.free(px-r*dy,py+r*dx)||!nav.free(px+r*dy,py-r*dx)){
          radius=r-2;point={x:px,y:py};break;
        }
      }
    }
  }
  if(back)line.push(...line.slice(0,-1).reverse());
  return {line,length:length*(back?2:1),width:2*(13+radius),point};
}

export function openPaths(M,current,saved){
  const options=[{name:'目前配置',furniture:current},{name:'原始配置',furniture:M.furniture},...saved.filter(Boolean)];
  const modal=document.createElement('dialog');
  modal.setAttribute('aria-label','動線比較');
  modal.style.cssText='width:min(92vw,740px);max-height:90dvh;box-sizing:border-box;border:none;border-radius:18px;padding:16px;color:#233347;overflow:auto';
  modal.innerHTML=`<style>.paths-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}.paths-row select{min-width:0;flex:1;height:44px;background:white;color:inherit;border:1px solid #cad4df;border-radius:10px;font:inherit}.paths-row button{min-height:44px}</style>
    <div class="paths-row"><strong style="flex:1">動線比較</strong><button data-run>重走</button><button data-close>關閉</button></div>
    <div class="paths-row"><select aria-label="選擇路線"></select></div>
    <div class="paths-row"><b style="color:#1258b0">甲</b><select aria-label="甲方案"></select><b style="color:#a64611">乙</b><select aria-label="乙方案"></select></div>
    <canvas style="width:100%;max-height:46dvh;object-fit:contain;background:#f6f7f9;border-radius:10px" width="1060" height="1300" aria-label="兩方案動線疊圖"></canvas>
    <div role="status" style="line-height:1.65"></div>
    <small>圓點為起點，方框為終點，紅圈為卡點。淨寬為推估，依人與狗的 13 cm 碰撞半徑，每 4 cm 取樣兩側較窄距離的兩倍。比較不會移動家具。</small>`;
  const [mode,a,b]=modal.querySelectorAll('select');
  paths.forEach(([name],i)=>mode.add(new Option(name,String(i))));
  for(const sel of [a,b])options.forEach(({name},i)=>sel.add(new Option(name,String(i))));
  b.selectedIndex=options.length>2?2:1;
  const ctx=modal.querySelector('canvas').getContext('2d');
  const status=modal.querySelector('[role=status]');
  let frame;
  function render(replay=false){
    cancelAnimationFrame(frame);
    const spec=paths[mode.selectedIndex];
    const plans=[a,b].map(s=>options[s.selectedIndex].furniture);
    const reports=plans.map(items=>measure(M,items,spec));
    ctx.resetTransform();ctx.clearRect(0,0,1060,1300);
    const coords=[...reports.flatMap(r=>r.line),{x:spec[1],y:spec[2]},{x:spec[3],y:spec[4]}];
    const x=Math.min(...coords.map(p=>p.x)),y=Math.min(...coords.map(p=>p.y));
    const w=Math.max(...coords.map(p=>p.x))-x+160,h=Math.max(...coords.map(p=>p.y))-y+160;
    const scale=Math.min(1060/w,1300/h);
    ctx.translate(530,650);ctx.scale(scale,scale);ctx.translate(80-x-w/2,80-y-h/2);
    ctx.lineCap='round';
    for(const wall of M.walls){
      ctx.strokeStyle='#87929e';ctx.lineWidth=wall.t||8;
      ctx.beginPath();ctx.moveTo(wall.x0,wall.y0);ctx.lineTo(wall.x1,wall.y1);ctx.stroke();
    }
    status.replaceChildren();
    const colors=['#1258b0','#a64611'];
    plans.forEach((items,i)=>{
      ctx.fillStyle=i?'#e87b232e':'#2877ba2b';
      for(const f of items){
        if(f.elev>0||f.h<24||f.hidden||f.visible===false||f.category==='dog')continue;
        ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.angle||0);
        ctx.fillRect(-f.w/2,-f.d/2,f.w,f.d);ctx.restore();
      }
    });
    reports.forEach(({line,length,width,reason,point},i)=>{
      const row=document.createElement('div');row.style.color=colors[i];
      row.textContent=(i?'乙 ┄  ':'甲 ━  ')+(reason||((length/100).toFixed(2)+' m · 最窄約 '+width+' cm'+(width===154?' 以上':'')));
      status.append(row);
      ctx.strokeStyle=colors[i];ctx.lineWidth=i?3:6;ctx.setLineDash(i?[8,6]:[]);
      ctx.beginPath();line.forEach(p=>ctx.lineTo(p.x,p.y));ctx.stroke();ctx.setLineDash([]);
      ctx.strokeStyle='#bf2f36';ctx.lineWidth=2;ctx.beginPath();ctx.arc(point.x,point.y,i?10:13,0,2*Math.PI);ctx.stroke();
    });
    ctx.fillStyle='#233347';ctx.beginPath();ctx.arc(spec[1],spec[2],5,0,2*Math.PI);ctx.fill();
    ctx.fillRect(spec[3]-5,spec[4]-5,10,10);
    if(!replay)return;
    const snapshot=ctx.getImageData(0,0,1060,1300),start=performance.now();
    const animate=now=>{
      ctx.putImageData(snapshot,0,0);
      const walked=(now-start)*.095;
      reports.forEach(({line},i)=>{
        let remaining=walked;
        for(let j=1;j<line.length;j++){
          const p=line[j-1],q=line[j],d=distance(p,q);
          if(remaining>d&&j<line.length-1){remaining-=d;continue}
          const t=Math.min(1,remaining/(d||1));
          ctx.fillStyle=colors[i];ctx.beginPath();
          ctx.arc(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t,i?5:9,0,Math.PI*2);ctx.fill();
          break;
        }
      });
      if(reports.some(r=>r.length>walked))frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);
  }
  modal.onchange=()=>render();
  modal.querySelector('[data-run]').onclick=()=>render(true);
  modal.querySelector('[data-close]').onclick=()=>modal.close();
  modal.onclose=()=>{cancelAnimationFrame(frame);modal.remove()};
  render();document.body.append(modal);modal.showModal();
}
