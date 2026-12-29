import {load} from '../motion_fixture.mjs';
import {createExercise,FITNESS} from '../../docs/avatar_exercise.js';
const {avatar,bone,THREE:T}=await load();
const routine=['pushup','plank','pushup'].map(id=>({...FITNESS.find(m=>m.id===id),reps:1,repTime:2.8,seconds:2.8}));
const ex=createExercise({routine,coached:true});ex.start();
const hands=['l','r'].map(s=>bone('palm'+s)),v=new T.Vector3(),last=[new T.Vector3(),new T.Vector3()],speeds=[[],[]];
for(let n=0;n<90;n++)avatar.update({visible:true,x:0,z:0,yaw:0,dt:1/30});
for(let n=0;n<1100;n++){
 const state=ex.update(1/30);
 avatar.update({visible:true,x:0,z:0,yaw:0,dt:1/30,exercise:{pose:state.pose}});
 avatar.root.updateMatrixWorld(true);
 for(let i=0;i<2;i++){
  v.setFromMatrixPosition(hands[i].matrixWorld);
  if(n)speeds[i].push(v.distanceTo(last[i])*30);
  last[i].copy(v);
 }
}
for(let i=0;i<2;i++){
 let max=0,frame=0;const s=speeds[i];
 for(let k=1;k<s.length-1;k++){const ratio=s[k]/Math.max(1,(s[k-1]+s[k+1])/2);if(ratio>max){max=ratio;frame=k;}}
 console.log(JSON.stringify({side:i?'r':'l',max,frame}));
}
