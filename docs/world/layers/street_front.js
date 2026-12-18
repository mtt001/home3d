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
  // South steps: each riser gets a yellow anti-slip strip along its nosing (added with the pavement below).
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
    kit.items.at(-1).lampHeight=6.395;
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
  // Two small white CCTV cameras on the signal pole (restored; real per the street facts).
  for(const sign of [-1,1])box(-6.3+sign*.21,26,4.28,.42,.24,.17,white);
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
  // Facade: a regular grid of equal square panels, flush with the wall, one pyramid stud in each centre.
  // Panels skip the window openings; the dark reddish-brown floor bands run straight and unbroken.
  const windows=[[115,305],[465,655],[805,995],[1185,1375],[1565,1755],[1955,2145],[2255,2445]];
  const PITCH=64,SIDE=56;
  for(let row=0;row<5;row++)for(let col=0;col<39;col++){
    const x=32+col*PITCH,yc=t.gradeCm+480+row*PITCH;
    const y0=yc-SIDE/2,y1=yc+SIDE/2;
    const wTop=t.gradeCm+676+6,wBot=t.gradeCm+572-6;
    if(y1>wBot&&y0<wTop&&windows.some(([a,b])=>x+SIDE/2>a-6&&x-SIDE/2<b+6))continue;
    kit.box('front',x-SIDE/2,x+SIDE/2,y0,y1,1735,1737.4,0xd9bab6);
    kit.box('front',x-9,x+9,yc-9,yc+9,1737.4,1739.4,0xcba5a1);
    kit.box('front',x-4,x+4,yc-4,yc+4,1739.4,1741,0xc29a96);
  }
  for(const y of [t.gradeCm+426,t.gradeCm+770])
    kit.box('front',0,2536,y,y+22,1735,1745,0x5e3a33);
  // Pavement: very light 30 cm tiles with a visible grout grid, a repeating grey / dusty-pink diamond motif,
  // a red kerb at the road edge and a yellow anti-slip strip on every step nosing.
  const yTop=t.gradeCm+15,bTop=t.gradeCm+30,floor=t.gradeCm+45;
  const grout=0x6f6c66,tile=0xfbfaf6;
  for(const [z0,z1,top] of [[1744,1796,bTop],[1796,1960,yTop]]){
    kit.box('front',0,2536,top,top+1,z0,z1,tile);
    for(let x=30;x<2536;x+=30)kit.box('front',x-1.8,x+1.8,top+1,top+1.5,z0,z1,grout);
    for(let z=z0+30;z<z1;z+=30)kit.box('front',0,2536,top+1,top+1.5,z-1.8,z+1.8,grout);
    for(let i=0;i<42;i++)for(let r=0,z=z0+(z1-z0>60?30:26);z<z1-15;z+=60,r++){
      const x=30+i*60+(r%2?30:0);if(x>2500)continue;
      kit.rbox('front',x,z,top+1.5,top+2.4,43,43,Math.PI/4,(i+r)%2?0x86898b:0xc27f80);
    }
  }
  const nose=(edge,top)=>{
    kit.box('front',0,2536,top,top+2.4,edge-9,edge,0xffd43a);
    kit.box('front',0,2536,top-7,top,edge,edge+1.6,0xffd43a);
  };
  nose(1744,floor);nose(1796,bTop);nose(1960,yTop);
  kit.box('front',0,2536,t.gradeCm,t.gradeCm+20,1960,1974,0xc23a31);
  return kit;
}
