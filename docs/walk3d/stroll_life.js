import {pedestriansLayer} from '../world/layers/pedestrians.js';
import {vehicleModel,placeVehicle} from '../world/layers/traffic.js';
import {measurePath,pathPoint} from '../world/mobility_paths.js';
import {streetPrototype} from './streetscape.js';
import {fadeObstruction,passingVehicleFade} from '../world/walk_fade.js';

// Reuse E1 models. Keep one fixed set of actors in the neighbourhood.
export function streetLife(T,scene,data,ground,painted,space){
  const anchor=data.routes[0].p[0],group=new T.Group();
  // Feed the actor planner two shoulder walks, without adding any pavement
  // to the rendered map. The nearest mapped sidewalk is over 200 m away.
  const edges=[];
  for(const road of data.roads.filter(r=>r.n==='金湖路326巷')){
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<25||Math.hypot(...a)>50)continue;
      const offset=dx<0?2.34:-2.34;
      const p=[a,b].map(([x,z])=>[x-dz*offset/len,z+dx*offset/len]);
      if(space.clearLine(...p[0],...p[1]))edges.push({road_id:road.id,p,spans:[[0,.06,.94]],w:1.6,rise:0});
    }
  }
  const actorData={...data,sidewalks:[...edges,...data.sidewalks]};
  const walkers=pedestriansLayer().build({THREE:T,transform:{anchor},data:actorData,ground});
  group.add(walkers);
  const path=measurePath([anchor,[-38.4,-27.5],[-37.3,-72.1],[80.2,-68],
    [91.5,-67.6],[88.4,-29.2],[84.8,-25.7],anchor]);
  const scooters=new T.InstancedMesh(vehicleModel(T,'scooter'),new T.MeshLambertMaterial({vertexColors:true}),2);
  const focusDogs=passingVehicleFade(scooters.material);
  scooters.frustumCulled=false;
  const dummy=new T.Object3D(),at=[18,path.length-26];
  scooters.setColorAt(0,new T.Color(0xe8a65a));scooters.setColorAt(1,new T.Color(0x70a3b8));
  group.add(scooters);
  const points=[];
  for(const [d,kind,side] of [[14,'street_lamp',1],[49,'tree',-1],[108,'street_lamp',1],
    [161,'tree',-1],[214,'street_lamp',1],[273,'tree',-1],[319,'street_lamp',1]]){
    const q=pathPoint(path,d),x=q.x-side*q.dz*2.04,z=q.z+side*q.dx*2.04;
    if(!space.safe(x,z,.4))continue;
    const obj=new T.Mesh(streetPrototype(kind,painted),fadeObstruction(new T.MeshLambertMaterial({vertexColors:true})));
    obj.position.set(x,ground(x,z),z);obj.rotation.y=Math.atan2(side*q.dz,-side*q.dx);
    group.add(obj);points.push([x,z]);
  }
  const lamp=new T.Mesh(new T.SphereGeometry(.145,10,7),new T.MeshBasicMaterial());
  const housing=new T.Mesh(new T.BoxGeometry(.36,.48,.18),new T.MeshLambertMaterial({color:0x263734}));
  const post=new T.Mesh(new T.CylinderGeometry(.04,.05,2,6),housing.material);
  lamp.position.z=.12;post.position.y=-1;housing.add(lamp,post);group.add(housing);
  scene.add(group);
  return {points,focusDogs,update(enabled,p,dt,people,signal,route){
    this.scooterGap=Infinity;
    group.visible=enabled;
    if(!enabled)return;
    housing.visible=!!signal.zone;
    if(housing.visible){
      const a=route.sample(signal.zone.at),b=route.sample(signal.zone.end);
      const yaw=Math.atan2(a.x-b.x,a.z-b.z);
      const x=b.x+Math.cos(yaw)*1.45,z=b.z-Math.sin(yaw)*1.45;
      housing.position.set(x,ground(x,z)+2,z);housing.rotation.y=yaw;
      lamp.material.color.setHex(signal.green?0x35ff98:0xff503c);
    }
    walkers.visible=Math.hypot(p.x-anchor[0],p.z-anchor[1])<410;
    if(walkers.visible)walkers.userData.animate(dt,{greet:true,people});
    scooters.visible=Math.hypot(p.x,p.z)<170;
    if(!scooters.visible)return;
    at.forEach((d,i)=>{
      const q=pathPoint(path,d),ahead=pathPoint(path,(d+2)%path.length);
      const yaw=Math.atan2(ahead.x-q.x,ahead.z-q.z);
      const x=q.x-Math.cos(yaw)*1.26,z=q.z+Math.sin(yaw)*1.26;
      const gap=Math.min(...people.map(([a,b])=>Math.hypot(a-x,b-z)));
      this.scooterGap=Math.min(this.scooterGap,gap);
      at[i]=(d+dt*(4.2+i*.7)*Math.max(0,Math.min(1,(gap-1.7)/3)))%path.length;
      placeVehicle(dummy,'scooter',x,z,yaw,ground);
      dummy.updateMatrix();scooters.setMatrixAt(i,dummy.matrix);
    });
    scooters.instanceMatrix.needsUpdate=true;
  }};
}
