// The leads at the door snapped 31-50 cm from one side of him to the other (live until 12/30).
import test from 'node:test';
import assert from 'node:assert/strict';
import {facingOf,createWorldLeashes} from './avatar_leashes.js';

test('his heading is read right past a quarter turn, however the pose was set',()=>{
  for(let d=-179;d<180;d+=7){
    const y=d*Math.PI/180;
    for(const k of [1,-1])assert.ok(Math.abs(facingOf({x:0,y:k*Math.sin(y/2),z:0,w:k*Math.cos(y/2)})-y)<1e-9,d+' degrees');
  }
});

const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('a lead that changes sides of him slides over, a cut is taken at once',{skip:!path},async()=>{
  const T=await import(path),V=(x,y,z)=>new T.Vector3(x,y,z);
  for(const fps of [30,60]){
    const leads=createWorldLeashes({THREE:T,scene:new T.Scene()}),mesh=leads.meshes[0];
    const cap=(a,b,r)=>({a,b,r}),limbs=[cap(V(0,90,0),V(0,130,0),13),cap(V(0,130,0),V(0,150,0),14),
      ...[-9,9].flatMap(x=>[cap(V(x,85,0),V(x,45,0),8),cap(V(x,45,0),V(x,8,0),5.5)])];
    const at=x=>leads.update({hands:[V(20,80,20),V(60,80,20)],tips:[V(x,30,-50),V(150,30,60)],body:{x:0,z:0},limbs,dt:1/fps,yaw:0,clipping:true});
    const shape=()=>Float32Array.from(mesh.geometry.attributes.position.array);
    let last=null,worst=0;const sideways=[];
    // The dog crosses slowly behind him: the lead passes him on one side first, then on the other.
    for(let i=0;i<=3*fps;i++){
      at(-85+70*i/(3*fps));const p=shape(),mid=Math.floor(p.length/6)*3;sideways.push(p[mid]-p[mid+2]);
      if(last)for(let j=0;j<p.length;j+=3)worst=Math.max(worst,Math.hypot(p[j]-last[j],p[j+1]-last[j+1],p[j+2]-last[j+2]));
      last=p;
    }
    assert.ok(sideways[0]*sideways.at(-1)<0,'it did change sides: '+[sideways[0],sideways.at(-1)].map(x=>x.toFixed(1)));
    assert.ok(worst*fps<600,`${fps} fps: ${worst.toFixed(1)} cm in one frame`);
    at(-85);at(200);const cut=shape();for(let i=0;i<60;i++)at(200);const rest=shape();
    let off=0;for(let j=0;j<cut.length;j+=3)off=Math.max(off,Math.abs(cut[j]-rest[j]));
    assert.ok(off<3,'after a cut it is in place at once: '+off.toFixed(1));
    leads.dispose();
  }
});
