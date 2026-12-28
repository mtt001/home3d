import test from 'node:test';
import assert from 'node:assert/strict';
import { clothFold } from './life_chores_rig.js';

function cloth() {
  const positions=[], normals=[];
  for(let y=-58.5;y<=-8.5;y+=2) for(let x=-14;x<=14;x+=2) {
    positions.push(x,y,0); normals.push(0,0,1);
  }
  const geometry={attributes:{position:{array:new Float32Array(positions)},normal:{array:new Float32Array(normals)}},
    clone(){return {attributes:{position:{array:this.attributes.position.array.slice()},normal:{array:this.attributes.normal.array.slice()}}};}};
  return {geometry};
}
function bounds(mesh) {
  const p=mesh.geometry.attributes.position.array;
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(let j=0;j<p.length;j++) {const a=j%3;low[a]=Math.min(low[a],p[j]);high[a]=Math.max(high[a],p[j]);}
  return {low,high};
}
test('cloth folds lengthwise then across without changing the shared mesh or vertex count',()=>{
  const mesh=cloth(),original=mesh.geometry,fold=clothFold(mesh,50),count=original.attributes.position.array.length;
  fold(1,0);
  const half=bounds(mesh);
  assert.ok(half.high[1]-half.low[1]<32,'hem turns back toward shoulders');
  assert.ok(half.high[2]>1,'fold has a rounded crease');
  fold(1,1);
  const narrow=bounds(mesh);
  assert.ok(narrow.high[0]-narrow.low[0]<18,'second fold turns the side inward');
  assert.equal(mesh.geometry.attributes.position.array.length,count);
  assert.equal(original.attributes.position.array[count-2],-8.5,'shared hanging mesh stays unchanged');
  fold(0,0);
  assert.deepEqual(mesh.geometry.attributes.position.array,original.attributes.position.array,'unfold restores the cloth');
});

test('carried cloth curves over the forearm and hangs down its sides',()=>{
  const mesh=cloth(),fold=clothFold(mesh,50);
  fold(1,0,1,0);
  const b=bounds(mesh);
  assert.ok(b.high[0]-b.low[0]<24,'width wraps around the arm');
  assert.ok(b.low[2]<-8,'the edges hang below the crown');
  fold(1,0);
  const flat=bounds(mesh);
  assert.ok(flat.high[0]-flat.low[0]>27,'board cloth is flat again');
});

test('the armful clears the drawn forearm before reaching the board',{
  skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createNav}=await import('./fpv_nav.js');
  const {houseStation}=await import('./life_house.js');
  const {readFileSync}=await import('node:fs');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture);
  const pose=houseStation('takein',model.furniture,nav,{x:700,y:300});
  const leg=pose.stops.findIndex(s=>s.kind==='unpeg'&&s.n===2),stop=pose.stops[leg];
  const {avatar,THREE:T}=await load();
  for(let i=0;i<5;i++){
    avatar.update({x:stop.end.x,z:stop.end.y,yaw:stop.yaw,visible:true,dt:.1,
      life:{...pose,leg,t:stop.at+3.5,weight:1,choreography:true}});
    await new Promise(r=>setTimeout(r,20));
  }
  let elbow,wrist;
  avatar.root.traverse(o=>{
    if(o.isBone&&o.name.toLowerCase()==='lowerarml')elbow=o;
    if(o.isBone&&o.name.toLowerCase()==='palml')wrist=o;
  });
  avatar.root.parent.updateMatrixWorld(true);
  const v=()=>new T.Vector3(),a=elbow.getWorldPosition(v()),b=wrist.getWorldPosition(v());
  const axis=b.clone().sub(a),length=axis.lengthSq(),point=v(),delta=v(),closest=v();
  const wash=avatar.root.parent.getObjectByName('house-takein');
  for(let n=0;n<3;n++){
    const mesh=wash.getObjectByName('wash-'+n).children[0].children[1],p=mesh.geometry.attributes.position;
    let clearance=Infinity;
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      const t=Math.max(0,Math.min(1,delta.copy(point).sub(a).dot(axis)/length));
      clearance=Math.min(clearance,point.distanceTo(closest.copy(a).addScaledVector(axis,t)));
    }
    assert.ok(clearance>=5,'cloth '+n+' enters the forearm: '+clearance.toFixed(2));
  }
});

test('laid cloth rests on the board and arrives at the same place as the stack', {
  skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async () => {
  const {load}=await import('../tools/motion_fixture.mjs');
  const {createNav}=await import('./fpv_nav.js');
  const {houseStation}=await import('./life_house.js');
  const {readFileSync}=await import('node:fs');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture);
  const pose=houseStation('takein',model.furniture,nav,{x:700,y:300});
  const leg=pose.stops.length-1,stop=pose.stops[leg];
  const {avatar,THREE:T}=await load();
  const draw=()=>avatar.update({x:stop.end.x,z:stop.end.y,yaw:stop.yaw,visible:true,dt:0.1,
    life:{...pose,leg,t:stop.at+time,weight:1,choreography:true}});
  let time=1.1;
  for(let i=0;i<5;i++){draw();await new Promise(r=>setTimeout(r,20));}
  const scene=avatar.root.parent;
  const held=scene.getObjectByName('house-takein').getObjectByName('wash-0').children[0].children[1];
  const pile=scene.getObjectByName('house-wash').children.filter(o=>o.isMesh)[0];
  scene.updateMatrixWorld(true);
  const board=stop.board, c=Math.cos(board.angle), s=Math.sin(board.angle);
  const supported=(mesh)=>{
    const pos=mesh.geometry.attributes.position, point=new T.Vector3();
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      const x=point.x-board.x+(pose.origin?.x??0), z=point.z-board.y+(pose.origin?.y??0);
      assert.ok(Math.abs(c*x-s*z)<=32.5 && Math.abs(s*x+c*z)<=36.5,
        'cloth stays over washer '+[c*x-s*z,s*x+c*z].map(v=>v.toFixed(2)).join(','));
    }
  };
  const waiting=scene.getObjectByName('house-takein').getObjectByName('wash-1').children[0].children[1];
  const waitBox=new T.Box3().setFromObject(waiting,true);
  assert.ok(waitBox.min.y>=board.h && waitBox.min.y<board.h+8,'waiting clothes rest on the board');
  supported(waiting);
  supported(held);
  const box=new T.Box3().setFromObject(held,true);
  assert.ok(Math.abs(box.min.y-stop.spot.h)<5,'cloth is supported by the board');
  time=3.79;draw();scene.updateMatrixWorld(true);
  supported(held);
  const end=new T.Box3().setFromObject(held,true).getCenter(new T.Vector3());
  time=3.81;draw();scene.updateMatrixWorld(true);
  const stack=new T.Box3().setFromObject(pile,true).getCenter(new T.Vector3());
  assert.ok(end.distanceTo(stack)<9,'placed cloth meets the stack');
});
