import {portraitLighting} from './room_portrait.js';
import {probes} from './room_probes.js';
import {apertures} from './solar_math.js';
export {createQuality} from './render_quality.js';
import {blockers,shafts} from './window_light.js';
import {createHourLight} from './hour_light.js';
// Interior dimensions are in cm. Three r160 prefilters this linear panorama
// into a cached PMREM. Broad, dim surfaces leave room for the daylight rig.
function panorama(T) {
  const data=new Uint8Array(128*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<128;x++){
    const pane=y>25&&y<46&&x>73&&x<96&&x%8!==0;
    const rgb=pane?[195,224,255]:y<25?[21,13,9]:y>45?[38,35,31]:[24,22,21];
    data.set([...rgb,255],4*(128*y+x));
  }
  const map=new T.DataTexture(data,128,64);
  map.mapping=T.EquirectangularReflectionMapping;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// Indoors only. ACES greyed the white walls and crushed the dark floor, so use
// a neutral shoulder (after Khronos PBR Neutral): colours stay as painted until
// the highlights, which roll off instead of clipping. Outdoors never selects it.
const neutral=`vec3 CustomToneMapping( vec3 color ) {
  float room=clamp((toneMappingExposure-1.)/.2,0.,1.);
  color*=toneMappingExposure;
  if(room<=0.)return color;
  vec3 plain=color;
  float low=min(color.r,min(color.g,color.b));
  color-=low<.08?low-6.25*low*low:.04;
  float peak=max(color.r,max(color.g,color.b));
  if(peak<.76)return mix(plain,color,room);
  float shoulder=1.-.0576/(peak-.52);
  color*=shoulder/peak;
  return mix(plain,mix(color,vec3(shoulder),1.-1./(.15*(peak-shoulder)+1.)),room);
}`;
// One brightness for every quality tier, so a tier change never dims the room.
// The Low tier has no probe shading and needs only a touch less (owner 12/23).
export function exposure(day,tier,rainy=0){
  return (1.3+.4*Math.max(0,Math.min(1,day)))*(tier?.name==='Low'?.95:1)*(1+.25*rainy);
}
// 0..1: how much this is a rainy or heavily overcast *daytime*. `day` is the sun
// after the weather dimmed it by up to 82 %. Clear, evening and night give 0.
export function rainyDay(day,overcast=0){
  const ramp=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
  return ramp(.6,.94,overcast)*ramp(.65,1,day/(1-.82*overcast));
}

// A walk keeps one tone curve from the living room to the street, so no shader is
// rebuilt on the way (owner 12/23). Exposure 1 makes the curve a plain copy, which
// is the street's picture; the flat keeps its own, corridor and lift sit between.
export const BUILDING_EXPOSURE=1.48;
export const DOOR_FADE=.8;   // real seconds
export function inFlat(x,y,h){return x>-80&&x<953&&y>-70&&y<690&&h>-10&&h<400;}
// The door is crossed in under half a second: once he is through it, the fade starts
// as the lens follows him into the doorway rather than after it is out.
export const DOORWAY=720;   // plan x, cm
export function lensInFlat(lens,him){
  return inFlat(...lens)&&(!him||inFlat(him[0],him[1],0)||lens[0]<DOORWAY);
}
// flat: 0..1 how far the lens is in the flat; outdoor: 0..1 how far the party is out of the building.
export function walkLook(flat,outdoor,home=1){
  const building=(1-flat)*(1-outdoor);
  return {building,exposure:1+(home-1)*flat+(BUILDING_EXPOSURE-1)*building};
}
// Plan x0, x1, y0, y1 and top (cm) of the foam mats and the hall runners, which lie
// on the boards (rooms_photo.js). A contact shadow under them is never seen.
export const MATS=[[668,848,224,359,.8],[240,352,443,489,1.1],[238,274,447,487,1.65]];
export function matTop(x,y){
  let top=0;
  for(const [x0,x1,y0,y1,h] of MATS)if(x>=x0&&x<=x1&&y>=y0&&y<=y1)top=Math.max(top,h);
  return top;
}
const large=new Set('storage basecab stove sink fridge pantry washer platform studydesk wardrobe shoecab armchair daybed lvtable hutch mobilecab workdesk'.split(' '));
export function casts(f){
  return large.has(f.category)&&!f.elev&&f.visible!==false&&f.w*f.d>=1200;
}
// Legged things too light for the depth batch still sit on the floor: a paler patch.
const legged=new Set('foldchair sidetable dogstroller garmentrack chair'.split(' '));
export function stands(f){return legged.has(f.category)&&!f.elev&&f.visible!==false;}

// Bake floor contacts only when the layout changes. No screen-space pass.
function bake(T,M,cx,cy,glow,ray,gi,hours){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=384;
  const ctx=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.flipY=map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  const uv=new T.Vector2(cx+64,cy+48);
  let last;
  function draw(list,light=[]){
    const key=[...list,...light].map(f=>[f.x,f.y,f.angle,f.w,f.d,f.h].join(',')).join('|');
    if(key===last)return;
    last=key;
    ctx.fillStyle='white';ctx.fillRect(0,0,512,384);
    ctx.save();ctx.scale(.45,.45);ctx.translate(64,48);
    ctx.shadowColor='rgba(0,0,0,.9)';ctx.shadowBlur=19;
    ctx.fillStyle='#777';ctx.strokeStyle='#888';
    for(const w of M.walls){
      ctx.lineWidth=w.t;
      ctx.beginPath();ctx.moveTo(w.x0,w.y0);ctx.lineTo(w.x1,w.y1);ctx.stroke();
    }
    for(const f of list){
      ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.angle||0);
      ctx.fillRect(-f.w*.46,-f.d*.46,f.w*.92,f.d*.92);ctx.restore();
    }
    ctx.shadowBlur=6;ctx.fillStyle='rgba(22,15,9,.45)';
    for(const f of list){
      ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.angle||0);
      ctx.fillRect(-f.w*.5,-f.d*.5,f.w,f.d);ctx.restore();
    }
    ctx.shadowBlur=11;ctx.fillStyle='rgba(22,15,9,.24)';
    for(const f of light){
      ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.angle||0);
      ctx.fillRect(-f.w*.42,-f.d*.42,f.w*.84,f.d*.84);ctx.restore();
    }
    ctx.restore();map.needsUpdate=true;
  }
  // Project the street-side window on its own floor, including the
  // recessed bay. Only the existing direct daylight drives this highlight.
  function floor(mat,room=''){
    const opening=M.openings?.find(o=>o.sill>0&&o.y0===o.y1&&o.y0<0&&
      (room==='凸窗'?o.name.endsWith('凸窗'):room.startsWith(o.name.split(/臨街|凸窗|窗/)[0])));
    const aperture=opening?new T.Vector4(opening.x0,opening.x1,opening.y0,opening.top):new T.Vector4();

    mat.onBeforeCompile=s=>{
      s.uniforms.windowRay=ray;s.uniforms.sill={value:opening?.sill??0};
      s.uniforms.aperture={value:aperture};s.uniforms.sunlight=glow;
      s.uniforms.planAO={value:map};s.uniforms.planOrigin={value:uv};
      s.vertexShader='varying vec2 planUV;uniform vec2 planOrigin;\n'+s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nplanUV=((modelMatrix*vec4(transformed,1.)).xz+planOrigin)*.45/vec2(512.,384.);');
      s.fragmentShader='varying vec2 planUV;uniform sampler2D planAO;uniform vec3 windowRay;uniform float sill;uniform vec4 aperture;uniform float sunlight;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float contact=texture2D(planAO,planUV).r;
        float bounce=.8;
        if(aperture.w>0.){
          vec2 p=planUV*vec2(512.,384.)/.45-vec2(64.,48.);
          float depth=max(0.,p.y-aperture.z);
          float travel=depth/max(.001,-windowRay.z);
          float x=p.x+windowRay.x*travel;
          float height=windowRay.y*travel;
          float sides=smoothstep(-14.,14.,min(x-aperture.x,aperture.y-x));
          float beam=smoothstep(-9.,9.,min(height-sill,aperture.w-height))
            *smoothstep(0.,.15,-windowRay.z);
          float mullion=smoothstep(0.,8.,abs(x-.5*(aperture.x+aperture.y)));
          bounce+=sunlight*(.46*(1.-smoothstep(0.,275.,depth))+1.4*sides*beam*(.68+.32*mullion));
        }
        diffuseColor.rgb*=max(.24,contact*contact)*bounce;
      `);
      gi.attach(s,true);
      hours.attach(s,true);
    };
  }
  return {floor,draw};
}

// The FPV root is the stance origin, over a metre behind the hands
// during a floor exercise. Read the final pose, never the requested pose.
// Cache bones at avatar load. Nothing here moves a joint or skins a mesh.
function ownerContacts(T, root, contact, segment) {
  const bones = Object.create(null);
  root?.traverse?.(o => { if(o.isBone) bones[o.name.toLowerCase()] = o; });
  const {head} = bones;
  const sides = ['l','r'].map(side => {
    const b = {};
    for(const key of ['upperarm','lowerarm','palm','upperleg','lowerleg','foot']) b[key] = bones[key + side];
    return b;
  });
  if(!head || sides.some(b => Object.values(b).some(j => !j))) return null;

  // Light-weight longitudinal samples on the rounded sneaker. +Y is
  // heel to toe in bone space. During toe-off the back of the sole
  // rises while only the toe spring should still darken the floor.
  const sole = [];
  for(let i=0; i<=14; i++) {
    const u = .025 + i*.068;
    sole.push(new T.Vector3(-.015, -.10 + .70*u, -.116 + .037 * Math.max(0,(u-.78)/.22)**2));
  }
  const points = sole.map(() => new T.Vector3());
  const center = new T.Vector3(), dir = new T.Vector3();
  const hip = new T.Vector3(), chest = new T.Vector3(), crown = new T.Vector3();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  function touch(bone, hand) {
    const m = bone.matrixWorld;
    dir.setFromMatrixColumn(m,1).normalize();
    let h, width, length;
    if(hand) {
      // Palm and extended fingertips share the footprint under load.
      center.set(0,.35,-.052).applyMatrix4(m);
      h = center.y; width = 23; length = 36;
    } else {
      h=Infinity;
      for(let i=0; i<points.length; i++) {
        points[i].copy(sole[i]).applyMatrix4(m);
        h=Math.min(h,points[i].y);
      }
      center.set(0,0,0);
      let support=0;
      for(const point of points) {
        const k=Math.max(0,1-(point.y-h)/1.5);
        center.addScaledVector(point,k); support+=k;
      }
      center.multiplyScalar(1/support);
      width = 30; length = 23+24*support/points.length;
    }
    if(h>=26) return;
    const lift=Math.max(0,h-.65), spread=Math.min(1,lift/14);
    const strength=(1-lift/26)**2/(1+.075*lift);
    contact(center.x,center.z,width+14*spread,length+16*spread,Math.atan2(dir.x,dir.z),
      (hand ? .7 : .84)*strength,spread);
  }
  function limb(upper,bend,end,diameter) {
    a.setFromMatrixPosition(upper.matrixWorld);
    b.setFromMatrixPosition(bend.matrixWorld);
    c.setFromMatrixPosition(end.matrixWorld);
    segment(a,b,diameter,diameter);
    segment(b,c,diameter*.84,diameter*.84);
  }
  return () => {
    head.updateWorldMatrix(true,false);
    hip.set(0,0,0);chest.set(0,0,0);
    for(const side of sides) {
      side.foot.updateWorldMatrix(true,false);
      side.palm.updateWorldMatrix(true,false);
      touch(side.foot,false);
      touch(side.palm,true);
      limb(side.upperleg,side.lowerleg,side.foot,14);
      hip.addScaledVector(a,.5);
      limb(side.upperarm,side.lowerarm,side.palm,10);
      chest.addScaledVector(a,.5);
    }
    // Use shoulders to set the actual transverse axis, even when the
    // torso lies flat. This keeps the directional silhouette off the wall.
    dir.setFromMatrixPosition(sides[0].upperarm.matrixWorld)
      .sub(a.setFromMatrixPosition(sides[1].upperarm.matrixWorld)).normalize();
    segment(hip,chest,36,22,dir);
    crown.set(0,.42,0).applyMatrix4(head.matrixWorld);
    segment(a.setFromMatrixPosition(head.matrixWorld),crown,19,20,dir);
    const dx=chest.x-hip.x,dz=chest.z-hip.z;
    const length=Math.hypot(dx,dz), low=Math.max(0,1-(hip.y+chest.y)/174);
    contact((hip.x+chest.x)/2,(hip.z+chest.z)/2,76,76+length,Math.atan2(dx,dz),
      .13+.24*low,1);
  };
}

export function createIndoorLight({T,scene,renderer,sun,hemisphere,fill,M,cx,cy}){
  const chunk=T.ShaderChunk;
  chunk.tonemapping_pars_fragment=chunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',neutral);
  const windows=apertures(M),shell=blockers(M,windows),rays=shafts(T,scene,M,windows,cx,cy);
  const ray={value:new T.Vector3()};
  const gi=probes(T,M,cx,cy),hours=createHourLight(T,M,cx,cy,windows),portrait=portraitLighting(T,gi,cx,cy,hours.uniforms);
  const glow={value:0},ao=bake(T,M,cx,cy,glow,ray,gi,hours),env=panorama(T);
  // Flat paint, no noise map: an unfiltered 64 px grain showed on white walls as
  // hatching that crawled with the camera (owner 12/23).
  const wall=new T.MeshStandardMaterial({color:'#fbfaf7',roughness:.98});
  wall.userData.indoorPlaster=true;
  wall.onBeforeCompile=s=>{gi.attach(s,false);hours.attach(s,false);};
  // One depth-only batch. Never toggle castShadow on shared assets or
  // render the outside neighbourhood into the interior directional map.
  const depthScene=new T.Scene();
  const shapes=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),192);
  shapes.castShadow=true;shapes.frustumCulled=false;depthScene.add(shapes);
  const shadow=renderer.shadowMap,renderDepth=shadow.render.bind(shadow);
  const savedGround=new T.Color(),white=new T.Color();
  let active=false,owner,saved,rainy=0;
  // The walk: what the lights were at home, how far the lens still is in the flat.
  const home={sun:0,sunColor:new T.Color(),sunPosition:new T.Vector3(),sky:0,skyColor:new T.Color(),ground:new T.Color(),fill:0,exposure:1,lamps:0};
  let walking=false,step=1,flat=1,outdoor=0,dark=null,dimmed=1,away=false;
  const scaled=new Map(),real={sunColor:new T.Color(),sunPosition:new T.Vector3(),skyColor:new T.Color(),ground:new T.Color()};
  const eased={sunColor:new T.Color(),sunPosition:new T.Vector3(),skyColor:new T.Color(),ground:new T.Color()};
  let lightEaseReady=false,lightDt=0;
  let lit=false;
  // Room reflections fade by strength: swapping the map away would rebuild shaders.
  function reflections(k){
    if(k===dimmed)return;
    if(k>0&&k<1){
      scene.traverse(o=>{
        for(const m of [].concat(o.material??[]))if(m.isMeshStandardMaterial&&!m.envMap&&!scaled.has(m))scaled.set(m,m.envMapIntensity);
      });
      for(const [m,v] of scaled)m.envMapIntensity=v*k;
    }else{
      for(const [m,v] of scaled)m.envMapIntensity=v;
      scaled.clear();
    }
    dimmed=k;
  }
  // Called every frame before the lamps. Off a walk it only remembers the home.
  function walk({on,camera,target,dt,lamps}){
    if(!on){
      if(walking){
        walking=false;away=false;reflections(1);
        // The walk's daylight preset wrote the sky light over the room's.
        if(active){scene.environment=env;savedGround.copy(hemisphere.groundColor);hemisphere.groundColor.set(0x887665);}
      }
      if(active){
        home.sun=sun.intensity;home.sunColor.copy(sun.color);home.sunPosition.copy(sun.position);
        home.sky=hemisphere.intensity;home.skyColor.copy(hemisphere.color);home.ground.copy(hemisphere.groundColor);
        home.fill=fill?.intensity??0;home.exposure=renderer.toneMappingExposure;
      }
      home.lamps=lamps;
      return {flat:active?1:0,lamps};
    }
    const goal=lensInFlat([camera.position.x+cx,camera.position.z+cy,camera.position.y],
      target&&[target.x+cx,target.z+cy])?1:0;
    if(!walking){walking=true;step=active?1:0;}
    step+=Math.sign(goal-step)*Math.min(Math.abs(goal-step),Math.min(.1,dt)/DOOR_FADE);
    flat=step*step*(3-2*step);
    return {flat,lamps:lamps+(home.lamps-lamps)*flat};
  }
  shadow.render=(lights,root,camera)=>{
    if(!active||away||root!==scene||!shadow.enabled)return renderDepth(lights,root,camera);
    if(lights.includes(sun))renderDepth([sun],depthScene,camera);
  };
  const footprint = new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  // One transparent draw for both dogs and the owner. The default slot
  // keeps the original two/four-pad fallback for actors without a rig.
  const profiles = new T.InstancedBufferAttribute(new Float32Array(8*2),2);
  footprint.setAttribute('contactProfile',profiles);
  const soft=new T.InstancedMesh(footprint,
    new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:`attribute vec2 contactProfile; varying vec2 v; varying vec2 style;
        void main(){
          style=contactProfile;
          v=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 v; varying vec2 style;
      void main(){
        float radius=dot(v,v);
        float fade=pow(max(0.,1.-radius),2.);
        float alpha;
        if(style.x<0.) {
          vec2 feet=abs(v)-mix(vec2(.29,.0),vec2(.37,.30),style.y);
          float core=exp(-dot(feet*vec2(7.,4.),feet*vec2(7.,4.)));
          alpha=-style.x*min(.88,.68*fade+.48*core);
        } else {
          alpha=style.x*mix(exp(-radius*5.)*smoothstep(0.,.2,1.-radius), fade, style.y);
        }
        gl_FragColor=vec4(.025,.013,.008,alpha);
      }`}),profiles.count);
  soft.name='Indoor foot contacts';soft.visible=false;soft.frustumCulled=false;
  soft.raycast=()=>{};scene.add(soft);
  const obj=new T.Object3D(),adjusted=new WeakMap();
  let age=0,evening=null;
  const warmAir=new T.Color(0xfff1df);
  function put(batch,x,y,z,w,h,d,yaw){
    if(batch.count>=batch.instanceMatrix.count)return;
    // The previous limb caster can leave pitch and roll on this helper.
    obj.position.set(x,y,z);obj.rotation.set(0,yaw,0);obj.scale.set(w,h,d);obj.updateMatrix();
    batch.setMatrixAt(batch.count++,obj.matrix);
  }
  let track;
  function contact(x,z,w,d,yaw,alpha,blur) {
    if(soft.count>=profiles.count)return;
    profiles.setXY(soft.count,alpha,blur);
    put(soft,x,.13+matTop(x+cx,z+cy),z,w,1,d,yaw);
  }
  const cross=new T.Vector3(), along=new T.Vector3(), normal=new T.Vector3();
  const vertical=new T.Vector3(0,1,0),basis=new T.Matrix4();
  function segment(start,end,width,depth,across) {
    if(shapes.count>=shapes.instanceMatrix.count)return;
    along.copy(end).sub(start);
    const length=along.length();
    if(length<.01)return;
    along.multiplyScalar(1/length);
    obj.position.lerpVectors(start,end,.5);
    obj.scale.set(width,length+5,depth);
    if(across){
      normal.crossVectors(across,along).normalize();
      cross.crossVectors(along,normal);
      obj.quaternion.setFromRotationMatrix(basis.makeBasis(cross,along,normal));
    }else obj.quaternion.setFromUnitVectors(vertical,along);
    obj.updateMatrix();
    shapes.setMatrixAt(shapes.count++,obj.matrix);
  }
  function actor(g,dog){
    if(!g?.visible)return;
    if(age>=(adjusted.get(g)??0)){
      g.traverse(o=>{
        const m=o.material;
        if(Array.isArray(m))m.forEach(mat=>portrait.apply(mat,dog));
        else portrait.apply(m,dog);
        if(m?.isMeshStandardMaterial&&!m.metalness&&m.roughness>=.7){
          m.roughness=dog ? Math.min(.89,m.roughness) : m.name==='Skin' ? .72 : Math.min(.86,m.roughness);
          m.envMapIntensity=dog ? .32 : .55;
        }
      });
      adjusted.set(g,age+1);
    }
    const {x,y,z}=g.position,a=g.rotation.y,up=g.userData.aloft|0;
    if(!dog && track){ track(); return; }
    if(!g.userData.airborne && soft.count<profiles.count){
      profiles.setXY(soft.count,up/200-1,dog?1:0);
      put(soft,x,(dog&&!up?Math.max(0,y):0)+.65+matTop(x+cx,z+cy),z,dog?82+up/6:74,1,dog?53+up/9:58,a);
    }
    if(dog){
      put(shapes,x,y+21,z,35,17,14,a);
      put(shapes,x+17*Math.cos(a),y+31,z-17*Math.sin(a),14,15,15,a);
    }else{
      put(shapes,x,y+111,z,39,62,22,a);put(shapes,x,y+155,z,21,25,20,a);
      for(const i of [-10,10])put(shapes,x+i*Math.cos(a),y+41,z-i*Math.sin(a),14,82,16,a);
    }
  }
  function update({inside,items,groups,furniture,day,solar=false,beams=true,tier,dt=.016,lamps=0,walkOutdoor=0,period,curtain=1}){
    lightDt=dt;
    if(!inside||walking)lightEaseReady=false;
    rainy=inside&&!walking?rainyDay(day,hemisphere.userData?.overcast):walking?rainy:0;
    outdoor=walkOutdoor;away=walking&&flat<.5;
    if(active!==inside){
      active=inside;
      if(active){
        saved=[renderer.toneMapping,renderer.toneMappingExposure,scene.environment];
        renderer.toneMapping=T.CustomToneMapping;renderer.toneMappingExposure=exposure(day,tier,rainy);
        // Reduce underside fill without affecting the outdoor lighting rig.
        savedGround.copy(hemisphere.groundColor);
        hemisphere.groundColor.set(0x887665);
        scene.environment=env;
      }else{
        [renderer.toneMapping,renderer.toneMappingExposure,scene.environment]=saved;
        hemisphere.groundColor.copy(savedGround);
        soft.visible=false;
      }
    }
    if(active&&walking){
      renderer.toneMappingExposure=walkLook(flat,outdoor,home.exposure).exposure;
      reflections(flat);
      dark??=new T.DataTexture(new Uint8Array(128*64*4),128,64);
      dark.mapping=T.EquirectangularReflectionMapping;
      dark.magFilter=dark.minFilter=T.LinearFilter;
      if(!dark.version)dark.needsUpdate=true;
      scene.environment=flat>0?env:dark;
    }else if(active){
      renderer.toneMappingExposure+=(exposure(day,tier,rainy)-renderer.toneMappingExposure)*(1-Math.exp(-dt*6));
    }
    // On a walk the room keeps the light it had: nothing is worked out again, only faded.
    if(!walking){
      glow.value=active?Math.min(1,day)*.64:0;
      rays(active&&solar&&beams,sun);
      if(active&&tier&&tier.name!=='Low')gi.update(furniture?items:[],day,lamps,tier,dt);
      else gi.disable();
    }else if(away)rays(false,sun);
    // On a walk the room keeps the hour it had, like the rest of its light.
    if(!walking)hours.update({active,period:solar?undefined:period,curtain,dt,overcast:hemisphere.userData?.overcast??0,
      glow:glow.value,power:Math.min(1,lamps),level:evening?.lamps.level});
    if(!active)return;
    portrait.desk(furniture&&groups.get('臥室1-2'),dt);
    age+=dt;
    ray.value.copy(walking?home.sunPosition:sun.position).normalize();
    shapes.count=soft.count=0;
    if(solar)for(const b of shell)put(shapes,b[0]-cx,b[1],b[2]-cy,b[3],b[4],b[5],0);
    const solids=[],light=[];
    if(furniture)for(const f of items){
      const g=groups.get(f.id);
      if(f.category==='dog'){actor(g,true);continue;}
      if(g&&stands(f))light.push(f);
      if(!g||!casts(f))continue;
      solids.push(f);
      const h=f.h*g.scale.y;
      put(shapes,g.position.x,h/2,g.position.z,.94*f.w,h,.94*f.d,g.rotation.y);
    }
    actor(owner,false);ao.draw(solids,light);
    soft.visible=soft.count>0&&!away;
    profiles.needsUpdate=shapes.instanceMatrix.needsUpdate=soft.instanceMatrix.needsUpdate=true;
  }
  // Mirror the temporary RENDER dimmer without altering the eased probe
  // state. The frame finally block restores both on normal and error exits.
  const unscaled=new T.Vector3();
  let savedGlow=0,share=1;
  function dim(dark){
    gi.power.value.x=unscaled.x*share*(1-.94*dark);
    gi.power.value.y=unscaled.y*share*(1-dark);
    glow.value=savedGlow*share*(1-.94*dark);
    hours.share(share*(1-dark),share*(1-.94*dark),share);
  }
  // For one picture of a walk: the home's sun and sky in the flat, a warm lit
  // corridor and lift outside it. The walk's own values come back afterwards.
  const corridor=new T.Color(0xffe6c8),corridorFloor=new T.Color(0xb59c80),mix=(a,b,k)=>a+(b-a)*k;
  function walkLights(){
    lit=true;
    Object.assign(real,{sun:sun.intensity,sky:hemisphere.intensity,fill:fill?.intensity??0});
    real.sunColor.copy(sun.color);real.sunPosition.copy(sun.position);
    real.skyColor.copy(hemisphere.color);real.ground.copy(hemisphere.groundColor);
    sun.intensity=mix(sun.intensity,home.sun,flat);sun.color.lerp(home.sunColor,flat);
    // The sun jumps only while nothing of the flat's light is left to see.
    if(flat>.5)sun.position.copy(home.sunPosition);
    hemisphere.intensity=mix(hemisphere.intensity,home.sky,flat);
    const warm=walkLook(flat,outdoor,home.exposure).building;
    hemisphere.color.lerp(home.skyColor,flat).lerp(corridor,.6*warm);
    hemisphere.groundColor.lerp(home.ground,flat).lerp(corridorFloor,.6*warm);
    if(fill)fill.intensity=mix(fill.intensity,home.fill,flat);
  }
  // Save the requested rig before easing it. The render finally block restores
  // these values so the daylight controls retain their own settings.
  function easeLights(){
    lit=true;
    real.sun=sun.intensity;real.sky=hemisphere.intensity;real.fill=fill?.intensity??0;
    real.sunColor.copy(sun.color);real.sunPosition.copy(sun.position);
    real.skyColor.copy(hemisphere.color);real.ground.copy(hemisphere.groundColor);
    const k=lightEaseReady?1-Math.exp(-Math.max(0,lightDt)*4):1;
    lightEaseReady=true;
    eased.sun= k===1?real.sun:mix(eased.sun,real.sun,k);
    eased.sky= k===1?real.sky:mix(eased.sky,real.sky,k);
    eased.fill=k===1?real.fill:mix(eased.fill,real.fill,k);
    if(k===1){
      eased.sunColor.copy(real.sunColor);eased.sunPosition.copy(real.sunPosition);
      eased.skyColor.copy(real.skyColor);eased.ground.copy(real.ground);
    }else{
      eased.sunColor.lerp(real.sunColor,k);eased.sunPosition.lerp(real.sunPosition,k);
      eased.skyColor.lerp(real.skyColor,k);eased.ground.lerp(real.ground,k);
    }
    sun.intensity=eased.sun;sun.color.copy(eased.sunColor);sun.position.copy(eased.sunPosition);
    hemisphere.intensity=eased.sky;hemisphere.color.copy(eased.skyColor);hemisphere.groundColor.copy(eased.ground);
    if(fill)fill.intensity=eased.fill;
  }
  function balance(){
    unscaled.copy(gi.power.value);savedGlow=glow.value;
    share=walking?flat:1;
    if(walking){walkLights();gi.power.value.multiplyScalar(share);glow.value*=share;}
    else if(active)easeLights();
    white.copy(hemisphere.color);
    if(active){
      // A rainy day is a little cooler than a clear one.
      const k=walking?flat:1;
      hemisphere.color.g*=1-k*(.02-.01*rainy);
      hemisphere.color.b*=1-k*(.075-.06*rainy);
    }
    if(active&&evening){
      const {lamps,lights,power}=evening;
      lamps.apply(lights,{cx,cy,height:M.wallHeight,power});
      // The blue of the night sky stays outside a lit room.
      hemisphere.color.lerp(warmAir,.75*power*lamps.level(lamps.here)*(walking?flat:1));
    }
    // Furniture and people take the hour too. Only the sky light's colour is
    // scaled, which restoreBalance puts back; lamps are put back by restoreLamps.
    const hour=active&&hours.grade()&&hours.uniforms;
    if(hour){
      const k=walking?flat:1,tint=.95*hour.hourCast.value*k,c=hemisphere.color,night=hour.hourNight.value*k;
      const colour=hour.hourColour.value;
      c.r*=1+(colour.x-1)*tint;c.g*=1+(colour.y-1)*tint;c.b*=1+(colour.z-1)*tint;
      c.multiplyScalar(1-.5*night*(1-.6*hour.hourDusk.value));
      if(evening)for(let i=0;i<evening.lights.length;i++)evening.lights[i].intensity*=1+.5*night;
      hours.key(evening?.lamps.spots[evening.lamps.here]);
    }
  }
  function pane(mat,frost=false){
    if(mat.userData.windowGlow)return;
    mat.userData.windowGlow=true;
    if(!frost)mat.emissive.set(0);
    mat.onBeforeCompile=s=>{
      s.uniforms.paneLight=hours.pane;s.uniforms.paneShare=hours.paneShare;s.uniforms.paneTwilight=hours.paneTwilight;
      s.uniforms.paneFrost={value:frost?1:0};s.uniforms.paneNight=hours.uniforms.hourNight;
      s.uniforms.frostLight=hours.frost;s.uniforms.frostDay=hours.frostDay;s.uniforms.paneLamp=hours.uniforms.hourFace;
      s.uniforms.frostShare=hours.frostShare;
      s.vertexShader='varying float paneHeight;\n'+s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\npaneHeight=(modelMatrix*vec4(transformed,1.)).y;');
      s.fragmentShader='uniform vec3 paneLight,frostLight;uniform float paneShare,paneTwilight,paneFrost,paneNight,frostDay,paneLamp,frostShare; varying float paneHeight;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nfloat etched=paneFrost*frostShare*max(paneTwilight,paneNight);\ndiffuseColor.rgb*=mix(1.,.07,etched);\ndiffuseColor.rgb*=mix(1.,frostDay,paneFrost*frostShare);\ntotalEmissiveRadiance*=1.-paneFrost*frostShare;\ndiffuseColor.a=mix(diffuseColor.a,.42,paneTwilight*paneShare*(1.-paneFrost));\ntotalEmissiveRadiance+=mix(paneLight*paneShare*(.18+1.6*smoothstep(68.,205.,paneHeight)),(frostLight*.85+vec3(.025,.013,.005)*paneLamp)*frostShare*paneShare,paneFrost);\n');
    };
  }
  function mat(mesh){
    // The room furniture shares this material, so isolate the mats before
    // adding the floor lighting. Geometry and draw count stay unchanged.
    mesh.material=mesh.material.clone();
    mesh.material.onBeforeCompile=hours.attachMat;
  }
  return {balance,dim,mat,
    // Room lamps for the next pictures; restoreLamps runs after the bedtime dimmer is undone.
    evening(state){evening=state},restoreLamps(){evening?.lamps.restore()},restoreBalance(){
      hemisphere.color.copy(white);gi.power.value.copy(unscaled);glow.value=savedGlow;hours.share(active?1:0,1);
      if(!lit)return;
      lit=false;
      sun.intensity=real.sun;sun.color.copy(real.sunColor);sun.position.copy(real.sunPosition);
      hemisphere.intensity=real.sky;hemisphere.color.copy(real.skyColor);hemisphere.groundColor.copy(real.ground);
      if(fill)fill.intensity=real.fill;
    },walk,get interior(){return active&&!away;},wall,floor:ao.floor,pane,update,get active(){return active;},owner(g){owner=g;track=ownerContacts(T,g,contact,segment);}};
}
