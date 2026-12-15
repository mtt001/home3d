import {trafficPaths,trafficStops,pathPoint} from '../mobility_paths.js';
import {modelBuilder} from '../mobility_geometry.js';
import {vehicleGreen} from '../signal_cycle.js';
import {createVehicleLights} from './dusk.js';

// Headlight/tail light placement per vehicle kind (metres along the car).
export const LIGHT_SPEC=Object.freeze({
  bus:{front:4.27,back:4.27,half:.8,reach:9,wid:2},
  scooter:{front:.8,back:.78,half:.05,reach:4.5,wid:.8},
  blue:{front:2.04,back:2.04,half:.59,reach:7,wid:1.6},
  sand:{front:2.04,back:2.04,half:.59,reach:7,wid:1.6}
});

function vehicleModel(T,kind){
  const b=modelBuilder(T),dark=0x283238,glass=0x526e7b,tyre=0x202426;
  const wheel=(x,z,r)=>b.round(x,r,z,r,r,.18,tyre,0,0,Math.PI/2);
  if(kind==='bus'){
    b.box(0,1.55,0,2.3,2.5,8.5,0xe7c765);
    b.box(0,2.15,0,2.32,1.05,7.8,glass);
    for(let z=-3.5;z<3.7;z+=1.2)b.box(0,2.15,z,2.34,1.1,.08,dark);
    b.box(0,.65,0,2.32,.25,8.55,0x478a70);
    for(const x of [-1.13,1.13])for(const z of [-2.8,2.8])wheel(x,z,.47);
  }else if(kind==='scooter'){
    b.box(0,.44,0,.55,.3,1.45,0x688da2);
    b.box(0,.75,-.2,.48,.16,.74,dark);
    b.box(0,.8,.53,.47,.55,.23,0x688da2);
    b.box(0,1.09,.5,.8,.08,.08,dark);
    b.box(0,1.05,-.19,.38,.5,.3,0x405873);
    b.round(0,1.44,-.13,.2,.19,.32,0xe5dfcb);
    for(const z of [-.62,.62])wheel(0,z,.28);
  }else{
    b.box(0,.64,0,1.72,.65,4.05,kind==='blue'?0x547b9c:0xc6b9a5);
    b.box(0,1.15,-.18,1.52,.62,2.12,glass);
    b.box(0,1.49,-.18,1.5,.11,1.78,kind==='blue'?0x547b9c:0xc6b9a5);
    for(const x of [-.83,.83])for(const z of [-1.29,1.29])wheel(x,z,.32);
  }
  if(kind!=='scooter'){
    const bus=kind==='bus',z=bus?4.27:2.04;
    for(const x of bus?[-.8,.8]:[-.59,.59]){
      b.box(x,.68,z,.29,.17,.03,0xffeab2);
      b.box(x,.68,-z,.29,.17,.03,0xb94236);
    }
  }
  return b.finish();
}

export function trafficLayer(){
  return {
    id:'traffic',animated:true,optionalQuality:true,region:c=>{const [x,z]=c.transform.anchor;return [x,z,x,z];},
    minDist:0,maxDist:430,
    build(c){
      const T=c.THREE,root=new T.Group(),home=c.transform.anchor;
      const paths=trafficPaths(c.data,home).slice(0,8);
      const material=new T.MeshLambertMaterial({vertexColors:true});
      const batches=Object.fromEntries(['blue','sand','scooter','bus'].map(kind=>{
        const geometry=vehicleModel(T,kind),mesh=new T.InstancedMesh(geometry,material,12);
        mesh.frustumCulled=false;root.add(mesh);return [kind,{mesh,geometry,count:0}];
      }));
      const cars=[];
      for(let i=0;i<12&&paths.length;i++){
        const {path,road}=paths[i%paths.length],reverse=i%2===1;
        const kind=['blue','sand','scooter','blue','bus','sand','scooter','blue','sand','scooter','blue','sand'][i];
        const batch=batches[kind],slot=batch.count++;
        cars.push({path,width:road.w,reverse,kind,slot,at:path.length*(.18+(i*0.61803398875)%1*.68),
          speed:kind==='bus'?6:kind==='scooter'?8:7,stops:[]});
      }
      for(const b of Object.values(batches))b.mesh.count=b.count;
      const dummy=new T.Object3D(),lights=createVehicleLights(T,12);root.add(lights.group);
      cars.forEach((_,i)=>lights.hide(i));lights.commit();
      let signals=null;
      function animate(dt,state={}){
        if(signals!==c.mobilitySignals){
          signals=c.mobilitySignals;
          if(signals)for(const car of cars)
            car.stops=trafficStops(car.path,{details:{points:signals}},car.reverse);
        }
        const people=state.people??[];
        for(const car of cars){
          let speed=car.speed;
          for(const stop of car.stops){
            const d=stop.at-car.at;
            if(d>=0&&d<35&&!vehicleGreen(stop.signal,state.time??0,state.crossing))
              speed=Math.min(speed,Math.sqrt(2*2.6*Math.max(0,d-.08)));
          }
          const q=pathPoint(car.path,car.reverse?car.path.length-car.at:car.at);
          const sign=car.reverse?-1:1,dx=q.dx*sign,dz=q.dz*sign;
          const lane=car.width*.23;
          const x=q.x-dz*lane,z=q.z+dx*lane;
          for(const [px,pz] of people){
            const ahead=(px-x)*dx+(pz-z)*dz,side=Math.abs((px-x)*dz-(pz-z)*dx);
            if(ahead> -2&&ahead<18&&side<2.7)
              speed=Math.min(speed,Math.sqrt(2*2.6*Math.max(0,ahead-5)));
          }
          car.at=(car.at+speed*Math.min(.1,Math.max(0,dt)))%car.path.length;
          dummy.position.set(x,c.ground(x,z)+.12,z);
          dummy.rotation.set(0,Math.atan2(dx,dz),0);
          const visible=car.at>4&&car.at<car.path.length-4;
          dummy.scale.setScalar(visible?1:0);dummy.updateMatrix();
          batches[car.kind].mesh.setMatrixAt(car.slot,dummy.matrix);
          car.lamp={x,y:dummy.position.y,z,yaw:dummy.rotation.y,visible};
        }
        for(const b of Object.values(batches))b.mesh.instanceMatrix.needsUpdate=true;
        // Evening only: headlights, tail lights and a faint pool ahead of each car.
        if(lights.update()){
          cars.forEach((car,i)=>{
            if(car.lamp?.visible)lights.place(i,{...car.lamp,...LIGHT_SPEC[car.kind]});else lights.hide(i);
          });
          lights.commit();
        }
      }
      root.userData.lights=lights;
      root.userData.animate=animate;
      animate(0);
      root.userData.dispose=()=>{lights.dispose();for(const b of Object.values(batches)){b.mesh.dispose();b.geometry.dispose();}material.dispose();};
      return root;
    },
    dispose(root){root.userData.dispose();}
  };
}
