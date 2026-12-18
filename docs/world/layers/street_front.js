// Near-building street frontage details from the owner-authorized visual fact list.
// Dimensions and exact placement are estimates aligned to existing OSM/world geometry.
import {makeKit,headingYaw} from './detail_kit.js';

export function streetFront({ground,transform:t}){
  const kit=makeKit();
  if(!ground||!t?.worldToPlan)return kit;
  function point(x,z){const [u,v]=t.worldToPlan(x,z);return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];}
  function box(x,z,y,w,d,h,c){const [u,v,g]=point(x,z);kit.box('front',u-w*50,u+w*50,g+y*100,g+(y+h)*100,v-d*50,v+d*50,c);}
  function rail(x,z,X,Z,y,h,th,c){const [u,v,g]=point((x+X)/2,(z+Z)/2);kit.rbox('front',u,v,g+y*100,g+(y+h)*100,Math.hypot(X-x,Z-z)*100,th*100,headingYaw(X-x,Z-z),c);}
  // The south shop windows, plinths, planters and iron gate already exist.
  // South steps in plan centimetres, immediately outside the raised shop bays.
  for(const edge of [1744,1796,1960]){
    const y=t.gradeCm+(edge===1744?45:edge===1796?30:15);
    kit.box('front',0,2536,y,y+1,edge-6,edge,0xe6bd54);
  }
  for(let x=25;x<2536;x+=70)for(const z of [1830,1915])
    kit.rbox('front',x,z,t.gradeCm+15,t.gradeCm+16,27,27,Math.PI/4,x%140===25?0xbc9894:0x9d9a99);
  const red=0xad403b,steel=0x767977,ink=0x303536,white=0xf2efe2;
  for(const z of [-20,-16,-12,-8,-4,1,5,9,13,17,21,25]){
    for(const x of [-13.05,-8.03]){
      box(x,z,.173,.28,.65,.012,steel);
      for(let k=-2;k<=2;k++)box(x,z+.12*k,.185,.28,.035,.01,ink);
    }
  }
  for(const z of [-18,-10,-2,6,14,22]){
    const [u,v,g]=point(-12.48,z);
    kit.blob('front',u,g+16,v,17,1.2,17,0x494d4b);
    kit.blob('front',u,g+17,v,13,.8,13,0x777b78);
  }
  // Crossing on each arm, with a stop bar and a straight arrow.
  for(let i=0;i<7;i++)box(-12.95+i*.8,26.25,.156,.4,2.2,.016,white);
  for(let i=0;i<18;i++)box(-15.8,29.4+i*.81,.155,2.8,.41,.016,white);
  box(-11.95,24.48,.16,2.6,.36,.02,white);
  box(-12,21,.16,.19,2.4,.02,white);
  for(const s of [-1,1])rail(-12,22.3,-12+s*.56,21.35,.16,.02,.17,white);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/12,b=a+Math.PI/12;
    rail(-5.6-2*Math.cos(a),25+2*Math.sin(a),-5.6-2*Math.cos(b),25+2*Math.sin(b),.14,.13,.16,red);
  }
  function post(x,z,h){
    box(x,z,0,.14,.14,h,steel);
    box(x,z,.12,.18,.18,1.08,0xe6b32d);
    const [u,v,g]=point(x,z);
    for(let face=0;face<4;face++){
      const yaw=face*Math.PI/2;
      for(let k=0;k<6;k++){
        const mid=g+21+k*18;
        kit.rbox('front',u+9.2*Math.sin(yaw),v+9.2*Math.cos(yaw),mid-4,mid+4,16,.6,yaw,ink);
        kit.items.at(-1).slope=.55;
      }
    }
  }
  for(const [x,z] of [[-7.1,23.4],[-14.3,-23.2]]){
    post(x,z,6.7);
    const sign=x<-10?1:-1;
    box(x+sign*.84,z,6.54,1.8,.11,.13,steel);
    box(x+sign*1.72,z,6.4,.78,.32,.17,ink);
    box(x+sign*1.72,z,6.37,.72,.29,.05,0xffefbb);
  }
  post(-6.3,26,5.8);
  box(-6.3,26,1.2,.42,.36,.7,steel);
  box(-7.82,26,5.39,3.1,.13,.12,ink);
  box(-9,26,4.91,1.32,.35,.51,ink);
  for(let i=0;i<3;i++){
    const [x,z,y]=point(-9.42+i*.42,26.18);
    kit.blob('front',x,y+516,z,16,16,6,i===2?0x5ce592:0x583a33);
  }
  // Blank green street-name plate on the signal arm (no lettering); the pedestrian box below sits at head height.
  box(-7.5,26,5.52,1.5,.09,.42,0x337865);
  box(-6.3,26,2.4,.36,.34,.68,ink);
  const led=0xff5343;
  box(-6.3,26.18,2.94,.085,.03,.085,led);
  box(-6.3,26.18,2.70,.095,.03,.22,led);
  for(const side of [-1,1]){
    box(-6.3+side*.08,26.18,2.73,.042,.03,.17,led);
    box(-6.3+side*.037,26.18,2.52,.05,.03,.18,led);
  }
  post(-14.6,25.45,2.7);
  for(const [r,z,c] of [[31,25.45,red],[24,25.5,0x294675]]){
    const [u,v,g]=point(-14.6,z);kit.blob('front',u,g+260,v,r,r,4,c);
  }
  // Slash across the no-parking disc.
  box(-14.6,25.55,2.57,.51,.018,.06,red);
  const slash=kit.items.at(-1);slash.slope=Math.PI/4;
  // Red hydrant at the shop corner. The other hydrant is supplied by OSM.
  box(-6.8,25.3,0,.26,.26,.83,red);box(-6.8,25.3,.51,.53,.21,.2,red);
  const [u,v,g]=point(-6.8,25.3);kit.blob('front',u,g+84,v,17,12,17,red);
  // Back of the approach sign, beside the large tree.
  box(-6.9,-21.1,0,.09,.09,3.3,steel);box(-6.9,-21.1,2.7,1.25,.1,.52,0x307459);
  for(let i=0;i<7;i++){
    box(-14.14,-10+i*.19,.08,.16,.115,2.42,0x413932);
  }
  box(-14.5,-9.4,2.52,2.1,2.6,.16,ink);
  box(-14.32,-7.5,0,.65,.65,.65,0x959286);
  // D16: curb either side of the ramp channel (site.js, plan cm).
  for(const x of [910,1340]){
    const dir=x===910?-1:1;
    const edge=x+dir*36;
    kit.box('front',edge-36,edge+36,t.gradeCm+6,t.gradeCm+7,-2553,-2540,red);
    for(let i=0;i<8;i++){
      const z=-2500+i*26;
      kit.blob('front',x+dir*13,t.gradeCm+2,z,7,3,8+i%4,0x657447);
    }
  }
  // White projecting blade, normal to the side lane. Leave both faces blank.
  kit.box('front',-119,-42,t.gradeCm+399,t.gradeCm+405,1529,1535,steel);
  // Two vertical projecting corner signs: framed blank colour boxes.
  for(const [x,c] of [[-108,0xc7743c],[-66,0x17669b]]){
    kit.box('front',x-14,x+14,t.gradeCm+250,t.gradeCm+399,1520,1544,0x3a3633);
    kit.box('front',x-11,x+11,t.gradeCm+254,t.gradeCm+395,1518,1546,c);
  }
  // Third-floor canopy over the frontage. Plan cm, height estimated.
  for(const x of [723,928,1133]){
    kit.box('front',x-4,x+4,t.gradeCm+790,t.gradeCm+1030,1870,1878,ink);
    kit.box('front',x-4,x+4,t.gradeCm+1022,t.gradeCm+1030,1740,1878,ink);
    kit.box('front',x-21,x+21,t.gradeCm+790,t.gradeCm+825,1810,1850,0x985443);
    kit.blob('front',x,t.gradeCm+834,1830,27,24,28,0x496335);
  }
  kit.box('front',719,1137,t.gradeCm+778,t.gradeCm+790,1736,1882,0x696867);
  kit.box('front',719,1137,t.gradeCm+1030,t.gradeCm+1035,1736,1882,0x80959a);
  // Square pyramid-stud panels in every bay (not only next to the corner), skipping the window openings,
  // with dark reddish-brown bands between the floors.
  const windows=[[115,305],[465,655],[805,995],[1185,1375],[1565,1755],[1955,2145],[2255,2445]];
  for(let row=0;row<3;row++)for(let col=0;col<37;col++){
    const x=50+col*67,y=t.gradeCm+490+row*56;
    if(row===2&&windows.some(([a,b])=>x+33>a-4&&x-33<b+4))continue;
    kit.box('front',x-33,x+33,y-27,y+28,1746,1751,(col+row)%2?0xcdb4a4:0xd3bcad);
    for(let i=0;i<2;i++){
      const r=8-4*i;
      kit.box('front',x-r,x+r,y-r,y+r,1751+i*1.6,1752.6+i*1.6,0xb99a8f);
    }
  }
  for(const y of [t.gradeCm+426,t.gradeCm+770])
    kit.box('front',0,2536,y,y+22,1744,1754,0x5e3a33);
  // Pavement in front of the arcade: white tiles with a grey and pink diamond pattern, red kerb at the road edge.
  const yTop=t.gradeCm+15,bTop=t.gradeCm+30;
  kit.box('front',0,2536,bTop,bTop+.8,1744,1790,0xece8df);
  kit.box('front',0,2536,yTop,yTop+.8,1802,1956,0xece8df);
  for(let i=0;i<42;i++)for(const [z0,z1,top] of [[1744,1790,bTop],[1802,1956,yTop]])
    for(let z=z0+30;z<z1-10;z+=60){
      const x=30+i*60+(((z-z0)/60|0)%2?30:0);if(x>2506)continue;
      kit.rbox('front',x,z,top+.8,top+1.4,34,34,Math.PI/4,(i+((z-z0)/60|0))%2?0xa7a7a6:0xcfa7a4);
    }
  kit.box('front',0,2536,t.gradeCm,t.gradeCm+16,1960,1968,0xb2362e);
  return kit;
}
