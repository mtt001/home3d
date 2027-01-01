// Compare the same normal frames on the pinned base and candidate.
import {writeFileSync} from 'node:fs';
import {setup} from './stop_motion_fixture.mjs';
const [id,out]=process.argv.slice(2);
const {s,step,pos,avatar}=await setup(id);
const life={...s,id,choreography:true,t:0,weight:1,leg:0,origin:{x:0,y:0}};
const rows=[];
for(let f=0;f<=Math.round(s.lasts*60);f++){
 life.t=f/60;
 if(id==='wipe')life.leg=s.stops.findLastIndex(a=>a.at<=life.t);
 const stop=id==='wipe'?s.stops[life.leg]:s;
 const hands=step(life,stop);
 if(f%6)continue;
 const bones=['palmr','palml','footr','footl'];
 const points=[...hands,...bones.map(pos)];
 for(const name of id==='wipe'?['wipe-cloth']:['life-juice-fruit-bowl','life-juice-beaker','life-juice-blender']){
  const obj=avatar.root.getObjectByName(name);
  if(obj)points.push(obj.getWorldPosition(points[0].clone()));
 }
 rows.push([life.t,points.flatMap(p=>p.toArray())]);
}
writeFileSync(out,JSON.stringify(rows));
