// Measure the nearest palm to each juice prop over the stop grid.
// Usage: node tools/stops_hand_distance.mjs output.json [tree] [reference.json]
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const [output,tree='.',reference]=process.argv.slice(2);
if(!output)throw Error('An output path is required');
const {setup,stopFrames}=await import(pathToFileURL(resolve(tree,'tools/stop_motion_fixture.mjs')));
const {s,step,avatar,fadeOut}=await setup('juice');
const rows=[],old=reference?JSON.parse(readFileSync(reference,'utf8')):null;
const windows={'fruit-bowl':[[.05,7.2],[9,15]],milk:[[14.2,19.9]],glass:[[40.4,52]],
 blender:[[18.8,40.2]],beaker:[[5.2,31.8],[37,46.3]]};
const peaks={};
for(let f=1;f<=520;f++){
 const t=f/10,base={...s,id:'juice',choreography:true,t,weight:1};
 step(base);
 let frame=0;
 for(const p of stopFrames(base,1.2,fadeOut)){
  const hands=step(Object.assign(base,p)),row={};
  for(const name of Object.keys(windows)){
   const obj=avatar.root.getObjectByName('life-juice-'+name);
   const center=obj.getWorldPosition(hands[0].clone());
   row[name]=Math.min(...hands.map(h=>h.distanceTo(center)));
   if(old){
    const delta=row[name]-old[rows.length][name],at=[t,p.stow,frame];
    const q=peaks[name]??={increase:[-Infinity],absolute:[0],held:[0]};
    if(delta>q.increase[0])q.increase=[delta,...at];
    if(Math.abs(delta)>q.absolute[0])q.absolute=[Math.abs(delta),...at];
    if(frame<72&&windows[name].some(([lo,hi])=>t>=lo&&t<=hi)&&Math.abs(delta)>q.held[0])
     q.held=[Math.abs(delta),...at];
   }
  }
  rows.push(row);frame++;
 }
}
writeFileSync(output,JSON.stringify(rows));
if(old){if(old.length!==rows.length)throw Error('Grid lengths differ');console.log(JSON.stringify(peaks));}
