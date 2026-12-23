// Evening lamps follow him. The scene keeps its three interior point lights (a
// changed light count would recompile every shader), so they are moved and
// re-weighted for the picture only and put back afterwards.
// x,y: plan cm. h: height as a share of the wall height. power: candela.
export const ROOMS={
  living:{match:/^客廳/,x:null,y:null,h:.72,power:60000},
  dining:{match:/^餐廳/,x:null,y:null,h:.72,power:58000},
  kitchen:{match:/^廚房/,x:285,y:590,h:.9,power:27000},
  bath:{match:/^浴廁/,x:105,y:385,h:.88,power:30000},
  bed:{match:/^(臥室1|凸窗)/,x:null,y:null,h:.72,power:52000},
  tatami:{match:/^和室/,x:null,y:null,h:.8,power:40000},
  hall:{match:/^走道/,x:null,y:null,h:.9,power:22000},
  balcony:{match:/^後陽台/,x:5,y:590,h:.85,power:22000},
};
export const HOLD=4;          // seconds a lamp stays on after he has left
export const AMBIENT=.3;      // the neighbouring room while he is elsewhere
const RATE=5;                 // about 0.6 s to come fully on

function inside(points,x,y){
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}

export function createRoomLamps(M){
  const spots={};
  for(const [id,spec] of Object.entries(ROOMS)){
    const rooms=M.rooms.filter(r=>spec.match.test(r.name));
    if(!rooms.length)continue;
    const points=rooms[0].points;
    const mean=i=>points.reduce((s,p)=>s+p[i],0)/points.length;
    spots[id]={...spec,x:spec.x??mean(0),y:spec.y??mean(1),rooms};
  }
  const roomAt=(x,y)=>Object.keys(spots).find(id=>spots[id].rooms.some(r=>inside(r.points,x,y)))??null;
  const slots=[0,1,2].map(()=>({id:null,level:0}));
  const away={};
  let here=null;
  // awake: 1, or towards 0 while he falls asleep.
  function step(dt,point,awake=1){
    const found=point&&roomAt(point.x,point.y);
    if(found&&found!==here){if(here)away[here]=0;here=found;delete away[found];}
    const want={};
    if(here)want[here]=1;
    const near=here==='dining'?'living':'dining';
    if(spots[near])want[near]=Math.max(want[near]??0,AMBIENT);
    for(const id of Object.keys(away)){
      away[id]+=dt;
      if(away[id]<HOLD)want[id]=1;else delete away[id];
    }
    // Only three lamps: the room he is in first, then the brightest.
    const ids=Object.keys(want).sort((a,b)=>(b===here)-(a===here)||want[b]-want[a]).slice(0,3);
    for(const id of ids){
      if(slots.some(s=>s.id===id))continue;
      const free=slots.filter(s=>!ids.includes(s.id)).sort((a,b)=>a.level-b.level)[0];
      // A lamp never jumps while lit: it goes out quickly, then moves.
      if(free.level<.03){free.id=id;free.level=0;}else free.drop=true;
    }
    const k=1-Math.exp(-dt*RATE);
    for(const s of slots){
      const target=ids.includes(s.id)?want[s.id]*awake:0;
      s.level+=(target-s.level)*(s.drop&&!ids.includes(s.id)?1-Math.exp(-dt*RATE*3):k);
      if(Math.abs(target-s.level)<.002)s.level=target;
      if(s.level<.03&&target===0)s.drop=false;
    }
  }
  const saved=[];
  function apply(lights,{cx,cy,height,power}){
    lights.forEach((light,i)=>{
      const s=slots[i],spot=s&&spots[s.id];
      saved.push([light,light.position.clone(),light.intensity,light.color.getHex(),light.distance]);
      if(!spot){light.intensity=0;return;}
      light.position.set(spot.x-cx,height*spot.h,spot.y-cy);
      light.intensity=spot.power*s.level*power;
      light.color.setHex(0xffd9b4);
      light.distance=560;
    });
  }
  function restore(){
    for(const [light,position,intensity,color,distance] of saved.splice(0)){
      light.position.copy(position);light.intensity=intensity;light.color.setHex(color);light.distance=distance;
    }
  }
  const level=id=>slots.find(s=>s.id===id)?.level??0;
  return {step,apply,restore,level,roomAt,slots,spots,get here(){return here;}};
}
