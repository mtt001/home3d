import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';
import {paintedGeometry,inPolygon,randomAt,polygonDistance,segmentDistance} from './vegetation.js';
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
  const scaleXZ=Math.min(1.35,Math.max(.8,s));
  const scaleY=Math.min(12/dim.height,Math.max(6/dim.height,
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

function treeGeometry(T,form){
  const parts=[],bark=0x77593d,twig=0x846344;
  const leaf=form===4?[0x527c48,0x648a4b,0x426e42]:palettes[form];
  const add=(g,c)=>parts.push([g,c]);
  const crown=(x,y,z,a,b,c,k)=>add(new T.IcosahedronGeometry(1,0).scale(a,b,c).translate(x,y,z),leaf[k%3]);
  function branch(a,b,r,c=bark){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const len=v.length(),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
    add(new T.CylinderGeometry(r*.65,r,len,5).applyQuaternion(q)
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
  return paintedGeometry(T,parts);
}

function acquireTrees(context){
  let r=resources.get(context);
  if(!r){
    const T=context.THREE;
    r={forms:[0,1,2,3,4].map(f=>treeGeometry(T,f)),
      far:paintedGeometry(T,[
        [new T.CylinderGeometry(.18,.3,5,5).translate(0,2,0),0x77593d],
        [new T.IcosahedronGeometry(3,0).scale(1,1.1,1).translate(0,5.8,0),0x638747]
      ]),material:new T.MeshLambertMaterial({vertexColors:true}),refs:0};
    resources.set(context,r);
  }
  r.refs++;return r;
}
function releaseTrees(context,r){
  if(--r.refs)return;
  for(const g of [...r.forms,r.far])g.dispose();
  r.material.dispose();resources.delete(context);
}
function makeTrees(context,tile,points){
  const T=context.THREE,r=acquireTrees(context);
  const [l,t,right,bottom]=tile.bounds,cx=(l+right)/2,cz=(t+bottom)/2;
  const lod=new T.LOD();lod.position.set(cx,0,cz);
  const near=new T.Group(),far=new T.Group();
  const valid=points.map(p=>treePlacement(context.data,p)).filter(Boolean);
  if(!valid.length){releaseTrees(context,r);return null;}
  function instances(geometry,items,farLOD=false){
    if(!items.length)return null;
    const mesh=new T.InstancedMesh(geometry,r.material,items.length);
    items.forEach(({p:[x,z],form,scaleXZ,scaleY},i)=>{
      const seed=randomAt(x,z);
      const m=new T.Matrix4().makeRotationY(seed*Math.PI*2)
        .scale(new T.Vector3(scaleXZ,farLOD?scaleY*treeDimensions[form].height/FAR_HEIGHT:scaleY,scaleXZ)).setPosition(x-cx,context.ground(x,z),z-cz);
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,new T.Color().setScalar(.78+randomAt(x,z,9)*.28));
    });
    mesh.computeBoundingSphere();return mesh;
  }
  r.forms.forEach((g,i)=>{const mesh=instances(g,valid.filter(v=>v.form===i));if(mesh)near.add(mesh);});
  far.add(instances(r.far,valid,true));
  lod.addLevel(near,0);lod.addLevel(far,180*(context.sceneUnitsPerMeter??100),.1);
  function sync(){for(const {object} of lod.levels)object.traverse(m=>{if(m.isMesh)m.visible=object.visible;});}
  const update=lod.update;
  lod.update=function(camera){update.call(this,camera);sync();};
  far.visible=false;sync();lod.userData.treeResources=r;return lod;
}
export function roadsideTrees(data){
  const home=protectedSiteBounds(data);
  if(!home)return [];
  const footprint=data.buildings.find(b=>b.p?.[0]?.[0]===-4.8&&b.p?.[0]?.[1]===5.8).p;
  const xs=footprint.map(p=>p[0]),zs=footprint.map(p=>p[1]);
  const anchor=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];
  const existing=streetTreeCandidates(data,anchor,()=>0),out=[];
  const clear=p=>{
    if(p[0]>=home[0]&&p[0]<=home[2]&&p[1]>=home[1]&&p[1]<=home[3])return false;
    if([...data.buildings,...data.water].some(b=>inPolygon(p,b.p)||polygonDistance(p,b.p)<3))return false;
    if([...existing,...out].some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<8))return false;
    for(const r of [...data.roads,...data.routes,...data.sidewalks]){
      const radius=(r.w??3)/2+1;
      for(let i=1;i<r.p.length;i++)if(segmentDistance(p,r.p[i-1],r.p[i])<radius)return false;
    }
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
      },lod=>{
        lod.traverse(m=>{if(m.isInstancedMesh)m.dispose();});
        releaseTrees(context,lod.userData.treeResources);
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
