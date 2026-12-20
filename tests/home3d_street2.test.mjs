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
