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
</style><header><h1>HOME3D · 手部比較</h1><p>左右手採相同鏡像姿勢。拖曳任一側同步旋轉。雙指或滾輪縮放。</p></header>
<nav id="poses"></nav><div class="labels"><span>左手 three.js</span><span>右手 Blender</span></div><div id="stage"></div>
<footer>握杯為比較用姿勢，非遊戲實拍。兩側使用相同光線、比例與鏡頭。</footer>
<script>window.addEventListener("error",e=>{document.body.insertAdjacentHTML("afterbegin","<pre style=background:white;color:red id=error></pre>");document.getElementById("error").textContent=e.message});</script><script>/* LICENSE */</script><script>THREECODE</script><script>
const data=DATA;
const stage=document.getElementById('stage'), nav=document.getElementById('poses');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
stage.appendChild(renderer.domElement);renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
renderer.setScissorTest(true);
const camera=new THREE.OrthographicCamera(),scenes=[],meshes=[];
for(let h=0;h<2;h++){
 const scene=new THREE.Scene();
 scene.add(new THREE.HemisphereLight(0xffffff,0x807067,1.7));
 const sun=new THREE.DirectionalLight(0xfff2e2,2.1);sun.position.set(-2,4,-3);scene.add(sun);
 const geo=new THREE.BufferGeometry();
 const hand=data.hands[h],groups=[[],[],[]];
 hand.faces.forEach((f,i)=>groups[hand.kind[i]].push(...f));
 geo.setIndex(groups.flat());let offset=0;
 groups.forEach((g,i)=>{geo.addGroup(offset,g.length,i);offset+=g.length});
 const materials=[0xd9aa8b,0xc2b59d,0xe5b8a2].map(color=>new THREE.MeshStandardMaterial({color,roughness:.9,side:THREE.DoubleSide}));
 const mesh=new THREE.Mesh(geo,materials);scene.add(mesh);scenes.push(scene);meshes.push(mesh);
}
let pose=0,az=-.32,el=-.28,zoom=1,center=new THREE.Vector3(),radius=.34;
function select(i){
 pose=i;const box=new THREE.Box3();
 meshes.forEach((mesh,h)=>{
  const geo=mesh.geometry,frame=data.hands[h].frames[i],a=new Float32Array(frame.length*3);
  frame.forEach((v,k)=>{a[k*3]=v[0]*(h===0?-1:1);a[k*3+1]=v[1];a[k*3+2]=v[2]});
  geo.setAttribute('position',new THREE.BufferAttribute(a,3));geo.computeVertexNormals();geo.computeBoundingSphere();
  // Ignore vertices unused by the visible index buffer.
  const p=new THREE.Vector3(),idx=geo.index;
  for(let k=0;k<idx.count;k++)box.expandByPoint(p.fromBufferAttribute(geo.attributes.position,idx.getX(k)));
 });
 center=box.getCenter(new THREE.Vector3());radius=Math.max(.08,box.getSize(new THREE.Vector3()).length()*.58);
 Array.from(nav.children).forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));draw();
}
data.poses.slice(0,5).forEach((name,i)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>select(i);nav.appendChild(b)});
function draw(){
 const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
 renderer.setSize(w,h,false);
 const half=w/2,aspect=half/h,r=Math.max(radius,radius/aspect)/zoom;
 camera.left=-r*aspect;camera.right=r*aspect;camera.top=r;camera.bottom=-r;camera.near=.01;camera.far=20;camera.updateProjectionMatrix();
 camera.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)).multiplyScalar(2).add(center);
 camera.lookAt(center);
 for(let hnd=0;hnd<2;hnd++){renderer.setViewport(hnd*half,0,half,h);renderer.setScissor(hnd*half,0,half,h);renderer.render(scenes[hnd],camera)}
}
const pointers=new Map();let dist=0;
stage.onpointerdown=e=>{try{stage.setPointerCapture(e.pointerId)}catch{}pointers.set(e.pointerId,[e.clientX,e.clientY]);dist=0};
stage.onpointermove=e=>{if(!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);
 if(pointers.size===2){const [a,b]=Array.from(pointers.values()),d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(dist)zoom=Math.max(.5,Math.min(3,zoom*d/dist));dist=d}
 else{az+=(e.clientX-old[0])*.009;el=Math.max(-1.5,Math.min(1.5,el+(e.clientY-old[1])*.009))}draw()};
stage.onlostpointercapture=stage.onpointerup=stage.onpointercancel=e=>{pointers.delete(e.pointerId);dist=0};
stage.onwheel=e=>{e.preventDefault();zoom=Math.max(.5,Math.min(3,zoom*Math.exp(-e.deltaY*.001)));draw()};
window.addEventListener('resize',draw);select(0);
</script></html>'''
# Prevent a bundled script from terminating its enclosing element.
html=html.replace('DATA',data,1).replace('LICENSE',license.replace('*/','* /'),1).replace('THREECODE',js.replace('</script','<\\/script'),1)
out.write_text(html)
