// Stress-test an immediate pet with the dogs initially 20 cm apart.
// Each case starts with a fresh brain and a valid grid location.
import {readFileSync} from 'node:fs';
const root=process.argv[2]||decodeURI(new URL('../..',import.meta.url).pathname).replace(/\/$/,'');
const {makeDogBrain}=await import('file://'+root+'/docs/dog_brain.js');
const base=JSON.parse(readFileSync(root+'/docs/model.json'));
let count=0,over=0,worst=0,joined=0;
for(let y=160;y<=440&&count<88;y+=20)for(let x=660;x<=900&&count<88;x+=20){
  const m=structuredClone(base),brain=makeDogBrain(m,m.furniture);
  const p=brain.playPoint({x,y}),q=brain.playPoint({x:x+20,y}),owner=brain.playPoint({x:x-40,y});
  if(!p||!q||!owner||Math.hypot(p.x-x,p.y-y)>1||
    Math.hypot(q.x-x-20,q.y-y)>1||Math.hypot(owner.x-x+40,owner.y-y)>1)continue;
  const dogs=brain.getDogItems();
  Object.assign(dogs[0],p);Object.assign(dogs[1],q);
  brain.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,hour:12,owner});
  brain.playHold(dogs[0].id,0,'sit');brain.setSocialScene(owner,dogs[0].id);
  let run=0,max=0,sat=false;
  for(let i=0;i<500;i++){
    brain.update(.05);
    const [a,b]=brain.poses;
    run=Math.hypot(a.x-b.x,a.y-b.y)<25?run+1:0;
    max=Math.max(max,run);
    if(b.activity==='tvSide'&&['sit','down'].includes(b.state))sat=true;
  }
  if(max>10)over++;
  worst=Math.max(worst,max*.05);if(sat)joined++;count++;
}
console.log(JSON.stringify({count,over,worst,joined}));
