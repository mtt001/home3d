// Optional offline motion probe. Run with RAIN_PROBE=1 and the local Three module.
import test from 'node:test';
import {writeFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createJourney} from '../docs/world/journey.js';
import {createIndoorDogs} from '../docs/world/journey_indoor.js';
import {leaveParty} from '../docs/world/journey_leave.js';
import {entryParty} from '../docs/world/journey_entry.js';
import {createPalms} from '../docs/world/journey_hands.js';
import {createWorldLeashes} from '../docs/avatar_leashes.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('rain trip motion measurements',{skip:!three||!process.env.RAIN_PROBE},async()=>{
 const {THREE:T,avatar,feet}=await load(),mesh=avatar.root.getObjectByName('outfit-baked');
 const soles=feet.map((f,i)=>{
   const p=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]),inv=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(f)];
   return Array.from({length:p.vertexCount},(_,j)=>new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,p.vertexStart+j).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv));
 });
 const palms=createPalms(T,avatar.root),scene=new T.Scene(),ropes=createWorldLeashes({THREE:T,scene});
 const homes=[[770,0,255],[835,0,300]],rows=[];
 const make=(access,route,crossings=[])=>createJourney({access,route,crossings,toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>0,leave:{brief:false,gear:true}});
 const seed=make('lift',{p:[[0,0],[1,0],[0,0]],total:2});
 const exit=seed.segments.find(s=>s.type==='outdoor-route').points[0];
 // A deterministic local route with flat pavement, a crossing and a slope.
 const path=[[0,0,0],[-12,0,0],[-24,0,0],[-36,0,0],[-48,1.5,0],[-60,3,0]].map(([x,y,z])=>[(exit[0]+x*100)/100,(exit[1]+y*100)/100,(exit[2]+z*100)/100]);
 const route={p:path.map(p=>[p[0],p[2]]),path3d:path,total:120};
 for(const fps of [60,30])for(const access of ['lift','stairs']){
   const j=make(access,route,[{index:2,t:.5,halfWidth:2,duration:2,signal:'fixture'}]),dogs=createIndoorDogs();
   const groups=new Map(),prevFeet=[null,null],steps=[null,null];let previous=null,previousYaw=0;
   const add=(metric,v,where,speed)=>{if(!Number.isFinite(v))return;const band=Math.floor(Math.max(0,speed)/5)*5,key=[fps,access,band,metric].join('|');let r=groups.get(key);if(!r)groups.set(key,r=[]);r.push([v,where]);};
   avatar.hide();
   for(let k=0;k<60;k++)avatar.update({visible:true,x:0,z:0,yaw:0,dt:1/fps});
   for(let frame=0;frame<=Math.ceil(j.total*fps);frame++){
     const t=Math.min(j.total,frame/fps),s=j.seek(t),p=s.position,seg=j.segments[s.segment];
     const speed=previous?Math.hypot(p[0]-previous[0],p[2]-previous[2])*fps:0;
     const yaw=Math.atan2(s.direction[0],-s.direction[2]);
     const where=(s.homeward?'back ':'out ')+s.type+' '+Math.round(t*10)/10+'s';
     const free=leaveParty(j.segments,s,homes)??entryParty(j.segments,s,homes);
     const inside=s.type==='outdoor-route'?null:dogs.step({segments:j.segments,sample:s,trail:n=>j.trail(n),dt:1/fps,held:free});
     const tips=homes.map((_,i)=>{
       let q=inside?.[i].position??j.trail(i?126:65);
       if(free[i].free)q=free[i].position;
       return new T.Vector3(q[0],q[1]+30,q[2]);
     });
     avatar.update({visible:true,x:p[0],z:p[2],yaw:Number.isFinite(yaw)?yaw:previousYaw,walking:s.moving,walkDistance:s.walkDistance,dt:1/fps});
     avatar.root.position.y=p[1];avatar.root.updateMatrixWorld(true);
     const hand=palms(p[0],p[2],p[1],yaw).held;
     ropes.update({hands:hand,tips,amounts:free.map(d=>d.leash),yaw,dt:1/fps});
     for(let i=0;i<2;i++){
       if(!ropes.meshes[i].visible)continue;
       const a=ropes.meshes[i].geometry.attributes.position,c=new T.Vector3();
       for(let n=0;n<6;n++)c.add(new T.Vector3().fromBufferAttribute(a,n));c.multiplyScalar(1/6);
       add('lead',Math.min(...hand.map(h=>h.distanceTo(c))),where,speed);
     }
     const points=feet.map((f,i)=>soles[i].map(v=>v.clone().applyMatrix4(f.matrixWorld)));
     const low=points.map(a=>a.reduce((b,v)=>v.y<b.y?v:b));
     const stance=low[0].y<=low[1].y?0:1;
     for(let i=0;i<2;i++){
       const q=low[i],on=i===stance&&s.moving;
       if(on){
         add('sole height',Math.max(0,q.y-p[1]),where,speed);
         if(!steps[i])steps[i]={slide:0,where,speed};
         if(prevFeet[i]){const a=prevFeet[i],b=points[i][a.index];steps[i].slide+=Math.hypot(b.x-a.point.x,b.z-a.point.z);}
         const index=points[i].indexOf(q);prevFeet[i]={index,point:q};
       }else{
         if(steps[i]){const r=steps[i];add('slide per stance',r.slide,r.where,r.speed);steps[i]=null;}
         prevFeet[i]=null;
       }
     }
     previous=p.slice();if(Number.isFinite(yaw))previousYaw=yaw;
   }
   for(const [key,vals] of groups){
     vals.sort((a,b)=>a[0]-b[0]);const n=vals.length;
     rows.push({key,n,median:vals[Math.floor((n-1)*.5)][0],p95:vals[Math.ceil(n*.95)-1][0],worst:vals[n-1][0],where:vals[n-1][1]});
   }
 }
 ropes.dispose();writeFileSync('raintrip-motion.tmp.json',JSON.stringify(rows));
});
