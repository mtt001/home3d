import assert from 'node:assert/strict';
const load=n=>import(new URL('./'+n+'.js',import.meta.url));
const C=await load('fpv_workout'),E=await load('avatar_exercise'),O=await load('fpv_orbit'),V=await load('fpv_workout_view');
const move=E.FITNESS.find(m=>m.id==='squat'),point={x:0,y:0},origin={x:0,z:0},yaw=0,tan=Math.tan(73*Math.PI/360);
const rows=[];
for(const aspect of [4/3,3/4])for(const [from,to] of [['side','front'],['side','coach'],['front','side']]){
 const orbit={yaw:0,pitch:0,scale:1,panX:0,panY:0,kept:1};
 const step=(view,boxes)=>{const normal=O.followPose({point,yaw,orbit,walls:[],smartCamera:true});
 return view.frame(normal,{state:{active:true,move:'squat',pose:E.movePose(E.makePose(),move,0)},dt:1/60,point,origin,yaw,orbit,clip:()=>1,aspect,tan,boxes:()=>boxes});};
 const open=C.createFormView();open.setMode(from);let start;for(let i=0;i<600;i++)start=step(open,[]);
 open.setMode(to);let mid;for(let i=0;i<20;i++)mid=step(open,[]);
 let end;for(let i=0;i<600;i++)end=step(open,[]);
 const box={min:{x:mid.dx-20,y:0,z:mid.dz-20},max:{x:mid.dx+20,y:200,z:mid.dz+20}};
 const dir=(a,b)=>{const d=[b.dx-a.dx,b.y-a.y,b.dz-a.dz],l=Math.hypot(...d)||1;return [l,V.boxEntry(box,{x:a.dx,y:a.y,z:a.dz},...d.map(x=>x/l))];};
 const view=C.createFormView();view.setMode(from);let last;for(let i=0;i<600;i++)last=step(view,[]);
 view.setMode(to);let travel=0,cuts=0,blocked=0;const [arc,entry]=dir(start,end);
 for(let i=0;i<600;i++){const v=step(view,[box]);const [d,e]=dir(last,v);if(e<d)blocked++;travel=Math.max(travel,d);if(view.cut)cuts++;last=v;}
 const bearing=v=>Math.atan2(v.dx-v.targetX,v.dz-v.targetZ);
 const delta=Math.atan2(Math.sin(bearing(last)-bearing(end)),Math.cos(bearing(last)-bearing(end)))*180/Math.PI;
 assert.ok(Math.abs(delta)<3,JSON.stringify({aspect,from,to,delta}));
 assert.equal(cuts,1,JSON.stringify({aspect,from,to,cuts}));
 rows.push({aspect,from,to,delta,cuts});
}
console.log(JSON.stringify(rows,null,2));
