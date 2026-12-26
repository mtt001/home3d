// How deep the sculpted hands sink into what they hold, in cm, measured on the solid itself.
// node tools/blender/touch.mjs [activity[:seconds] ...]
import {readFileSync} from 'node:fs';
import {load} from '../motion_fixture.mjs';
import {sculptedHands} from '../hands_fixture.mjs';
import {createSim} from './sim.mjs';

// Depth of a point below the surface of a primitive, in its own units (negative outside).
export function depth(g,p){
  const a=g.parameters??{}, r=Math.hypot(p.x,p.z);
  switch(g.type){
    case 'BoxGeometry':return Math.min(a.width/2-Math.abs(p.x),a.height/2-Math.abs(p.y),a.depth/2-Math.abs(p.z));
    case 'SphereGeometry':return a.radius-p.length();
    case 'CylinderGeometry':{
      if(a.openEnded)return -1;
      const u=.5-p.y/a.height;return Math.min(a.height/2-Math.abs(p.y),a.radiusTop+(a.radiusBottom-a.radiusTop)*u-r);
    }
    case 'TorusGeometry':{
      if(a.arc<6.28&&((Math.atan2(p.y,p.x)+2*Math.PI)%(2*Math.PI))>a.arc)return -1;
      return a.tube-Math.hypot(Math.hypot(p.x,p.y)-a.radius,p.z);
    }
    case 'TubeGeometry':{
      let best=-1;const q=p.clone();
      for(const c of g.userData.line??=a.path.getPoints(40))best=Math.max(best,a.radius-q.distanceTo(c));
      return best;
    }
  }
  return null;
}
export function touches(T,root,hands){
  root.updateMatrixWorld(true);
  const mesh=hands.mesh, n=mesh.geometry.attributes.position.count/2, points=[], out=[];
  for(let i=0;i<2*n;i++)points.push(mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld));
  const q=new T.Vector3(), scale=new T.Vector3(), inv=new T.Matrix4();
  root.traverseVisible(m=>{
    if(!m.isMesh||m.isSkinnedMesh||m.isInstancedMesh||m.material.visible===false)return;
    if(!m.geometry.parameters)return;
    m.getWorldScale(scale);inv.copy(m.matrixWorld).invert();
    const unit=Math.min(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
    for(const [s,from] of [['R',0],['L',n]]){
      let worst=0,count=0,near=1e3;
      for(let i=from;i<from+n;i++){
        const d=depth(m.geometry,q.copy(points[i]).applyMatrix4(inv));
        if(d==null)return;
        near=Math.min(near,-d*unit);
        if(d*unit>.05){count++;worst=Math.max(worst,d*unit)}
      }
      if(count||near<1)out.push({hand:s,prop:m.name||m.parent?.name+'/'+m.geometry.type.replace('Geometry',''),depth:+worst.toFixed(2),count,size:m.geometry.parameters.radiusTop??m.geometry.parameters.radius??9,gap:+Math.max(0,near).toFixed(2)});
    }
  });
  return out;
}
export async function stage(){
  const {THREE:T,avatar}=await load(), hands=await sculptedHands(T,avatar.root), D='../../docs/';
  const mods={ownerLife:await import(D+'owner_life.js'),nav:await import(D+'fpv_nav.js'),kitchen:await import(D+'kitchen_photo.js'),exercise:await import(D+'avatar_exercise.js')};
  const sim=createSim({THREE:T,avatar,mods,model:JSON.parse(readFileSync(new URL('../../docs/model.json',import.meta.url)))});
  return {T,avatar,hands,sim,at(id,t){const a=sim.list.find(q=>q.id===id);let last;sim.run(a,t??a.shotAt,(f,s,args)=>hands.update(args.life,1/30,f===0));return a}};
}
if(process.argv[1]===new URL(import.meta.url).pathname||process.argv[1]?.endsWith('touch.mjs')){
  const s=await stage();
  for(const arg of process.argv.slice(2)){
    const [id,t]=arg.split(':');s.at(id,t?+t:undefined);
    console.log('== '+arg);for(const r of touches(s.T,s.avatar.root,s.hands).filter(r=>r.count))console.log(`  ${r.hand} ${r.prop} depth ${r.depth} n ${r.count}`);
  }
}
