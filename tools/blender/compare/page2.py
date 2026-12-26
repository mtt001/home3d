import json,base64,os
B='/private/tmp/claude-501/s/035630917718/scratchpad/bh/';H=os.path.expanduser('~')
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
three=H+'/3D建模/_lead/three160/node_modules/three/build/three.module.min.js'
if not os.path.exists(three):three=three.replace('.min','')
html='''<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><title>手部比較：three.js 與 Blender</title>
<style>*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:#dfe5e8;color:#182b40;font:17px -apple-system,"PingFang TC",sans-serif}
canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none}.t{position:fixed;top:16px;width:50%;text-align:center;font-weight:600;font-size:20px;pointer-events:none}.t small{display:block;font-weight:400;font-size:15px;color:#4b5f70;margin-top:2px}
#l{left:0}#r{left:50%}#line{position:fixed;left:50%;top:0;bottom:0;width:1px;background:#0002}
nav{position:fixed;left:0;right:0;bottom:0;padding:12px 12px calc(12px + env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
button{font:inherit;min-height:44px;padding:0 16px;border:1px solid #0002;border-radius:22px;background:#fff;color:inherit}button[aria-pressed=true]{background:#0a6b55;color:#fff}</style>
<canvas id="c"></canvas><div id="line"></div><div class="t" id="l">左手　three.js<small>現在網站上的手</small></div><div class="t" id="r">右手　Blender<small>照你的右手做</small></div><nav id="n"></nav>
<script type="application/json" id="d">@DATA@</script>
<script>const m=document.createElement('script');m.type='importmap';m.textContent=JSON.stringify({imports:{three:URL.createObjectURL(new Blob([Uint8Array.from(atob('@THREE@'),c=>c.charCodeAt(0))],{type:'text/javascript'}))}});document.head.append(m)</script>
<script type="module">
import * as T from 'three';
const D=JSON.parse(d.textContent),raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
const R=new T.WebGLRenderer({canvas:c,antialias:true});R.setPixelRatio(Math.min(2,devicePixelRatio));R.setScissorTest(true);
const tex=async(s,srgb)=>{const i=new Image();i.src='data:image/jpeg;base64,'+s;await i.decode();const t=new T.Texture(i);t.flipY=false;if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.needsUpdate=true;return t};
const maps=[await tex('@COLOR@',true),await tex('@NORMAL@')];
const arm=h=>{const g=new T.BufferGeometry();g.setIndex(new T.BufferAttribute(new Uint16Array(raw(h.index)),1));g.setAttribute('color',new T.BufferAttribute(new Float32Array(raw(h.color)),3));return{g,P:h.pos.map(p=>new T.BufferAttribute(Float32Array.from(new Int16Array(raw(p)),x=>x/8000),3)),N:h.nor.map(p=>new T.BufferAttribute(new Int8Array(raw(p)),3,true))}},A=arm(D.h[2]);
const view=D.h.slice(0,2).map((h,v)=>{const s=new T.Scene();s.background=new T.Color(0xdfe5e8);s.add(new T.HemisphereLight(0xffffff,0xb8aa98,1.7));const sun=new T.DirectionalLight(0xffffff,1.9);sun.position.set(v?-4:4,6,8);s.add(sun);
 const g=new T.BufferGeometry();g.setIndex(new T.BufferAttribute(new Uint16Array(raw(h.index)),1));
 const P=h.pos.map(p=>{const a=Float32Array.from(new Int16Array(raw(p)),x=>x/8000);return new T.BufferAttribute(a,3)}),N=h.nor.map(p=>new T.BufferAttribute(new Int8Array(raw(p)),3,true));
 if(v)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(raw(h.uv)),2));else g.setAttribute('color',new T.BufferAttribute(new Float32Array(raw(h.color)),3));
 const m=new T.Mesh(g,v?new T.MeshStandardMaterial({map:maps[0],normalMap:maps[1],normalScale:new T.Vector2(1,-1),roughness:.86}):new T.MeshStandardMaterial({vertexColors:true,roughness:.95}));
 const o=new T.Group();o.add(m);if(v)o.add(new T.Mesh(A.g,new T.MeshStandardMaterial({vertexColors:true,roughness:.95})));const cup=new T.Group();for(const q of D.mug){const k=new T.BufferGeometry();k.setAttribute('position',new T.BufferAttribute(new Float32Array(raw(q.p)),3));k.computeVertexNormals();cup.add(new T.Mesh(k,new T.MeshStandardMaterial({color:q.c,roughness:.6,side:T.DoubleSide})))}o.add(cup);
 const turn=new T.Group();if(!v)o.scale.x=-1;o.position.set(v?.02:-.02,-.21,0);turn.add(o);s.add(turn);return{s,g,P,N,turn,cup}});
const cam=new T.PerspectiveCamera(24,1,.1,20);let yaw=0,pitch=0,dist=1.75,pose=0,dirty=true;
const set=k=>{pose=k;A.g.setAttribute('position',A.P[k]);A.g.setAttribute('normal',A.N[k]);A.g.computeBoundingSphere();for(const v of view){v.g.setAttribute('position',v.P[k]);v.g.setAttribute('normal',v.N[k]);v.g.computeBoundingSphere();v.cup.visible=D.poses[k]==='握杯'}[...n.children].forEach((b,i)=>i<D.poses.length&&b.setAttribute('aria-pressed',i===k));dirty=true};
D.poses.forEach((p,i)=>{const b=document.createElement('button');b.textContent=p;b.onclick=()=>set(i);n.append(b)});
for(const [t,y] of [['手背',0],['手心',Math.PI]]){const b=document.createElement('button');b.textContent='看'+t;b.style.fontWeight=600;b.onclick=()=>{yaw=y;pitch=0;dirty=true};n.append(b)}
const pt=new Map();let gap=0;c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);pt.set(e.pointerId,[e.clientX,e.clientY]);gap=0};c.onpointerup=c.onpointercancel=e=>{pt.delete(e.pointerId);gap=0};
c.onpointermove=e=>{const p=pt.get(e.pointerId);if(!p)return;if(pt.size===1){yaw+=(e.clientX-p[0])*.01;pitch=Math.max(-1.4,Math.min(1.4,pitch+(e.clientY-p[1])*.01))}pt.set(e.pointerId,[e.clientX,e.clientY]);
 if(pt.size===2){const[a,b]=[...pt.values()],q=Math.hypot(a[0]-b[0],a[1]-b[1]);if(gap)dist=Math.max(.7,Math.min(3,dist*gap/q));gap=q}dirty=true};
c.onwheel=e=>{e.preventDefault();dist=Math.max(.7,Math.min(3,dist*Math.exp(e.deltaY*.001)));dirty=true};
const size=()=>{R.setSize(innerWidth,innerHeight,false);dirty=true};addEventListener('resize',size);size();set(0);
R.setAnimationLoop(()=>{if(!dirty)return;dirty=false;const w=innerWidth/2,h=innerHeight;cam.aspect=w/h;cam.position.set(0,-.03,dist*Math.max(1,.62/cam.aspect));cam.updateProjectionMatrix();
 view.forEach((v,i)=>{v.turn.rotation.set(pitch,i?yaw:-yaw,0);R.setViewport(i*w,0,w,h);R.setScissor(i*w,0,w,h);R.render(v.s,cam)})});
globalThis.__ready=true;globalThis.__go=(k,y,p)=>{set(k);yaw=y;pitch=p;dirty=true};
</script></html>'''
import re
data=json.load(open(B+'f7.png.json'))
for k,v in (('@DATA@',json.dumps(data,ensure_ascii=False)),('@THREE@',b(three)),('@COLOR@',b(B+'b7/color.jpg')),('@NORMAL@',b(B+'b7/normal.jpg'))):html=html.replace(k,v)
o=H+'/3D建模/_lead/previews/HOME3D-HAND-20261226-v2-turntable.html';open(o,'w').write(html);print(o,len(html))
