import {pathToFileURL} from 'node:url';
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
const base=await import(pathToFileURL(process.argv[2]).href);
const next=await import('../../docs/dog_rig.js');
function run(mod){
  const dogs=['狗-1','狗-2'].map(id=>mod.makeDogRig(T,{id}));
  const poses=dogs.map(()=>({state:'walk',speed:42,x:0,y:0,heading:0,phase:0}));
  const start=performance.now();
  for(let i=0;i<900;i++)for(let k=0;k<2;k++){
    const p=poses[k];p.x=i*42/30;p.y=20*Math.sin(i/90);p.heading=.4*Math.cos(i/90);p.phase=i*42/30*2*Math.PI/35;
    dogs[k].update(1/30,p);
  }
  return performance.now()-start;
}
run(base);run(next);
const a=[],b=[];
for(let i=0;i<7;i++){
  if(i%2){b.push(run(next));a.push(run(base));}else{a.push(run(base));b.push(run(next));}
}
const median=x=>x.sort((a,b)=>a-b)[x.length>>1];
console.log(JSON.stringify({baseMs:median(a),candidateMs:median(b),base:a,candidate:b}));
