"""Bundle the local Three.js distribution and posed meshes into an offline viewer."""
from pathlib import Path
import sys
src,three,out=map(Path,sys.argv[1:])
data=src.read_text()
js=(three/'build/three.min.js').read_text()
license=(three/'LICENSE').read_text()
html='''<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>HOME3D 手部比較</title><style>
*{box-sizing:border-box}body{margin:0;background:#edf1f5;color:#182b40;font:16px system-ui,sans-serif}header{padding:16px 20px}h1{font-size:23px;margin:0 0 8px}p{margin:5px 0}nav{display:flex;flex-wrap:wrap;gap:8px;padding:10px 20px}button{font:inherit;padding:9px 14px;border:1px solid #a4b2c1;background:white;border-radius:9px;color:inherit}button[aria-pressed=true]{background:#234c70;color:white}.labels{display:flex;text-align:center;font-weight:600}.labels span{width:50%;padding:10px}#stage{height:60vh;min-height:280px;touch-action:none;position:relative;background:#e2e9f1}canvas{display:block;width:100%;height:100%}#stage:after{content:"";position:absolute;left:50%;top:0;bottom:0;border-left:1px solid #b4c2cf;pointer-events:none}footer{padding:14px 20px;color:#45617b}
</style><header><h1>HOME3D · 手部比較</h1><p>拖曳任一側同步旋轉。雙指或滾輪縮放。</p></header>
<nav id="poses"></nav><div class="labels"><span>左手 three.js</span><span>右手 Blender</span></div><div id="stage"></div>
<footer>兩側使用相同光線、比例與鏡頭。姿勢為手指屈曲示意，接觸物件未顯示。</footer>
<script>window.addEventListener("error",e=>{document.body.insertAdjacentHTML("afterbegin","<pre style=background:white;color:red id=error></pre>");document.getElementById("error").textContent=e.message});</script><script>/* LICENSE */</script><script>THREECODE</script><script>
const data=DATA;
const stage=document.getElementById('stage'), nav=document.getElementById('poses');
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');stage.appendChild(canvas);
let pose=0,az=-.32,el=-.28,zoom=1;
const camera=new THREE.OrthographicCamera();
const hands=data.hands.map((hand,h)=>({faces:hand.faces,nails:hand.kind,points:[]}));
function select(i){pose=i;hands.forEach((hand,h)=>{
 hand.points=data.hands[h].frames[i].map(v=>new THREE.Vector3(v[0]*(h===0?-1:1),v[1],v[2]));
 });Array.from(nav.children).forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));draw();}
data.poses.slice(0,5).forEach((name,i)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>select(i);nav.appendChild(b)});
const light=new THREE.Vector3(-.45,.8,-1).normalize();
function draw(){
 const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
 const d=Math.min(devicePixelRatio||1,2);canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);
 const half=w/2,aspect=half/h,radius=Math.max(.34,.24/aspect)/zoom;
 camera.left=-radius*aspect;camera.right=radius*aspect;camera.top=radius;camera.bottom=-radius;camera.near=.01;camera.far=20;camera.updateProjectionMatrix();
 camera.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)).multiplyScalar(2).add(new THREE.Vector3(0,.21,0));
 camera.lookAt(0,.21,0);camera.updateMatrixWorld(true);
 hands.forEach((hand,side)=>{
 ctx.save();ctx.beginPath();ctx.rect(side*half,0,half,h);ctx.clip();
 const p=hand.points,projected=p.map(v=>v.clone().project(camera));
 const view=p.map(v=>v.clone().applyMatrix4(camera.matrixWorldInverse).z);
 const faces=hand.faces.map((f,i)=>({f,i,z:(view[f[0]]+view[f[1]]+view[f[2]])/3})).sort((a,b)=>a.z-b.z);
 for(const {f,i} of faces){
  const n=new THREE.Vector3().subVectors(p[f[1]],p[f[0]]).cross(new THREE.Vector3().subVectors(p[f[2]],p[f[0]])).normalize();
  const shade=.46+.54*Math.abs(n.dot(light)),base=hand.nails[i]===2?[229,184,162]:hand.nails[i]===1?[194,181,157]:[217,170,139];
  ctx.fillStyle='rgb('+base.map(c=>Math.round(c*shade)).join(',')+')';ctx.beginPath();
  f.forEach((k,j)=>{const q=projected[k],x=side*half+(q.x+1)*half/2,y=(1-q.y)*h/2;if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
  ctx.closePath();ctx.fill();
 }
 ctx.restore();
 });
}
const pointers=new Map();let dist=0;
stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);dist=0};
stage.onpointermove=e=>{if(!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(pointers.size===2){const [a,b]=Array.from(pointers.values()),d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(dist)zoom=Math.max(.5,Math.min(3,zoom*d/dist));dist=d}
 else{az+=(e.clientX-old[0])*.009;el=Math.max(-1.5,Math.min(1.5,el+(e.clientY-old[1])*.009))}draw()};
stage.onpointerup=stage.onpointercancel=e=>{pointers.delete(e.pointerId);dist=0};
stage.onwheel=e=>{e.preventDefault();zoom=Math.max(.5,Math.min(3,zoom*Math.exp(-e.deltaY*.001)));draw()};
window.addEventListener('resize',draw);select(0);
</script></html>'''
# Prevent a bundled script from terminating its enclosing element.
html=html.replace('DATA',data,1).replace('LICENSE',license.replace('*/','* /'),1).replace('THREECODE',js.replace('</script','<\\/script'),1)
out.write_text(html)
