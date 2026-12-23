import * as shelterLib from './shelter.js';
// Scene positions are centimetres. Reflections use actual lamp positions in
// view space, so the highlights track the viewer without a second scene pass.
export function journeyRain(T,root,road) {
  const wet={value:0},time={value:0};
  const before=road?.onBeforeCompile,key=road?.customProgramCacheKey;
  if(road){
    road.customProgramCacheKey=()=> 'journey-wet-road-5';
    road.onBeforeCompile=function(s,...args){
      before?.call(this,s,...args);
      Object.assign(s.uniforms,{wet,walkTime:time});
      // The road batch also contains absorbent dirt and jointed slabs.
      const surface=s.fragmentShader.includes('varying vec2 vTrail;')?
        'vTrail.y>.5 ? .04 : vTrail.y < -.5 && vTrail.y >= -2.5 ? .32 : 1.':'1.';
      // World position for the puddle mask (roads are static, so the model matrix is the identity).
      s.vertexShader='varying vec3 vWp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vWp=(modelMatrix*vec4(transformed,1.0)).xyz;');
      s.fragmentShader=`uniform float wet,walkTime; varying vec3 vWp;
        float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x),f.y);}
        `+s.fragmentShader.replace('#include <opaque_fragment>',`
        if(wet>0.0){
          float sealed=${surface};
          vec3 eye=normalize(vViewPosition);
          vec3 n=normalize(normal + vec3(.018*sin(vViewPosition.x*.21+walkTime),.012*sin(vViewPosition.z*.3),0.0));
          // Standing water: a still mirror-like patch (roughly a third of the road) in the dips.
          float pud=smoothstep(.5,.62,vnoise(vWp.xz/260.0)*.65+vnoise(vWp.xz/90.0)*.35)*wet;
          vec3 sheen=vec3(.09,.13,.2)*pow(1.0-max(0.0,dot(eye,n)),3.0);
          vec3 pools=vec3(.1,.14,.22)*pow(1.0-max(0.0,dot(eye,normal)),2.0);
          #if NUM_POINT_LIGHTS > 0
          for(int i=0;i<NUM_POINT_LIGHTS;i++){
            vec3 l=pointLights[i].position+vViewPosition;
            float shine=pow(max(dot(reflect(-normalize(l),n),eye),0.0),24.0);
            float mirror=pow(max(dot(reflect(-normalize(l),normalize(normal)),eye),0.0),64.0);
            float fall=1.0/max(1.0,dot(l,l));
            sheen+=shine*pointLights[i].color*fall;
            pools+=mirror*pointLights[i].color*fall*2.5;
          }
          #endif
          // Matte soil darkens in rain. Only sealed surfaces reflect sky.
          outgoingLight*=1.-wet*mix(.24,.40,sealed);
          outgoingLight+=sheen*wet*sealed;
          outgoingLight=mix(outgoingLight,outgoingLight*.52+pools*.68+vec3(.012,.016,.021),pud*sealed);
        }
        #include <opaque_fragment>`);
    };
    road.needsUpdate=true;
  }
  const count=660,points=new Float32Array(count*6),phase=new Float32Array(count);
  for(let i=0;i<count;i++){
    const x=Math.random()*1600-800,z=Math.random()*1600-800,y=Math.random()*600;
    points.set([x,y,z,x+2,y-18,z],i*6);phase[i]=y;
  }
  // Covered walkways: only the shelters near the viewer are kept (scene centimetres).
  const near=shelterLib.createShelterSet?.();
  let all=[],listed=false,lx=Infinity,lz=Infinity;
  function pick(px,pz){
    lx=px;lz=pz;near.count=0;
    for(const s of all){
      if(near.count>=near.top.length)break;
      let cx=0,cz=0;for(let i=0;i<4;i++){cx+=s.q[i*2]/4;cz+=s.q[i*2+1]/4;}
      if(Math.hypot(cx-px,cz-pz)>1250)continue;
      near.q.set(s.q,near.count*8);near.top[near.count++]=s.top;
    }
  }
  const geom=new T.BufferGeometry(),attr=new T.BufferAttribute(points,3);
  geom.setAttribute('position',attr);
  const drops=new T.LineSegments(geom,new T.LineBasicMaterial({color:0xcde6ff,transparent:true,opacity:.46,depthWrite:false}));
  drops.frustumCulled=false;root.add(drops);
  return {
    // list: [{q:[x0,z0,x1,z1,x2,z2,x3,z3], top}] in scene centimetres.
    setShelters(list){all=list;listed=true;lx=Infinity;},
    update(pos,amount,dt){
      wet.value=amount;drops.visible=amount>0;
      if(!drops.visible)return;
      time.value+=dt;drops.position.set(...pos);drops.material.opacity=.46*amount;
      if(listed&&near&&Math.hypot(pos[0]-lx,pos[2]-lz)>150)pick(pos[0],pos[2]);
      const cover=listed&&near&&near.count>0;
      for(let k=0;k<count;k++){
        const i=k*6+1,y=phase[k]=(phase[k]+600-770*dt)%600;
        // A streak under a roof collapses to a point (nothing drawn).
        const bottom=Math.max(0,y-18);
        // Clip a whole streak if either endpoint reaches under the hood.
        const under=cover&&(shelterLib.sheltered?.(near,pos[0]+points[i-1],pos[1]+bottom,pos[2]+points[i+1])||
          shelterLib.sheltered?.(near,pos[0]+points[i-1]+2,pos[1]+bottom,pos[2]+points[i+1]));
        points[i]=y;points[i+3]=under?y:bottom;points[i+2]=points[i-1]+(under?0:2);
      }
      attr.needsUpdate=true;
    },
    dispose(){
      if(road){road.onBeforeCompile=before;road.customProgramCacheKey=key;road.needsUpdate=true;}
      root.remove(drops);geom.dispose();drops.material.dispose();
    }
  };
}
