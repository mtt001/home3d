import {readFileSync} from 'node:fs';
const root=process.argv[2];
const {makeDogBrain}=await import(root+'/docs/dog_brain.js');const {createDogPlay}=await import(root+'/docs/dog_play.js');
const M=readFileSync(root+'/docs/model.json'),D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
let longest=0,episodes=0,worst=null;
let seed=9;const R=()=>(seed=seed*48271%2147483647)/2147483647;
const S={runs:0,jump:0,jumpMax:0,offgrid:0,close:0,minGap:1e9,ownClose:0,ownMin:1e9,stuck:0,bark:0,sat:0};const ex={};
const note=(k,o)=>{(ex[k]??=[]).length<12&&ex[k].push(JSON.stringify(o));};
for(let k=0;k<260;k++){
 const m=JSON.parse(M),dogs=m.furniture.filter(f=>f.category==='dog'),b=makeDogBrain(m,m.furniture,{seed:k}),g=createDogPlay();g.automatic=false;
 const hour=[10,14,19,23][k%4];let owner=b.playPoint({x:660+R()*240,y:100+R()*480});owner={...owner,yaw:R()*6.28};
 for(const d of dogs)Object.assign(d,b.playPoint({x:620+R()*300,y:80+R()*560}));
 const room={life:true,needs:true,dogLife:true,tuckIn:hour>20&&k%8===3,hour,owner,ownerActivity:null};b.setLivingRoom(room);
 for(let i=0;i<20;i++)b.update(.05);
 let last=b.poses.map(p=>({x:p.x,y:p.y,s:!!p.sofa}));const log=[];
 const cmds=[];for(let t=0;t<30;t+=1+R()*9)cmds.push([t,['狗-1','狗-2'][R()*2|0],['call','touch','call','stop','sit','spin'][R()*6|0]]);
 S.runs++;
 let fail=false,nearTime=0;
 for(let i=0;i<2400;i++){const t=i*.05;
  while(cmds.length&&t>=cmds[0][0]){const [,id,c]=cmds.shift();log.push([+t.toFixed(1),id,c]);
   if(c==='stop')g.stop();else if(c==='sit')b.playTrick?.(id,'sit');else if(c==='spin')b.playTrick?.(id,'spin');else g.start(b,owner,c,()=>true,id);}
  if(i===800){g.stop();b.playEnd();}
  b.update(.05);g.tick(.05,b,owner,true);
  const P=b.poses;
  const closeSeated=D(P[0],P[1])<30&&P.some((p,j)=>p.state==='sit'&&P[1-j].state==='walk');
  if(closeSeated){nearTime+=.05;if(nearTime>longest){longest=nearTime;worst={k,t:+t.toFixed(2)};}if(nearTime>.50001&&!fail){episodes++;fail=true;}}
  else {nearTime=0;fail=false;}
  P.forEach((p,j)=>{const q=D(p,last[j]);
   if(q>14&&!p.sofa&&!last[j].s){S.jump++;S.jumpMax=Math.max(S.jumpMax,q);note('jump',{k,t:+t.toFixed(1),q:+q.toFixed(0),id:p.id,log:log.slice(-3)})}
   last[j]={x:p.x,y:p.y,s:!!p.sofa};
   if(!p.sofa&&!p.elevation&&p.state!=='jump'){const n=b.playPoint(p);if(D(n,p)>16){S.offgrid++;note('offgrid',{k,t:+t.toFixed(1),id:p.id,st:p.state,act:p.activity,d:+D(n,p).toFixed(0)});}}
   if(p.activity==='tvSide'&&p.state==='sit'){S.sat++;const o=D(p,owner);S.ownMin=Math.min(S.ownMin,o);if(o<58){S.ownClose++;note('own',{k,t:+t.toFixed(1),o:+o.toFixed(0),id:p.id,log:log.slice(-3)})}const gp=D(P[0],P[1]);S.minGap=Math.min(S.minGap,gp);if(gp<45){S.close++;if(gp<25)globalThis.H=(globalThis.H||{}),H[k]=(H[k]||0)+.05;if(gp<25&&!(globalThis.Z??=new Set).has(k)&&Z.add(k))note('close',{k,t:+t.toFixed(1),hour,xy:P.map(p=>(p.x|0)+','+(p.y|0)+(p.activity||'')).join(' '),gp:+gp.toFixed(0),st:P.map(p=>p.state),log:log.slice(-3)})}}
  });
  if(i===900){room.owner=null;}
 }
 // still alive afterwards? watch 3 min by day
 room.hour=11;room.tuckIn=false;const st=[new Set,new Set];const p0=b.poses.map(p=>({x:p.x,y:p.y}));let mv=[0,0];
 for(let i=0;i<1800;i++){b.update(.1);b.poses.forEach((p,j)=>{st[j].add(p.state);mv[j]=Math.max(mv[j],D(p,p0[j]))});}
 st.forEach((s,j)=>{if(s.size<2&&mv[j]<20){S.stuck++;note('stuck',{k,j,s:[...s]})}});
}
console.log(S.minGap,S.close,'closer than 25, seconds per run',JSON.stringify(globalThis.H||{}));console.log(ex.close);

console.log("seated/walking under 30 cm", {longest,episodes,worst});
