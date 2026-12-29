import {load} from '../motion_fixture.mjs';
import {FITNESS,YOGA,makePose,movePose,moveLength} from '../../docs/avatar_exercise.js';
const {avatar,bone,THREE:T}=await load();
const v=()=>new T.Vector3(),a=v(),b=v(),c=v(),d=v(),u=v(),w=v();
const pos=(name,out)=>out.setFromMatrixPosition(bone(name).matrixWorld);
const p=makePose(),result={};
for(const id of ['pushup','plank','yoFloor']){
 const m=[...FITNESS,...YOGA].find(x=>x.id===id),rows=[];
 avatar.hide();
 for(let n=0;n<90;n++)avatar.update({visible:true,x:0,z:0,yaw:0,dt:1/30,exercise:{pose:movePose(p,m,0)}});
 for(let n=0;n<=Math.ceil(moveLength(m)*30);n++){
  movePose(p,m,Math.min(moveLength(m),n/30));
  avatar.update({visible:true,x:0,z:0,yaw:0,dt:1/30,exercise:{pose:p}});
  avatar.root.updateMatrixWorld(true);
  const row=[];
  for(const s of ['l','r']){
   pos('upperleg'+s,a);pos('lowerleg'+s,b);pos('foot'+s,c);pos('torso',d);
   const knee=u.copy(a).sub(b).angleTo(w.copy(c).sub(b))*180/Math.PI;
   const hip=u.copy(b).sub(a).angleTo(w.copy(d).sub(a))*180/Math.PI;
   row.push(+knee.toFixed(3),+hip.toFixed(3));
  }
  rows.push(row);
 }
 result[id]=rows;
}
console.log(JSON.stringify(result));
