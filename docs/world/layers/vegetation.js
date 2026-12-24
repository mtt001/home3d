import {bloomShrubs} from '../../season_bloom.js';
import * as sides from './street_sides.js';
// Shared low-poly geometry and deterministic ground cover for the outdoor scene.
export function paintedGeometry(T,parts){
  const positions=[],colors=[];
  for(const [shape,color] of parts){
    const g=shape.index?shape.toNonIndexed():shape,a=g.attributes.position,c=new T.Color(color);
    for(let i=0;i<a.count;i++){
      positions.push(a.getX(i),a.getY(i),a.getZ(i));colors.push(c.r,c.g,c.b);
    }
    if(g!==shape)g.dispose();
    shape.dispose();
  }
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  result.computeVertexNormals();
  return result;
}

// A regular 20-face solid reads as a faceted blob up close. Push its corners in and out (the same corner the same way,
// so it stays closed) and lean the shading normals toward round. No extra triangles.
export function lumpy(geometry,amount,round=.5){
  const p=geometry.attributes.position,n=geometry.attributes.normal;
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox,mid=[(min.x+max.x)/2,(min.y+max.y)/2,(min.z+max.z)/2];
  for(let i=0;i<p.count;i++){
    const v=[p.getX(i),p.getY(i),p.getZ(i)],seed=Math.sin(v[0]*127.1+v[1]*311.7+v[2]*74.7)*43758.5453;
    const k=1+amount*(2*(seed-Math.floor(seed))-1);
    p.setXYZ(i,...v.map((x,j)=>mid[j]+(x-mid[j])*k));
  }
  geometry.computeVertexNormals();
  for(let i=0;i<p.count;i++){
    const d=[p.getX(i)-mid[0],p.getY(i)-mid[1],p.getZ(i)-mid[2]],l=Math.hypot(...d)||1;
    const f=[n.getX(i),n.getY(i),n.getZ(i)],m=f.map((x,j)=>x*(1-round)+d[j]/l*round),L=Math.hypot(...m)||1;
    n.setXYZ(i,...m.map(x=>x/L));
  }
  return geometry;
}

// A shrub is a soft round body (20 triangles, shaded as one mass) with 20 small leaves breaking its outline. 40 triangles.
export function shrubGeometry(T){
  const core=paintedGeometry(T,[[new T.IcosahedronGeometry(.41,0).scale(1,.86,1).translate(0,.37,0),0x517b39]]);
  lumpy(core,.12,.6);
  const positions=[...core.attributes.position.array],colors=[...core.attributes.color.array],normals=[];
  const out=(x,y,z)=>{const n=Math.hypot(x,y-.3,z)||1;normals.push(x/n,(y-.3)/n,z/n);};
  for(let i=0;i<positions.length;i+=3)out(positions[i],positions[i+1],positions[i+2]);
  const tones=[new T.Color(0x55803c),new T.Color(0x628c42),new T.Color(0x4c7636),new T.Color(0x6c954a)];
  for(let i=0;i<20;i++){
    const y=1-(i+.5)/20*1.5,r=Math.sqrt(1-y*y),a=i*2.39996,d=[Math.cos(a)*r,y,Math.sin(a)*r];
    const reach=.42+(i*7%5)*.024,at=[d[0]*reach,.37+d[1]*reach*.86,d[2]*reach],tone=tones[i%4];
    const u=[-Math.sin(a),0,Math.cos(a)],v=[-d[1]*Math.cos(a),r,-d[1]*Math.sin(a)],turn=i*1.7,c=Math.cos(turn),sn=Math.sin(turn);
    const leaf=[[-.1,-.07],[.1,-.07],[0,.14]].map(([s,t])=>{
      const p=s*c-t*sn,q=s*sn+t*c;return at.map((x,j)=>x+u[j]*p+v[j]*q+d[j]*q*.9);
    });
    // Wound to face outward: the material is double sided, and a leaf seen from its back is lit from inside (dark).
    const e=leaf[1].map((x,j)=>x-leaf[0][j]),f=leaf[2].map((x,j)=>x-leaf[0][j]);
    if((e[1]*f[2]-e[2]*f[1])*d[0]+(e[2]*f[0]-e[0]*f[2])*d[1]+(e[0]*f[1]-e[1]*f[0])*d[2]<0)leaf.reverse();
    for(const point of leaf){positions.push(...point);out(...point);colors.push(tone.r,tone.g,tone.b);}
  }
  core.dispose();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return g;
}

// Leaf breakup for green surfaces, without triangles or textures: dapple inside and a ragged, eaten outline. `scale` is
// noise cycles per object unit (times 2 pi). Stone, bark and grass colours are left alone.
export function leafy(material,scale){
  // Keeps what the material already does (the lanes share the wet road's shader).
  const prior=material.onBeforeCompile,key=Object.hasOwn(material,'customProgramCacheKey')?material.customProgramCacheKey:null;
  material.customProgramCacheKey=()=>'leafy-v1-'+scale+(key?.call(material)??'');
  material.onBeforeCompile=(shader,...rest)=>{
    prior?.call(material,shader,...rest);
    shader.vertexShader='varying vec3 sprigPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsprigPos=position;');
    shader.fragmentShader='varying vec3 sprigPos;\n'+shader.fragmentShader.replace('#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      if(diffuseColor.g>diffuseColor.b*1.35&&diffuseColor.g>diffuseColor.r*.9){
        vec3 q=sprigPos*float(${scale.toFixed(1)});
        float n=sin(q.x+1.7*sin(q.z))*sin(q.y*1.3+1.4*sin(q.x))*sin(q.z+1.5*sin(q.y));
        float near=1.-smoothstep(.35,1.6,length(fwidth(q)));
        float rim=1.-abs(dot(normal,normalize(vViewPosition)));
        if(near>0.&&rim>.5&&n>mix(1.,-.05,smoothstep(.5,.9,rim)*near))discard;
        diffuseColor.rgb*=1.+near*.55*n;
      }`);
  };
  return material;
}

export function inPolygon([x,z],poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
export function segmentDistance([x,z],[a,b],[c,d]){
  const dx=c-a,dz=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a-t*dx,z-b-t*dz);
}
export function polygonDistance(p,poly){
  let d=Infinity;
  for(let i=0;i<poly.length;i++)d=Math.min(d,segmentDistance(p,poly[i],poly[(i+1)%poly.length]));
  return d;
}
export function randomAt(x,z,salt=0){
  let n=Math.imul(Math.round(x*100)^salt,0x45d9f3b)^Math.imul(Math.round(z*100),0x27d4eb2d);
  n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function boxOf(p,pad=0){
  return p.reduce(([a,b,c,d],[x,z])=>[Math.min(a,x-pad),Math.min(b,z-pad),Math.max(c,x+pad),Math.max(d,z+pad)],
    [Infinity,Infinity,-Infinity,-Infinity]);
}
function nearBox([x,z],[a,b,c,d]){return x>=a&&x<=c&&z>=b&&z<=d;}

// The tower, extended 4F units, courtyard and access lanes share this plan envelope.
export function homeEnvelope(data){
  const footprint=data.buildings.find(b=>b.p?.[0]?.[0]===-4.8&&b.p?.[0]?.[1]===5.8)?.p;
  if(!footprint)return null;
  const [l,t,r,b]=boxOf(footprint),ax=(l+r)/2,az=(t+b)/2;
  return [ax-1-10.21-3,az-13.5-7.55-3,ax+25.5-10.21+3,az+17.5-7.55+3];
}

export function groundCover(data){
  const home=homeEnvelope(data);
  const polygons=[...data.buildings,...data.water].map(o=>({p:o.p,box:boxOf(o.p,1)}));
  const lines=[...data.roads.map(r=>({p:r.p,r:r.w/2+.45})),
    ...data.routes.map(r=>({p:r.p,r:1.8})),...(data.sidewalks??[]).map(r=>({p:r.p,r:r.w/2+.2}))]
    .flatMap(o=>o.p.slice(1).map((b,i)=>({a:o.p[i],b,r:o.r,box:boxOf([o.p[i],b],o.r)})));
  // Index clearances by small cells so loading the scene does not scan every
  // road segment for each candidate.
  const cells=new Map(),size=32;
  function index(o,box){
    for(let x=Math.floor(box[0]/size);x<=Math.floor(box[2]/size);x++)
      for(let z=Math.floor(box[1]/size);z<=Math.floor(box[3]/size);z++){
        const key=x+','+z;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(o);
      }
  }
  for(const o of polygons){o.polygon=true;index(o,o.box);}
  for(const o of lines)index(o,o.box);
  const aprons=sides.serviceEdges?.(data)??[];
  function clear(p){
    if(sides.onApron?.(aprons,...p))return false;
    if(home&&nearBox(p,home))return false;
    const local=cells.get(Math.floor(p[0]/size)+','+Math.floor(p[1]/size))??[];
    return !local.some(o=>nearBox(p,o.box)&&(o.polygon?
      (inPolygon(p,o.p)||polygonDistance(p,o.p)<1):segmentDistance(p,o.a,o.b)<o.r));
  }
  const result=[],seen=new Set();
  function add(p,kind){
    const key=p.map(v=>Math.round(v/1.5)).join(',');
    // The lanes at the home are drawn wider than their mapped width: keep planting out of them.
    if(home&&Math.hypot(p[0]-(home[0]+home[2])/2,p[1]-(home[1]+home[3])/2)<60&&
      data.roads.some(r=>r.p.some((b,i)=>i&&segmentDistance(p,r.p[i-1],b)<r.w/2+2.4)))return;
    // Keep ground cover local to the home and lake.
    if(!home||Math.hypot(p[0]-(home[0]+home[2])/2,p[1]-(home[1]+home[3])/2)>180 &&
      Math.hypot(p[0]+65,p[1]+815)>160)return;
    if(seen.has(key)||!clear(p))return;
    seen.add(key);
    result.push({p,kind,seed:randomAt(...p,47)});
  }
  // Short strips of planting beside mapped roads, outside the pavement.
  for(const road of data.roads){
    if(road.br||road.k==='steps')continue;
    let travelled=0,next=5;
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(!len)continue;
      while(next<travelled+len){
        const t=(next-travelled)/len;
        for(const side of [-1,1]){
          const d=side*(road.w/2+1.5+randomAt(a[0]+next,a[1],side)*2);
          const p=[a[0]+dx*t-dz/len*d,a[1]+dz*t+dx/len*d];
          add(p,randomAt(...p,12)<.24?'shrub':'grass');
        }
        next+=12;
      }
      travelled+=len;
    }
  }
  for(const green of data.green.filter(g=>g.k==='park'||g.k==='grass')){
    const [l,t,r,b]=boxOf(green.p);
    for(let x=l+4;x<r;x+=9)for(let z=t+4;z<b;z+=9){
      const p=[x+randomAt(x,z,1)*5,z+randomAt(x,z,2)*5];
      if(inPolygon(p,green.p))add(p,randomAt(...p,3)<.2?'shrub':'grass');
    }
  }
  return result;
}

export function groundCoverMeshes(T,ground,items){
  const group=new T.Group(),material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  // Each tuft is seven bent, tapered blades, dark at the root and light at the tip.
  const pos=[],rgb=[],root=new T.Color(0x47662a),tip=new T.Color(0x8aa84e);
  for(let i=0;i<7;i++){
    const a=i*2.39996,dx=Math.cos(a),dz=Math.sin(a),x=dx*.08,z=dz*.08,h=.16+(i%3)*.07;
    const points=[[x-dz*.045,0,z+dx*.045],[x+dz*.045,0,z-dx*.045],
      [x+dx*.24,h,z+dz*.24]];
    for(const [n,p] of points.entries()){const c=n<2?root:tip;pos.push(...p);rgb.push(c.r,c.g,c.b);}
  }
  const grass=new T.BufferGeometry();
  grass.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  grass.setAttribute('color',new T.Float32BufferAttribute(rgb,3));grass.computeVertexNormals();
  const shrub=shrubGeometry(T);
  const dummy=new T.Object3D();
  let unbloom;
  const sprigs=leafy(material.clone(),24);
  for(const [kind,geometry] of [['grass',grass],['shrub',shrub]]){
    const list=items.filter(o=>o.kind===kind);
    if(!list.length){geometry.dispose();continue;}
    const mesh=new T.InstancedMesh(geometry,kind==='shrub'?sprigs:material,list.length);
    list.forEach(({p,seed},i)=>{
      dummy.position.set(p[0],ground(...p)-.04,p[1]);dummy.rotation.y=seed*Math.PI*2;
      // Height varies on its own, so neighbours are never the same ball.
      const size=.75+seed*.65;
      dummy.scale.set(size,size*(.78+(seed*13%1)*.42),size);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,new T.Color().setScalar(.8+seed*.3));
    });
    mesh.computeBoundingSphere();group.add(mesh);
    if(kind==='shrub')unbloom=bloomShrubs(T,mesh);   // 四季生活
  }
  group.userData.dispose=()=>{
    unbloom?.();
    group.traverse(o=>{if(o.isInstancedMesh){o.dispose();o.geometry.dispose();}});
    material.dispose();sprigs.dispose();
  };
  return group;
}

// Read-only footprints (world metres) of the shrubs and grass clumps from groundCover; same
// placement and scale as groundCoverMeshes, nothing is generated here.
export function vegetationObstacles(data,items=groundCover(data)){
  return items.map(({p,kind,seed})=>({x:p[0],z:p[1],r:(kind==='shrub'?.55:.22)*(.75+seed*.65),kind:'veg_'+kind}));
}
