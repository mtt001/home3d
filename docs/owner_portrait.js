// V7 R5, strength 70. Bone-local portrait shared by indoor and outdoor avatars.
// Compressed columns: JSON header, per-component delta bytes (low plane first),
// then four little-endian planes of signed index deltas. No image textures.
import {createEyes} from './owner_eyes.js';
import {unpack,fetchData} from './asset_stream.js';
import {buildLevels,levelAt,unpackLevels} from './portrait_lod.js';

// The scan folds the cheek sharply beside each mouth corner. Under a warm light from one side the
// fold read as a dirty smudge, so its normals are eased towards their neighbourhood. Positions,
// triangles and colour are untouched. Painted coordinates: the mouth corner is at about (.155,-.216).
export const MOUTH_FOLD={x:.2,y:-.165,rx:.095,ry:.085,cell:.03,ease:.8};
export function easeMouthFolds(g){
  const d=g.attributes.aDetail,n=g.attributes.normal,{x,y,rx,ry,cell,ease}=MOUTH_FOLD;
  const cells=new Map(),near=[];
  for(let i=0;i<n.count;i++){
    const u=d.getX(i),v=d.getY(i);
    // Front skin only, a little wider than what is changed so the rim has neighbours to average.
    if(d.getW(i)<.5||d.getW(i)>1.5||d.getZ(i)<.3||Math.abs(Math.abs(u)-x)>rx+2*cell||Math.abs(v-y)>ry+2*cell)continue;
    near.push(i);
    const a=Math.floor(u/cell),b=Math.floor(v/cell),fa=u/cell-a,fb=v/cell-b;
    for(let p=0;p<2;p++)for(let q=0;q<2;q++){
      const w=(p?fa:1-fa)*(q?fb:1-fb),key=(a+p)*1000+b+q;
      const sum=cells.get(key)||cells.set(key,[0,0,0,0]).get(key);
      sum[0]+=w*n.getX(i);sum[1]+=w*n.getY(i);sum[2]+=w*n.getZ(i);sum[3]+=w;
    }
  }
  const out=near.map(i=>{
    const u=d.getX(i),v=d.getY(i),far=Math.hypot((Math.abs(u)-x)/rx,(v-y)/ry);
    if(far>=1)return null;
    const a=Math.floor(u/cell),b=Math.floor(v/cell),fa=u/cell-a,fb=v/cell-b,mean=[0,0,0];
    for(let p=0;p<2;p++)for(let q=0;q<2;q++){
      const w=(p?fa:1-fa)*(q?fb:1-fb),sum=cells.get((a+p)*1000+b+q);
      for(let k=0;k<3;k++)mean[k]+=w*sum[k]/(sum[3]||1);
    }
    const t=ease*(1-far*far*(3-2*far)),len=Math.hypot(...mean)||1;
    const m=[n.getX(i),n.getY(i),n.getZ(i)].map((c,k)=>c+(mean[k]/len-c)*t),l=Math.hypot(...m)||1;
    return [i,m[0]/l,m[1]/l,m[2]/l];
  });
  for(const e of out)if(e)n.setXYZ(...e);
}

export function decodePortrait(T, buffer, levels, baked=false) {
  const bytes=new Uint8Array(buffer);
  const end=bytes.indexOf(10);
  if(end<1 || end>4096) throw Error('Invalid V7 header');
  const {count,tri,base,spec}=JSON.parse(new TextDecoder().decode(bytes.subarray(0,end)));
  if(count!==256391 || tri!==998538 || base!==497754) throw Error('Unexpected portrait version');
  let at=end+1;
  const g=new T.BufferGeometry();
  for(const [key,bits,ranges] of spec){
    const size=ranges.length, data=new Float32Array(count*size);
    for(let j=0;j<size;j++){
      const [low,step]=ranges[j];
      let v=0;
      for(let i=0;i<count;i++){
        const d=bytes[at+i]+(bits===16 ? bytes[at+i+count]<<8 : 0);
        v=(v+d)&(bits===16?65535:255);
        data[i*size+j]=low+step*v;
      }
      at+=count*bits/8;
    }
    g.setAttribute(key,new T.BufferAttribute(data,size));
  }
  if(at+4*tri!==bytes.length)throw Error('Incomplete portrait');
  const index=new Uint32Array(tri);
  let v=0;
  for(let i=0;i<tri;i++,at++){
    v+=bytes[at]|bytes[at+tri]<<8|bytes[at+2*tri]<<16|bytes[at+3*tri]<<24;
    if(v<0 || v>=count)throw Error('Invalid portrait index');
    index[i]=v;
  }
  g.setIndex(new T.BufferAttribute(index,1));
  // Lower envelope of the scanned locks every ten degrees, left and
  // right from the parting. Hair has no eyelids: reuse its unused zone.z.
  const left=[.462,.462,.424,.347,.291,.265,.188,.093,.131,.137,.10,-.088,-.138,-.147,-.145,-.15,-.16,-.166,-.167];
  const right=[.462,.496,.514,.493,.414,.338,.211,.117,.101,.143,.144,-.027,-.108,-.121,-.132,-.143,-.153,-.164,-.167];
  const {position:p,aDetail:d,aZone:z}=g.attributes;
  for(let i=0;i<count;i++){
    const w=d.getW(i);
    if(w<=-1.5||w>=-.5)continue;
    const x=p.getX(i),y=p.getY(i),a=Math.abs(Math.atan2(x,p.getZ(i)-.04))*18/Math.PI;
    const j=Math.min(17,Math.floor(a)),edge=x<0?left:right;
    z.setZ(i,y-edge[j]-(edge[j+1]-edge[j])*(a-j));
  }
  g.userData.baked=baked;
  if(!baked)easeMouthFolds(g);
  g.computeBoundingSphere();
  buildLevels(T,g,base,levels);
  return g;
}

let pending;
export function loadPortrait(T){
  const get=name=>fetchData(new URL('./assets/'+name,import.meta.url).href,unpack,
    ()=>({signal:globalThis.AbortSignal?.timeout?.(15000)}));
  // Without the saved levels the head still loads: they are thinned here instead.
  if(!pending)pending=Promise.all([get('owner-v7-b1.bin'),get('owner-v7-b1-levels.bin').then(unpackLevels).catch(()=>null)])
    .then(([data,levels])=>decodePortrait(T,data,levels,true))
    .catch(error=>{pending=null;throw error});
  return pending;
}

// Weight of the scanned smile (mouth corners and cheeks). He rests with a slight one: the owner
// asked for a kind, relaxed face, so effort takes only a little of it away.
// Above 1 the scanned smile goes on past the scan: a dog or the camera gets a real one, eyes and all.
export const portraitExpression=(joy=0,smile=0,strain=0)=>
  Math.max(0,Math.min(1.3,.74+.5*Math.max(joy,smile)-.14*strain));

// How far each upper and lower lid rests opened, in shares of a full blink (+x is his left).
export const EYE_OPEN={right:.18,left:.26};

export function mountPortrait(T,root,source,perform){
  const fit=root.getObjectByName('head-fit'), body=root.getObjectByName('outfit-baked');
  if(!fit || !body || !perform)return perform;
  const old=body.userData.parts.filter(p=>/^head$/i.test(p.bone)&&p.name!=='outfit-neck');
  if(!old.some(p=>p.name.includes('eye')))return perform;
  const g=new T.BufferGeometry();
  // Share immutable attributes. Each avatar owns its draw range and expression.
  for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,attr);
  g.setIndex(source.index);
  g.boundingSphere=source.boundingSphere.clone();
  const life={value:new T.Vector4()},glance={value:new T.Vector2()},expression={value:portraitExpression()+.09},capOn={value:0};
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
  material.customProgramCacheKey=()=> 'owner-v7-b1-brow-temple-grey';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{life,glance,expression,capOn});
    const eyes=`#define EYE_RIGHT ${EYE_OPEN.right.toFixed(2)}\n#define EYE_LEFT ${EYE_OPEN.left.toFixed(2)}\n`;
    shader.vertexShader=eyes+shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float expression, capOn;
      uniform vec4 life;
      attribute vec3 aBlink, aZone, aSmile;
      attribute vec4 aDetail;
      attribute float aRough;
      varying float vRough;
      varying vec4 detail;
      varying vec3 zone;
      varying vec3 place;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vRough=aRough;
      zone=aZone;
      place=position;
      detail=aDetail;
      // At rest the lids stand a little open, his left a touch more so the two eyes match; a blink
      // still closes them completely.
      float wider=position.x>0.?EYE_LEFT:EYE_RIGHT;
      // Keep the resting lid aperture through a smile.
      float shut=life.y*(1.+wider)-wider;
      if(aBlink.y>0.)shut+=.105*(1.-life.y);
      // Even the two corners of the scanned smile.
      transformed+=aSmile*expression*(1.-.05*clamp(position.x/.05,-1.,1.))+aBlink*shut;
      if(detail.w< -1.5) detail.y=mix(detail.y,.113,shut);
      // At the nape the hair cap sinks into the skin, so it ends in a soft hairline and not in its cut edge.
      if(detail.w<-.5&&detail.w>-1.5){
        float sink=(1.-smoothstep(-.10,-.04,position.z))*(1.-smoothstep(-.115,-.065,position.y+.016*sin(position.x*61.)*sin(position.x*23.+1.)));
        float temple=smoothstep(.27,.39,abs(position.x))*(1.-smoothstep(.16,.42,position.y));
        float tip=1.-smoothstep(-.018,.07,zone.z+.011*sin(position.x*83.+position.z*107.));
        transformed.xz*=1.-.16*sink-.009*temple-.013*tip;
      }
      if(capOn>.5){   // press the hair flat under the crown of the cap (ellipsoid and rim: avatar_outfit.js)
        vec3 q=(transformed-vec3(0.,.10,.045))/vec3(.4967,.575,.4773);
        float r=length(q),rim=1.36-.13*q.z/max(.001,length(q.xz));
        float under=1.-smoothstep(rim+.018,rim+.13,acos(clamp(q.y/max(r,.001),-1.,1.)));
        transformed=mix(transformed,vec3(0.,.10,.045)+(transformed-vec3(0.,.10,.045))*min(1.,.945/max(r,.001)),under);
      }`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\n'+skin+silver+beauty)
      .replace('#include <color_fragment>',complexion)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRough,0.04,1.);')
      .replace('#include <normal_fragment_maps>',pores)
      .replace('#include <opaque_fragment>',lighting+'\n#include <opaque_fragment>');
    // Fill the small gaps between the back scalp caps, including behind the ears.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float backScalp=(1.-smoothstep(-.18,-.15,place.z))*
        smoothstep(-.09,-.06,place.y)*step(-.5,detail.w);
      outgoingLight=mix(outgoingLight,vec3(.0185,.0122,.0082)*exposure,backScalp);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0185,.0122,.0082),backScalp);
      #include <opaque_fragment>`);
    const key='outgoingLight=whiten(hairLight(outgoingLight),soft);';
    shader.fragmentShader=shader.fragmentShader.replace(key,key+`
      {float lum=dot(outgoingLight,vec3(.3,.59,.11));
       float zone=exp(-pow(abs(abs(place.x)-.19)/.11,2.))*exp(-pow(abs(place.y-.205)/.05,2.))*step(.2,place.z);
       outgoingLight*=1.-.6*zone*(1.-smoothstep(.22,.40,lum));
       float temple=exp(-pow(abs(abs(place.x)-.42)/.07,2.))*exp(-pow(abs(place.y-.22)/.17,2.));
       float strand=pow(max(0.,sin(detail.y*610.+sin(detail.x*23.))),18.);
       outgoingLight+=.8*vec3(.13,.12,.10)*temple*strand*(1.-smoothstep(.1,.25,lum));}`);
  };
  const mesh=new T.Mesh(g,material);
  mesh.name='owner-v7-r5';
  mesh.userData.capOn=capOn;
  material.userData.portraitShader=true;
  mesh.castShadow=mesh.receiveShadow=true;
  const eye=new T.Vector3();
  mesh.onBeforeRender=(_,scene,camera)=>{
    mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    g.setDrawRange(...source.userData.levels[levelAt(eye.length())]);
  };
  // Retain bind-pose offsets used for clothing, hands and foot tracking.
  // Suppress just the former head triangles after the full asset is ready.
  const idx=body.geometry.index;
  for(const p of old)idx.array.fill(0,p.indexStart,p.indexStart+p.indexCount);
  idx.needsUpdate=true;
  fit.add(mesh);
  let t=0;
  const eyes=createEyes();
  return (...args)=>{
    const state=perform(...args);
    if(!state)return state;
    t+=args[0]||0;
    const ctx=state.context;
    const activity=args[6];
    // A dog within two metres gives a direction of zero while he is busy: only a real turn is a look.
    const away=Math.abs(args[3]||0)>.04||(activity?.readerGlance||0)>.3;
    const e=eyes(args[0],state.gaze,state.down,ctx?.look||0,activity,away,state.watch,state.scan),shut=Math.min(1,state.blink+.88*(ctx?.yawn||0));
    life.value.set(t,shut+(1-shut)*e.lid,.001*Math.sin(2*t),.001*Math.cos(t));
    glance.value.set(e.x,e.y);
    expression.value=Math.min(.95,portraitExpression(state.joy,ctx?.smile,state.strain)+.09);
    return state;
  };
}

const skin=`
varying float vRough;
uniform vec4 life;
uniform float expression;
varying vec4 detail;
float lattice(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(lattice(i),lattice(i+vec2(1.,0.)),f.x),
            mix(lattice(i+vec2(0.,1.)),lattice(i+vec2(1.)),f.x),f.y)-.5;
}
// His hair's own colour: matte dark brown-black with soft strands. No shine that follows the eye: it
// read as wet blue plastic, and lit every turned triangle of the distant levels.
// The direction field of the hair: a hair runs along a constant value of this.
float hairSweep(){
  float u=detail.x,v=detail.y;
  return v+.0019*sin(13.*u+42.*v)+.0034*sin(6.*u+17.*v)+.0007*cos(23.*u+31.*v);
}
vec3 hairLight(vec3 light){
  float u=detail.x,v=detail.y;
  float tone;
  if(detail.z<0.){                       // loose locks, drawn near only
    return vec3(.062,.036,.024)*(.95+.15*sin(12.*v+7.*u));
  }else{
    float sweep=hairSweep();
    float strand=grain(vec2(4.*u,sweep*184.)),wisp=grain(vec2(5.*u,sweep*391.));
    float fade=1.-smoothstep(.004,.016,fwidth(sweep));
    tone=1.+.35*grain(vec2(3.*u,sweep*29.))+fade*(.7*strand+.5*wisp);
  }
  return vec3(.0185,.0122,.0082)*clamp(tone,.6,1.7);
}

float bell(float d,float w){return exp(-d*d/(w*w));}

varying vec3 zone;
uniform vec2 glance;
const vec4 studio=vec4(0.,0.,0.,2.);
vec3 wetEye(){
 float x=detail.x,y=detail.y,side=sign(x);
 float t=zone.x, u=zone.y;
 float corner=pow(abs(2.*u-1.),2.7);
 vec2 d=vec2(x-side*.176-life.z,y-.127+side*.0006-life.w)-glance;
 d.x*=1.+115.*glance.x*glance.x;
 float r=length(d), a=atan(d.y,d.x);
 float shadow=.257+.745*smoothstep(.02,.50,1.-t);
 float wet=smoothstep(.03,.42,t);
 vec3 white=mix(vec3(.37,.23,.207),vec3(.160,.073,.065),corner);
 white*=.64+.36*wet;
 white*=.73+.27*bell(abs(x)-.168,.057);
 float canal=bell(abs(x)-.098,.012);
 white=mix(white,vec3(.283,.103,.077),.97*canal);
 vec3 iris=vec3(.012,.005,.004)*(.7+.60*grain(vec2(a*18.,r*129.)));
 iris+=vec3(.016,.007,.005)*bell(r-.020,.006)*(.9+.63*grain(vec2(a*27.,r*212.)));
 iris*=.41+.59*smoothstep(-.008,.022,-d.y);
 iris=mix(vec3(.0032,.0021,.0024),iris,smoothstep(.013,.016,r));
 iris*=1.-.68*smoothstep(.020,.032,r);
 vec3 color=mix(iris,white,smoothstep(.027,.035,r))*shadow;
 float sideLight=studio.w>1.5?-.17:studio.w>.5?1.:-1.;
 vec2 p=d-vec2(.0078*sideLight,-.0003)-.13*glance;
 float refl=bell(p.x,.0040)*bell(p.y-.0023,.0038);
 color+=vec3(.748,.727,.717)*refl+vec3(.013,.015,.017)*bell(p.x,.025)*bell(p.y-.007,.0065);
 color+=vec3(.042,.046,.051)*bell(d.x+.012*sideLight,.0017)*bell(d.y-.004,.0013);
 color+=vec3(.031,.017,.009)*bell(r-.021,.004)*bell(d.y+.017,.005);
 color*=1.-.32*bell(t-.95,.086);
 color+=vec3(.067,.046,.035)*bell(t-.062,.048)*(1.-corner);
 color+=vec3(.049,.029,.024)*bell(abs(x)-.106,.004)*bell(t-.37,.19);
 color+=vec3(.005,.002,.002)*bell(t-.34,.43);
 color+=vec3(.228,.144,.125)*bell(d.y-.004,.015)*bell(d.x+.035,.011)*(1.-corner);
 color+=vec3(.021,.013,.011)*bell(d.y+.015,.007)*bell(d.x-.005,.028);
 color*=1.-.36*bell(t-.91,.149);
 color*=.89-.033*side;
 color+=vec3(.06,.045,.043)*bell(d.y-.006,.008)*bell(d.x-.024,.006)*(1.-corner);
 color+=vec3(.052,.027,.022)*bell(d.y+.011,.003)*bell(r-.028,.003)*(1.-corner);
 color*=1.-.24*bell(abs(x)-.246,.020);
 color+=vec3(.085,.104,.095)*bell(d.x-.038,.013)*bell(d.y+.0006,.016)*(1.-corner);
 color+=vec3(.007,.003,.002)*bell(d.x,.013)*bell(d.y+.005,.014)*(1.-side);
 color+=vec3(.283,.245,.213)*bell(d.x+.013,.0023)*bell(d.y-.0032,.0024);
 color+=vec3(.053,.035,.029)*bell(d.x+.021,.011)*bell(d.y-.002,.0026);
 color*=1.-.055*side;
 color*=1.-.108*bell(t-.069,.116);
 return mix(color,vec3(.085,.031,.025),smoothstep(.70,.97,life.y));
}
vec3 portrait(vec3 light){
 vec2 p=detail.xy;
 float a=abs(p.x),y=p.y,side=sign(p.x);
 float ax=abs(p.x-.005);
 float cheek=bell(a-.227,.108)*bell(y+.006,.104);
 vec2 uv=p;
 uv.x+=sign(p.x)*.76*(.32-detail.z)*smoothstep(.24,.42,a);
 float fine=1.-smoothstep(.004,.011,fwidth(uv.y));
 float spots=grain(uv*76.);
 float micro=grain(uv*301.+grain(uv*72.));
 light*=1.+.046*grain(uv*24.)+.061*spots+.116*micro*fine+.038*grain(uv*149.);
 float colornoise=grain(uv*47.3)+.4*grain(uv*19.8);
 light.r*=1.+.043*colornoise;
 light.g*=1.-.031*colornoise;
 vec2 uv0=uv*51.7;
 vec2 cell=floor(uv0);
 vec2 center=vec2(lattice(cell+12.4),lattice(cell+41.3))*.58+.20;
 float sz=.047+.149*lattice(cell+.89);
 float pigment=bell(length(fract(uv0)-center),sz)*smoothstep(.67,.938,lattice(cell+7.955));
 float shade=clamp(cheek*(1.09-.27*side)+.119,0.,1.);
 light*=mix(vec3(1.),vec3(.543,.40,.33),pigment*shade);
 float pores=grain(uv*194.+grain(uv*61.));
 float sun=grain(uv*30.2+grain(uv*65.));
 light*=1.+.126*pores+.064*sun+(.069*sun+.027*spots+.059*micro*fine)*cheek;
 light*=1.-.028*cheek*(1.-.35*side);
 light*=1.-.163*max(0.,.4+sun)*smoothstep(.27,.46,grain(uv*84.))*cheek;
 light*=mix(vec3(1.),vec3(.4,.33,.28),.68*bell(p.x+.25,.005)*bell(y-.003,.004)+.35*bell(p.x-.247,.006)*bell(y-.027,.005)+.51*bell(p.x+.293,.005)*bell(y+.108,.007));
 light+=vec3(.017,.003,.004)*cheek;
 light*=mix(vec3(1.),vec3(.987,.920,.921),bell(a-.232,.103)*bell(y-.045,.094));
 light+=vec3(.02,.014,.013)*bell(a-.28,.065)*bell(y-.083,.031);
 light+=vec3(.021,.017,.013)*bell(a-.19,.098)*bell(y-.128,.087);
 light*=1.-.066*bell(y-.076-.10*(a-.166),.011)*bell(a-.205,.094);
 light*=1.-.095*bell(a-.083,.037)*bell(y-.026,.057);
 light*=1.-.176*bell(a-.244,.11)*bell(y-.282,.10);
 light*=1.-.069*bell(a-.283,.124)*bell(y-.291,.114);
 light+=vec3(.068,.067,.073)*bell(a,.050)*bell(y-.081,.055);
 light+=vec3(.048,.040,.044)*bell(a-.055,.034)*bell(y-.214,.044);
 light+=vec3(.025,.016,.016)*bell(a-.158,.084)*bell(y-.302,.073);
 light*=1.-.085*bell(a-.136,.136)*bell(y-.192,.037);
 light+=vec3(.046,.039,.038)*bell(a-.138,.070)*bell(y-.199,.016);
 light+=vec3(.022,.019,.017)*bell(a-.208,.054)*bell(y-.194,.012);
 light+=vec3(.024,.019,.016)*bell(a,.045)*bell(y-.093,.116);
 light+=vec3(.048,.032,.026)*bell(a-.04,.088)*bell(y-.327,.059);
 light*=1.-.087*bell(a-.147,.117)*bell(y+.047,.067);
 light*=1.-.092*bell(a-.158,.199)*bell(y+.265,.18);
 light*=1.-.075*bell(a-.070,.228)*bell(y+.173,.051);
 light*=mix(vec3(1.),vec3(.938,.883,.857),bell(a-.182,.125)*bell(y-.12,.076));
 light+=vec3(.02,.012,.010)*bell(a-.205,.059)*bell(y-.025,.026);
 light*=1.-.052*bell(y-.47+.74*a*a,.050);
 light*=1.-.092*smoothstep(.394,.505,y+.76*a*a);
 // Natural nasal sidewall, columella, alar rim and philtrum.
 light*=1.-.1*bell(ax-.112,.0095)*bell(y+.081,.023);
 light*=1.-.15*bell(ax-.069,.053)*bell(y+.110,.011);
 light*=1.-.065*bell(ax-.086,.021)*bell(y-.013,.069);
 light+=vec3(.078,.050,.048)*bell(ax-.086,.035)*bell(y+.087,.033);
 light*=1.-.12*bell(ax-.085-.52*(y+.041),.012)*bell(y+.053,.022);
 light+=vec3(.042,.028,.023)*bell(ax-.012,.045)*bell(y+.031,.036);
 light*=1.-.073*bell(ax-.106+3.1*(y+.077)*(y+.077),.010)*bell(y+.084,.033);
 light+=vec3(.027,.015,.008)*bell(ax-.074,.024)*bell(y+.074,.017);
 light+=vec3(.124,.102,.095)*bell(ax,.020)*bell(y+.060,.014);
 light+=vec3(.178,.159,.150)*bell(ax,.010)*bell(y+.053,.008);
 light+=vec3(.062,.048,.042)*bell(ax-.083,.016)*bell(y+.063,.012);
 light+=vec3(.038,.027,.017)*bell(ax-.081,.013)*bell(y+.074,.009);
 light+=vec3(.025,.018,.011)*bell(ax-.0,.022)*bell(y+.018,.042);
 light+=vec3(.021,.011,.01)*bell(ax,.032)*bell(y+.082,.012);
 float nose=bell(ax-.053,.021)*bell(y+.100+9.2*(ax-.057)*(ax-.057)-.17*(ax-.058),.0079);
 light=mix(light,vec3(.046,.012,.008),.85*smoothstep(.10,.99,nose));
 light*=1.-.085*bell(ax,.092)*bell(y+.115,.019);
 light+=vec3(.026,.016,.012)*bell(ax-.052,.071)*bell(y+.097,.022);
 light*=1.-.087*bell(ax-.088,.017)*bell(y+.100,.012);
 light*=1.-.112*bell(ax,.012)*bell(y+.151,.026);
 light+=vec3(.019,.010,.008)*bell(ax-.025,.012)*bell(y+.143,.022);
 light*=1.-.146*bell(ax-.117+.602*(y+.112),.015)*bell(y+.155,.067);
 // Eyebrows with sparse inside edges and tapering tails.
 float u=(a-.192)/.148;
 float by=.210-.021*u*u-.002*u+.0032*sin(3.11*u)+.0013*side+.003*bell(u-.32,.31);
 by+=.0025*grain(vec2(4.*u,side));
 float thickness=.0127-.001*u-.004*u*u;
 float cut=1.-smoothstep(.51,1.021,abs(u));
 float strands=grain(vec2((a-(1.32+1.13*u)*(y-by))*396.+grain(p*57.),y*32.));
 float hair=grain(vec2((a-(1.88+1.32*u)*(y-by))*267.+grain(p*107.),y*52.));
 float nb=(y-by+.0035*strands)/max(.006,thickness);
 float density=bell(nb,1.18)*cut;
 light*=1.-.119*bell(y-by,.034)*cut;
 light=mix(light,vec3(.046,.038,.038),min(.921,(.52+.57*strands+.43*hair)*density));
 light=mix(light,vec3(.018,.013,.011),.31*smoothstep(.01,.465,hair+.144*strands)*bell(nb,1.32)*cut);
 // The lash margin follows the actual eyelid vertices through a blink.
 float lid=zone.x;
 float wing=bell(a-.177,.108);
 float crease=.121+.0004*((a-.17)/.078)+.031*pow(max(.0,1.-pow(abs((a-.175)/.091),2.)),.7);
 light*=1.-.167*bell(y-crease,.0037)*wing*(1.-life.y)*smoothstep(.096,.107,a)*(1.-smoothstep(.246,.267,a));
 light=mix(light,vec3(.087,.031,.021),.72*smoothstep(.21,.78,lid));
 light*=1.-.21*smoothstep(.043,.225,-lid);
 light+=vec3(.041,.019,.012)*bell(lid+.083,.032)*wing;
 light*=1.-.25*bell(y-.115,.010)*bell(a-.094,.013);
 light*=1.-.124*bell(y-.124,.010)*bell(a-.248,.022);
 light*=1.-.15*bell(y-.117,.018)*bell(a-.266,.023);
 light*=1.-.091*bell(y-.066+.18*(a-.136),.0065)*bell(a-.159,.071);
 light+=vec3(.014,.006,.004)*bell(y-.081,.012)*bell(a-.178,.049);
 light*=1.-.092*bell(a-.27,.034)*bell(y-.116-.39*(a-.265),.0037);
 light*=1.-.059*bell(a-.27,.035)*bell(y-.113+.38*(a-.268),.0046);
 light*=1.-.108*bell(a-.18,.094)*bell(y-.081,.014);
 light+=vec3(.017,.011,.007)*bell(a-.169,.058)*bell(y-.088,.009);
 light*=1.-.103*bell(y-.125,.011)*bell(a-.247,.019);
 light*=1.-.062*bell(y-.137,.015)*bell(a-.174,.087);
 // Upper lid overhang and the warmer, recessed lower margin.
 float canthus=bell(a-.249,.024)*bell(y-.119,.021);
 float softline=bell(a-.178,.083)*bell(y-.104,.022);
 light*=mix(vec3(1.),vec3(.818,.711,.719),softline+.36*canthus);
 light*=1.-.133*bell(a-.17,.114)*bell(y-.12,.067);
 light*=1.-.127*bell(a-.094,.026)*bell(y-.109,.038);
 float folded=.128+.023*pow(max(.0,1.-pow(abs((a-.179)/.1),2.)),.78)-.027*(a-.175);
 light*=1.-.17*bell(y-folded,.0043)*bell(a-.156,.077)*(1.-life.y);
 float trough=.092+.034*(a-.17)+2.55*(a-.180)*(a-.180);
 light+=vec3(.045,.030,.022)*bell(a-.17,.062)*bell(y-trough,.0065);
 light+=vec3(.042,.031,.024)*bell(a-.20,.062)*bell(y-.068,.014);
 light+=vec3(.012,.009,.008)*bell(a-.206,.073)*bell(y-.033,.023);
 light*=1.-.146*bell(a-.122,.038)*bell(y-.178,.042);
 light+=vec3(.093,.057,.045)*bell(a-.159,.066)*bell(y-.152+.05*(a-.172),.010);
 light+=vec3(.047,.027,.021)*bell(a-.204,.078)*bell(y-.139,.008);
 light+=vec3(.017,.017,.018)*bell(a-.167,.046)*bell(y-.196,.009);
 light*=1.-.162*bell(a-.201,.091)*bell(y-.222,.009);
 light*=1.-.152*bell(a-.102,.044)*bell(y-.147,.012);
 light+=vec3(.075,.056,.049)*bell(a-.152,.080)*bell(y-.157+.06*(a-.152),.011);
 light+=vec3(.047,.029,.018)*bell(a-.178,.063)*bell(y-.141,.0062);
 light*=1.-.077*bell(a-.274,.061)*bell(y-.259,.087);
 light*=1.-.091*bell(a-.199,.028)*bell(y+.001+.62*(a-.182),.023);
 light*=1.-.111*bell(a-.116,.059)*bell(y-.076+1.81*(a-.110),.024);
 light*=1.-.072*bell(y-.049+.70*(a-.123),.009)*bell(a-.137,.052);
 light*=1.-.181*bell(a-.161,.065)*bell(y-trough+.010,.0052);
 light*=1.-.086*bell(a-.180,.116)*bell(y-.048+.12*(a-.148),.021);
 light*=mix(vec3(1.),vec3(.91,.815,.81),bell(y-.121,.043)*bell(a-.167,.081));
 light+=vec3(.013,.011,.013)*bell(a-.154,.07)*bell(y-.149,.014);
 light+=vec3(.066,.05,.046)*bell(a-.158,.054)*bell(y-.10,.0026);
 light*=1.-.101*bell(a-.109+.37*(y+.06),.009)*bell(y+.077,.026);
 // Lip masks and soft coloured falloff onto the perioral skin.
 light+=vec3(.027,.016,.010)*bell(a-.171,.129)*bell(y+.122,.096);
 light+=vec3(.057,.038,.033)*bell(ax-.078,.044)*bell(y+.084,.017);
 light+=vec3(.036,.025,.025)*bell(ax-.048,.035)*bell(y+.045,.015);
 light*=1.-.16*bell(ax-.108-.45*(y+.056),.011)*bell(y+.072,.047);
 light*=1.-.087*bell(ax-.108+.621*(y+.042),.013)*bell(y+.034,.032);
 light+=vec3(.033,.024,.019)*bell(ax-.102,.012)*bell(y+.082,.012);
 light+=vec3(.084,.056,.043)*bell(a-.135,.021)*bell(y+.044,.048);
 light*=1.-.16*bell(a-.132,.08)*bell(y-.134,.028);
 light*=1.-.085*bell(a-.204,.089)*bell(y-.113,.018);
 light+=vec3(.035,.023,.024)*bell(y-.074,.016)*bell(a-.164,.035);
 light+=vec3(.016,.012,.009)*bell(y-.23,.03)*bell(a-.181,.105);
 float l=(p.x-.006)/.163;
 float l0=abs(l);
 float lp=y+.216+.002*l*l+.005*bell(l0-.49,.21)-.0037*bell(ax-.043,.031)-.001*l;
 float h=pow(max(0.,1.-l0*l0),.77);
 float top=(.030+.006*bell(ax-.046,.021))*h;
 float bottom=.042*h;
 float edge=min(top-lp,lp+bottom)+.0024*grain(uv*131.);
 float w=smoothstep(-.010,.008,edge)*(1.-smoothstep(.85,1.04,l0));
 vec3 lip=mix(vec3(.73,.467,.46),vec3(.868,.643,.675),smoothstep(-.001,.012,-lp));
 light*=mix(vec3(1.),lip,w);
 float seam=lp+.001*sin(47.*p.x)+.001*grain(vec2(94.*p.x,22.*lp));
 light=mix(light,vec3(.074,.018,.015),bell(seam,.0052)*.74*(1.-smoothstep(.85,1.,l0)));
 float happy=clamp((expression-.74)/.5,0.,1.);
 // Cheeks lift and warm. No painted fold: it smudged the mouth corners under lamp light.
 light+=happy*vec3(.045,.018,.012)*bell(a-.215,.075)*bell(y-.022,.045);
 light*=1.-.24*bell(ax-.146,.015)*bell(lp,.011);
 light*=1.-.105*bell(ax-.171,.013)*bell(y+.205,.024);
 light*=1.+.123*grain(p*vec2(236.,31.))*w;
 light+=vec3(.042,.028,.026)*bell(ax,.087)*bell(lp+.025,.006)*(.985+.76*grain(p*vec2(237.,58.)));
 light*=1.-.089*bell(y+.276,.019)*bell(ax,.085);
 light*=1.-.124*bell(ax-.152,.035)*bell(y+.222,.029);
 light*=1.-.118*bell(ax-.11+.57*(y+.118),.015)*bell(y+.135,.059);
 light*=1.-.126*bell(ax,.15)*bell(y+.235,.098);
 light*=1.-.117*bell(ax-.056,.043)*bell(y+.099,.022);
 light*=1.-.174*bell(ax-.104,.009)*bell(y+.071,.031);
 light*=1.-.114*bell(ax-.1+.384*(y+.073),.011)*bell(y+.051,.025);
 light+=vec3(.031,.020,.02)*bell(ax-.082,.021)*bell(y+.048,.022);
 light+=vec3(.012,.012,.010)*bell(ax-.052,.054)*bell(y+.047,.025);
 light+=vec3(.029,.021,.021)*bell(ax-.135,.022)*bell(y+.072,.031);
 light+=vec3(.022,.017,.014)*bell(ax-.141,.07)*bell(y+.267,.053);
 light+=vec3(.019,.013,.012)*bell(ax-.034,.061)*bell(y+.165,.017);
 light+=vec3(.021,.017,.015)*w*bell(lp+.029,.006)*bell(ax-.008,.069)*(1.+.95*grain(vec2(217.*p.x,34.*lp)));
 light+=vec3(.019,.011,.008)*bell(y+.143,.022)*bell(ax-.052,.047);
 light*=1.-.16*bell(ax-.038,.133)*bell(y+.293,.021);
 light*=1.-.125*bell(ax-.044,.135)*bell(y+.166,.025);
 light*=1.-.137*bell(ax-.052,.025)*bell(y+.193,.012);
 light+=vec3(.010,.002,.004)*bell(ax,.083)*bell(y+.229,.020);
 light+=vec3(.043,.029,.029)*bell(ax-.043,.044)*bell(lp+.028,.0049)*(.78+grain(uv*85.));
 light*=1.-.119*bell(ax-.113,.053)*bell(y+.241,.012);
 light+=vec3(.028,.025,.022)*bell(ax,.024)*bell(y+.358,.062);
 light+=vec3(.026,.017,.012)*bell(ax-.14,.067)*bell(y+.312,.043);
 light+=vec3(.025,.019,.021)*bell(ax-.236,.10)*bell(y+.015,.060);
 light*=1.-.060*bell(ax-.226,.099)*bell(y+.077,.036);
 light*=1.-.097*bell(ax-.126+.567*(y+.112),.015)*bell(y+.124,.042);
 light*=1.-.089*bell(y+.107,.014)*bell(ax,.064);
 light*=1.-.085*bell(y+.067,.032)*bell(ax-.112,.011);
 light+=vec3(.035,.023,.022)*bell(y+.09,.010)*bell(ax-.088,.021);
 light+=vec3(.043,.035,.037)*bell(y+.053,.014)*bell(ax-.021,.018);
 light+=vec3(.035,.031,.032)*bell(y+.067,.015)*bell(ax,.029);
 light*=1.-.152*bell(a-.11,.029)*bell(y-.183,.043);
 light*=1.-.059*bell(a-.186,.105)*bell(y-.221,.017);
 light+=vec3(.020,.018,.018)*bell(a-.18,.078)*bell(y-.194,.012);
 light+=vec3(.034,.031,.025)*bell(a-.174,.044)*bell(y-.147,.013);
 light*=1.-.079*bell(a-.273,.051)*bell(y-.165,.029);
 light+=vec3(.044,.031,.028)*bell(a-.201,.047)*bell(y-.074,.015);
 light*=1.-.068*bell(a-.202,.079)*bell(y-.064,.0064);
 light+=vec3(.029,.014,.014)*bell(a-.251,.12)*bell(y-.031,.052);
 light*=1.-.077*bell(a-.156,.036)*bell(y+.293,.046);
 light+=vec3(.069,.034,.025)*bell(ax-.018,.015)*bell(y+.033,.010);
 light*=1.-.112*bell(ax-.075,.063)*bell(lp,.017);
 light+=vec3(.010,.006,.004)*bell(a-.202,.13)*bell(y+.027,.108);
 light+=vec3(.019,.016,.015)*bell(a-.245,.063)*bell(y+.153,.087);
 light*=1.-.09*bell(ax-.09,.023)*bell(y+.088,.012);
 light+=vec3(.031,.024,.028)*bell(ax-.079,.015)*bell(y+.040,.014);
 light+=vec3(.026,.017,.021)*bell(ax-.042,.050)*bell(y-.110,.069);
 light*=mix(vec3(1.),vec3(.962,.907,.863),bell(a,.085)*bell(y-.069,.051));
 light+=vec3(.031,.024,.021)*bell(a-.162,.064)*bell(y-.155,.017);
 light*=1.-.073*bell(a-.146,.075)*bell(y-.083,.018);
 light*=mix(vec3(1.),vec3(.968,.934,.943),bell(a,.105)*bell(y+.069,.049));
 light*=1.-.075*bell(y+.097,.015)*bell(ax-.052,.049);
 light*=1.-.110*bell(y+.122,.007)*bell(ax-.035,.044);
 light+=vec3(.014,.009,.009)*bell(y+.086,.016)*bell(ax-.006,.023);
 light+=vec3(.106,.094,.091)*bell(y+.058,.0046)*bell(ax-.001,.0072);
 light+=vec3(.024,.011,.009)*bell(y+.19,.027)*bell(ax,.050);
 light+=vec3(.050,.032,.019)*bell(lp-.0004,.005)*bell(ax-.043,.046);
 light*=1.-.092*bell(ax-.141,.03)*bell(y+.260,.103);
 light*=1.-.044*bell(ax-.176,.075)*bell(y+.217,.035);
 light+=vec3(.033,.017,.012)*bell(y+.21,.045)*bell(ax-.135,.036);
 light*=1.-.17*bell(a-.164,.068)*bell(y-.119,.018);
 light*=1.-.086*bell(y-.104,.017)*bell(a-.167,.118);
 light*=1.-.138*bell(ax-.069,.044)*bell(y+.219,.018);
 light*=1.-.15*bell(ax-.1,.034)*bell(y+.261,.022);
 light*=mix(vec3(1.),vec3(1.,.905,.89),bell(a-.08,.121)*bell(y+.312,.033));
 light*=1.-.123*bell(y+.333,.11)*smoothstep(.07,.31,grain(uv*384.+sun*.3));
 light+=vec3(.047,.029,.024)*bell(lp+.003,.0034)*bell(ax-.048,.038);
 light+=vec3(.022,.016,.017)*w*bell(ax,.06)*bell(lp+.03,.0061)*(.89+grain(uv*216.));
 float jaw=bell(y+.324,.107)*(.58+.22*bell(ax,.16))+.6*bell(y+.174,.031)*bell(ax,.142);
 jaw*=1.-w;
 light*=mix(vec3(1.),vec3(.927,.939,.947),jaw);
 light*=1.-.14*jaw*smoothstep(.15,.46,grain(uv*403.))*fine;
 light*=mix(vec3(1.),vec3(.975,.968,.975),.68*bell(a-.207,.254)*bell(y-.003,.32));
 // Cool shadow from the hair roots gently breaks up the hairline.
 // The two sides of the hairline meet in a soft turn under the parting, not in a step at the middle.
 float parting=smoothstep(-.09,.09,p.x);
 float rootEdge=mix(y-.53*p.x-.521,y+.94*p.x-.673,parting);
 float rootZone=smoothstep(.282,.476,y)*smoothstep(.129,.206,detail.z);
 float recede=mix(y-.531*p.x-.486,y+.930*p.x-.65,parting);
 light*=1.-.145*bell(recede,.043)*smoothstep(.247,.38,y);
 light*=mix(vec3(1.),vec3(.81,.818,.84),smoothstep(-.012,.029,recede+.006*grain(uv*71.))*smoothstep(.34,.476,y));
 light*=1.-.065*bell(p.x-.134,.042)*bell(y-.436,.08);
 light*=1.-.204*rootZone*bell(rootEdge,.047);
 light=mix(light,vec3(.019,.015,.013),.91*rootZone*smoothstep(.028,.066,rootEdge+.013*grain(uv*83.)));
 return light;
}

vec3 secondarySkin(vec3 light){
 float x=detail.x,y=detail.y;
 float a=abs(x);
 vec2 uv=detail.xy;
 float f=1.-smoothstep(.003,.007,fwidth(uv.y));
 light*=1.+grain(uv*33.)*.060+grain(uv*136.)*.073+grain(uv*408.)*f*.105;
 if(detail.w>.42){
   light*=1.-.17*bell(a-.41,.018)*bell(y-.07,.076);
   light*=1.-.169*bell(a-.437,.030)*bell(y-.096,.086);
   light+=vec3(.057,.033,.030)*bell(a-.448,.033)*bell(y-.087,.074);
   light+=vec3(.049,.041,.037)*bell(a-.462,.006)*bell(y-.052,.041);
   light+=vec3(.069,.044,.031)*bell(a-.472,.012)*bell(y-.011,.098);
   light+=vec3(.087,.054,.034)*bell(a-.455,.019)*bell(y-.148,.05);
   light+=vec3(.054,.045,.033)*bell(a-.441,.012)*bell(y-.038,.05);
   light+=vec3(.057,.044,.038)*bell(a-.448,.035)*bell(y+.054,.056);
   light*=1.-.17*bell(a-.443,.009)*bell(y-.066,.046);
   light*=1.-.14*bell(a-.453-.235*(y-.127),.006)*bell(y-.125,.045);
   light+=vec3(.053,.036,.029)*bell(a-.458,.01)*bell(y-.080,.067);
   light+=vec3(.061,.044,.032)*bell(a-.421,.007)*bell(y-.036,.04);
   light+=vec3(.056,.049,.039)*bell(a-.44,.034)*bell(y-.079,.093);
   light*=1.-.22*bell(a-.438+.134*(y-.062),.006)*bell(y-.059,.050);
   light+=vec3(.036,.029,.018)*bell(a-.445,.03)*bell(y-.006,.045);
 }
 return light;
}
`;
// Some white hair (owner 12/22: 「可以有些白髮」): single white hairs, many at the temples and
// sideburns, a few on top. `exposure` is the light of the room on this spot.
const silver=`
varying vec3 place;
vec3 whiten(vec3 dark,vec3 exposure){
  // A little grey on top, more on the temples and most just above the ears.
  float side=smoothstep(.27,.37,abs(place.x))*(1.-smoothstep(.22,.6,place.y))*smoothstep(-.24,-.06,place.z);
  float share=mix(.05,.34,side);
  // Single grey hairs lying with the dark ones, each row broken into hairs of its own length and place.
  // Where a hair is thinner than a pixel they blend into a soft greying, never into lines.
  float row=hairSweep()*220.+.6*sin(31.*detail.x+detail.y*97.);
  float id=floor(row),across=fract(row)-.5;
  float run=detail.x*(3.+4.*lattice(vec2(id,3.)))+7.*lattice(vec2(id,11.));
  float n=lattice(vec2(id,floor(run)+23.)),along=fract(run),stop=.35+.65*lattice(vec2(floor(run)+5.,id));
  float near=1.-smoothstep(.55,1.5,fwidth(row));
  float line=step(1.-share,n)*(1.-smoothstep(.25,.5,abs(across)))
    *smoothstep(0.,.15,along)*(1.-smoothstep(stop-.2,stop,along));
  float white=detail.z<0.?share*.2:mix(share*.75,line,near);
  return mix(dark,vec3(.25,.235,.22),.75*white)*exposure;
}
`;
// Distant levels of detail (and lids and lips) hold a few turned-over triangles. Lit from their inner side
// they showed as white specks, so skin and eyes keep the normal they were given; only hair is two-sided.
const pores=`
        if(detail.w>-.5)normal*=faceDirection;
        if(detail.w>.5&&detail.w<1.5){
          float q=detail.z;
          vec2 uv=detail.xy;
          uv.x+=sign(uv.x)*.76*(.32-q)*smoothstep(.24,.42,abs(uv.x));
          float skinDetail=smoothstep(.13,.29,q)*(1.-smoothstep(.0020,.005,fwidth(uv.y)));
          vec2 ridge=vec2(grain(uv*297.),grain(uv*296.+.47));
          vec2 pore=vec2(grain(uv*616.),grain(uv*592.+.25));
          normal=normalize(normal+vec3((ridge*.078+pore*.043)*skinDetail,0.));
        }
`;
// The portrait was painted for one studio light: its highlights and shadows are fixed amounts. Paint at that
// brightness, then give the result the light of the room, or a dim room leaves a dark, blotchy face with
// glowing eyes and ears (owner 12/22: 「臉黑黑的很難看」).
const beauty=`
// The front end of his parting: the hair caps do not quite meet there and a spot of bare skin showed.
float partingGap(){return (1.-smoothstep(.85,1.25,length((detail.xy-vec2(.186,.552))/vec2(.046,.019))))*step(.25,detail.w)*smoothstep(.15,.2,detail.z);}
// Freckles, stubble and small shadows fade; brows, lashes, nostrils and lips keep their strength.
vec3 soften(vec3 bare,vec3 done){
  vec3 r=done/max(bare,vec3(.002));
  float level=dot(r,vec3(.3,.6,.1)), lip=smoothstep(1.16,1.34,r.r/max(r.g,.01));
  vec3 even=mix(vec3(1.),r,level<1. ? .42 : .72);
  return bare*mix(r,even,smoothstep(.40,.74,level)*(1.-lip));
}
`;
const complexion=`#include <color_fragment>
if(detail.w>.25&&detail.w<1.5){
  // The scan's skin is much darker than his hands and neck. Lift it, the shaded sides most.
  float level=dot(diffuseColor.rgb,vec3(.3,.6,.1));
  vec3 healthy=vec3(.640,.392,.276)*pow(clamp(level/.27,.35,1.5),.45);
  diffuseColor.rgb=mix(diffuseColor.rgb*1.42,healthy,.68);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.008,.006),partingGap());
}`;
const lighting=`
// Strength and colour of the light on this spot, relative to the studio's.
vec3 exposure=clamp((reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(diffuseColor.rgb,vec3(.01))/.85,vec3(.04),vec3(1.6));
float bright=dot(exposure,vec3(.3,.6,.1));
if(detail.w>.25&&detail.w<1.5){
  // Seen edge on, a wet sheen drew a thin bright line round his jaw and ears: matte there.
  float graze=1.-smoothstep(.1,.55,abs(dot(normal,normalize(vViewPosition))));
  outgoingLight=max(outgoingLight-(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*graze,vec3(0.));
  vec3 bare=outgoingLight/exposure,done=bare;
  if(detail.w>.5){if(detail.z>-.086)done=mix(bare,portrait(bare),smoothstep(-.080,.197,detail.z));}
  else done=secondarySkin(bare);
  // In a dim room his face catches a little more light than the walls do, as a photographer would light it.
  outgoingLight=soften(bare,done)*exposure*mix(1.38,1.,smoothstep(.12,.85,bright));
  // The room adds its lamps by this colour afterwards: give it the painted one, or brows, lashes and lips wash out.
  diffuseColor.rgb*=clamp(soften(bare,done)/max(bare,vec3(.002)),vec3(0.),vec3(1.3));
  // Scalp under the hair at the back: hair-coloured, so gaps between the locks don't show as pale holes.
  float scalp=(1.-smoothstep(-.20,-.12,place.z))*smoothstep(-.154,-.076,place.y+.003*sin(place.x*103.)+.004*sin(place.x*43.+.7));
  outgoingLight=mix(outgoingLight,vec3(.0165,.011,.0075)*exposure,scalp);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0165,.011,.0075),scalp);
  // The parting's front end: the hair caps do not quite meet there and a spot of bare skin showed.
  outgoingLight=mix(outgoingLight,vec3(.006,.004,.003)*exposure,.985*partingGap());
}
if(detail.w< -1.5){outgoingLight=wetEye()*clamp(exposure*1.15,vec3(.12),vec3(1.1));diffuseColor.rgb=min(wetEye(),vec3(.4));}else if(detail.w<-.5) {
       // Soft light only, evened out, so the lumps of a coarse cap do not show as patches.
       vec3 soft=clamp(mix(vec3(.75),exposure,.5),vec3(.2),vec3(1.1));
       outgoingLight=whiten(hairLight(outgoingLight),soft);
       outgoingLight*=1.+.3*clamp((detail.w+1.)*2.36,0.,1.);   // a little lighter at the thin roots
       // Feather roots into the scalp. Suppress subpixel streaks in distant views.
       float row=place.x*317.+place.z*241.+place.y*49.;
       float fringe=zone.z+.014*sin(row)*(1.-smoothstep(.6,2.,fwidth(row)));
       float density=1.-smoothstep(-.014,.061,fringe);
       outgoingLight=mix(outgoingLight,vec3(.31,.164,.095)*soft,.52*density);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.164,.095),.52*density);
       outgoingLight*=.85+.5*smoothstep(.3,.72,place.y);        // and on the crown, for volume
     }
`;
