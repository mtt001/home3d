import {petContact} from './dog_fur_contact.js';
import {bendCoat,neckFold,posture} from './dog_fur_motion.js';
import {expressionLayer} from './dog_fur_face.js';
// Local centimetres. One instanced triangle per guard hair, two draws per dog.
// Sample the actual sculpt, including pigment transitions, without copying maps.
export function furTier(query){
  const value=new URLSearchParams(query).get('dogFur');
  return value==='0'||value==='low'?0:value==='medium'?1:2;
}
export function density(tier,distance){
  const x=Math.min(1,Math.max(0,(distance-95)/(tier===1?160:320)));
  return (tier===2?1:tier===1?.43:0)*(1-x*x*(3-2*x));
}

function fins(T,source,tail,tier,uniforms){
  // Sample the standing shape: a lowered neck is turned again in the shader.
  const {color:c}=source.geometry.attributes,{rest,restNormal}=source.geometry.userData;
  const p=rest?new T.BufferAttribute(rest,3):source.geometry.attributes.position;
  const n=restNormal?new T.BufferAttribute(restNormal,3):source.geometry.attributes.normal;
  const index=source.geometry.index;
  if(!c||!index||!n)return;
  const data={strand:[],axis:[],tint:[]};
  let seed=tail?271:101;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // The sculpt's own locks carry the outline now; the fins only soften between them.
  const limit=Math.ceil((tail?450:2200)*density(tier,0));
  const point=new T.Vector3(),normal=new T.Vector3(),color=new T.Vector3();
  for(let i=0;i<limit*5&&data.strand.length<limit*4;i++){
    const k=Math.floor(random()*index.count/3)*3;
    const a=index.getX(k),b=index.getX(k+1),d=index.getX(k+2);
    const u=Math.sqrt(random()),v=random()*u;
    const sample=(attr,out)=>{
      const value=f=>attr[f](a)*(1-u)+attr[f](b)*(u-v)+attr[f](d)*v;
      return out.set(value('getX'),value('getY'),value('getZ'));
    };
    sample(c,color);
    // Skip cool nylon, lime straps and metal fittings.
    if(color.x<.19||color.y>color.x*1.04||color.z>color.x*1.12||color.y>1.75*color.z&&color.x<1.13*color.y)continue;
    sample(p,point);sample(n,normal).normalize();
    data.strand.push(...point.toArray(),random());
    data.axis.push(...normal.toArray());
    data.tint.push(...color.toArray());
  }
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-.11,0,0,.11,0,0,0,.85,0],3));
  g.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0],3));
  for(const [key,array] of Object.entries(data))
    g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(array),key==='strand'?4:3));
  g.boundingSphere=source.geometry.boundingSphere?.clone()||new T.Sphere(new T.Vector3(),60);
  g.boundingSphere.radius+=3;
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.87});
  material.customProgramCacheKey=()=> 'dog-fin-v5-'+tail;
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms);
    s.vertexShader=bendCoat+neckFold+'attribute vec4 strand; attribute vec3 axis,tint; varying vec3 coatTint; uniform float flutter,wet,span;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=axis;')
      .replace('#include <begin_vertex>',`
        float chest=smoothstep(5.,15.,strand.x);
        float len=${tail?'1.46':'(.68+.64*chest)'}*(.5+.68*strand.w);
        vec3 flow=${tail?'vec3(-.25,1.,.0)':'vec3(-.83+.7*chest,-.33-.44*chest,0.)'};
        vec3 crossAxis=cross(axis,flow);
        vec3 width=normalize(crossAxis+vec3(.02,.01,.03));
        vec3 lean=flow+axis*(.61-.32*wet)+vec3(0.,-.29*wet,flutter*(.6+strand.w));
        vec3 transformed=strand.xyz-axis*.065+span*(width*position.x*(1.-.35*wet)+position.y*len*lean);
        ${tail?'transformed=mix(transformed,strand.xyz,settle*.4);':`
          float press=settle*(1.-smoothstep(13.,23.,strand.y));
          transformed=coatCurve(neckFold(mix(transformed,strand.xyz,press*.94)));
        `}
        coatTint=tint*(.76+.24*position.y)*(1.-.24*wet);`);
    s.fragmentShader='varying vec3 coatTint;\n'+s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;').replace('#include <color_fragment>','diffuseColor.rgb*=coatTint;');
  };
  const mesh=new T.Mesh(g,material);
  mesh.name='dog-fins';mesh.userData.dogDetail=true;
  mesh.visible=false;
  source.add(mesh);
  return mesh;
}

export function dress(T,root,tier,sara=false){
  if(!tier)return;
  const motion={flexion:{value:0},settle:{value:0},sideCurl:{value:0},sleep:{value:0}};
  const neck={value:0};
  const uniforms={...motion,neck,flutter:{value:0},wet:{value:0},span:{value:1}};
  const layers=[],surfaces=[];
  for(const name of ['body','tail','head','front-near-hip','front-far-hip','rear-near-hip','rear-far-hip']){
    const part=root.getObjectByName('sculpt-'+name)?.children[0];
    if(!part?.isMesh)continue;
    const layer=(name==='body'||name==='tail')&&fins(T,part,name==='tail',tier,uniforms);
    if(layer)layers.push(layer);
    const mat=part.material,base=mat.color.clone(),rough=mat.roughness;
    surfaces.push(wet=>{
      mat.color.copy(base).multiplyScalar(1-.22*wet);
      mat.roughness=rough*(1-.58*wet);
    });
  }
  const face=expressionLayer(T,root,tier,sara,motion);
  let t=0,wet=0,flow=0;
  const step=(dt,pose)=>{
    face?.(dt,pose);
    neck.value=root.userData.neck||0;
    t+=dt;
    const shake=pose.activity==='shake';
    // Bathed (dog_bath.js): soaked fur dries over three minutes, the dryer's air keeps it moving.
    const bath=root.userData.bath;
    if(bath)bath.wet=Math.max(0,bath.wet-dt/180);
    wet=shake&&!bath?.wet?Math.min(1,wet+dt*1.4):Math.max(0,wet-dt/15);
    flow+=((shake?1:Math.min(.45,(pose.speed||0)/245))-flow)*(1-Math.exp(-dt*9));
    const soaked=Math.max(wet,bath?.wet||0),wind=bath?.wind||0;
    uniforms.wet.value=soaked;
    uniforms.flutter.value=flow*.48*Math.sin(t*21)+wind*.6*Math.sin(t*37);
    const fraction=density(tier,pose.cameraDistance??Infinity)/density(tier,0);
    uniforms.span.value=Math.min(1,fraction*4);
    for(const dampen of surfaces)dampen(soaked);
    for(const layer of layers){
      const g=layer.geometry;
      g.instanceCount=Math.round(g.attributes.strand.count*fraction);
      layer.visible=g.instanceCount>0;
    }
  };
  const stance=posture(sara,motion),contact=petContact(T,root,sara);
  step.posture=(head,tail,gait,trot,travel,folded,curl,roll,h,dt,pose,bendTurn,round)=>{
    stance(head,tail,gait,trot,travel,folded,curl,roll,h,bendTurn,round);
    const {eyes,rub,lean}=contact(dt,pose);
    motion.sleep.value=Math.max(motion.sleep.value,eyes);
    head.rotation.x+=.29*rub+.14*lean;
    head.rotation.y-=.17*rub+.15*lean;
    head.rotation.z+=.16*eyes;
    head.position.z+=1.42*rub+.86*lean;
    head.position.y+=eyes*1.45+.45*rub;
  };
  return step;
}
