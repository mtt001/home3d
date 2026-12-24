import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {load} from './motion_fixture.mjs';
import {FITNESS,WARMUP,STRETCH,MOBILITY,BADUANJIN,DYNAMIC,TAICHI,YOGA,makePose,movePose,moveLength} from '../docs/avatar_exercise.js';
export const actions=[...new Map([...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...BADUANJIN,...DYNAMIC,...TAICHI,...YOGA,{id:'easeMarch',reps:450,repTime:2/3},{id:'jog',seconds:2}].map(m=>[m.id,m])).values()];
// Approximate torso clearance in units of an elliptical rib-cage section.
// Values below 1 indicate a possible intersection. This is a screening
// measure on joint segments, not a mesh collision test.
export function clearance({frames}) {
 let worst=Infinity;
 for(const {points:p} of frames){
  const h=p.hips,n=p.neck;
  for(const s of ['l','r']){
   const e=p['lowerarm'+s],w=p['palm'+s];
   for(let j=0;j<=10;j++){
    const q=e.map((v,k)=>v+(w[k]-v)*j/10);
    const t=(q[1]-h[1])/(n[1]-h[1]);
    if(t<=.18||t>=.9)continue;
    const x=h[0]+(n[0]-h[0])*t,z=h[2]+(n[2]-h[2])*t;
    worst=Math.min(worst,Math.hypot((q[0]-x)/15,(q[2]-z)/10));
   }
  }
 }
 return worst;
}
const names=['hips','spine','spine1','neck','head',...['l','r'].flatMap(s=>['upperarm','lowerarm','palm','upperleg','lowerleg','foot','toe'].map(n=>n+s))];
const chains=['hips neck head',...['l','r'].flatMap(s=>[ 'neck upperarm lowerarm palm'.split(' ').map((n,i)=>i?n+s:n).join(' '),'hips upperleg lowerleg foot'.split(' ').map((n,i)=>i?n+s:n).join(' ')])];
export async function scan(){
 const {avatar,bone,THREE}=await load();
 const results=[];
 for(const move of actions){
  const alternating=['warmMarch','easeMarch','heelDig','kneeTouch'].includes(move.id);
  const length=moveLength(move), period=move.repTime ? Math.min(length,move.repTime* (move.perSide||alternating?2:1)) : length;
  const frames=[];
  for(let i=0;i<12;i++){
   const t=period*(i+.5)/12;
   const pose=movePose(makePose(),move,t);
   // Fully blend the exercise into the actual rig before measuring.
   for(let j=0;j<24;j++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:.05,exercise:{pose}});
   avatar.root.updateMatrixWorld(true);
   const points={};
   for(const n of names){const b=bone(n);if(b)points[n]=b.getWorldPosition(new THREE.Vector3()).toArray();}
   frames.push({t,points});
  }
  results.push({id:move.id,frames});
 }
 return results;
}
export function render(results,dir){
 mkdirSync(dir,{recursive:true});
 for(const {id,frames} of results){
  const all=frames.flatMap(f=>Object.values(f.points));
  const ymin=Math.min(...all.map(p=>p[1])), ymax=Math.max(...all.map(p=>p[1]));
  const views=[0,2].map(axis=>{
   const lo=Math.min(...all.map(p=>p[axis])), hi=Math.max(...all.map(p=>p[axis]));
   return {center:(lo+hi)/2,scale:Math.min(90/Math.max(1,hi-lo),220/Math.max(1,ymax-ymin))};
  });
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="580" viewBox="0 0 1200 580"><rect width="1200" height="580" fill="#101820"/>';
  svg+='<text x="12" y="22" fill="white" font-size="16">'+id+' · front / side</text>';
  frames.forEach(({points,t},i)=>{
   const x= i%6*200, y=32+Math.floor(i/6)*274;
   svg+='<rect x="'+(x+2)+'" y="'+y+'" width="196" height="270" fill="none" stroke="#42515c"/>';
   for(let view=0;view<2;view++){
    const {center,scale}=views[view];
    const project=p=>[x+49+view*100+(p[view?2:0]-center)*scale,y+120+( (ymax+ymin)/2-p[1])*scale];
    for(const chain of chains){
     const pts=chain.split(' ').filter(n=>points[n]).map(n=>project(points[n]));
     svg+='<polyline points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="'+(chain.includes('r')?'#65b9ff':'#f2b75e')+'" stroke-width="2"/>';
     for(const [a,b] of pts)svg+='<circle cx="'+a+'" cy="'+b+'" r="2" fill="white"/>';
    }
   }
   svg+='<text x="'+(x+8)+'" y="'+(y+260)+'" fill="#aab9c4" font-size="11">'+i+' · '+t.toFixed(2)+'s</text>';
  });
  writeFileSync(join(dir,id+'.svg'),svg+'</svg>');
 }
}
// Render an existing scan without loading Three or opening a browser.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 const [, , input, dir] = process.argv;
 if (!input || !dir) throw new Error('Usage: node tools/fitness_pose_preview.mjs joints.json output-directory');
 render(JSON.parse(readFileSync(input,'utf8')),dir);
}
