import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';
import {paintedGeometry,inPolygon,randomAt} from './vegetation.js';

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
  if(green?.k==='wood')return v<.36?3:v<.72?1:0;
  if(green?.k==='park'||green?.k==='grass')return v<.35?2:v<.75?0:1;
  if(z< -1050||x< -800)return v<.28?3:v<.72?1:0;
  return v<.45?0:v<.88?1:(type===2?3:0);
}

function treeGeometry(T,form){
  const parts=[],bark=0x77593d,twig=0x846344;
  const leaf=palettes[form];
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
      crown(x,y,z,form===0?2:1.7,form===0?1.45:1.1,1.8,i);
      if(form===0&&i%2===0)branch([x,.0,z],[x*.85,4.9,z*.85],.12);
    }
    crown(0,6.4,0,2.25,1.5,2.25,1);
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
    r={forms:[0,1,2,3].map(f=>treeGeometry(T,f)),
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
  const valid=points.filter(([x,z,type,s])=>Number.isFinite(x)&&Number.isFinite(z)&&Number.isInteger(type)&&s>0)
    .map(p=>({p,form:treeForm(context.data,p[0],p[1],p[2])}));
  if(!valid.length){releaseTrees(context,r);return null;}
  function instances(geometry,items){
    if(!items.length)return null;
    const mesh=new T.InstancedMesh(geometry,r.material,items.length);
    items.forEach(({p:[x,z,,s]},i)=>{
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
export function treesLayer(){
  return {id:'trees',region:streamRegions,minDist:0,maxDist:550,
    build(context,tile){
      return streamedTile(context,tile,data=>makeTrees(context,tile,data.trees),lod=>{
        lod.traverse(m=>{if(m.isInstancedMesh)m.dispose();});
        releaseTrees(context,lod.userData.treeResources);
      });
    },dispose:disposeStreamedTile};
}
