import {makeStreetGeometry} from './journey_signals.js';
import {CORE} from '../building_core.js';
import {createCarLight} from './journey_car_light.js';

export function createJourneyLighting({THREE:T,scene,camera,sun,daylight,context,source,cx,cy}){
  const previous=daylight.period;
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
  const direction=new T.Vector3(),party=new T.Vector3();
  let period='morning',lastX=Infinity,lastZ=Infinity;
  function setTime(next){
    period=next==='dusk'?'dusk':'morning';daylight.setPeriod(period);
    const dusk=period==='dusk',u=skyMaterial.uniforms;
    u.zenith.value.setHex(dusk?0x685d91:0x6cace0);
    u.horizon.value.setHex(dusk?0xf5ac78:0xd6e7ef);
    u.below.value.setHex(dusk?0xc89583:0xb8cbd2);
    u.sunTint.value.setHex(dusk?0xffa052:0xffe9b6);
    fixtures.forEach(m=>{m.material=dusk?lit:unlit;});
    lastX=Infinity;lastZ=Infinity;
  }
  // outdoor: 0 inside the building .. 1 outside, eased by the player over the seam (journey_seam.js), so the
  // lobby light hands over to the street lamps in a cross-fade instead of switching in one frame.
  function update(position,outdoor=null){
    sky.position.copy(camera.position);
    direction.copy(sun.position).sub(sun.target.position).normalize();
    skyMaterial.uniforms.sunDir.value.copy(direction);
    const [x,y,z]=position,[wx,,wz]=context.transform.sceneToWorld(x,y,z,cx,cy);
    if(Math.hypot(wx-lastX,wz-lastZ)>3){
      lastX=wx;lastZ=wz;
      const near=lamps.map(p=>({p,d:Math.hypot(p.p[0]-wx,p.p[1]-wz)}))
        .filter(v=>v.d<120).sort((a,b)=>a.d-b.d).slice(0,pool.length);
      pool.forEach(({group,body,bulb},i)=>{
        const p=near[i]?.p;group.visible=!!p;if(!p)return;
        const [a,b]=p.placement??p.p,[sx,sy,sz]=context.transform.worldToScene(a,context.ground(a,b)+.11,b,cx,cy);
        group.position.set(sx,sy,sz);group.rotation.y=Math.atan2(...p.face);
        body.visible=Math.hypot(a-context.transform.anchor[0],b-context.transform.anchor[1])>400;
        bulb.visible=period==='dusk';
      });
    }
    carLight.update(position);
    lights.forEach(l=>{l.intensity=0;});
    if(period==='dusk'){
      const out=outdoor??(Math.hypot(x+cx-1100,z+cy-400)<1500&&y>-1200?0:1);
      let free=lights.length;
      if(out<1){
        // The lobby / landing ceiling light (last slot, so the street lamps keep the first ones).
        const floor=CORE.floorHeights.reduce((a,b)=>Math.abs(y-a)<Math.abs(y-b)?a:b),l=lights[lights.length-1];
        l.position.set(1080-cx,floor+235,450-cy);l.intensity=18000*(1-out);free--;
      }
      if(out>0){
        let n=0;party.set(x,y,z);
        for(const {group} of pool){
          if(!group.visible||n===free)break;
          if(group.position.distanceTo(party)>1800)continue;
          lights[n].position.copy(group.position);
          lights[n].position.y+=580;lights[n].intensity=65000*out;n++;
        }
      }
    }
  }
  setTime('morning');
  return {setTime,update,dispose(){
    scene.remove(sky,root);skyGeometry.dispose();skyMaterial.dispose();lampGeometry.dispose();
    lampBody.dispose();carLight.dispose();lit.dispose();unlit.dispose();bulbGeometry.dispose();fixtureGeometry.dispose();
    daylight.setPeriod(previous);
  }};
}
