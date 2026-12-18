import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as fence from './layers/gate_fence.js';
import {COURT,courtyardLayout,plantingClear} from './layers/courtyard.js';
import {GATE_APPROACH} from './journey_core_route.js';

const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
const plan=fence.planGateFence();
// office.js places its local frame at: scale (288/330, 1, 425/385), rotate +90 deg about y, then translate.
const toPlan=(x,z)=>{const xs=x*288/330,zs=z*425/385;return [zs+730*425/385,-xs-1332-30*288/330];};
const src=readFileSync(new URL('./layers/gate_fence.js',import.meta.url),'utf8').replace(/\/\/.*$/gm,'');

test('the plan is finite, white railing + aggregate wall + ferns, with a bounded box count',()=>{
  assert.ok(plan.boxes.length>400&&plan.boxes.length<1600,'boxes '+plan.boxes.length);
  assert.ok(plan.boxes.every(b=>b.c.every(Number.isFinite)&&b.s.every(v=>Number.isFinite(v)&&v>0)&&[b.rx,b.ry,b.rz].every(Number.isFinite)));
  const white=plan.boxes.filter(b=>b.color===0xf2efe2),wall=plan.boxes.filter(b=>[0x9b9a95,0xa8a7a1].includes(b.color));
  assert.ok(white.length>300,'white railing pieces '+white.length);
  assert.ok(wall.length>=15,'aggregate panels '+wall.length);
  assert.ok(plan.ferns.length>=100,'fern fronds '+plan.ferns.length);
  // small arches: sloped (tilted) white pieces form the half circles
  assert.ok(white.filter(b=>Math.abs(b.rz)>.2).length>=200,'arch pieces');
});

test('no canvases, textures or lettering',()=>{
  assert.ok(!/document|canvas|fillText|CanvasTexture|labelTexture/.test(src));
});

test('the gate opening is never filled: nothing in x -510..300 (office frame; the granite piers own +-24 cm there)',()=>{
  for(const b of plan.boxes){
    const half=b.s[0]/2*Math.abs(Math.cos(b.rz))+b.s[1]/2*Math.abs(Math.sin(b.rz))+b.s[2]/2*Math.abs(Math.sin(b.ry));
    assert.ok(b.c[0]+half<=-510+2.5||b.c[0]-half>=300-2.5,'in the opening at x '+b.c[0]+' +-'+half.toFixed(1));
    assert.ok(!(b.c[0]>-510&&b.c[0]<300),'centre in the opening '+b.c[0]);
  }
});

test('nothing stands on the walk route through the gate; everything stays inside the boundary',()=>{
  const segs=[];
  for(const route of [COURT.route,GATE_APPROACH])for(let i=1;i<route.length;i++)segs.push([route[i-1],route[i]]);
  const dist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);};
  let minRoute=Infinity;
  for(const b of plan.boxes){
    const p=toPlan(b.c[0],b.c[2]);
    assert.ok(p[0]>-70&&p[0]<70,'off the boundary line at plan x '+p[0]);
    assert.ok(p[1]<-500&&p[1]>-2230,'beyond the courtyard boundary at plan z '+p[1]);
    for(const [a,c] of segs)minRoute=Math.min(minRoute,dist(p,a,c)-Math.max(...b.s)/2);
  }
  assert.ok(minRoute>=5,'closest geometry to the walk route '+minRoute.toFixed(1)+' cm');
  // the route really crosses the line inside the opening
  for(const [a,b] of [[GATE_APPROACH[0],GATE_APPROACH[1]]]){const z=a[1];const lo=toPlan(300,0)[1],hi=toPlan(-510,0)[1];assert.ok(z<hi&&z>lo,'gate approach within the opening '+lo+'..'+hi);}
});

test('inside planting keeps clear of the opening, and hedges/red ti are present along the boundary',()=>{
  const layout=courtyardLayout();
  const nearWall=o=>o.c[0]>20&&o.c[0]<100&&(o.c[2]<-500&&o.c[2]>-2200);
  const inOpening=o=>o.c[2]<-913&&o.c[2]>-1619;
  const hedges=layout.blobs.filter(o=>o.finish==='leaf'&&nearWall(o)&&o.s[1]>=25&&o.s[2]>=33),ti=layout.blobs.filter(o=>o.finish==='cordyline'&&nearWall(o));
  assert.ok(hedges.length>=8,'hedges '+hedges.length);
  assert.ok(ti.length>=8,'red ti '+ti.length);
  assert.ok(![...hedges,...ti].some(inOpening),'planting in the gate opening');
  assert.ok(layout.blobs.every(o=>o.c.every(Number.isFinite)&&o.s.every(v=>Number.isFinite(v)&&v>0)));
});

test('geometry builds finite as plain Lambert meshes per run and colour, wound outward',{skip:!T&&'needs HOME3D_THREE_MODULE'},()=>{
  const g=fence.gateFenceGeometry(T,plan),pos=g.attributes.position.array;
  assert.ok(pos.every(Number.isFinite));
  assert.equal(g.index.count/3,plan.boxes.length*12);
  const grp=new T.Group(),meshes=fence.buildGateFence(T,grp);
  assert.equal(grp.children.length,meshes.length);
  assert.ok(meshes.length>=15&&meshes.length<=30,'meshes '+meshes.length);
  assert.ok(meshes.every(m=>m.material.type==='MeshLambertMaterial'&&!m.material.vertexColors&&!m.geometry.attributes.color));
  assert.equal(meshes.reduce((n,m)=>n+m.geometry.index.count/3,0),plan.boxes.length*12);
  const idx=g.index.array,nor=g.attributes.normal.array;let bad=0;
  const v=i=>new T.Vector3(pos[i*3],pos[i*3+1],pos[i*3+2]);
  for(let t=0;t<idx.length;t+=3){const a=v(idx[t]),b=v(idx[t+1]),c=v(idx[t+2]),n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const s=new T.Vector3(nor[idx[t]*3],nor[idx[t]*3+1],nor[idx[t]*3+2]);if(n.dot(s)<.99)bad++;}
  assert.equal(bad,0,'inward-facing triangles');
});
