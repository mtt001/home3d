// Compare corresponding surface points in the fitted rig. Distances are scene centimetres.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {load} from '../motion_fixture.mjs';
import {decodePortrait} from '../../docs/owner_portrait.js';
import {unpackLevels} from '../../docs/portrait_lod.js';
const {THREE:T,avatar,bone}=await load();
avatar.root.updateMatrixWorld(true);
const fit=avatar.root.getObjectByName('head-fit'),head=bone('head');
const ab=name=>Uint8Array.from(gunzipSync(readFileSync('docs/assets/'+name))).buffer;
const levels=unpackLevels(ab('owner-v7-r5-levels.bin'));
const old=decodePortrait(T,ab('owner-v7-r5.bin'),levels);
const next=decodePortrait(T,ab('owner-v7-b1.bin'),levels,true);
const p=old.attributes.position,q=next.attributes.position,ix=old.index.array;
const v=()=>new T.Vector3(),a=v(),b=v(),c=v(),hit=v(),best=v(),bary=v(),target=v(),moved=v();
const tri=new T.Triangle(),ntri=new T.Triangle();
const anchors=[
 ['mouth / brush / drink / dog treat', [0,-.0257,.254],true],
 ['phone ear R',[-.21,.064,.06],true],['phone ear L',[.21,.064,.06],true],
 ['eye R',[-.176,.127,.40]],['eye L',[.176,.127,.40]],
 ['chin',[0,-.40,.26]]
];
for(const [label,xyz,boneSpace] of anchors){
  target.set(...xyz);
  if(boneSpace)fit.worldToLocal(head.localToWorld(target));
  let dist=Infinity,bestI=-1;
  for(let i=0;i<old.userData.levels.near[1];i+=3){
    tri.a.fromBufferAttribute(p,ix[i]);tri.b.fromBufferAttribute(p,ix[i+1]);tri.c.fromBufferAttribute(p,ix[i+2]);
    tri.closestPointToPoint(target,hit);
    const d=hit.distanceToSquared(target);
    if(d<dist&&tri.getArea()>1e-12){dist=d;bestI=i;best.copy(hit);tri.getBarycoord(hit,bary);}
  }
  const j=bestI;
  ntri.a.fromBufferAttribute(q,ix[j]);ntri.b.fromBufferAttribute(q,ix[j+1]);ntri.c.fromBufferAttribute(q,ix[j+2]);
  moved.copy(ntri.a).multiplyScalar(bary.x).addScaledVector(ntri.b,bary.y).addScaledVector(ntri.c,bary.z);
  const oldWorld=fit.localToWorld(best.clone()),newWorld=fit.localToWorld(moved.clone());
  const targetWorld=fit.localToWorld(target.clone());
  let nearestNew=Infinity;
  for(let i=0;i<next.userData.levels.near[1];i+=3){
    tri.a.fromBufferAttribute(q,ix[i]);tri.b.fromBufferAttribute(q,ix[i+1]);tri.c.fromBufferAttribute(q,ix[i+2]);
    if(tri.getArea()<1e-12)continue;
    tri.closestPointToPoint(target,hit);
    nearestNew=Math.min(nearestNew,fit.localToWorld(hit.clone()).distanceTo(targetWorld));
  }
  console.log(label,JSON.stringify({surfaceMoveCm:+oldWorld.distanceTo(newWorld).toFixed(3),
    deltaWorldCm:newWorld.sub(oldWorld).toArray().map(x=>+x.toFixed(3)),
    oldContactCm:+oldWorld.distanceTo(targetWorld).toFixed(3),
    newCorrespondingContactCm:+fit.localToWorld(moved.clone()).distanceTo(targetWorld).toFixed(3),
    nearestNewContactCm:+nearestNew.toFixed(3)}));
}
