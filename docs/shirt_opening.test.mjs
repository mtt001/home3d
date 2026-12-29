import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!process.env.THREE_MODULE&&!process.env.HOME3D_THREE_MODULE;

test('the open collar shows skin to the first button at rest and when reading',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const index=mesh.geometry.index.array;
  const panels=mesh.userData.parts.filter(p=>/^outfit-(neck|throat|collar|collar-leaf|smooth-shirt-torso|placket)$/.test(p.name));
  const ray=new T.Ray(),hit=new T.Vector3();
  for(const seated of [false,true]){
    for(let f=0;f<60;f++)avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,seated,
      life:seated?{id:'read',t:1,weight:1}:undefined});
    avatar.root.updateMatrixWorld(true);
    const vertices=[];
    const point=i=>vertices[i]??=mesh.getVertexPosition(i,new T.Vector3());
    // Look across the opening as well as at its centre: the old inner
    // stand showed through on either side of a narrow strip of skin.
    for(const slope of [0,.32])for(const [y,width] of [[.73,.077],[.77,.065],[.81,.05],[.84,.04]]){
      for(const x of [-width,-width/2,0,width/2,width]){
        ray.origin.set(x,y+.75*slope,1);
        ray.direction.set(0,-slope,-1).normalize();
        let z=-Infinity,front;
        for(const p of panels)for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
          if(ray.intersectTriangle(point(index[i]),point(index[i+1]),point(index[i+2]),true,hit)&&hit.z>z){
            z=hit.z;front=p.name;
          }
        }
        assert.ok(front==='outfit-throat'||front==='outfit-neck',`seated=${seated} slope=${slope} at ${x},${y}: ${front}`);
      }
    }
  }
});
