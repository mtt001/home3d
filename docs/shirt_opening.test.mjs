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

for(const check of ['neck opening','front seam'])test('all seven outfits keep a continuous '+check,{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const {makeWardrobe}=await import('./outfit_variants.js');
  const wardrobe=makeWardrobe(avatar.root),mesh=avatar.root.getObjectByName('outfit-baked');
  const {normal,position}=mesh.geometry.attributes,parts=mesh.userData.parts;
  const shirt=parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  const collar=parts.find(p=>p.name==='outfit-collar');
  const vertex=i=>new T.Vector3().fromBufferAttribute(position,i);
  const failures=[];
  for(const kind of ['day','jacket','christmas','home','sport','sleep','apron']){
    assert.ok(wardrobe.wear(kind));
    if(check==='front seam'){
      const rows=shirt.vertexCount/25;
      let peak=0;
      for(let j=0;j<rows;j++){
        const first=shirt.vertexStart+j;
        const n=i=>new T.Vector3().fromBufferAttribute(normal,i);
        peak=Math.max(peak,n(first).angleTo(n(first+24*rows))*180/Math.PI);
      }
      if(peak>=2)failures.push([kind,peak]);
      continue;
    }
    const closed=['jacket','christmas','home','sport'].includes(kind);
    if(closed){
      const rim=Array.from({length:28},(_,i)=>position.getY(collar.vertexStart+56+i));
      if(Math.min(...rim)<.83)failures.push([kind,'dropped band']);
      const first=shirt.vertexStart;
      for(let j=15;j<20;j++)if(position.getY(first+j)<=position.getY(first+j-1))
        failures.push([kind,'folded back',j]);
    }
    // Cast from in front of the chest between the collar tips. A jacket
    // or knit must cover the skin, an open shirt must show it cleanly.
    const indices=mesh.geometry.index.array,ray=new T.Ray(),hit=new T.Vector3();
    for(const y of [.74,.78,.81])for(const x of [-.04,0,.04]){
      ray.origin.set(x,y,1);ray.direction.set(0,0,-1);
      let front,z=-Infinity;
      for(const p of parts.filter(p=>/^outfit-(neck|throat|collar|collar-leaf|smooth-shirt-torso|placket)$/.test(p.name))){
        for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
          if(ray.intersectTriangle(vertex(indices[i]),vertex(indices[i+1]),vertex(indices[i+2]),true,hit)&&hit.z>z){
            z=hit.z;front=p.name;
          }
        }
      }
      if(!front||closed===['outfit-throat','outfit-neck'].includes(front))failures.push([kind,x,y,front]);
    }
  }
  assert.deepEqual(failures,[]);
});

test('leaving the blender restores each garment without cumulative tucks',{skip},async()=>{
  const {avatar}=await load();
  const {makeWardrobe}=await import('./outfit_variants.js');
  const wardrobe=makeWardrobe(avatar.root);
  const pos=avatar.root.getObjectByName('outfit-baked').geometry.attributes.position.array;
  for(const kind of ['day','apron','jacket','day']){
    assert.ok(wardrobe.wear(kind));
    const before=pos.slice();
    wardrobe.workAtBlender(true);
    wardrobe.workAtBlender(true,performance.now()+500);
    // The apron strings gather the shirt as he ties them, so nothing may move when the work starts.
    assert.equal(pos.some((x,i)=>x!==before[i]),kind!=='apron',kind);
    const working=pos.slice();
    wardrobe.workAtBlender(true);
    assert.deepEqual(pos,working);
    wardrobe.workAtBlender(false);
    wardrobe.workAtBlender(false,performance.now()+500);
    assert.deepEqual(pos,before);
  }
});
