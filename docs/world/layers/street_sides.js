// © OpenStreetMap contributors (ODbL), world.json ways 480862189/190,
// 730667933 and roads 420466834/835, 448349447. Roof extent cross-check:
// 內政部國土測繪中心 PHOTO2 (2024), https://wmts.nlsc.gov.tw/.
// No measured heights in PHOTO2. Existing facade heights, infill and all
// unphotographed service fittings are estimates (推估). Units are metres.
import * as neighbours from './neighbour_facades.js';

// The streaming footprint index strips IDs. Match a known corner and follow
// the actual edge, even when its winding is reversed.
const bays=[
  [9.2,-21,14.2,-20.9,0],
  [14.1,-14.3,22.1,-14.2,1],
  [24.5,-15.9,36.3,-16,2],
  [-29,-32,-29,-44,3],
];
const depths=[2.92,9.58,7.88,5.8];
export function onApron(edges,x,z){
  return edges.some(e=>{
    const dx=x-e.x,dz=z-e.z,u=dx*e.tx+dz*e.tz,d=dx*e.tz-dz*e.tx;
    return u>-.42&&u<e.len+.42&&d>0&&d<depths[e.id]+.42;
  });
}
export function serviceEdges(data){
  const out=[];
  // Only attach the estimated wing if its streamed anchor is present.
  const wing=data.buildings.some(b=>b.p.some(([x,z])=>x===1.8&&z===-58.5))
    ?neighbours.NEIGHBOUR_INFILL??[]:[];
  for(const {p} of [...data.buildings,...wing]){
    if(!p.length||Math.hypot(...p[0])>100)continue;
    for(const [x,z,X,Z,id] of bays){
      const i=p.findIndex(([a,b])=>Math.hypot(a-x,b-z)<.12);
      if(i<0)continue;
      const end=[p[(i+1)%p.length],p[(i+p.length-1)%p.length]].find(([a,b])=>Math.hypot(a-X,b-Z)<.12);
      if(!end)continue;
      const [a,b]=p[i],dx=end[0]-a,dz=end[1]-b,len=Math.hypot(dx,dz);
      out.push({id,x:a,z:b,len,tx:dx/len,tz:dz/len});
    }
  }
  return out;
}

// Use the existing lane batch and linear colours. No per-object materials.
export function emitBay(E,edge,ground,lin){
  const {id,x,z,len,tx,tz}=edge;
  const at=(u,d,y)=>[x+tx*u+tz*d,y,z+tz*u-tx*d];
  const grade=(u,d)=>{const [a,,b]=at(u,d,0);return ground(a,b);};
  const y=grade(len/2,0)+.12;
  const face=(u,v,h,H,d,c)=>E.quad(at(u,d,y+h),at(v,d,y+h),at(v,d,y+H),at(u,d,y+H),lin(c));
  const block=(u,v,h,H,d,D,c)=>E.box(at(u,d,y+h),at(u,D,y+h),at(v,D,y+h),at(v,d,y+h),H-h,lin(c),lin(c),true,true);
  const disc=(u,h,d,r,c)=>{
    const rim=i=>at(u+Math.cos(i*Math.PI/6)*r,d,y+h+Math.sin(i*Math.PI/6)*r);
    for(let i=0;i<12;i++)E.tri(at(u,d,y+h),rim(i),rim(i+1),lin(c));
  };
  // Washed concrete apron with scored joints, falling with the terrain.
  const depth=depths[id];
  const n=Math.ceil(len/1.35),m=Math.ceil(depth/1.6);
  const floor=(u,d,h=0)=>at(u,d,grade(u,d)+.12+h);
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const a=len*i/n,b=len*(i+1)/n,c=depth*j/m,d=depth*(j+1)/m;
    E.quad(floor(a,c),floor(b,c),floor(b,d),floor(a,d),lin((i+j)%2?0xaca9a0:0xb3aea4));
    E.quad(floor(a,c,.006),floor(a+.018,c,.006),floor(a+.018,d,.006),floor(a,d,.006),lin(0x827e74));
  }
  // Tiled plinth and jambs sit in front of any procedural ground-floor grilles.
  // The short return has a mature tree in the middle. Leave the centre
  // planted; access is through a narrow pedestrian door at the free end.
  const pedestrian=id===0;
  const width=pedestrian?1.08:Math.min(4.6,len-1.65),lo=.24,hi=lo+width;
  block(.04,len-.04,-.16,2.97,0,.51,[0xd0aba0,0xc8b7a6,0xba9b92,0xb6826a][id]);
  face(.05,len-.05,0,.43,.524,0x78685f);
  block(lo-.09,hi+.09,0,2.62,.51,.58,0x484849);
  if(pedestrian){
    face(lo,hi,.04,2.52,.59,0x4d5752);
    face(lo+.11,hi-.11,.82,2.34,.61,0x859897);
    for(let i=1;i<6;i++)face(lo+.15*i,lo+.15*i+.025,.82,2.34,.62,0x424943);
    block(lo+.07,lo+.12,.94,1.28,.62,.71,0xb8ada0);
  }else{
    const roller=[0x677372,0x68757a,0x526965,0x80776c][id];
    face(lo,hi,.05,2.54,.592,roller);
    for(let i=0;i<22;i++){
      const h=.12+.109*i;
      face(lo,hi,h,h+.016,.602,0x3e4849);
      face(lo,hi,h+.016,h+.025,.602,0xb2b8b3);
    }
    block(lo,hi,.02,.105,.59,.64,0xa8aba3);
    // Small horizontal ventilation slots and recessed pull handles.
    for(let i=0;i<7;i++){
      const a=lo+.18+i*(width-.36)/7;
      face(a,a+(width-.36)/9,2.22,2.3,.61,0x263337);
    }
    for(const t of [.25,.75])block(lo+t*width-.085,lo+t*width+.085,.68,.72,.61,.65,0x34383a);
  }
  const end=len-.24;
  if(len>6||pedestrian){
    face(hi+.34,end-.16,.58,2.41,.54,0x384b4f);
    for(let u=hi+.36;u<end-.16;u+=.22)face(u,u+.033,.58,2.41,.58,0xd3cfc4);
    for(const h of [.57,1.12,2.35])face(hi+.32,end-.14,h,h+.065,.59,0xb7b6ad);
  }
  if(pedestrian){
    block(1.66,3.69,.01,.31,2.45,2.57,0x766c61);
    for(const a of [1.66,3.57])block(a,a+.12,.01,.31,1.25,2.45,0x897e71);
  }
  // Ribbed sloping rain hood, drip edge and condensate downpipe.
  const hood=[0x436f62,0x617a77,0x597567,0x835e51][id];
  for(let i=0;i<=n*2;i++){
    const u=.06+i*(len-.16)/(2*n),v=u+(i===2*n?.035:(len-.16)/(2*n));
    E.quad(at(u,.48,y+3.04),at(v,.48,y+3.04),at(v,1.6,y+2.77),at(u,1.6,y+2.77),lin(i%2?hood:hood+0x090909));
  }
  block(.05,end+.18,2.63,2.78,1.52,1.63,hood);
  block(end,end+.09,0,2.93,.6,.69,0xd1cbba);
  // Meter cabinet, taps and split AC with fan guard.
  const u=end-.63;
  block(u-.28,u+.28,.49,1.12,.6,.78,0x98a39d);
  for(const offset of [-.14,.14]){
    block(u+offset-.025,u+offset+.025,0,.54,.62,.69,0x656e68);
    disc(u+offset,.89,.79,.09,0x354444);
    disc(u+offset,.89,.80,.059,0xbbd5d4);
  }
  block(.45,1.5,3.28,4,.02,.47,0xe6e0d3);
  disc(.85,3.64,.48,.295,0x454f50);
  disc(.85,3.64,.49,.09,0x939e99);
  for(let k=-3;k<=3;k++)face(.55,1.16,3.64+k*.075,3.66+k*.075,.5,0xb5b9af);
  for(const a of [.54,1.34])block(a,a+.065,3.21,3.29,0,.53,0x505757);
  // Low ceramic planters and alternating broad leaves.
  for(let k=0;!pedestrian&&k<Math.min(5,Math.floor(len-hi-.5));k++){
    const a=hi+.4+k*.55,d=.99+.15*(k%2),g=grade(a,d)+.12;
    const rim=(i,r,h)=>at(a+r*Math.cos(i*Math.PI/4),d+r*Math.sin(i*Math.PI/4),g+h);
    for(let i=0;i<8;i++){
      E.quad(rim(i,.14,0),rim(i+1,.14,0),rim(i+1,.21,.36),rim(i,.21,.36),lin(k%2?0x915843:0xa76c50));
      E.tri(rim(i,.21,.36),rim(i+1,.21,.36),at(a,d,g+.36),lin(0x463830));
      E.quad(at(a,d,g+.34),rim(i-.42,.17,.69),rim(i,.34,.7+.13*(i%3)),rim(i+.42,.17,.67),lin([0x426546,0x57804b,0x829450][i%3]));
    }
  }
}
