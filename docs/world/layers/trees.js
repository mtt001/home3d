import {featureHash} from '../../walk3d/building-geometry.js';
import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';

const resources=new WeakMap();
const colors=[0x4a8447,0x64974a,0x346d49];

function acquireTrees(context) {
  let r=resources.get(context);
  if(!r){
    const T=context.THREE;
    r={
      trunk:new T.CylinderGeometry(.18,.33,5.8,5).translate(0,2.3,0),
      crowns:[
        new T.IcosahedronGeometry(3.8,0).scale(1,1.15,1),
        new T.DodecahedronGeometry(3.5,0).scale(1.12,.94,1),
        new T.ConeGeometry(3.2,8.5,7)
      ].map(g=>g.translate(0,6.1,0)),
      far:new T.ConeGeometry(3.4,9,5).translate(0,4.5,0),
      leaf:new T.MeshLambertMaterial({color:0xffffff}),
      bark:new T.MeshLambertMaterial({color:0x79593a}),
      refs:0
    };
    resources.set(context,r);
  }
  r.refs++;
  return r;
}

function releaseTrees(context,r) {
  if(--r.refs)return;
  for(const g of [r.trunk,...r.crowns,r.far])g.dispose();
  r.leaf.dispose();r.bark.dispose();
  resources.delete(context);
}

function makeTrees(context,tile,points) {
  const T=context.THREE,r=acquireTrees(context);
  const [l,t,right,bottom]=tile.bounds,cx=(l+right)/2,cz=(t+bottom)/2;
  const lod=new T.LOD();
  lod.position.set(cx,0,cz);
  const near=new T.Group(),far=new T.Group();
  function instances(geometry,material,items,colored) {
    if(!items.length)return null;
    const mesh=new T.InstancedMesh(geometry,material,items.length);
    items.forEach(([x,z,type,s],i)=>{
      const hash=featureHash(x+','+z);
      const matrix=new T.Matrix4().makeRotationY(hash/4294967296*Math.PI*2)
        .scale(new T.Vector3(s,s,s)).setPosition(x-cx,context.ground(x,z),z-cz);
      mesh.setMatrixAt(i,matrix);
      if(colored)mesh.setColorAt(i,new T.Color(colors[type]).multiplyScalar(.64+((hash>>>8)/16777216)*.58));
    });
    mesh.computeBoundingSphere();
    return mesh;
  }
  const valid=points.filter(p=>Number.isInteger(p[2])&&colors[p[2]]!==undefined&&p[3]>0);
  if(!valid.length){releaseTrees(context,r);return null;}
  const trunk=instances(r.trunk,r.bark,valid,false);
  near.add(trunk);
  for(let type=0;type<3;type++){
    const crown=instances(r.crowns[type],r.leaf,valid.filter(p=>p[2]===type),true);
    if(crown)near.add(crown);
  }
  far.add(instances(r.far,r.leaf,valid,true));
  // Three.js LOD measures distance in scene units, including the root scale.
  lod.addLevel(near,0);
  lod.addLevel(far,180*(context.sceneUnitsPerMeter??100),.1);
  // World.stats traverses meshes without checking ancestor visibility.
  // Mirror the selected level on its meshes after Three.js updates the LOD.
  function syncVisibility() {
    for(const {object} of lod.levels)
      object.traverse(mesh=>{if(mesh.isMesh)mesh.visible=object.visible;});
  }
  const update=lod.update;
  lod.update=function(camera){update.call(this,camera);syncVisibility();};
  far.visible=false;
  syncVisibility();
  lod.userData.treeResources=r;
  return lod;
}

export function treesLayer() {
  return {
    id:'trees',region:streamRegions,minDist:0,maxDist:550,
    build(context,tile) {
      return streamedTile(context,tile,data=>makeTrees(context,tile,data.trees),lod=>{
        lod.traverse(mesh=>{if(mesh.isInstancedMesh)mesh.dispose();});
        releaseTrees(context,lod.userData.treeResources);
      });
    },
    dispose:disposeStreamedTile
  };
}
