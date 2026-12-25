import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
async function fixture(){
  const {avatar,bone,THREE:T}=await load(), mesh=avatar.root.getObjectByName('outfit-baked');
  const parts=mesh.userData.parts;
  const part=name=>{const p=parts.find(p=>p.name==='outfit-'+name);assert.ok(p,name);return p};
  const v=()=>new T.Vector3();
  const point=i=>mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld);
  const refresh=()=>avatar.root.updateMatrixWorld(true);
  refresh();
  return {avatar,bone,T,mesh,part,v,point,refresh};
}

test('thumb base lies in the thenar pad and stays on the palm through opposition',{skip},async()=>{
  const {bone,part,point,refresh,v}=await fixture();
  for(const s of ['l','r']){
    const palm=bone('palm'+s), thumb=bone('thumb1'+s), p=part('thumb-'+s);
    // The first ring is buried inside the palm, above the wrist.
    for(const angle of [0,.4,.8,1.2]){
      const q=thumb.quaternion.clone();thumb.rotateY(angle);refresh();
      for(let j=0;j<8;j++){
        const a=palm.worldToLocal(point(p.vertexStart+j));
        assert.ok(Math.abs(a.x)<.085 && a.y>.025 && a.y<.15 && Math.abs(a.z)<.034,
          s+' thumb root '+a.toArray().map(x=>x.toFixed(3)));
      }
      thumb.quaternion.copy(q);refresh();
    }
  }
});

test('nail centers remain embedded in their own distal finger throughout curl',{skip},async()=>{
  const {bone,part,point,refresh,T,v,mesh}=await fixture();
  for(const s of ['l','r'])for(let f=0;f<4;f++){
    const nail=part('nail-'+s+'-'+f), finger=part('finger-'+s+'-'+f+'-c');
    const chain=['a','b','c'].map(k=>bone('fseg-'+s+'-'+f+'-'+k));
    const initial=chain.map(b=>b.quaternion.clone());
    for(let step=0;step<=12;step++){
      chain.forEach((b,i)=>{b.quaternion.copy(initial[i]);b.rotateX(-step/12*1.2)});refresh();
      const center=v();
      for(let j=0;j<nail.vertexCount;j++)center.add(point(nail.vertexStart+j));
      center.multiplyScalar(1/nail.vertexCount);
      const palm=bone('palm'+s);
      palm.worldToLocal(center);
      let dist=Infinity;
      const idx=meshIndex(finger);
      for(let j=0;j<idx.length;j+=3){
        const tri=new T.Triangle(...idx.slice(j,j+3).map(i=>palm.worldToLocal(point(i))));
        if(tri.getArea()>1e-12)dist=Math.min(dist,tri.closestPointToPoint(center,v()).distanceTo(center));
      }
      assert.ok(dist<.0025,s+' finger '+f+' curl '+step+' nail gap '+dist);
    }
    chain.forEach((b,i)=>b.quaternion.copy(initial[i]));refresh();
  }
  function meshIndex(p){return Array.from(mesh.geometry.index.array.slice(p.indexStart,p.indexStart+p.indexCount))}
});

test('wrist contours meet under flexion and twist; hand budget stays bounded',{skip},async()=>{
  const {bone,part,point,refresh}=await fixture();
  let triangles=0;
  for(const s of ['l','r']){
    const hand=part('smooth-hand-'+s), sleeve=part('continuous-sleeve-'+s), palm=bone('palm'+s);
    const q=palm.quaternion.clone();
    for(const [x,y] of [[0,0],[Math.PI/3,0],[0,Math.PI/2],[Math.PI/3,Math.PI/2]]){
      palm.quaternion.copy(q);palm.rotateX(x);palm.rotateY(y);refresh();
      for(let j=0;j<18;j++)
        assert.ok(point(hand.vertexStart+j).distanceTo(point(sleeve.vertexStart+sleeve.vertexCount-18+j))<1e-5,'wrist seam');
    }
    palm.quaternion.copy(q);refresh();
    for(const name of ['smooth-hand-'+s,'thumb-'+s,'hand-fingers-'+s]) triangles+=part(name).indexCount/3;
    for(let f=0;f<4;f++){
      triangles+=part('nail-'+s+'-'+f).indexCount/3;
      for(const k of ['a','b','c'])triangles+=part('finger-'+s+'-'+f+'-'+k).indexCount/3;
    }
    triangles+=part('nail-'+s+'-thumb').indexCount/3;
  }
  // Baseline tailored hands: 4,404 triangles, including all nails.
  assert.equal(triangles,4916,'hand triangles, including nails');
});

test('thumb nail follows the thumb surface through opposition',{skip},async()=>{
  const {bone,part,point,refresh,T,v,mesh}=await fixture();
  for(const s of ['l','r']){
    const palm=bone('palm'+s), thumb=bone('thumb1'+s), q=thumb.quaternion.clone();
    const nail=part('nail-'+s+'-thumb'), skin=part('thumb-'+s);
    const indices=Array.from(mesh.geometry.index.array.slice(skin.indexStart,skin.indexStart+skin.indexCount));
    for(let k=0;k<=12;k++){
      thumb.quaternion.copy(q);thumb.rotateY(k*.09);refresh();
      const center=v();
      for(let j=0;j<nail.vertexCount;j++)center.add(palm.worldToLocal(point(nail.vertexStart+j)));
      center.multiplyScalar(1/nail.vertexCount);
      let distance=Infinity;
      for(let j=0;j<indices.length;j+=3){
        const tri=new T.Triangle(...indices.slice(j,j+3).map(i=>palm.worldToLocal(point(i))));
        if(tri.getArea()>1e-12)distance=Math.min(distance,tri.closestPointToPoint(center,v()).distanceTo(center));
      }
      assert.ok(distance<.004,s+' thumb nail gap '+distance);
    }
    thumb.quaternion.copy(q);refresh();
  }
});

test('palm outline rounds into the outer knuckles',{skip},async t=>{
  const {bone,part,point,refresh,T,mesh}=await fixture();
  for(const s of ['l','r']){
    const palm=bone('palm'+s), p=part('smooth-hand-'+s);
    const sides=18, rings=p.vertexCount/sides;
    const at=(r,j)=>point(p.vertexStart+r*sides+j);
    const scale=palm.localToWorld(new T.Vector3(0,1,0)).distanceTo(palm.localToWorld(new T.Vector3()));
    const surfaces=[p,part('hand-fingers-'+s),...[0,1,2,3].map(f=>part('finger-'+s+'-'+f+'-a'))];
    const triangles=[];
    for(const surface of surfaces){
      const idx=mesh.geometry.index.array;
      for(let j=surface.indexStart;j<surface.indexStart+surface.indexCount;j+=3)
        triangles.push([0,1,2].map(k=>palm.worldToLocal(point(idx[j+k]))));
    }
    let step=0;
    // Intersect the actual skin in transverse slices through the finger roots.
    for(const y of [.215,.225,.235]){
      let last=null;
      for(let x=-.078;x<=.078;x+=.05/scale){
        let high=-Infinity,low=Infinity;
        for(const [a,b,c] of triangles){
          const d=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
          if(Math.abs(d)<1e-12)continue;
          const u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/d;
          const v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/d;
          if(u<0||v<0||u+v>1)continue;
          const z=u*a.z+v*b.z+(1-u-v)*c.z;
          high=Math.max(high,z);low=Math.min(low,z);
        }
        if(!Number.isFinite(high)){last=null;continue;}
        if(last)step=Math.max(step,Math.abs(high-last[0])*scale,Math.abs(low-last[1])*scale);
        last=[high,low];
      }
    }
    assert.ok(step<=.15,s+' outline step '+step);
    for(const j of [0,9]){
      const a=at(rings-3,j), b=at(rings-2,j), c=at(rings-1,j);
      const area=b.clone().sub(a).cross(c.clone().sub(a)).length();
      const radius=a.distanceTo(b)*b.distanceTo(c)*c.distanceTo(a)/(2*area);
      t.diagnostic(s+' corner radius '+radius.toFixed(2)+' cm');
      assert.ok(radius>=.6,s+' corner radius '+radius);
    }
  }
});
