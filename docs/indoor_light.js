import {portraitLighting} from './room_portrait.js';
import {probes} from './room_probes.js';
import {apertures} from './solar_math.js';
export {createQuality} from './render_quality.js';
import {blockers,shafts} from './window_light.js';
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
  color*=toneMappingExposure;
  float low=min(color.r,min(color.g,color.b));
  color-=low<.08?low-6.25*low*low:.04;
  float peak=max(color.r,max(color.g,color.b));
  if(peak<.76)return color;
  float shoulder=1.-.0576/(peak-.52);
  color*=shoulder/peak;
  return mix(color,vec3(shoulder),1.-1./(.15*(peak-shoulder)+1.));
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

const large=new Set('storage basecab stove sink fridge pantry washer platform studydesk wardrobe shoecab armchair daybed lvtable hutch mobilecab workdesk'.split(' '));
export function casts(f){
  return large.has(f.category)&&!f.elev&&f.visible!==false&&f.w*f.d>=1200;
}

// Bake floor contacts only when the layout changes. No screen-space pass.
function bake(T,M,cx,cy,glow,ray,gi){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=384;
  const ctx=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.flipY=map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  const uv=new T.Vector2(cx+64,cy+48);
  let last;
  function draw(list){
    const key=list.map(f=>[f.x,f.y,f.angle,f.w,f.d,f.h].join(',')).join('|');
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

export function createIndoorLight({T,scene,renderer,sun,hemisphere,M,cx,cy}){
  const chunk=T.ShaderChunk;
  chunk.tonemapping_pars_fragment=chunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',neutral);
  const windows=apertures(M),shell=blockers(M,windows),rays=shafts(T,scene,M,windows,cx,cy);
  const ray={value:new T.Vector3()};
  const gi=probes(T,M,cx,cy),portrait=portraitLighting(T,gi,cx,cy);
  const glow={value:0},ao=bake(T,M,cx,cy,glow,ray,gi),env=panorama(T);
  // Flat paint, no noise map: an unfiltered 64 px grain showed on white walls as
  // hatching that crawled with the camera (owner 12/23).
  const wall=new T.MeshStandardMaterial({color:'#fbfaf7',roughness:.98});
  wall.userData.indoorPlaster=true;
  wall.onBeforeCompile=s=>gi.attach(s,false);
  // One depth-only batch. Never toggle castShadow on shared assets or
  // render the outside neighbourhood into the interior directional map.
  const depthScene=new T.Scene();
  const shapes=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),192);
  shapes.castShadow=true;shapes.frustumCulled=false;depthScene.add(shapes);
  const shadow=renderer.shadowMap,renderDepth=shadow.render.bind(shadow);
  const savedGround=new T.Color(),white=new T.Color();
  let active=false,owner,saved,rainy=0;
  shadow.render=(lights,root,camera)=>{
    if(!active||root!==scene||!shadow.enabled)return renderDepth(lights,root,camera);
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
          alpha=min(.88,.68*fade+.48*core);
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
    put(soft,x,.13,z,w,1,d,yaw);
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
    const {x,y,z}=g.position,a=g.rotation.y;
    if(!dog && track){ track(); return; }
    if(!g.userData.airborne && soft.count<profiles.count){
      profiles.setXY(soft.count,-1,dog?1:0);
      put(soft,x,(dog?Math.max(0,y):0)+.65,z,dog?82:74,1,dog?53:58,a);
    }
    if(dog){
      put(shapes,x,y+21,z,35,17,14,a);
      put(shapes,x+17*Math.cos(a),y+31,z-17*Math.sin(a),14,15,15,a);
    }else{
      put(shapes,x,y+111,z,39,62,22,a);put(shapes,x,y+155,z,21,25,20,a);
      for(const i of [-10,10])put(shapes,x+i*Math.cos(a),y+41,z-i*Math.sin(a),14,82,16,a);
    }
  }
  function update({inside,items,groups,furniture,day,solar=false,beams=true,tier,dt=.016,lamps=0}){
    rainy=inside?rainyDay(day,hemisphere.userData?.overcast):0;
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
    if(active){
      renderer.toneMappingExposure+=(exposure(day,tier,rainy)-renderer.toneMappingExposure)*(1-Math.exp(-dt*6));
    }
    glow.value=active?Math.min(1,day)*.64:0;
    rays(active&&solar&&beams,sun);
    if(active&&tier&&tier.name!=='Low')gi.update(furniture?items:[],day,lamps,tier,dt);
    else gi.disable();
    if(!active)return;
    portrait.desk(furniture&&groups.get('臥室1-2'),dt);
    age+=dt;
    ray.value.copy(sun.position).normalize();
    shapes.count=soft.count=0;
    if(solar)for(const b of shell)put(shapes,b[0]-cx,b[1],b[2]-cy,b[3],b[4],b[5],0);
    const solids=[];
    if(furniture)for(const f of items){
      const g=groups.get(f.id);
      if(f.category==='dog'){actor(g,true);continue;}
      if(!g||!casts(f))continue;
      solids.push(f);
      const h=f.h*g.scale.y;
      put(shapes,g.position.x,h/2,g.position.z,.94*f.w,h,.94*f.d,g.rotation.y);
    }
    actor(owner,false);ao.draw(solids);
    soft.visible=soft.count>0;
    profiles.needsUpdate=shapes.instanceMatrix.needsUpdate=soft.instanceMatrix.needsUpdate=true;
  }
  // Mirror the temporary RENDER dimmer without altering the eased probe
  // state. The frame finally block restores both on normal and error exits.
  const unscaled=new T.Vector3();
  let savedGlow=0;
  function dim(dark){
    gi.power.value.x=unscaled.x*(1-.94*dark);
    gi.power.value.y=unscaled.y*(1-dark);
    glow.value=savedGlow*(1-.94*dark);
  }
  function balance(){
    unscaled.copy(gi.power.value);savedGlow=glow.value;
    white.copy(hemisphere.color);
    if(active){
      // A rainy day is a little cooler than a clear one.
      hemisphere.color.g*=.98+.01*rainy;
      hemisphere.color.b*=.925+.06*rainy;
    }
    if(active&&evening){
      const {lamps,lights,power}=evening;
      lamps.apply(lights,{cx,cy,height:M.wallHeight,power});
      // The blue of the night sky stays outside a lit room.
      hemisphere.color.lerp(warmAir,.75*power*lamps.level(lamps.here));
    }
  }
  function pane(mat){
    if(mat.userData.windowGlow)return;
    mat.userData.windowGlow=true;
    mat.emissive.set(0);
    mat.onBeforeCompile=s=>{
      s.uniforms.windowGlow=glow;
      s.vertexShader='varying float paneHeight;\n'+s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\npaneHeight=(modelMatrix*vec4(transformed,1.)).y;');
      s.fragmentShader='uniform float windowGlow; varying float paneHeight;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.5,.74,1.)*windowGlow*(.18+1.6*smoothstep(68.,205.,paneHeight));');
    };

  }
  return {balance,dim,
    // Room lamps for the next pictures; restoreLamps runs after the bedtime dimmer is undone.
    evening(state){evening=state},restoreLamps(){evening?.lamps.restore()},restoreBalance(){hemisphere.color.copy(white);gi.power.value.copy(unscaled);glow.value=savedGlow},wall,floor:ao.floor,pane,update,get active(){return active;},owner(g){owner=g;track=ownerContacts(T,g,contact,segment);}};
}
