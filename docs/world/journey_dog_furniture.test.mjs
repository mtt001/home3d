import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// Going out and coming home, no dog stands in the furniture or the wall by the door.
for(const brief of [false,true])test('the dogs keep out of the furniture and the walls, short='+brief,{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup();
  const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
  // A thing's footprint on the floor; the two entry pieces and the walls either side of the door.
  const solids=['玄關-4','玄關-2'].map(id=>{
    const f=model.furniture.find(x=>x.id===id),turned=Math.abs(Math.sin(f.angle??0))>.5,w=(turned?f.d:f.w)/2,d=(turned?f.w:f.d)/2;
    return [f.name,f.x-w,f.y-d,f.x+w,f.y+d];
  });
  for(const w of model.walls)if(w.x0===w.x1&&w.x0>900&&w.y1>500)solids.push(['牆',w.x0-w.t/2,w.y0,w.x0+w.t/2,w.y1]);
  assert.equal(solids.length,4);
  // How far inside the footprint: above 0 inside, below 0 the distance outside.
  const into=(x,z,[,x0,z0,x1,z1])=>{const dx=Math.min(x-x0,x1-x),dz=Math.min(z-z0,z1-z);
    return dx>0&&dz>0?Math.min(dx,dz):-Math.hypot(Math.max(0,-dx),Math.max(0,-dz));};
  for(const fps of [60,30])for(const span of ['out','back'])run(C,{fps,brief,span,onFrame({dogs,time}){
    dogs.forEach((d,i)=>{
      const half=((d.item.d||58)-(d.item.w||24))/2,c=Math.cos(d.heading)*half,n=Math.sin(d.heading)*half;
      for(const solid of solids){
        const where=' dog '+i+' '+solid[0]+', '+span+' '+time.toFixed(2)+' at '+fps+' fps';
        assert.ok(into(d.x,d.z,solid)<=0,'centre inside:'+where);
        // Its flank may brush a corner as it turns, no deeper than in the full walk out.
        let body=-Infinity;
        for(let k=0;k<=12;k++)body=Math.max(body,into(d.x-c+2*c*k/12,d.z-n+2*n*k/12,solid)+(d.item.w||24)/2);
        assert.ok(body<=28,'body '+body.toFixed(1)+' cm into:'+where);
      }
    });
  }});
});
