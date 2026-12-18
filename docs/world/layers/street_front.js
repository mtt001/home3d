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
      box(x,z,.173,.28,.65,.012,ink);
      for(let k=-2;k<=2;k++)box(x,z+.12*k,.185,.28,.035,.01,steel);
    }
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
    for(let i=0;i<7;i++)box(x,z,.12+i*.16,.18,.18,.16,i%2?ink:0xe6b32d);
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
  for(const sign of [-1,1])box(-6.3+sign*.21,26,4.28,.42,.24,.17,white);
  box(-6.3,26,3.65,1.48,.12,.44,0x337865);
  box(-6.3,26,2.4,.36,.34,.68,ink);
  box(-6.3,26.18,2.83,.15,.03,.18,0xee5343);
  post(-14.6,25.45,2.7);
  for(const [r,z,c] of [[31,25.45,red],[24,25.5,0x294675]]){
    const [u,v,g]=point(-14.6,z);kit.blob('front',u,g+260,v,r,r,4,c);
  }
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
  // Third-floor canopy over the frontage. Plan cm, height estimated.
  for(const x of [723,928,1133]){
    kit.box('front',x-4,x+4,t.gradeCm+790,t.gradeCm+1030,1870,1878,ink);
    kit.box('front',x-4,x+4,t.gradeCm+1022,t.gradeCm+1030,1740,1878,ink);
    kit.box('front',x-21,x+21,t.gradeCm+790,t.gradeCm+825,1810,1850,0x985443);
    kit.blob('front',x,t.gradeCm+834,1830,27,24,28,0x496335);
  }
  kit.box('front',719,1137,t.gradeCm+778,t.gradeCm+790,1736,1882,0x696867);
  kit.box('front',719,1137,t.gradeCm+1030,t.gradeCm+1035,1736,1882,0x80959a);
  for(let row=0;row<3;row++)for(let col=0;col<8;col++){
    const x=50+col*67,y=t.gradeCm+490+row*56;
    kit.rbox('front',x,1748,y,y+13,13,13,Math.PI/4,0xb99a8f);
  }
  return kit;
}
