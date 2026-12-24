import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {idleClips,nesting,expression,coat} from '../docs/dog_naturals.js';
import {makeDogBrain} from '../docs/dog_brain.js';
import {auditDogClips} from '../tools/motion_qa.mjs';

test('two nesting turns and contrasting listening responses',()=>{
  assert.equal(nesting(6),4*Math.PI);
  const bold=expression(false),careful=expression(true);
  for(const step of [bold,careful])step(.1,{sound:true});
  const a=bold(.4,{}),b=careful(.4,{});
  assert.ok(a.confidence>.5&&b.confidence<-.5&&a.tilt>0&&b.tilt<0);
  assert.ok(Math.abs(careful(2,{}).tilt)<.001);
});

test('4C household reaches idle clips and watches the street from an exclusive chair',()=>{
  const m=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const brain=makeDogBrain(m,m.furniture),seen=new Set(),jumped=new Set();
  let bark=0;
  brain.setLivingRoom({hour:10,dogLife:true,life:true,onStreetBark:()=>bark++});
  // Sniffing is rare: give the seeded half-hours room (the loop stops as soon as everything was seen).
  for(let i=0;i<72000;i++){
    const poses=brain.update(.1);
    for(const p of poses){
      seen.add(p.activity);
      if(p.sofa==='jump')jumped.add(p.id);
      if(p.sofa==='street'){
        assert.ok(jumped.has(p.id)&&p.elevation>40);
        assert.ok(Math.cos(p.heading-Math.atan2(p.focus.y-p.y,p.focus.x-p.x))>.99);
        assert.equal(poses.filter(o=>o.seatKey===p.seatKey).length,1);
      }
    }
    if(bark&&Object.keys(idleClips).every(k=>seen.has(k)))break;
  }
  assert.ok(bark&&seen.has('street'));
  for(const k in idleClips)assert.ok(seen.has(k),k);
});

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('both rigs keep the idle motion envelope and coat draw budget',{skip:!three},async()=>{
  const T=await import(three);
  const mesh=new T.Mesh(new T.SphereGeometry(),new T.MeshStandardMaterial());
  const geometry=mesh.geometry;
  coat(mesh);
  assert.equal(mesh.geometry,geometry);
  assert.equal(mesh.children.length,0);
  const shader={...T.ShaderLib.standard};
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/float rim=/);
  for(const row of auditDogClips(T,idleClips,nesting)){
    assert.ok(row.samples>0&&row.penetration<=2&&row.slide<=2&&row.pop<=900,JSON.stringify(row));
  }
});
