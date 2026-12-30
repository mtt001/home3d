import {performance} from 'node:perf_hooks'
const avatars=[];
globalThis.window={};globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
for(const real of [false,true]){
 globalThis.location={search:real?'?figure=real':''}
 const {load}=await import(process.cwd()+'/tools/motion_fixture.mjs?'+real);
 const {avatar:a}=await load();
 if(!!a.root.getObjectByName('outfit-baked').userData.figure!==real)throw Error('wrong figure')
 avatars.push(a)
}
const {makePose,movePose,STRETCH}=await import(process.cwd()+'/docs/avatar_exercise.js'),pose=makePose()
const frames=(id,t)=>({walk:{walking:true,walkDistance:t*72,z:-t*72,freeWalk:true},sit:{seated:true},rise:{},reach:{exercise:{pose:movePose(pose,STRETCH[0],t)}},crouch:{crouched:t<1.3},kneel:{play:{phase:'pet',weight:Math.min(t/.9,1),age:t,bend:Math.min(t/.9,1),hand:1,target:{x:17,y:34,z:-50},normal:{x:0,y:1,z:0},reaches:[]},dogs:[{x:17,y:-50,id:'a'}]},lie:{seated:true,life:{id:'sleep',weight:1,t}}})[id]
for(const [id,duration] of Object.entries({walk:3,sit:2,rise:2,reach:6,crouch:2,kneel:2,lie:6})){
 const times=[[],[]];
 for(const fps of [10,30,60]){
 for(const a of avatars)a.hide()
 for(let i=-fps*2;i<=fps*duration;i++){
 const t=i/fps,input={x:0,z:0,yaw:0,visible:true,time:t,dt:1/fps,...(i<0?{seated:['lie','rise'].includes(id)}:frames(id,t))};
 for(const k of [i&1,1-(i&1)]){
 const a=avatars[k],s=performance.now();a.update(input);a.root.updateMatrixWorld(true);const ms=performance.now()-s
 if(i>=0)times[k].push(ms)
 }
 }
 }
 console.log(id,...times.map(x=>x.sort((a,b)=>a-b)[Math.floor(x.length*.95)].toFixed(3)))
}
