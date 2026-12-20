import {fetchPrint} from './fetch_print.js';
import {throwContact,heldSize} from './fetch_throw.js';
import {fetchBite} from './fetch_bite.js';
import {meadowGeometry} from './meadow.js';
import {modelBuilder} from '../world/mobility_geometry.js';
import {pedestriansLayer} from '../world/layers/pedestrians.js';
import {createWeather} from '../weather.js';
import {releaseFlight,playFloor,parkDog,carryPoint,BALL_RADIUS} from './park_game.js';

export function buildGarden(T,scene,route,ground,floorAt,space,shadowMap=null,roads=[]){
  const root=new T.Group(),meadow=route.sample(route.len),b=modelBuilder(T);
  const {x,z}=meadow;
  let paving=null,detailsRequested=false,shade=null,craft=null;
  function fadeDetail(mesh,reduced,dt){
    if(!mesh)return;
    const mat=mesh.material;
    mat.opacity+=((reduced?0:1)-mat.opacity)*-Math.expm1(-7*dt);
    mesh.visible=mat.opacity>.001;
  }
  // Two timber benches and brass path lamps, outside the ball retrieval arcs.
  for(const side of [-1,1]){
    const a=x+side*4.8,c=z+2.8,y=ground(a,c);
    for(const end of [-1,1]){
      b.box(a,y+.2,c+end*.77,.43,.5,.08,0x344849);
      b.box(a+.24*side,y+.54,c+end*.77,.06,.88,.06,0x344849);
    }
    for(let i=0;i<4;i++){
      b.box(a+side*(i-.5)*.134,y+.45,c,.12,.06,2.1,0xb67139);
      b.box(a+side*.25,y+.59+i*.11,c,.06,.095,2.1,0xad6034);
    }
    b.round(a,y+1.6,c+1.8,.05,.085,3.25,0x294447);
    b.round(a,y+3.23,c+1.8,.23,.16,.36,0xffdb90);
    b.round(a,y+3.5,c+1.8,.06,.34,.2,0x294447);
  }
  const path=[[-75,-775],[-74,-771],[-73,-766],[-72,-761],[-69,-756],[-66,-753]];
  // Clustered crowns leave the central sightline along the path open.
  const trees=[[-4,10],[5,11],[-8,14],[10,9]];
  for(const [dx,dz] of trees){
    const a=x+dx,c=z+dz;
    const y=ground(a,c);
    b.round(a,y+1.7,c,.11,.24,3.6,0x79523d);
    for(let i=0;i<7;i++){
      const theta=i*2.4,X=a+Math.cos(theta)*1.2,Z=c+Math.sin(theta)*1.2;
      const h=y+3.8+(i%3)*.48;
      b.round(X,h,Z,1.28,.58,1.6,[0x478550,0x69a75d,0x84b557][i%3]);
      b.round(X,h+1.27,Z,.38,1.28,.94,[0x6d9d46,0x88b355,0x9ac868][i%3]);
    }
  }
  // Fit the diffuser between the two rims so the old cone cannot cut through its glow.
  const bulbs=new T.InstancedMesh(new T.CylinderGeometry(.233,.219,.354,24),new T.MeshBasicMaterial({color:0xffda86}),2);
  for(const [i,s] of [-1,1].entries()){
    const a=x+s*4.8,c=z+4.6;
    bulbs.setMatrixAt(i,new T.Matrix4().makeTranslation(a,ground(a,z+2.8)+3.23,c));
  }
  root.add(bulbs);
  for(let j=1;j<path.length;j++){
    const [a,c]=path[j-1],[u,v]=path[j];
    const pt=(t,s)=>{
      const X=a+(u-a)*t+s,Z=c+(v-c)*t;
      return [X,ground(X,Z)+.045,Z];
    };
    for(let i=0;i<12;i++)b.quad(pt(i/12,-.94),pt((i+1)/12,-.94),pt((i+1)/12,.94),pt(i/12,.94),i%2?0xbfa782:0xcbb18b);
  }
  const furniture=new T.Mesh(b.finish(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  root.add(furniture);
  const turf=new T.Mesh(meadowGeometry(T,x,z,ground,space),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  turf.name='Fetch meadow';root.add(turf);
  // Two separated footways for E1's walker and dog batches.
  const tracks=[path,[[ -66.4,-761.3],[-65.4,-746.6],[-61.1,-732.6]]];
  const walkers=pedestriansLayer().build({THREE:T,ground,transform:{anchor:[x,z]},data:{
    roads:tracks.map((p,id)=>({id,p})),routes:[{p:[path[0],tracks[1][0]]}],
    sidewalks:tracks.map((p,road_id)=>({p,road_id,rise:0,w:2,spans:p.slice(1).map((_,i)=>[i,0,1])}))}});
  root.add(walkers);
  // Two ivory bands baked into the vertex colours make the roll legible.
  const shell=new T.SphereGeometry(BALL_RADIUS,20,24);
  const colors=[],orange=new T.Color(0xff5621),ivory=new T.Color(0xffefbf);
  for(let i=0;i<shell.attributes.position.count;i++){
    const y=Math.abs(shell.attributes.position.getY(i))/BALL_RADIUS;
    colors.push(...(y>.24&&y<.41?ivory:orange).toArray());
  }
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const ball=new T.Mesh(shell,new T.MeshStandardMaterial({vertexColors:true,emissive:0x421000}));
  const plain=ball.material;
  let printed;
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
  shadow.name='Fetch contact';root.add(shadow);
  const spin=new T.Vector3();
  const range=Math.hypot(2.685,3.795);
  ball.name='Fetch ball';
  root.add(ball);scene.add(root);
  const garden=new T.Group();garden.scale.setScalar(.01);scene.add(garden);
  const weather=createWeather(T,{garden,motionQuery:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')});
  const sky=new T.Color(),day=scene.background.clone(),night=new T.Color(0x182e52),cloud=new T.Color(0x8198a7);
  const hemi=scene.children.find(m=>m.isHemisphereLight),sun=scene.children.find(m=>m.isDirectionalLight);
  const glow=new T.PointLight(0xffc975,0,18,1.3);scene.add(glow);
  const moon=new T.Color(0x90baff),mouth=new T.Vector3();
  const bite=fetchBite(T),toss=throwContact(T);
  const launch=new T.Vector3();
  let releaseHeight=0;
  let released=-1,dusk=0,wet=0;
  return {ball,get paving(){return root.visible&&paving?.visible?paving:null;},get dusk(){return dusk;},update({enabled,p,dt,beat,dogs,dark,rain,reduced,palm}){
    root.visible=enabled&&Math.hypot(p.x-x,p.z-z)<105;
    const size=heldSize(beat,palm);
    if(!root.visible||!beat||beat.releasedFor<0||beat.size<=.001)released=-1;
    if(!root.visible||!beat||beat.size<=.001)bite(null);
    if(root.visible){
      walkers.visible=turf.visible=!reduced;
      if(!detailsRequested&&!reduced&&roads.length){
        detailsRequested=true;
        if(shadowMap)import('./garden_shade.js').then(({gardenShade})=>{
          shade=gardenShade(T,meadow,ground,trees);
          if(shade)root.add(shade.root);
        }).catch(error=>console.warn('Using ambient park lighting',error));
        if(shadowMap)import('./park_craft.js').then(({parkCraft})=>{
          craft=parkCraft(T,meadow,ground);
          if(craft)root.add(craft);
        }).catch(error=>console.warn('Using simple park fittings',error));
        import('./park_paving.js').then(({parkPaving})=>{
          paving=parkPaving(T,roads,meadow,ground);
          if(paving){paving.visible=false;root.add(paving);}
        }).catch(error=>console.warn('Using the original lakeside path',error));
      }
      shade?.update(dt,reduced,dusk,wet);
      fadeDetail(craft,reduced,dt);
      fadeDetail(paving,reduced,dt);
      if(paving?.visible)paving.userData.rain(dt,wet,dusk);
      if(!reduced)walkers.userData.animate(dt,{greet:true,people:[p,...dogs.map(d=>d.position)].map(q=>[q.x,q.z])});
      ball.visible=!!beat&&size>.001;
      shadow.visible=ball.visible&&!reduced&&!!shadowMap;
      if(ball.visible){
        if(!reduced&&printed===undefined){
          try{
            printed=new T.MeshStandardMaterial({map:fetchPrint(T),roughness:.76,emissive:0x210500});
          }catch(error){
            printed=null;
            console.warn('Using striped fetch ball',error);
          }
        }
        ball.material=reduced||!printed?plain:printed;
        const dog=dogs[beat.round],goal=parkDog(p,beat.round,{...beat,reach:1}),side=beat.round?-1:1;
        const a=p.x+side*.25+(goal.x+side*.125-p.x-side*.25)*beat.toss,c=p.z+(goal.z+.175-p.z)*beat.toss;
        // Blend off the raised path onto the turf before the first impact.
        const surface=playFloor(a,c,p.x,floorAt,ground);
        ball.position.set(a,surface+BALL_RADIUS+beat.lift,c);
        toss(ball.position,beat,palm,p);
        spin.set(3.795,0,-side*2.685).normalize();
        let distance=beat.toss*range;
        bite(dog,beat,ball.position);
        carryPoint(dog,mouth);
        if(beat.releasedFor<0){
          ball.position.lerp(mouth,beat.carry);
        }else{
          // Cache the release point once. A wag, breath or turn must never
          // steer a ball that has already left the dog's mouth.
          if(released!==beat.round){
            launch.copy(mouth);
            releaseHeight=launch.y-floorAt(launch.x,launch.z)-BALL_RADIUS;
            released=beat.round;
          }
          const {lift,travel}=releaseFlight(beat.releasedFor,releaseHeight);
          const x=launch.x-side*travel*.6,z=launch.z-travel*.8;
          ball.position.set(x,floorAt(x,z)+BALL_RADIUS+lift,z);
          distance-=travel;
        }
        if(beat.pickup){
          const {rest,hold}=beat.pickup;
          ball.position.copy(p).add(rest);
          if(palm)ball.position.lerp(palm,hold);
          ball.position.y=Math.max(ball.position.y,floorAt(ball.position.x,ball.position.z)+BALL_RADIUS);
          distance=0;
        }
        ball.quaternion.setFromAxisAngle(spin,distance/BALL_RADIUS);
        if(beat.pickup?.spin)ball.quaternion.slerp(beat.pickup.spin,1-beat.pickup.rise);
        ball.scale.setScalar(size);
        if(shadow.visible){
          const y=beat.pickup||beat.releasedFor>=0?floorAt(ball.position.x,ball.position.z):surface;
          const height=Math.max(0,ball.position.y-y-BALL_RADIUS);
          shadow.position.set(ball.position.x,y+.009,ball.position.z);
          shadow.scale.setScalar(.21+.18*height);
          shadow.material.opacity=size*(1-beat.carry)/(1+height*3);
        }
      }
    }
    const f=1-Math.exp(-dt*2);
    dusk+=(Number(dark)-dusk)*f;wet+=(Number(rain)-wet)*f;
    sky.copy(day).lerp(cloud,wet).lerp(night,dusk);scene.background.copy(sky);scene.fog.color.copy(sky);
    hemi.intensity=1.85-1.22*dusk;sun.intensity=(2.05-wet*1.1)*(1-.89*dusk);
    sun.color.setHex(0xffefd7).lerp(moon,dusk);
    bulbs.material.color.setHex(0xffdc84).multiplyScalar(.65+1.5*dusk);
    glow.position.set(p.x+1,p.y+3,p.z+1);glow.intensity=dusk*12;
    garden.position.set(p.x-5.3,p.y,p.z+24.75);
    weather.setRain(rain&&!reduced);weather.update(dt);
  }};
}
