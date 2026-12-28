import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('fetch wag, planted mate and lead forepaws are visible on the real rigs',{skip:!modulePath},async t=>{
  const T=await import(pathToFileURL(modulePath).href);
  for(const lead of [true,false]){
    const {root,update}=makeDogRig(T,{id:lead?'狗-1':'狗-2',w:24,d:58,h:42});
    const tail=root.getObjectByName('tail'),pad=root.getObjectByName('front-near-hip');
    let min=Infinity,max=-Infinity,low=Infinity,high=-Infinity;
    const pose={state:'stand',x:0,y:0,heading:0,excitement:1,fetchLead:lead};
    for(let i=0;i<60;i++)update(1/60,pose);
    for(let i=0;i<120;i++){
      update(1/60,{...pose,fetchBeat:i/60,fetchBark:0});
      root.updateMatrixWorld(true);
      const y=root.userData.lowest(pad);
      min=Math.min(min,tail.rotation.y);max=Math.max(max,tail.rotation.y);
      if(i>=20){low=Math.min(low,y);high=Math.max(high,y);}
    }
    t.diagnostic((lead?'lead':'mate')+' tail range '+((max-min)*90/Math.PI).toFixed(1)+' deg, paw range '+(high-low).toFixed(1)+' cm ('+low.toFixed(1)+' to '+high.toFixed(1)+')');
    assert.ok((max-min)/2>=Math.PI/4,'tail reaches at least 45 degrees each way');
    if(lead){assert.ok(low>=-.5,'forepaws clear the floor');assert.ok(high>=4&&high<=6,'lead lifts her forepaws 4–6 cm');}
    else assert.ok(high-low<5,'the other dog stays planted');
  }
});
