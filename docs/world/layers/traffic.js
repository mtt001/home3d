import {trafficPaths,trafficStops,pathPoint} from '../mobility_paths.js';
import {modelBuilder} from '../mobility_geometry.js';
import {vehicleGreen} from '../signal_cycle.js';
import {createVehicleLights} from './dusk.js';
import {planStreetLife,buildStreetLifeMeshes} from './street_life.js';
import {routeSegments} from './lanes.js';
import {createStreetContact} from './streetscape.js';

// Headlight/tail light placement per vehicle kind (metres along the car).
export const LIGHT_SPEC=Object.freeze({
  bus:{front:4.27,back:4.27,half:.8,reach:9,wid:2},
  scooter:{front:.8,back:.78,half:.05,reach:4.5,wid:.8},
  taxi:{front:2.04,back:2.04,half:.59,reach:7,wid:1.6},
  blue:{front:2.04,back:2.04,half:.59,reach:7,wid:1.6},
  sand:{front:1.78,back:1.78,half:.58,reach:7,wid:1.6},
  van:{front:2.5,back:2.5,half:.62,reach:8,wid:1.7}
});

// Half wheelbases in metres, shared by modelling and road contact.
const axle={bus:2.8,scooter:.62,van:1.55,sand:1.1,taxi:1.29,blue:1.29};
export function placeVehicle(dummy,kind,x,z,yaw,ground){
  const h=axle[kind],dx=Math.sin(yaw)*h,dz=Math.cos(yaw)*h;
  const front=ground(x+dx,z+dz),rear=ground(x-dx,z-dz);
  dummy.position.set(x,(front+rear)/2+.12,z);
  // Local +Z is forward. Pitch before yaw, including on east/west roads.
  dummy.rotation.set(Math.atan2(rear-front,2*h),yaw,0,'YXZ');
}

export function vehicleModel(T,kind){
  const b=modelBuilder(T),dark=0x283238,glass=0x375569,tyre=0x202426,paint=0xffffff;
  if(kind==='scooter'){
    b.box(0,.44,0,.55,.3,1.45,paint);
    b.box(0,.75,-.2,.48,.16,.74,dark);
    b.box(0,.8,.53,.47,.55,.23,paint);
    b.box(0,1.09,.5,.8,.08,.08,dark);
    b.box(0,1.05,-.19,.38,.5,.3,0x405873);
    b.round(0,1.44,-.13,.2,.19,.32,0xe5dfcb);
    for(const z of [-axle[kind],axle[kind]])b.round(0,.28,z,.28,.28,.18,tyre,0,0,Math.PI/2);
    return b.finish();
  }
  const bus=kind==='bus',truck=kind==='van',suv=kind==='sand';
  const {front,back,half}=LIGHT_SPEC[kind],w=bus?1.15:truck ? .92:suv ? .89:.85;
  const r=bus ? .47:truck ? .36:suv ? .35:.32;
  // Sections are half-width, height, rear and front. Shared edges keep the
  // hood, raked glass and roof watertight, even on pitched roads.
  function shell(rows){
    let prev;
    for(const [x,y,z0,z1,color] of rows){
      const rim=[[-x,y,z0],[-x,y,z1],[x,y,z1],[x,y,z0]];
      if(prev)for(let i=0;i<4;i++){
        const j=(i+1)%4;
        b.quad?.(prev[i],prev[j],rim[j],rim[i],color);
      }
      else b.quad?.(...rim.slice().reverse(),dark);
      prev=rim;
    }
    b.quad?.(...prev,bus?0xebe7d7:paint);
  }
  const body=bus?0xe7c765:paint;
  shell([[w-.08,r*.77,-back+.1,front-.1],[w,.51,-back+.02,front-.02,dark],
    [w,.81,-back+.02,front-.02,body],[w-.055,.94,-back+.12,front-.15,body]]);
  const base=w-.055,top=base-(bus ? .025:.095);
  const rear=bus||suv?-back+.12:truck ? .75:-1.6;
  const nose=bus||truck?front-.15:suv?1.15:1.26;
  const roof=bus?2.91:truck?2.05:suv?1.7:1.46;
  const a=rear+(suv||bus||truck ? .095:.61),z=nose-(bus ? .09:truck ? .34:.62);
  shell([[base,.94,rear,nose],[top,roof-.09,a,z,glass],[top-.04,roof,a+.04,z-.05,body]]);
  if(bus){
    for(let i=-3;i<=3;i+=1.2)b.box(0,1.91,i,2*base+.01,1.9,.077,dark);
    b.box(0,1.15,0,2*base+.02,.42,8.24,0x327466);
    b.box(0,2.56,4.12,1.55,.29,.14,dark);
  }else if(truck){
    b.box(0,1.59,-.89,1.85,1.41,3.11,0xd2d8dc);
    b.box(0,1.58,-2.45,1.73,1.26,.023,0x89969e);
  }else{
    for(const p of suv?[-.98,-.17]:[-.23])
      b.box(0,(roof+.85)/2,p,2*base+.012,roof-1.01,.086,dark);
    if(kind==='taxi')b.box(0,roof+.087,-.12,.62,.174,.27,0xffebad);
    if(suv)for(const s of [-1,1])b.box(.54*s,roof+.035,-.46,.065,.07,1.72,dark);
  }
  b.box(0,.66,front-.011,half*1.36,.22,.055,0x19252e);
  for(const side of [-1,1]){
    b.box(0,.45,side*(front-.025),2*w-.04,.116,.1,dark);
    b.box(0,.58,side*front,.43,.117,.035,0xdfdfd9);
    b.box(side*half,.7,front-.022,.327,.154,.034,0xffeab2);
    b.box(side*half,.7,-back+.022,.34,.171,.034,0xb94236);
    const my=bus?2.22:1.065;
    b.box(side*base,my,z,.31,.052,.063,dark);
    b.box(side*(w+.11),my+.045,z,.162,bus ? .28:.118,.145,dark);
    for(const axleZ of [-axle[kind],axle[kind]]){
      const x=side*(w-.055);
      b.round(x,r,axleZ,r,r,.21,tyre,0,0,Math.PI/2,12);
      // Outward hub disc only. No hidden cylinders inside the tyre.
      const hub=x+side*.109;
      const edge=i=>[hub,r+r*.6*Math.cos(i*Math.PI/6),axleZ+side*r*.6*Math.sin(i*Math.PI/6)];
      for(let i=0;i<12;i+=2)b.quad?.([hub,r,axleZ],edge(i),edge(i+1),edge(i+2),0xa6b1b9);
    }
  }
  return b.finish();
}

const SCOOTER_TINTS=[0x1d1d1f,0xf2f2f0,0xb9bec2,0xc8342b,0x2f5f9e,0x2c8a86,0xe3892e,0x6b4aa1];
// White vertices carry body paint. Preserve the authored rider, tyre,
// glazing and lamp colours even on the darkest instanced vehicles.
export function trafficMaterial(T){
  const material=new T.MeshLambertMaterial({vertexColors:true});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      #if defined(USE_COLOR) && defined(USE_INSTANCING_COLOR)
        if (min(color.r,min(color.g,color.b)) < 0.999) vColor.rgb = color.rgb;
      #endif
    `);
  };
  return material;
}

export function trafficLayer(){
  return {
    id:'traffic',animated:true,optionalQuality:true,region:c=>{const [x,z]=c.transform.anchor;return [x,z,x,z];},
    minDist:0,maxDist:430,
    build(c){
      const T=c.THREE,root=new T.Group(),home=c.transform.anchor;
      const paths=trafficPaths(c.data,home).slice(0,8);
      const material=trafficMaterial(T);
      const FLEET=['taxi','sand','scooter','van','blue','scooter','bus','sand','scooter','taxi','scooter','sand','scooter','blue','van','scooter','sand','scooter','taxi','scooter','blue','scooter','sand','van','scooter','bus','scooter','taxi','scooter','sand'];
      const KINDS=[...new Set(FLEET)];
      const batches=Object.fromEntries(KINDS.map(kind=>{
        const geometry=vehicleModel(T,kind),mesh=new T.InstancedMesh(geometry,material,FLEET.filter(k=>k===kind).length);
        mesh.name=kind;mesh.boundingSphere=new T.Sphere();root.add(mesh);return [kind,{mesh,geometry,count:0,box:new T.Box3()}];
      }));
      // Mixed traffic: sedans (a few taxi-yellow), compact SUVs, delivery trucks, a bus and many moving 機車. Speeds differ by kind and car.
      const CAR_COLORS=[0xe9ecee,0x9aa2a8,0x23272b,0xb23a32,0x35557f,0xd8d1c2,0x5a6b5e],TAXI=0xf2b705,VAN_COLORS=[0xf4f4f0,0xe8e2d0,0xc9ced1];
      const SPEED={taxi:7.5,blue:7.5,sand:6.8,van:6.2,bus:6,scooter:8.5};
      const cars=[],tint=new T.Color();
      for(let i=0;i<FLEET.length&&paths.length;i++){
        const kind=FLEET[i],batch=batches[kind];
        const {path,road}=paths[i%paths.length],reverse=i%2===1,slot=batch.count++;
        const hex=kind==='taxi'?TAXI:kind==='van'?VAN_COLORS[i%3]:kind==='scooter'?SCOOTER_TINTS[i%SCOOTER_TINTS.length]:CAR_COLORS[i%CAR_COLORS.length];
        batch.mesh.setColorAt?.(slot,tint.set(hex));
        const speed=SPEED[kind]*(.85+((i*.37)%1)*.3);
        cars.push({path,width:road.w,reverse,kind,slot,at:path.length*(.12+(i*0.61803398875)%1*.76),speed,stops:[]});
      }
      for(const b of Object.values(batches)){b.mesh.count=b.count;if(b.mesh.instanceColor)b.mesh.instanceColor.needsUpdate=true;}
      const dummy=new T.Object3D(),lights=createVehicleLights(T,cars.length);root.add(lights.group);
      cars.forEach((_,i)=>lights.hide(i));lights.commit();
      let signals=null;
      function animate(dt,state={}){
        if(signals!==c.mobilitySignals){
          signals=c.mobilitySignals;
          if(signals)for(const car of cars)
            car.stops=trafficStops(car.path,{details:{points:signals}},car.reverse);
        }
        const people=state.people??[];
        for(const b of Object.values(batches))b.box.makeEmpty();
        for(const car of cars){
          let speed=car.speed;
          for(const stop of car.stops){
            const d=stop.at-car.at;
            if(d>=0&&d<35&&!vehicleGreen(stop.signal,state.time??0,state.crossing))
              speed=Math.min(speed,Math.sqrt(2*2.6*Math.max(0,d-.08)));
          }
          // Keep a gap behind the vehicle ahead in the same lane (no one drives through another).
          for(const o of cars){
            if(o===car||o.path!==car.path||o.reverse!==car.reverse)continue;
            const gap=o.at-car.at;
            if(gap>0&&gap<9)speed=gap<4?0:Math.min(speed,o.speed*.95+(gap-4)*.5);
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
          placeVehicle(dummy,car.kind,x,z,Math.atan2(dx,dz),c.ground);
          const visible=car.at>4&&car.at<car.path.length-4;
          if(visible)batches[car.kind].box.expandByPoint(dummy.position);
          dummy.scale.setScalar(visible?1:0);dummy.updateMatrix();
          batches[car.kind].mesh.setMatrixAt(car.slot,dummy.matrix);
          car.lamp={x,y:dummy.position.y,z,yaw:dummy.rotation.y,pitch:dummy.rotation.x,visible};
        }
        // Each batch is culled by the box around its moving cars (+ vehicle length), not drawn whole in every view.
        for(const b of Object.values(batches)){
          b.mesh.instanceMatrix.needsUpdate=true;
          const sphere=b.mesh.boundingSphere;
          if(b.box.isEmpty())sphere.set(sphere.center.set(0,0,0),0);
          else{b.box.getCenter(sphere.center);sphere.radius=b.box.min.distanceTo(b.box.max)/2+8;}
        }
        // Evening only: headlights, tail lights and a faint pool ahead of each car.
        if(lights.update()){
          cars.forEach((car,i)=>{
            if(car.lamp?.visible)lights.place(i,{...car.lamp,...LIGHT_SPEC[car.kind]});else lights.hide(i);
          });
          lights.commit();
        }
      }
      // Static everyday street life (parked scooter rows, light box, bins, 郵筒, bus stop, bench, utility poles + wires): 2 more draws.
      const life=planStreetLife(c.data,home,routeSegments(c)),lifeGeometry=life.scooters.length?vehicleModel(T,'scooter'):null;
      const lifeMeshes=buildStreetLifeMeshes(T,life,createStreetContact(c.data,c.ground),lifeGeometry);
      lifeMeshes.forEach(m=>root.add(m));
      root.userData.parkingMesh=lifeMeshes.find(m=>m.isInstancedMesh&&m.userData.streetLife);
      root.userData.life={plan:life,meshes:lifeMeshes};
      root.userData.lights=lights;
      root.userData.animate=animate;
      animate(0);
      root.userData.dispose=()=>{for(const m of lifeMeshes){m.geometry.dispose();m.material.dispose();m.dispose?.();}lights.dispose();for(const b of Object.values(batches)){b.mesh.dispose();b.geometry.dispose();}material.dispose();};
      return root;
    },
    dispose(root){root.userData.dispose();}
  };
}
