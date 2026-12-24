import {fadeObstruction} from "../walk_fade.js";
import * as seasons from '../../weather.js';
import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';
import {paintedGeometry,inPolygon,randomAt,polygonDistance,segmentDistance,lumpy} from './vegetation.js';
import {leafGaps} from './leaf_edges.js';
import {gridHeight} from '../../walk3d/terrain_minimap.js';
import {streetTreeCandidates} from './streetscape.js';

const resources=new WeakMap();
const clearanceCache=new WeakMap();
const palettes=[
  [0x507f42,0x67914a,0x416e40], // camphor and banyan
  [0x819b43,0x9ba849,0x709046], // golden rain and acacia
  [0x759b45,0x86a64e,0x628b40], // willow
  [0x648b43,0x78994b,0x4d793e]  // bamboo
];

// Species are interpretations of mapped tree positions.
export function treeForm(data,x,z,type){
  const p=[x,z],v=randomAt(x,z,21);
  const green=data.green.find(g=>inPolygon(p,g.p));
  const elevation=data.grid?gridHeight(data.grid,x,z):0;
  if(elevation>42||green?.k==='wood')return v<.34?3:4;
  if(type===4||type===5)return type-4;
  if(green?.k==='park'||green?.k==='grass')return v<.35?2:0;
  if(type===4||type===5)return type-4;
  return 0;
}

// Geometry bounds in metres before instance scaling. Include the far LOD's
// 3 m crown and the widest branch/crown in each near form.
const ICO=0.8506507873535156;
const FAR_HEIGHT=5.8+3.3*ICO;
export const treeDimensions=[
  {height:6.4+1.5*ICO,radius:4.6},{height:6.4+1.5*ICO,radius:3.9},
  {height:5.7+1.25*ICO,radius:3.75},{height:6.9+1.35*ICO,radius:2},
  {height:6.45+.6*ICO,radius:4.5}
];

// site.js uses plan centimetres with 4C NW at (0,0). The envelope
// includes the 4A/4B extensions, courtyard, and all three road lanes.
export function protectedSiteBounds(data){
  const cached=clearanceCache.get(data);
  if(cached)return cached.site;
  const footprint=data.buildings.find(b=>b.p?.[0]?.[0]===-4.8&&b.p?.[0]?.[1]===5.8)?.p;
  if(!footprint)return null;
  const xs=footprint.map(p=>p[0]),zs=footprint.map(p=>p[1]);
  const ox=(Math.min(...xs)+Math.max(...xs))/2-10.21;
  const oz=(Math.min(...zs)+Math.max(...zs))/2-7.55;
  const site=[ox-8.94,oz-35.25,ox+25.46,oz+40.74];
  const buildings=data.buildings.map(b=>({p:b.p,
    box:b.p.reduce(([l,t,r,d],[x,z])=>[Math.min(l,x),Math.min(t,z),Math.max(r,x),Math.max(d,z)],
      [Infinity,Infinity,-Infinity,-Infinity])}));
  clearanceCache.set(data,{site,buildings});
  return site;
}

export function treePlacement(data,point){
  if(!Array.isArray(point))return null;
  const [x,z,type,s]=point;
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isInteger(type)||
    type<0||type>5||!Number.isFinite(s)||s<=0)return null;
  const form=treeForm(data,x,z,type),dim=treeDimensions[form];
  // Slimmer upright roadside trees in the narrow uphill corridor.
  const uphill=x< -13&&x> -165&&z> -39&&z< -10;
  const scaleXZ=uphill?Math.min(1,Math.max(.8,s*.83)):Math.min(1.35,Math.max(.8,s));
  const scaleY=Math.min(12/dim.height,Math.max((uphill?7.2:6)/dim.height,
    scaleXZ*(.9+randomAt(x,z,7)*.2)));
  const radius=Math.max(dim.radius,3)*scaleXZ;
  const site=protectedSiteBounds(data),clearance=radius+3;
  if(site){
    const dx=Math.max(site[0]-x,0,x-site[2]),dz=Math.max(site[1]-z,0,z-site[3]);
    if(Math.hypot(dx,dz)<clearance)return null;
  }
  const p=[x,z];
  const buildings=clearanceCache.get(data)?.buildings??data.buildings.map(b=>({p:b.p}));
  if(buildings.some(b=>{
    if(b.box){
      const [l,t,r,d]=b.box;
      if(x<l-clearance||x>r+clearance||z<t-clearance||z>d+clearance)return false;
    }
    return inPolygon(p,b.p)||polygonDistance(p,b.p)<clearance;
  }))return null;
  return {p:point,form,scaleXZ,scaleY,radius,height:dim.height*scaleY};
}

// Flat-shaded 20-face crowns read as dice. Ruffle the sides (never
// past the measured crown bounds), light each clump as one rounded mass and
// shade its underside. Corners shared by faces move together; no new triangles.
export function softenCrown(geometry,start,count){
  const p=geometry.attributes.position,n=geometry.attributes.normal,col=geometry.attributes.color;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=start;i<start+count;i++)for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k],p.array[i*3+k]);hi[k]=Math.max(hi[k],p.array[i*3+k]);
  }
  const c=lo.map((v,k)=>(v+hi[k])/2),half=lo.map((v,k)=>Math.max(1e-4,(hi[k]-v)/2));
  for(let i=start;i<start+count;i++){
    const q=[0,1,2].map(k=>p.array[i*3+k]-c[k]);
    const roll=seed=>randomAt(Math.round((q[0]+c[0])*100),Math.round((q[1]+c[1])*100+(q[2]+c[2])*7919),seed);
    const pull=1-.24*roll(41);
    // The top and bottom stay as measured. Corners between them move in
    // sideways and ride up or down, breaking the regular six-sided outline.
    const ride=Math.abs(q[1])<half[1]*.8?(roll(43)-.5)*.62*half[1]:0;
    const moved=[q[0]*pull,Math.max(-half[1],Math.min(half[1],q[1]+ride)),q[2]*pull];
    const d=moved.map((v,k)=>v/half[k]+(k===1?.38:0)),len=Math.hypot(...d)||1;
    const shade=1.05+.26*Math.max(-1,Math.min(1,q[1]/half[1]))+.18*(roll(48)-.5);
    for(let k=0;k<3;k++){
      p.array[i*3+k]=c[k]+moved[k];n.array[i*3+k]=d[k]/len;col.array[i*3+k]*=shade;
    }
  }
}

// Stagger the lobes on two rings so there is no continuous horizontal rim.
// 28 faces per clump, paid for by omitting the buried cylinder end caps.
function leafMass(T,phase){
  const ring=(upper)=>Array.from({length:7},(_,i)=>{
    const a=phase+(i+(upper?.42:0))*Math.PI*2/7;
    const lobe=Math.sin(3*a+phase),r=(upper?.76:.86)+.14*lobe;
    return [r*Math.cos(a),(upper?.43:-.27)+.17*Math.cos(2*a)+.12*lobe,r*Math.sin(a)];
  });
  const hi=ring(true),lo=ring(false),pos=[];
  const tip=[.2*Math.cos(phase),ICO,.2*Math.sin(phase)],base=[0,-ICO,0];
  for(let i=0;i<7;i++){
    const j=(i+1)%7;
    pos.push(...tip,...hi[j],...hi[i], ...hi[i],...hi[j],...lo[j],
      ...hi[i],...lo[j],...lo[i], ...base,...lo[i],...lo[j]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  return g;
}

export function treeGeometry(T,form){
  const parts=[],bark=0x77593d,twig=0x846344;
  const leaf=form===4?[0x527c48,0x648a4b,0x426e42]:palettes[form];
  const add=(g,c)=>parts.push([g,c]);
  const crown=(x,y,z,a,b,c,k)=>add(leafMass(T,k*2.4+y).scale(a,b,c).translate(x,y,z),leaf[k%3]);
  function branch(a,b,r,c=bark){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const len=v.length(),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
    add(new T.CylinderGeometry(r*.53,r,len,5,1,true).applyQuaternion(q)
      .translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),c);
  }
  if(form===3){
    for(let i=0;i<5;i++){
      const a=i*2.4,x=Math.cos(a)*.7,z=Math.sin(a)*.7,h=5.4+(i%3)*.8;
      branch([x,-.3,z],[x*1.7,h,z*1.7],.095,0x82944e);
      crown(x*1.7,h-.1,z*1.7,.65,1.35,.65,i);
      crown(x*1.9,h-1.5,z*1.9,.65,.8,.65,i+1);
    }
  }else if(form===2){
    branch([0,-.3,0],[.35,3.8,0],.4);
    crown(0,5.7,0,2.5,1.25,2.5,1);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,x=Math.cos(a)*2.5,z=Math.sin(a)*2.5;
      branch([.2,2.6,0],[x,4.9,z],.16);
      crown(x,4.9,z,1.25,.9,1.25,i);
      add(new T.ConeGeometry(.55,2.5,5).rotateZ(Math.PI).translate(x,3.7,z),leaf[i%3]);
    }
  }else{
    branch([0,-.35,0],[.15,3.8,0],form===0?.48:.28);
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5,x=Math.cos(a)*(form===0?2.6:2.2),z=Math.sin(a)*(form===0?2.6:2.2);
      const y=(form===0?5.3:5.8)+(i%2)*.65;
      branch([.1,2.3,0],[x,y,z],form===0?.19:.13,twig);
      crown(x,y,z,form===4?2.3:form===0?2:1.7,form===4?.6:form===0?1.45:1.1,1.8,i);
      if(form===0&&i%2===0)branch([x,.0,z],[x*.85,4.9,z*.85],.12);
    }
    crown(0,6.4,0,2.25,form===4?.65:1.5,2.25,1);
    if(form===1)for(let i=0;i<3;i++){
      const a=i*2.1;
      add(new T.IcosahedronGeometry(.68,0).scale(1,.7,1).translate(Math.cos(a)*1.9,6.7,Math.sin(a)*1.9),0xd2ae49);
    }
  }
  // paintedGeometry expands each part in order. Thin deciduous crowns in
  // winter about their own centres, without changing branches or draw calls.
  const crowns=[],clumps=[],branches=[];
  let offset=0;
  for(const [part] of parts){
    const n=part.index?.count??part.attributes.position.count;
    if(part.type==='CylinderGeometry'){
      // paintedGeometry flattens normals. Keep smooth bark across the seam.
      branches.push([offset,part.toNonIndexed().attributes.normal.array]);
    }else if(part.type==='BufferGeometry'||part.type==='IcosahedronGeometry'){
      clumps.push([offset,n]);
      if(form===1){
        part.computeBoundingSphere();
        crowns.push([offset,n,part.boundingSphere.center.toArray()]);
      }
    }
    offset+=n;
  }
  const result=paintedGeometry(T,parts);
  result.userData.rims=clumps.filter(([,n])=>n===84).map(([start])=>start);
  for(const [start,normals] of branches)result.attributes.normal.array.set(normals,start*3);
  for(const [start,n] of clumps)softenCrown(result,start,n);
  const wood=new Float32Array(result.attributes.position.count);
  let at=0;
  for(const [part] of parts){
    const n=part.index?.count??part.attributes.position.count;
    if(part.type==='CylinderGeometry')wood.fill(1,at,at+n);
    at+=n;
  }
  result.setAttribute('wood',new T.BufferAttribute(wood,1));
  if(crowns.length){
    const p=result.attributes.position,base=p.array.slice();
    result.userData.thin=season=>{
      p.array.set(base);
      if(season==='winter')for(const [start,n,center] of crowns){
        for(let j=start*3;j<(start+n)*3;j++)p.array[j]=center[j%3]+(base[j]-center[j%3])*.46;
      }
      p.needsUpdate=true;
    };
  }
  return result;
}

// Repaint shared vertex buffers on season changes only. Preserve brown branches,
// per-instance shading and the original colours for exact round trips.
export function seasonalCrowns({forms,far,canopy,farCrown}){
  // farCrown last: the canopy keeps its place (6) below.
  const buffers=[...forms,far,canopy,...farCrown?[farCrown]:[]].map(g=>g.attributes.color);
  const originals=buffers.map(a=>a.array.slice());
  const tones={spring:[1.14,1.21,1.03],summer:[.81,1.04,.89],autumn:[2.05,.86,.64],winter:[1.09,.73,.91]};
  if(!seasons.observeSeason)return ()=>{};
  return seasons.observeSeason(season=>{
    forms[1]?.userData?.thin?.(season);
    const tone=tones[season];
    buffers.forEach((attr,i)=>{
      const rgb=originals[i],strength=[.24,1,.75,.18,.38,.57,.52,.57][i];
      attr.array.set(rgb);
      if(tone)for(let j=0;j<rgb.length;j+=3){
        if(i!==6&&rgb[j+1]<=rgb[j])continue;
        for(let k=0;k<3;k++)attr.array[j+k]=rgb[j+k]*(1+strength*(tone[k]-1));
      }
      attr.needsUpdate=true;
    });
  });
}
function farCrownGeometry(T){
  const crown=new T.IcosahedronGeometry(3,0).scale(1,1.1,1).translate(0,5.8,0);
  const count=crown.attributes.position.count,result=paintedGeometry(T,[[crown,0x638747]]);
  softenCrown(result,0,count);
  crown.dispose();return result;
}
export function farGeometry(T){
  const trunk=new T.CylinderGeometry(.18,.3,5,5).translate(0,2,0);
  const crown=lumpy(new T.IcosahedronGeometry(2.8,0).scale(1,1.05,1).translate(-.3,5.6,0),.24,.8);
  const lobe=lumpy(new T.IcosahedronGeometry(1.9,0).rotateY(.7).translate(1.6,6.9,.8),.28,.8);
  const start=trunk.index.count,count=crown.attributes.position.count,small=lobe.attributes.position.count;
  const result=paintedGeometry(T,[[trunk,0x77593d],[crown,0x638747],[lobe,0x6f9450]]);
  softenCrown(result,start,count);softenCrown(result,start+count,small);
  const p=result.attributes.position,col=result.attributes.color,wood=new Float32Array(p.count);
  wood.fill(1,0,start);
  // Exactly as tall as the near model of the same tree, so nothing grows or drops at the level switch.
  let top=0;for(let i=start;i<p.count;i++)top=Math.max(top,p.getY(i));
  for(let i=start;i<p.count;i++)p.setY(i,3+(p.getY(i)-3)*(8.607147216796875-3)/(top-3));
  for(let i=start;i<p.count;i++){
    const shade=.58+.42*Math.max(0,Math.min(1,(p.getY(i)-3)/3.4));
    col.setXYZ(i,col.getX(i)*shade,col.getY(i)*shade,col.getZ(i)*shade);
  }
  result.setAttribute('wood',new T.BufferAttribute(wood,1));
  return result;
}
// Near the camera a crown opens up: gaps let the sky and what is behind show between the leaf cards around it
// (leaf_edges.js), the inside is darker, and what is just in front of the lens is screened away. All by distance.
const NEAR_CROWN=`
      // Trunks, branches and bamboo canes are marked as wood and left whole; colour cannot tell a cane from a leaf.
      if(leafWood<.5){
        float open=leafGaps*(1.-smoothstep(2600.,3300.,length(vViewPosition)));
        vec3 h=leafPos*LEAF_HOLES;
        float gap=sin(h.x+1.7*sin(h.z))*sin(h.y*1.2+1.5*sin(h.x))*sin(h.z+1.4*sin(h.y));
        if(open>0.&&gap>mix(1.05,.1,open))discard;
        diffuseColor.rgb*=1.-.26*open;
      }
      float lens=1.-smoothstep(300.,850.,vViewPosition.z);
      if(lens>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<lens)discard;`;
// Dapple in object space, attenuated before the leaf clusters become
// subpixel. Branches and trunks keep their smooth cylinder lighting.
function foliage(T,holes=4){
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  mat.customProgramCacheKey=()=>'tree-dapple-v3-'+holes;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.leafGaps=leafGaps;
    shader.vertexShader='attribute float wood;\nvarying float leafWood;\nvarying vec3 leafPos;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nleafPos=position;leafWood=wood;');
    shader.fragmentShader='#define LEAF_HOLES '+holes.toFixed(1)+'\nuniform float leafGaps;\nvarying float leafWood;\nvarying vec3 leafPos;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float detail=1.-smoothstep(.025,.14,length(fwidth(leafPos)));
      if(diffuseColor.g>diffuseColor.b*1.35 && diffuseColor.g>diffuseColor.r*.9 && detail>0.){
        // Warped by a slower wave, so the spots do not stand in even rows.
        vec3 p=leafPos*vec3(6.,10.,7.)+2.6*sin(leafPos.yzx*2.3);
        vec3 mottling=sin(p+1.3*sin(p.yzx));
        float spots=dot(mottling,vec3(.12,.09,.12));
        float clump=sin(p.x*.43+p.z*.6)*sin(p.y*.54);
        diffuseColor.rgb*=1.+detail*(spots+.17*clump);
      }
      ${NEAR_CROWN}`);
  };
  return fadeObstruction(mat);
}
// The hill forest is one 16 triangle crown per tree. Each instance pushes the shared corners out its own way (from its
// position, so no extra geometry or draws) and its rim is eaten into leaf clumps, so no two silhouettes are the same die.
export function canopyFoliage(material){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.customProgramCacheKey=()=>'canopy-leafy-v2'+(key?.call(material)??'');
  material.onBeforeCompile=(shader,...rest)=>{
    prior?.call(material,shader,...rest);
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec3 seed=instanceMatrix[3].xyz;
        float n=fract(sin(dot(vec3(position*7.31)+seed*.137,vec3(12.9898,78.233,37.719)))*43758.5453);
        transformed.xz*=.74+.3*n; transformed.y*=1.08+.34*fract(n*7.13); }
      #endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      { float rim=1.-abs(dot(normal,normalize(vViewPosition)));
        // Bites the size of a bunch of leaves: finer ones only speckle the outline.
        vec3 q=leafPos*13.;
        float leafNoise=sin(q.x+1.7*sin(q.z))*sin(q.y*1.3+1.4*sin(q.x))*sin(q.z+1.5*sin(q.y));
        float near=1.-smoothstep(.02,.09,length(fwidth(leafPos)));
        // Within some 60 m (scene units are centimetres) the outline is eaten deeper and the crown is mottled into
        // clumps of leaves: a single big crown beside the path otherwise reads as one dark block.
        float close=1.-smoothstep(3000.,6500.,length(vViewPosition));
        float edge=mix(.55,.3,close);
        if(near>0.&&rim>edge&&leafNoise>mix(1.,-.2*close-.05,smoothstep(edge,.92,rim)*near))discard;
        vec3 b=leafPos*7.5;
        float blot=sin(b.x+1.6*sin(b.z))*sin(b.y*1.2+1.5*sin(b.x))*sin(b.z+1.4*sin(b.y));
        // Bunches of leaves over the whole crown, the upper ones catching a warmer light.
        float bunch=leafNoise*near;
        diffuseColor.rgb*=1.+close*(.12+.6*blot)+.55*bunch;
        diffuseColor.rgb*=1.+vec3(.3,.24,.02)*smoothstep(.05,.45,bunch+.3*blot)*near;
        // Light the one blob as a cluster of round clumps, so a crown near the camera is not a smooth slab.
        vec3 c=leafPos*6.5;
        normal=normalize(normal+.8*(1.-smoothstep(.03,.2,length(fwidth(leafPos))))*vec3(sin(c.x+2.*sin(c.y)),sin(c.y*1.2+2.*sin(c.z)),sin(c.z+2.*sin(c.x)))); }`);
  };
  return material;
}
function acquireTrees(context){
  let r=resources.get(context);
  if(!r){
    const T=context.THREE;
    r={forms:[0,1,2,3,4].map(f=>treeGeometry(T,f)),
      far:farGeometry(T),farCrown:farCrownGeometry(T),canopy:canopyGeometry(T),material:foliage(T),canopyMaterial:canopyFoliage(foliage(T,11)),refs:0};
    r.stopSeason=seasonalCrowns(r);
    resources.set(context,r);
  }
  r.refs++;return r;
}
function releaseTrees(context,r){
  if(--r.refs)return;
  for(const g of [...r.forms,r.far,r.farCrown,r.canopy])g.dispose();
  r.stopSeason();r.material.dispose();r.canopyMaterial.dispose();resources.delete(context);
}
function makeTrees(context,tile,points){
  const T=context.THREE,r=acquireTrees(context);
  const [l,t,right,bottom]=tile.bounds,cx=(l+right)/2,cz=(t+bottom)/2;
  const valid=points.map(p=>treePlacement(context.data,p)).filter(Boolean);
  const crowns=clusterCrowns(forestCanopy(context.data,tile.bounds),
    (context.data.roads??[]).filter(r=>r.n==='白鷺鷥山親山步道').map(r=>r.p));
  if(!valid.length&&!crowns.length){releaseTrees(context,r);return null;}
  const group=new T.Group();group.userData.treeResources=r;
  if(crowns.length){
    // One instanced draw per tile fills the hill forest between mapped trees.
    const mesh=new T.InstancedMesh(r.canopy,r.canopyMaterial,crowns.length),m=new T.Matrix4(),q=new T.Quaternion(),
      v=new T.Vector3(),scale=new T.Vector3(),col=new T.Color(),up=new T.Vector3(0,1,0);
    crowns.forEach((o,i)=>{
      v.set(o.x-cx,context.ground(o.x,o.z)+o.lift,o.z-cz);
      m.compose(v,q.setFromAxisAngle(up,o.a),scale.set(o.sx,o.sy,o.sx*o.sz));
      mesh.setMatrixAt(i,m);mesh.setColorAt(i,col.setHex(o.c).multiplyScalar(o.v));
    });
    mesh.position.set(cx,0,cz);mesh.computeBoundingSphere();mesh.name='Forest canopy';group.add(mesh);
  }
  if(!valid.length)return group;
  const lod=new T.LOD();lod.position.set(cx,0,cz);
  const near=new T.Group(),far=new T.Group();
  const edges=group.userData.edgeTrees=[];
  function instances(geometry,items,farLOD=false){
    if(!items.length)return null;
    const mesh=new T.InstancedMesh(geometry,r.material,items.length);
    items.forEach(({p:[x,z],form,scaleXZ,scaleY},i)=>{
      if(!farLOD)edges.push({mesh,index:i,x,z,cx,cz});
      const seed=randomAt(x,z);
      // Three habits within the original clearance envelope: upright,
      // spreading, oblique. Seeded rotation and tint survive LOD changes.
      const habit=Math.floor(randomAt(x,z,91)*3);
      const width=scaleXZ*[.79,1,.94][habit],depth=scaleXZ*[.88,.96,.74][habit];
      const m=new T.Matrix4().makeRotationY(seed*Math.PI*2)
        .scale(new T.Vector3(width,farLOD?scaleY*treeDimensions[form].height/FAR_HEIGHT:scaleY,depth)).setPosition(x-cx,context.ground(x,z),z-cz);
      mesh.setMatrixAt(i,m);
      // Brightness and a slight hue drift per tree, so no two crowns repeat.
      const v=.86+randomAt(x,z,9)*.3;
      mesh.setColorAt(i,new T.Color(v*(.83+habit*.09+randomAt(x,z,31)*.17),v*(.95+randomAt(x,z,32)*.09),v*(.86+randomAt(x,z,33)*.2)));
    });
    mesh.computeBoundingSphere();return mesh;
  }
  r.forms.forEach((g,i)=>{const mesh=instances(g,valid.filter(v=>v.form===i));if(mesh)near.add(mesh);});
  const distant=instances(r.far,valid,true);
  distant.userData.indoorGeometry=r.farCrown;   // from the window the thin trunk is under a pixel
  far.add(distant);
  lod.addLevel(near,0);lod.addLevel(far,180*(context.sceneUnitsPerMeter??100),.1);
  function sync(){for(const {object} of lod.levels)object.traverse(m=>{if(m.isMesh)m.visible=object.visible;});}
  const update=lod.update;
  lod.update=function(camera){update.call(this,camera);sync();};
  far.visible=false;sync();group.add(lod);return group;
}

// Hill forest canopy. 推估: 白鷺鷥山 and the ridges behind are closed
// broadleaf forest, so crowns fill wooded DEM cells between mapped trees.
// Paths, buildings, water and the home site stay clear by a full crown.
const CANOPY_COLORS=[[0x2f5a2c,3],[0x3b6a30,4],[0x4b7a36,4],[0x5d8a3c,3],[0x6f9440,2],
  [0x36604a,2],[0x7f9c46,1.4],[0x8c8a3e,.6],[0x9a6236,.3]];
const CANOPY_TOTAL=CANOPY_COLORS.reduce((s,[,w])=>s+w,0);
export function canopyGeometry(T){
  // 16 triangles: an uneven rounded crown (two offset rings between a top and a
  // bottom point) with smooth normals, so a hill of them reads as foliage and
  // not as floating diamonds. Instance scale and turn vary the shape.
  const ring=(y,r,turn,reach)=>reach.map((f,i)=>{
    const a=turn+i*Math.PI/2;return [Math.cos(a)*r*f,y,Math.sin(a)*r*f];
  });
  const top=[.1,1.02,.06],bottom=[0,-.72,0];
  const upper=ring(.55,.84,0,[1.1,.9,1,.94]),lower=ring(-.2,1.04,Math.PI/4,[.94,1.07,.88,1]);
  const pos=[],rgb=[],normals=[];
  const face=(...corners)=>{
    for(const [x,y,z] of corners){
      const shade=.68+.37*Math.max(0,Math.min(1,(y+.72)/1.74)),len=Math.hypot(x,y-.1,z)||1;
      pos.push(x,y,z);rgb.push(shade,shade,shade);normals.push(x/len,(y-.1)/len,z/len);
    }
  };
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    face(top,upper[j],upper[i]);
    face(upper[i],upper[j],lower[i]);
    face(upper[j],lower[j],lower[i]);
    face(bottom,lower[i],lower[j]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.userData.base=rgb.slice();
  return g;
}
const forestIndexes=new WeakMap();
function forestIndex(data){
  let index=forestIndexes.get(data);
  if(index)return index;
  const cells=new Map(),size=32;
  const box=(pts,pad)=>pts.reduce(([l,t,r,b],[x,z])=>[Math.min(l,x-pad),Math.min(t,z-pad),Math.max(r,x+pad),Math.max(b,z+pad)],
    [Infinity,Infinity,-Infinity,-Infinity]);
  const put=(o,b)=>{
    for(let x=Math.floor(b[0]/size);x<=Math.floor(b[2]/size);x++)
      for(let z=Math.floor(b[1]/size);z<=Math.floor(b[3]/size);z++){
        const key=x+','+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(o);
      }
  };
  const PAD=9;
  for(const [list,r] of [[data.roads??[],o=>o.w/2+1],[data.routes??[],()=>2.6],[data.sidewalks??[],o=>o.w/2+1]])
    for(const line of list)for(let i=1;i<line.p.length;i++){
      const o={a:line.p[i-1],b:line.p[i],r:r(line),curb:(line.w??3)/2+1};put(o,box([o.a,o.b],Math.max(o.r||0,o.curb)+PAD));
    }
  for(const [list,r] of [[data.buildings??[],2.5],[data.water??[],1.5]])
    for(const poly of list){const o={p:poly.p,r};put(o,box(poly.p,r+PAD));}
  const woods=(data.green??[]).filter(g=>g.k==='wood').map(g=>({p:g.p,box:box(g.p,0)}));
  index={cells,size,woods,site:protectedSiteBounds(data)};
  forestIndexes.set(data,index);return index;
}
export function forestCanopy(data,bounds,spacing=9.5){
  if(!data.grid)return [];
  const index=forestIndex(data),out=[],[l,t,r,b]=bounds;
  for(let gx=Math.ceil(l/spacing);gx*spacing<r;gx++)for(let gz=Math.ceil(t/spacing);gz*spacing<b;gz++){
    const x=gx*spacing+(randomAt(gx,gz,71)-.5)*spacing*.8,z=gz*spacing+(randomAt(gx,gz,72)-.5)*spacing*.8;
    if(x<l||x>=r||z<t||z>=b)continue;
    const h=gridHeight(data.grid,x,z);
    const wood=index.woods.some(w=>x>=w.box[0]&&x<=w.box[2]&&z>=w.box[1]&&z<=w.box[3]&&inPolygon([x,z],w.p));
    const g=data.grid,slope=Math.hypot(gridHeight(g,x+4,z)-gridHeight(g,x-4,z),gridHeight(g,x,z+4)-gridHeight(g,x,z-4))/8;
    if(!wood&&h<38+randomAt(x,z,73)*8&&slope<.24+randomAt(x,z,81)*.08)continue;
    const sx=3.4+randomAt(x,z,74)*2.8,sy=2.3+randomAt(x,z,75)*1.8;
    const site=index.site;
    if(site&&x>site[0]-sx-25&&x<site[2]+sx+25&&z>site[1]-sx-25&&z<site[3]+sx+25)continue;
    const local=index.cells.get(Math.floor(x/index.size)+','+Math.floor(z/index.size))??[];
    const p=[x,z],reach=sx*1.15+1;
    if(local.some(o=>o.a?segmentDistance(p,o.a,o.b)<o.r+reach:
      (inPolygon(p,o.p)||polygonDistance(p,o.p)<o.r+reach)))continue;
    let pick=randomAt(x,z,76)*CANOPY_TOTAL,c=CANOPY_COLORS[0][0];
    for(const [hex,w] of CANOPY_COLORS){if((pick-=w)<=0){c=hex;break;}}
    out.push({x,z,sx,sy,sz:.8+randomAt(x,z,77)*.4,lift:sy+1.6+randomAt(x,z,78)*2.2,
      a:randomAt(x,z,79)*Math.PI*2,c,v:.88+randomAt(x,z,80)*.22});
  }
  return out;
}
// Beside the hill trail one big crown reads as a dark blob: there each is drawn as a cluster of three smaller ones
// within the same footprint, at their own heights and shades.
export const CLUSTER_REACH=40;
export function clusterCrowns(crowns,trail){
  const near=o=>trail.some(p=>p.some((b,i)=>i&&segmentDistance([o.x,o.z],p[i-1],b)<CLUSTER_REACH));
  return crowns.flatMap(o=>!near(o)?[o]:[0,1,2].map(k=>{
    const a=o.a+k*2.094;
    return {...o,x:o.x+Math.cos(a)*o.sx*.42,z:o.z+Math.sin(a)*o.sx*.42,sx:o.sx*.64,sy:o.sy*(.62+k*.07),
      lift:o.lift+[.9,-.5,.1][k],a:a*1.7,v:o.v*[1.16,.9,1.03][k]};
  }));
}
export function roadsideTrees(data){
  const home=protectedSiteBounds(data);
  if(!home)return [];
  const footprint=data.buildings.find(b=>b.p?.[0]?.[0]===-4.8&&b.p?.[0]?.[1]===5.8).p;
  const xs=footprint.map(p=>p[0]),zs=footprint.map(p=>p[1]);
  const anchor=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];
  const existing=streetTreeCandidates(data,anchor,()=>0),out=[];
  const {cells,size}=forestIndex(data);
  const clear=p=>{
    if(p[0]>=home[0]&&p[0]<=home[2]&&p[1]>=home[1]&&p[1]<=home[3])return false;
    const local=cells.get(Math.floor(p[0]/size)+','+Math.floor(p[1]/size))??[];
    if(local.some(o=>o.a ? segmentDistance(p,o.a,o.b)<o.curb :
       inPolygon(p,o.p)||polygonDistance(p,o.p)<3))return false;
    if([...existing,...out].some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<8))return false;
    return true;
  };
  for(const road of data.roads){
    if(road.br||road.k==='steps')continue;
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(len<8)continue;
      for(let d=4;d<len-3;d+=14)for(const side of [-1,1]){
        const offset=side*(road.w/2+4.5);
        const p=[a[0]+dx*d/len-dz/len*offset,a[1]+dz*d/len+dx/len*offset];
        if(Math.hypot(p[0]-anchor[0],p[1]-anchor[1])>140||!clear(p))continue;
        const tree=[p[0],p[1],randomAt(...p,8)<.5?4:5,.95+randomAt(...p,9)*.3];
        if(treePlacement(data,tree))out.push(tree);
      }
    }
  }
  return out.sort((a,b)=>Math.hypot(a[0]-anchor[0],a[1]-anchor[1])-
    Math.hypot(b[0]-anchor[0],b[1]-anchor[1])).slice(0,24);
}
const streetCache=new WeakMap();
export function treesLayer(){
  return {id:'trees',region:streamRegions,minDist:0,maxDist:550,
    build(context,tile){
      let street=streetCache.get(context);
      if(!street){street=roadsideTrees(context.data);streetCache.set(context,street);}
      const local=street.filter(([x,z])=>Math.floor(x/250)+','+Math.floor(z/250)===tile.key);
      return streamedTile(context,tile,data=>{
        const safe=local.filter(p=>!data.trees.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<8));
        return makeTrees(context,tile,[...data.trees,...safe]);
      },group=>{
        group.traverse(m=>{if(m.isInstancedMesh)m.dispose();});
        releaseTrees(context,group.userData.treeResources);
      });
    },dispose:disposeStreamedTile};
}

// Read-only trunk list (world metres) for journey obstacle avoidance.
export function treeObstacles(data){
  const out=[];
  for(const g of data.tree_groups??[])for(const [x,z] of g.points)out.push({x,z,r:.4,kind:'tree'});
  for(const [x,z] of roadsideTrees(data))out.push({x,z,r:.4,kind:'roadside_tree'});
  return out;
}
