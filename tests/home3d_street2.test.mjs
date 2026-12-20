import {test} from 'node:test';
import assert from 'node:assert/strict';
import {streetPose,cameraPose,horizontalFov,embedURL} from '../docs/streetview_panel.js';
import {readFileSync} from 'node:fs';
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const window4c=model.openings.find(o=>o.name==='客廳臨街窗');
test('preset centre lines and field of view survive plan offsets and tablet rotation',()=>{
  for(const aspect of [.54,.96,1.33]){
    for(const [kind,heading] of Object.entries({entrance:90,corner:113,across:0,balcony:308,shops:28})){
      const p=streetPose(kind,aspect,455,367,window4c);
      const [x,y,z]=p.target.map((t,i)=>t-p.camera[i]);
      const pose=cameraPose(0,0,{x,y,z},model.worldOrigin);
      const url=new URL(embedURL({...pose,fov:horizontalFov(p.fov,aspect)},'mock'));
      assert.equal(+url.searchParams.get('heading'),heading,kind);
      assert.equal(+url.searchParams.get('fov'),Math.round(360/Math.PI*Math.atan(aspect*Math.tan(p.fov*Math.PI/360))));
      if(kind==='balcony'){
        const k=(window4c.y0-p.camera[2]-367)/z;
        const crossing=p.camera[0]+455+x*k,h=p.camera[1]+k*y;
        assert.ok(crossing>window4c.x0&&crossing<window4c.x1&&h>window4c.sill&&h<window4c.top);
        assert.ok(pose.pitch < -30);
      }
    }
  }
});

import {jinhuLayout,addJinhuDetail} from '../docs/world/layers/jinhu_detail.js';
import {DUSK,WET} from '../docs/world/layers/dusk.js';
import {pathToFileURL} from 'node:url';
const context={ground:()=>0,transform:{gradeCm:-1065,altitude:0,planToWorld:(x,z)=>[x/100-4.56,z/100+6.5],worldToPlan:(x,z)=>[100*x+456,100*z-650]}};
test('touch tier keeps lens, gate clearance and fascia lettering with fewer triangles',()=>{
  for(const fine of [false,true]){
    const {items,blobs}=jinhuLayout(context,fine);
    const triangles=items.length*12+blobs.length*80;
    assert.ok(triangles<(fine?6000:4000));
    assert.equal(items.filter(i=>i.finish==='lens').length,2);
    for(const {c:[x,y,z],s:[w,h,d]} of items){
      assert.ok([x,y,z,w,h,d].every(Number.isFinite));
      assert.ok(z+d/2<=-1300||z-d/2>=-930||x+w/2 < -140);
      if(z+d/2>=1788&&x>0)assert.ok(y-h/2>=-634||y+h/2<=-702);
    }
    console.log({fine,triangles});
  }
});
test('three batches, wet trim and dusk lamps, far LOD empty',{skip:!process.env.THREE_MODULE},async()=>{
  const T=await import(pathToFileURL(process.env.THREE_MODULE));
  const group=new T.Group();
  addJinhuDetail(group,{...context,THREE:T});
  const lod=group.children[0],near=lod.levels[0].object;
  assert.equal(near.children.length,3);
  assert.equal(lod.getObjectForDistance(7000).children.length,0);
  const lamp=near.getObjectByName('detail lens'),trim=near.getObjectByName('detail trim');
  try{
    WET.value=1;DUSK.value=1;lamp.onBeforeRender();trim.onBeforeRender();
    assert.ok(lamp.material.emissiveIntensity>1&&trim.material.color.r<.8);
  }finally{WET.value=DUSK.value=0;}
});
