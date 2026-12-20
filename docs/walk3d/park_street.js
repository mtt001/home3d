// Metres east/south. Use the recorded route vertices as street transitions,
// not a second, independently interpolated GPS track.
import {pathPoint,projectPath} from '../world/mobility_paths.js';
import {lanesLayer} from '../world/layers/lanes.js';
import {streetSv} from '../world/layers/street_sv.js';
import {streetFact} from '../world/layers/street_fact.js';
import {buildMeshes} from '../world/layers/detail_kit.js';
import {fadeObstruction} from '../world/walk_fade.js';

export function streetSequence(path){
  return [[0,'金湖路326巷','Jinhu Ln 326'],[3,'成功路五段45巷','Chenggong Ln 45'],
    [7,'成功路五段','Chenggong Rd'],[40,'大湖公園','Dahu Park'],[61,'錦帶橋','Jindai Bridge']]
    .filter(([i])=>i<path.lengths.length)
    .map(([i,zh,en])=>({at:path.lengths[i],zh,en}));
}
export function streetLabel(stages,d){
  const i=Math.max(0,stages.findLastIndex(s=>s.at<=d));
  const here=stages[i],next=stages[i+1];
  return here.zh+'・'+here.en+(next?'　→ '+next.zh+' '+Math.ceil(next.at-d)+' m':'');
}

// Estimated planting strip on the landward side of the existing sidewalk.
// Leave the two-metre walking surface and the mapped crossing mouths clear.
export function vergePlan(path,space,zones){
  const trees=[];
  for(let d=334;d<1180;d+=19){
    if(zones.some(c=>d>c.at-12&&d<c.end+12))continue;
    const q=pathPoint(path,d),x=q.x+q.dz*1.94,z=q.z-q.dx*1.94;
    if(space.safe(x,z,.72)&&projectPath(path,[x,z]).distance>1.75)trees.push([x,z]);
  }
  return trees;
}
export function parkStreet(T,data,route,space,ground,floorAt,painted,streetPrototype){
  const group=new T.Group(),near=new T.Group();
  group.add(near);
  const context={THREE:T,data,ground,sidewalkPath:i=>data.routes[i].p.map(([x,z])=>[x,0,z]),
    transform:{altitude:0,gradeCm:0,worldToPlan:(x,z)=>[100*x,100*z]}};
  const layer=lanesLayer();
  for(const tile of layer.region(context)){
    if(['-1,-1','0,-1'].includes(tile.key))near.add(layer.build(context,tile));
  }
  const corner=new T.Group(),sv=streetSv(context),facts=streetFact(context);
  corner.scale.setScalar(.01);
  buildMeshes(T,corner,{items:[...sv.items,...facts.items],blobs:[...sv.blobs,...facts.blobs]},
    {front:{color:0xffffff},lamp:{color:0xffffff}});
  near.add(corner);
  const trees=vergePlan(route.path,space,route.zones);
  const grove=new T.InstancedMesh(streetPrototype('tree',painted),
    fadeObstruction(new T.MeshLambertMaterial({vertexColors:true})),trees.length);
  const dummy=new T.Object3D();
  trees.forEach(([x,z],i)=>{
    dummy.position.set(x,ground(x,z),z);dummy.rotation.y=i*2.4;
    dummy.scale.setScalar(.83+.07*(i%4));dummy.updateMatrix();
    grove.setMatrixAt(i,dummy.matrix);grove.setColorAt(i,new T.Color().setScalar(.8+.09*(i%3)));
  });
  group.add(grove);
  // Flush guidance blocks and kerb-side drainage grates share a single draw.
  const blocks=[];
  for(let d=324;d<1190;d+=.5){
    if(route.zones.some(c=>d>c.at-2&&d<c.end+2))continue;
    const q=pathPoint(route.path,d);
    for(const side of [-.63,.81]){
      if(side>0&&d%9!==0)continue;
      const x=q.x-q.dz*side,z=q.z+q.dx*side;
      const pitch=Math.atan2(floorAt(x-q.dx*.2,z-q.dz*.2)-floorAt(x+q.dx*.2,z+q.dz*.2),.4);
      blocks.push({x,z,pitch,y:floorAt(x,z),yaw:Math.atan2(q.dx,q.dz),grate:side>0});
    }
  }
  const tiles=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),blocks.length);
  blocks.forEach(({x,y,z,yaw,grate,pitch},i)=>{
    dummy.position.set(x,y+.009,z);
    dummy.rotation.set(pitch,yaw,0,"YXZ");dummy.scale.set(grate?.24:.28,.018,grate?.42:.47);
    dummy.updateMatrix();tiles.setMatrixAt(i,dummy.matrix);
    tiles.setColorAt(i,new T.Color(grate?0x535758:0xe4b251));
  });
  group.add(tiles);
  return {group,trees,update(visible,d){
    group.visible=visible;near.visible=d<460;grove.visible=tiles.visible=d>110&&d<1440;
  }};
}
