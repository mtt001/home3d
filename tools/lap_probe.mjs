// How deep do his hands lie in his trouser legs while he sits? Shared by the test and by hand:
//   node tools/lap_probe.mjs tv 1 100
import {readFileSync} from 'node:fs';
import {load} from './motion_fixture.mjs';
import {station} from '../docs/owner_life.js';
import {createNav} from '../docs/fpv_nav.js';
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
export async function lapProbe(id,sitting,times,sides=['l','r']){
  const {avatar,THREE:T}=await load(),R=avatar.root,rows=[];
  const nav=createNav(model,()=>model.furniture),spot={...station(id,model.furniture,nav,nav.spawn()),id,choreography:true};
  const at={visible:true,dt:1/20,x:spot.seat.x??spot.end.x,z:spot.seat.y??spot.end.y,yaw:spot.yaw,seated:true,seatOffset:spot.seat.seatOffset};
  // Earlier sittings of the same scene, so that he takes the wanted rest.
  for(let n=1;n<sitting;n++){for(let i=0;i<4;i++)avatar.update({...at,life:{...spot,t:i/20,weight:1}});for(let i=0;i<4;i++)avatar.update({...at,life:null});}
  const v=new T.Vector3(),q=new T.Vector3(),bone=n=>{let b;R.traverse(o=>{if(o.isBone&&o.name.toLowerCase()===n)b=o;});return b.getWorldPosition(new T.Vector3());};
  const strongest=(m,i)=>{const s=m.geometry.attributes.skinIndex,g=m.geometry.attributes.skinWeight;let b=0,k=0;for(let j=0;j<4;j++)if(g.getComponent(i,j)>b){b=g.getComponent(i,j);k=s.getComponent(i,j);}return m.skeleton.bones[k].name.toLowerCase();};
  let hands=null;
  for(let i=0,t=0;times.length&&t<=times.at(-1)+.01;i++,t=i/20){
    avatar.update({...at,life:{...spot,t,weight:Math.min(1,t/1.5)}});
    if(!times.some(x=>Math.abs(x-t)<.02))continue;
    R.updateMatrixWorld(true);const skins=[];R.traverse(m=>{if(m.isSkinnedMesh&&m.visible){skins.push(m);m.skeleton.update();}});
    hands??=Object.fromEntries(sides.map(s=>[s,skins.flatMap(m=>{const out=[],re=new RegExp(`^(palm${s}|fingers${s}|middlehand${s}|thumb.*${s}$|fseg-${s})`);for(let k=0;k<m.geometry.attributes.position.count;k++)if(re.test(strongest(m,k)))out.push([m,k]);return out;})]));
    const cloth=R.getObjectByName('outfit-baked');
    for(const s of sides){
      let inside=0,deep=0,gap=Infinity;
      for(const l of ['l','r']){
        const a=bone('upperleg'+l),b=bone('lowerleg'+l),n=b.clone().sub(a),L=n.length();n.normalize();
        const u0=new T.Vector3(0,1,0).addScaledVector(n,-n.y).normalize(),u1=n.clone().cross(u0),rad={};
        const cyl=p=>{q.copy(p).sub(a);const along=q.dot(n);q.addScaledVector(n,-along);return [along,Math.atan2(q.dot(u1),q.dot(u0)),q.length()];};
        const key=(x,g)=>Math.round(x/4)+'|'+((Math.round(g/.4)+16)%16);
        for(const p of cloth.userData.parts.filter(p=>p.name==='outfit-continuous-trouser-'+l))
          for(let k=p.vertexStart;k<p.vertexStart+p.vertexCount;k++){cloth.localToWorld(cloth.getVertexPosition(k,v));const [x,g,r]=cyl(v);if(x<5||x>L-1)continue;const c=key(x,g);rad[c]=Math.min(rad[c]??9e9,r);}
        for(const [m,k] of hands[s]){m.localToWorld(m.getVertexPosition(k,v));const [x,g,r]=cyl(v),c=rad[key(x,g)];if(c===undefined||r>25)continue;const d=c-r;if(d>.5)inside++;deep=Math.max(deep,d);gap=Math.min(gap,-d);}
      }
      rows.push({t:Math.round(t),side:s,inside,all:hands[s].length,deep:+deep.toFixed(1),gap:gap===Infinity?null:+gap.toFixed(1)});
    }
  }
  return rows;
}
if(process.argv[1]?.endsWith('lap_probe.mjs')){
  const [,,id='tv',n='1',to='100']=process.argv,times=[];for(let t=5;t<=+to;t+=5)times.push(t);
  for(const s of ['l','r'])console.log(id,n,s,(await lapProbe(id,+n,times,[s])).map(r=>`${r.t}:${r.inside}/${r.deep}/${r.gap}`).join(' '));
}
