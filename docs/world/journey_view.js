// Coordinates are plan centimetres.
export function inJourneyCabin([x,y,z],type){
  return (type==='indoor-walk'||type?.startsWith('lift'))&&
    x>1157&&x<1320&&z>243&&z<351&&y>=-1020&&y<=0;
}
// Plan-space bounds of the office, its canopy, and the building's solid walls.
const courtObstacles=[
  [[0,-1065,-1596],[425,-700,-1332]],
  [[-35,-830,-1560],[280,-785,-1332]],
  [[820,-1020,-340],[945,-720,685]],
  [[1157,-1020,212],[1339,-720,382]]
];
function hitBox(a,b,[lo,hi]){
  let enter=0,exit=1;
  for(let i=0;i<3;i++){
    const d=b[i]-a[i];
    if(Math.abs(d)<1e-8){if(a[i]<lo[i]||a[i]>hi[i])return 1;continue;}
    const p=(lo[i]-a[i])/d,q=(hi[i]-a[i])/d;
    enter=Math.max(enter,Math.min(p,q));exit=Math.min(exit,Math.max(p,q));
    if(enter>exit)return 1;
  }
  return enter;
}
export function courtyardCamera(position,trail){
  const [x,y,z]=position,target=[x,y+95,z];
  // Approach from the open court. The lobby wall separates the walking
  // trail from the camera's usual rear position at the first turn.
  const desired=x>950
    ?[x-40,y+250,Math.min(-650,z-180)]
    :x>450?[x-180,y+250,z-180]:[x+200,y+230,z+150];
  let fraction=1;
  for(const box of courtObstacles){
    const hit=hitBox(target,desired,box);
    if(hit<1)fraction=Math.min(fraction,Math.max(.15,hit-.12));
  }
  return {camera:desired.map((v,i)=>target[i]+(v-target[i])*fraction),target};
}
export function journeyCamera(position,heading,mode,type,trailPosition,signalPosition){
  const [x,y,z]=position,dx=Math.cos(heading),dz=Math.sin(heading);
  const target=[x,y+75,z];
  if(mode==='first')return {camera:[x+dx*8,y+160,z+dz*8],target:[x+dx*100,y+160,z+dz*100]};
  if(mode==='wide')return {camera:[x-dx*3000,y+4000,z-dz*3000],target};
  if(type==='outdoor-route'&&signalPosition){
    const [sx,sy,sz]=signalPosition;
    return {camera:[x-dx*650-dz*160,y+300,z-dz*650+dx*160],
      target:[x+(sx-x)*.3,y+150+(sy-y-150)*.3,z+(sz-z)*.3]};
  }
  // Keep the foyer camera on the living-room side of the entry wall.
  if(y===0&&x>=820&&x<=1005&&z>=530&&z<=660&&
    ['indoor-walk','leash-attach','leash-release','entry-open','entry-close'].includes(type))
    return {camera:[920,250,420],target:[x,y+65,z]};
  if(inJourneyCabin(position,type))
    // Rear of the car on the door axis, high enough to see the owner, both dogs at their feet and the door.
    return {camera:[1310,y+230,297],target:[1175,y+80,297]};
  // Look in from the lane while crossing the gate. Keep the camera outside
  // the piers and the swinging leaves throughout the crossing.
  if(y<=-1000&&y>=-1100&&x>=-500&&x<=150&&z>=-1250&&z<=-950)
    return {camera:[-480,y+220,-1000],target:[x*.7,y+95,z]};
  if((type==='courtyard'||type==='management')&&trailPosition)
    return courtyardCamera(position,trailPosition);
  if(type==='stairs'&&trailPosition){
    const [tx,ty,tz]=trailPosition;
    return {camera:[tx,ty+180,tz],target:[x,y+95,z]};
  }
  if(type==='outdoor-route')return {camera:[x-dx*330,y+175,z-dz*330],target};
  let cx=x-dx*360,cz=z-dz*360;
  if(y===0&&x>=660&&z<380){
    cx=Math.max(675,Math.min(920,cx));cz=Math.max(25,Math.min(350,cz));
    if(Math.hypot(cx-x,cz-z)<260){cx=Math.max(675,x-100);cz=Math.max(25,z-285);}
  }
  return {camera:[cx,y+250,cz],target};
}

// Frame the owner and both dogs during leash handling.
export function frameEntryParty(view,positions){
  if(positions.length!==3)return view;
  const centers=positions.map(([x,y,z],i)=>[x,y+(i?25:95),z]);
  const target=[0,1,2].map(k=>centers.reduce((n,p)=>n+p[k],0)/3);
  const offset=view.camera.map((v,i)=>v-target[i]);
  const distance=Math.hypot(...offset)||1,back=offset.map(v=>v/distance);
  // Project the actor bounds onto the camera plane. Leave room above the
  // owner's head and around both dogs, including on a narrow viewport.
  const horizontal=Math.hypot(back[0],back[2])||1;
  const right=[back[2]/horizontal,0,-back[0]/horizontal];
  const up=[-back[1]*back[0]/horizontal,horizontal,-back[1]*back[2]/horizontal];
  const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  const slope=Math.tan(26*Math.PI/180);
  let needed=distance;
  centers.forEach((p,i)=>{
    const delta=p.map((v,k)=>v-target[k]),radius=i?35:95;
    needed=Math.max(needed,dot(delta,back)+Math.max(Math.abs(dot(delta,up)),Math.abs(dot(delta,right)))/slope+radius/slope);
  });
  return {camera:target.map((v,i)=>v+back[i]*needed),target};
}
