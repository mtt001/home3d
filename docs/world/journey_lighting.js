import * as duskLights from './layers/dusk.js';
import * as nightClock from './layers/night_clock.js';
import {journeyRain} from './journey_rain.js';
import {makeStreetGeometry} from './journey_signals.js';
import {CORE} from '../building_core.js';
import * as shelterLib from './shelter.js';
import * as puddleLib from './journey_puddles.js';
import {createCarLight} from './journey_car_light.js';
import {createJourneyDressing} from './journey_dressing.js';

// Clear Taipei morning, outdoors only: a low warm sun over a cooler, blue-ish sky light. Rain, mist and overcast
// (cloud above the HUD's cloud icon threshold), dusk and night keep the shared daylight presets.
export const CLEAR_MORNING={sun:2.6,sunColor:0xffe2bc,sunPosition:[-850,520,-540],hemisphere:1.2,sky:0xcfe0ff,ground:0xb4a67e,maxCloud:.55};

export const NIGHT_FILL=.95;

export function createJourneyLighting({THREE:T,scene,camera,sun,daylight,context,source,cx,cy,resetShadows,path}){
  // Path lamps, verge planting and paving details along the walked route (built only once outdoors).
  const dressing=path?createJourneyDressing({THREE:T,scene,context,source,cx,cy,path}):null;
  // The page's main sky light is the first one added to the scene (the indoor fill comes after it).
  const hemisphere=scene.children.find(o=>o.isHemisphereLight);
  const previous=daylight.period;
  const registry=duskLights.lampRegistry?.(context);
  // Use the actual heads of the two frontage lamps, including the terrain offset.
  let version=-1,frontHeads=[];
  const skyGeometry=new T.SphereGeometry(50000,32,16);
  const skyMaterial=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:false,
    uniforms:{
      zenith:{value:new T.Color()},horizon:{value:new T.Color()},
      below:{value:new T.Color()},sunDir:{value:new T.Vector3()},sunTint:{value:new T.Color()}
    },
    vertexShader:`
      varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
    `,
    fragmentShader:`
      uniform vec3 zenith,horizon,below,sunDir,sunTint;
      varying vec3 direction;
      void main(){
        vec3 d=normalize(direction);
        vec3 c=mix(horizon,zenith,smoothstep(0.0,0.78,d.y));
        c=mix(c,below,1.0-smoothstep(-0.45,0.0,d.y));
        float s=max(dot(d,sunDir),0.0);
        c+=sunTint*(pow(s,180.0)*0.22+smoothstep(0.9993,0.9997,s)*0.9);
        gl_FragColor=vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const sky=new T.Mesh(skyGeometry,skyMaterial);sky.renderOrder=-10000;sky.frustumCulled=false;scene.add(sky);
  const root=new T.Group();scene.add(root);
  const lampGeometry=makeStreetGeometry(T,'street_lamp');
  const lampBody=new T.MeshLambertMaterial({vertexColors:true});
  const lit=new T.MeshLambertMaterial({color:0xffdb9b,emissive:0xffb44b,emissiveIntensity:2});
  const unlit=new T.MeshLambertMaterial({color:0xaaa99b});
  const bulbGeometry=new T.BoxGeometry(.31,.05,.63);
  const lamps=(source.details?.derived??[]).filter(p=>p.class==='street_lamp'&&p.face);
  // Estimated corner fixture between the gate and the first mapped pole.
  const [cornerX,,cornerZ]=context.transform.sceneToWorld(-760-cx,CORE.entrance.grade,-2770-cy,cx,cy);
  if(!lamps.some(o=>Math.hypot(o.p[0]-cornerX,o.p[1]-cornerZ)<8)){
    lamps.push({p:[cornerX,cornerZ],face:[1,0],corner:true});
  }
  // Roadside lamps beyond the streetscape layer (400 m from the home anchor) have a bulb here but no glow or
  // ground pool; register them with the shared lamp glow (one Points draw, one pool draw, no new lights).
  const FAR=395,anchor=context.transform.anchor;
  const farItems=lamps.filter(p=>!p.corner&&Math.hypot(p.p[0]-anchor[0],p.p[1]-anchor[1])>FAR).map(p=>{
    const [a,b]=p.placement??p.p,g=context.ground(a,b);
    return {head:[a+p.face[0]*1.45,g+5.85,b+p.face[1]*1.45],ground:[a+p.face[0]*1.45,g,b+p.face[1]*1.45],radius:3.8};
  });
  const unregisterFar=farItems.length?duskLights.registerLamps?.(context,farItems):null;
  const pool=Array.from({length:24},()=>{
    const group=new T.Group(),body=new T.Mesh(lampGeometry,lampBody),bulb=new T.Mesh(bulbGeometry,lit);
    bulb.position.set(0,5.85,1.45);group.add(body,bulb);group.scale.setScalar(100);root.add(group);
    return {group,body,bulb};
  });
  // Match the ceiling fixtures in the shared landing and lobby layouts.
  const fixtureGeometry=new T.BoxGeometry(1,1,1),fixtures=[];
  function fixture(x,y,z,w,h,d){
    const m=new T.Mesh(fixtureGeometry,unlit);m.position.set(x-cx,y,z-cy);
    m.scale.set(w,h,d);root.add(m);fixtures.push(m);
  }
  for(let f=0;f<4;f++){
    const y=CORE.floorHeights[f],ceiling=f<3?CORE.floorHeights[f+1]-14:y+280;
    for(const [x,z] of [[1005,235],[1040,470],[1040,655],[1235,545]]){
      if(f===0&&x<1157&&z>=435)continue;
      fixture(x+21,ceiling-3,z+11,38,1,18);
    }
  }
  for(let z=405;z<730;z+=78)fixture(1133,CORE.floorHeights[0]+248,z+14,22,1,24);
  const carLight=createCarLight(T,root,cx,cy);
  const lights=Array.from({length:4},()=>{
    const l=new T.PointLight(0xffc67e,0,950,2);root.add(l);return l;
  });
  const puddles=puddleLib.createPuddles?.({THREE:T,root,context,cx,cy,lights});
  const rain=journeyRain?.(T,root,context.roadMaterial);
  // Covered walkways the rain must not fall through: plan-cm footprints of our own shop canopy and the
  // guard house awning (fixed), plus every arcade registered by the building tiles (world metres).
  const shelterReg=shelterLib.shelterRegistry?.(context);
  let shelterVersion=-1;
  const fixedShelters=[
    {plan:[[0,1735],[2536,1735],[2536,1795],[0,1795]],top:-700},
    {plan:[[-8,-1360],[318,-1360],[318,-1232],[-8,-1232]],top:CORE.entrance.grade+262}
  ].map(({plan,top})=>({q:plan.flatMap(([a,b])=>[a-cx,b-cy]),top}));
  function syncShelters(){
    if(!rain?.setShelters||!shelterReg||shelterReg.version===shelterVersion)return;
    shelterVersion=shelterReg.version;
    const list=[...fixedShelters];
    for(const items of shelterReg.sources.values())for(const it of items){
      const q=[];let y=0;
      for(const [a,b] of it.pts){const s=context.transform.worldToScene(a,it.top,b,cx,cy);q.push(s[0],s[2]);y=s[1];}
      list.push({q,top:y});
    }
    rain.setShelters(list);
  }
  const direction=new T.Vector3(),party=new T.Vector3();
  let period='morning',lastX=Infinity,lastZ=Infinity;
  // The daylight preset (plus whatever tint the hemisphere light already had) is the base; "amount" blends from it.
  let base=null,amount=0;
  // Night in a lived-in Taipei street is never black: the glow off lamps, shops and windows fills the walls and road.
  let city=null;
  const sodium=new T.Color(0x8a6a48);
  function cityGlow(out){
    if(!city)return;
    hemisphere.intensity=city.intensity*(1+NIGHT_FILL*out);
    hemisphere.groundColor.copy(city.ground).lerp(sodium,.75*out);
  }
  const warm=new T.Color(CLEAR_MORNING.sunColor),sky_=new T.Color(CLEAR_MORNING.sky),earth=new T.Color(CLEAR_MORNING.ground);
  function clearMorning(next){
    if(!base||next===amount)return;
    const crossing=(next>0)!==(amount>0);
    // The party shadows keep their own copy of the sun offset: drop them before the sun moves, they restart from it.
    if(crossing)resetShadows?.();
    amount=next;
    const mix=(a,b)=>a+(b-a)*next;
    sun.intensity=mix(base.sun,CLEAR_MORNING.sun);sun.color.copy(base.sunColor).lerp(warm,next);
    hemisphere.intensity=mix(base.hemisphere,CLEAR_MORNING.hemisphere);
    hemisphere.color.copy(base.sky).lerp(sky_,next);hemisphere.groundColor.copy(base.ground).lerp(earth,next);
    if(crossing){if(next>0)sun.position.set(...CLEAR_MORNING.sunPosition);else sun.position.copy(base.position);}
  }
  function setTime(next){
    clearMorning(0);base=null;cityGlow(0);city=null;
    period=['night','dusk'].includes(next)?next:'morning';daylight.setPeriod(period);nightClock.setWalkPeriod?.(period);
    if(period==='morning'&&hemisphere)base={sun:sun.intensity,sunColor:sun.color.clone(),position:sun.position.clone(),
      hemisphere:hemisphere.intensity,sky:hemisphere.color.clone(),ground:hemisphere.groundColor.clone()};
    if(period==='night'&&hemisphere)city={intensity:hemisphere.intensity,ground:hemisphere.groundColor.clone()};
    const dusk=period!=='morning',u=skyMaterial.uniforms;
    u.zenith.value.setHex(dusk?0x685d91:0x6cace0);
    u.horizon.value.setHex(dusk?0xf5ac78:0xd6e7ef);
    u.below.value.setHex(dusk?0xc89583:0xb8cbd2);
    u.sunTint.value.setHex(dusk?0xffa052:0xffe9b6);
    if(period==='night'){
      // Reuse the cold directional light as moonlight. The cap, shoulders
      // and dogs need a lit upper edge where the last streetlamp ends.
      sun.intensity=.36;
      u.zenith.value.setHex(0x10192f);u.horizon.value.setHex(0x384564);
      u.below.value.setHex(0x182136);u.sunTint.value.setHex(0);
    }
    fixtures.forEach(m=>{m.material=dusk?lit:unlit;});
    // In the morning the four pool lights are always at intensity 0: hide them so every lit material runs 1 point light
    // (the lift lamp) instead of 5. Only a period change recompiles; the pool never changes size while it is on.
    lights.forEach(l=>{l.visible=dusk;});
    lastX=Infinity;lastZ=Infinity;
  }
  // outdoor: 0 inside the building .. 1 outside, eased by the player over the seam (journey_seam.js), so the
  // lobby light hands over to the street lamps in a cross-fade instead of switching in one frame.
  function update(position,outdoor=null,raining=false,dt=0,type,cloud=0){
    clearMorning(!raining&&cloud<=CLEAR_MORNING.maxCloud&&type!=='lift'?(outdoor??0):0);
    syncShelters();
    cityGlow(type==='lift'?0:outdoor??0);
    rain?.update?.(position,raining?(outdoor??1):0,Math.min(.1,dt));
    if(duskLights.WET)duskLights.WET.value=raining?(outdoor??1):0;
    followCamera();
    direction.copy(sun.position).sub(sun.target.position).normalize();
    skyMaterial.uniforms.sunDir.value.copy(direction);
    const [x,y,z]=position,[wx,,wz]=context.transform.sceneToWorld(x,y,z,cx,cy);
    puddles?.update?.(wx,wz,duskLights.WET?.value??0);
    if(registry && registry.version!==version){
      version=registry.version;
      frontHeads=[];
      for(const list of registry.sources.values())for(const l of list){
        if(l.frontage)frontHeads.push(context.transform.worldToScene(...l.head,cx,cy));
      }
    }
    if(Math.hypot(wx-lastX,wz-lastZ)>3){
      lastX=wx;lastZ=wz;
      const near=lamps.map(p=>({p,d:Math.hypot(p.p[0]-wx,p.p[1]-wz)}))
        .filter(v=>v.d<120).sort((a,b)=>a.d-b.d).slice(0,pool.length);
      pool.forEach(({group,body,bulb},i)=>{
        const p=near[i]?.p;group.visible=!!p;if(!p)return;
        const [a,b]=p.placement??p.p,[sx,sy,sz]=context.transform.worldToScene(a,context.ground(a,b)+.11,b,cx,cy);
        group.position.set(sx,sy,sz);group.rotation.y=Math.atan2(...p.face);
        body.visible=!!p.corner||Math.hypot(a-context.transform.anchor[0],b-context.transform.anchor[1])>400;
        bulb.visible=period!=='morning';
      });
    }
    carLight.update(position);
    dressing?.update(wx,wz,type==='lift'?0:outdoor??0);
    lights.forEach(l=>{l.intensity=0;});
    if(period!=='morning'){
      const out=outdoor??(Math.hypot(x+cx-1100,z+cy-400)<1500&&y>-1200?0:1);
      let n=0;
      function place(a,b,c,power,range){
        const l=lights[n++];l.position.set(a,b,c);l.distance=range;l.intensity=power;
      }
      if(out<1 && type!=='lift'){
        const floor=CORE.floorHeights.reduce((a,b)=>Math.abs(y-a)<Math.abs(y-b)?a:b);
        // Keep the light well above shoulder height even on the half-landings.
        if(type==='stairs')place(x,y+233,z,11200*(1-out),305);
        else if(floor===CORE.floorHeights[0]){
          // Fixed pools under the lobby panels and over the exit. Fade by distance
          // instead of snapping one bright light from fixture to fixture.
          for(const [a,b] of [[1062,355],[1050,95],[1050,-180]]){
            const fade=Math.min(1,Math.max(0,(450-Math.hypot(x+cx-a,z+cy-b))/170));
            if(fade>0)place(a-cx,floor+274,b-cy,37200*fade*(1-out),417);
          }
        }
        else {
          let closest=null,best=Infinity;   // nearest ceiling fixture on this floor, no per-frame array/sort
          for(const m of fixtures){
            if(!(m.position.y>floor+180 && m.position.y<floor+410))continue;
            const d=Math.hypot(x-m.position.x,z-m.position.z);
            if(d<best){best=d;closest=m;}
          }
          if(closest)place(closest.position.x,floor+232,closest.position.z,39000*(1-out),310);
        }
      }
      if(out>0){
        party.set(x,y,z);
        // Along the courtyard path and under the guardhouse awning, in plan cm.
        for(const [a,b] of [[885,-568],[460,-840],[155,-1325]]){
          if(n<lights.length && Math.hypot(x+cx-a,z+cy-b)<550)place(a-cx,CORE.entrance.grade+227,b-cy,52000*out,490);
        }
        for(const [a,b,c] of frontHeads){
          if(n<lights.length && Math.hypot(a-x,c-z)<1250)place(a,b-18,c,390000*out,1160);
        }
        for(const {group} of pool){
          if(!group.visible||n===lights.length)break;
          if(group.position.distanceTo(party)>1250)continue;
          const {x:a,y:b,z:c}=group.position,theta=group.rotation.y;
          place(a+145*Math.sin(theta),b+573,c+145*Math.cos(theta),285000*out,1080);
        }
        // What is left of the pool goes to the nearest path lamps, so he and the dogs are lit on the trails too.
        const path_=dressing?.heads??[];
        for(let taken=0;n<lights.length&&taken<path_.length;taken++){
          let best=null,bd=950;
          for(const h of path_){
            const d=Math.hypot(h[0]-x,h[2]-z);
            if(d<bd&&!lights.some((l,i)=>i<n&&l.position.x===h[0]&&l.position.z===h[2])){bd=d;best=h;}
          }
          if(!best)break;
          place(best[0],best[1],best[2],130000*out,1000);
        }
      }
    }
  }
  setTime('morning');
  // The sky dome stays centred on the lens that draws the frame (journey_player.js calls this after placing it).
  const followCamera=()=>sky.position.copy(camera.position);
  return {setTime,update,followCamera,get clearSun(){return amount;},dispose(){
    clearMorning(0);cityGlow(0);
    dressing?.dispose();rain?.dispose?.();puddles?.dispose?.();unregisterFar?.();scene.remove(sky,root);skyGeometry.dispose();skyMaterial.dispose();lampGeometry.dispose();
    lampBody.dispose();carLight.dispose();lit.dispose();unlit.dispose();bulbGeometry.dispose();fixtureGeometry.dispose();
    nightClock.setWalkPeriod?.(null);daylight.setPeriod(previous);if(duskLights.WET)duskLights.WET.value=0;
  }};
}
