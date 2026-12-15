import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';
import {paintedGeometry,inPolygon,randomAt,homeEnvelope,polygonDistance,segmentDistance} from './vegetation.js';
import {gridHeight} from '../../walk3d/terrain_minimap.js';
import {streetTreeCandidates} from './streetscape.js';

const resources=new WeakMap();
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
  const home=homeEnvelope(context.data);
  const valid=points.filter(([x,z,type,s])=>Number.isFinite(x)&&Number.isFinite(z)&&Number.isInteger(type)&&s>0&&
      !(home&&x>=home[0]&&x<=home[2]&&z>=home[1]&&z<=home[3])&&
      !context.data.buildings.some(b=>inPolygon([x,z],b.p)||polygonDistance([x,z],b.p)<2))
    .map(p=>({p,form:treeForm(context.data,p[0],p[1],p[2])}));
  if(!valid.length){releaseTrees(context,r);return null;}
  function instances(geometry,items){
    if(!items.length)return null;
    const mesh=new T.InstancedMesh(geometry,r.material,items.length);
    items.forEach(({p:[x,z,,s]},i)=>{
      s=Math.min(1.35,Math.max(.8,s));
      const seed=randomAt(x,z),height=s*(.9+randomAt(x,z,7)*.2);
      const m=new T.Matrix4().makeRotationY(seed*Math.PI*2)
        .scale(new T.Vector3(s,height,s)).setPosition(x-cx,context.ground(x,z),z-cz);
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,new T.Color().setScalar(.78+randomAt(x,z,9)*.28));
    });
    mesh.computeBoundingSphere();return mesh;
  }
  r.forms.forEach((g,i)=>{const mesh=instances(g,valid.filter(v=>v.form===i));if(mesh)near.add(mesh);});
  far.add(instances(r.far,valid));
  lod.addLevel(near,0);lod.addLevel(far,180*(context.sceneUnitsPerMeter??100),.1);
  function sync(){for(const {object} of lod.levels)object.traverse(m=>{if(m.isMesh)m.visible=object.visible;});}
  const update=lod.update;
  lod.update=function(camera){update.call(this,camera);sync();};
  far.visible=false;sync();lod.userData.treeResources=r;return lod;
}
export function roadsideTrees(data){
  const home=homeEnvelope(data);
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
        out.push([p[0],p[1],randomAt(...p,8)<.5?4:5,.95+randomAt(...p,9)*.3]);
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
