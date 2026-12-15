import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createJourneyOcclusion,blockingWalls} from './journey_occlusion.js';
import {SOLIDS} from './journey_view.js';
const THREE=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
class Vector {
 constructor(x=0){this.x=x;}
 copy(v){this.x=v.x;return this;}
 sub(v){this.x-=v.x;return this;}
 length(){return Math.abs(this.x);}
 normalize(){this.x=Math.sign(this.x);return this;}
}
class Ray {
 set(){} intersectObjects(meshes){return meshes.some(m=>m.blocks)?[{}]:[];}
}
function material(){return {opacity:1,transparent:false,clone(){return {...this,dispose(){}};}};}
test('only obstructing furniture fades and original shared materials are restored',()=>{
 const shared=material(),a={material:shared,blocks:true},b={material:shared,blocks:false};
 const c={getWorldPosition(v){v.x=0;}};
 const occlusion=createJourneyOcclusion({Raycaster:Ray,Vector3:Vector});
 const groups=[[a],[b]];
 occlusion.update(c,[new Vector(100)],groups,100);
 assert.equal(a.material.opacity,.25);assert.equal(b.material,shared);assert.equal(shared.opacity,1);
 a.blocks=false;occlusion.update(c,[new Vector(100)],groups,200);
 assert.equal(a.material,shared);
 a.blocks=true;occlusion.update(c,[new Vector(100)],groups,300);occlusion.reset();
 assert.equal(a.material,shared);
});

test('wall fade only picks 1F building walls and never 4C walls',()=>{
 const rooms=SOLIDS.findIndex(s=>s.name==='1F room wall'),c4=SOLIDS.findIndex(s=>s.name==='4C wall');
 const r=SOLIDS[rooms],mid=r.lo.map((v,k)=>(v+r.hi[k])/2);
 const hit=blockingWalls([mid[0]-300,mid[1],mid[2]],[[mid[0]+300,mid[1],mid[2]]]);
 assert.ok(hit.includes(rooms));
 const w=SOLIDS[c4],m4=w.lo.map((v,k)=>(v+w.hi[k])/2);
 assert.deepEqual(blockingWalls([m4[0]-300,m4[1],m4[2]],[[m4[0]+300,m4[1],m4[2]]]).filter(i=>SOLIDS[i].name.startsWith('4C')),[]);
 assert.deepEqual(blockingWalls([0,0,0],[[10,0,0]]),[]);
});
test('wall instance fades through a companion mesh and restores',{skip:!THREE&&'Set HOME3D_THREE_MODULE'},()=>{
 const T=THREE,scene=new T.Group(),i=SOLIDS.findIndex(s=>s.name==='1F room wall'),s=SOLIDS[i];
 const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial({color:0xcfc3ae}),2),m=new T.Matrix4();
 const size=s.lo.map((v,k)=>s.hi[k]-v),mid=s.lo.map((v,k)=>(v+s.hi[k])/2);
 m.compose(new T.Vector3(...mid),new T.Quaternion(),new T.Vector3(...size));mesh.setMatrixAt(0,m);
 m.setPosition(mid[0]+5000,mid[1],mid[2]);mesh.setMatrixAt(1,m);scene.add(mesh);
 const cam=new T.Object3D();cam.position.set(mid[0]-300,mid[1],mid[2]);cam.updateMatrixWorld();
 const occ=createJourneyOcclusion(T),before=mesh.instanceMatrix.array.slice();
 occ.update(cam,[new T.Vector3(mid[0]+300,mid[1],mid[2])],[],100,{root:scene,cx:0,cy:0});
 const ghost=scene.children.find(o=>o.userData.isOcclusionGhost);
 assert.ok(ghost&&ghost.count===1&&ghost.material.opacity===.25);
 assert.equal(mesh.instanceMatrix.array[0],0);
 occ.update(cam,[new T.Vector3(mid[0]-100,mid[1],mid[2])],[],300,{root:scene,cx:0,cy:0});
 assert.equal(ghost.count,0);assert.deepEqual([...mesh.instanceMatrix.array],[...before]);
});
