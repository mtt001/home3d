// Near-building street frontage details from the owner-authorized visual fact list.
// Dimensions and exact placement are estimates aligned to existing OSM/world geometry.
import {makeKit,headingYaw} from './detail_kit.js';
import * as eyeLayer from './street_front_eye.js';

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
  // Time plate on the existing striped post; paint follows the lane grade.
  box(-14.6,25.54,1.83,.68,.05,1.04,ink);
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,b=a+Math.PI/16;
    rail(-9.25+.84*Math.cos(a),22+.84*Math.sin(a),-9.25+.84*Math.cos(b),22+.84*Math.sin(b),.165,.015,.09,white);
  }
  // Red hydrant at the shop corner. The other hydrant is supplied by OSM.
  box(-6.8,25.3,0,.26,.26,.83,red);box(-6.8,25.3,.51,.53,.21,.2,red);
  const [u,v,g]=point(-6.8,25.3);kit.blob('front',u,g+84,v,17,12,17,red);
  // Back of the approach sign, beside the large tree.
  box(-6.9,-21.1,0,.09,.09,3.3,steel);box(-6.9,-21.1,2.7,1.25,.1,.52,0x307459);
  // Recessed garage backing and wood fins below the cantilever.
  box(-14.32,-9.4,.06,.14,2.54,2.46,0x241f20);
  for(let i=0;i<20;i++)box(-14.19,-10.59+i*.125,.09,.14,.075,2.4,i%3?0x503c32:0x674c3e);
  // West neighbour's dark glazed bays behind the shrub planters.
  for(const z of [16.7,19.1,21.5]){
    box(-15.3,z,.17,.14,2.38,2.8,0x30393c);
    for(const dz of [-1.15,0,1.15])box(-15.2,z+dz,.17,.07,.055,2.8,0x594c44);
    box(-15.2,z,2.45,.07,2.36,.055,steel);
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
  // Terrace steel edge, intermediate glazing bars and front guard.
  for(const h of [835,884,1035])
    kit.box('front',719,1137,t.gradeCm+h,t.gradeCm+h+5,1871,1879,ink);
  for(const x of [723,825,928,1030,1133])
    kit.box('front',x-3,x+3,t.gradeCm+1035,t.gradeCm+1040,1736,1882,ink);
  // 2F cladding shares the exact opening schedule in storefronts.js.
  // Pavement: very light 30 cm tiles with a visible grout grid, a repeating grey / dusty-pink diamond motif,
  // a red kerb at the road edge and a yellow anti-slip strip on every step nosing.
  const EYE=eyeLayer.EYE??{slabX:250,slabTop:27};
  const yTop=t.gradeCm+15,bTop=t.gradeCm+30,floor=t.gradeCm+45,sTop=t.gradeCm+EYE.slabTop;
  const grout=0xaaa79f,tile=0xfbfaf6,X0=EYE.slabX,XE=2536;
  // Tile zone: slab, 30 cm grout grid and diamond rows. The OSM sidewalk slab (top gradeCm+26, plan x >= 510)
  // otherwise buries the tile band 12 cm deep, so there the tile is laid on top of it, out to the kerb strip.
  function zone(xa,xb,z0,z1,top,maxRows=9){
    kit.box('front',xa,xb,top,top+1,z0,z1,tile);
    for(let x=Math.ceil((xa+1)/30)*30;x<xb-1;x+=30)kit.box('front',x-1.2,x+1.2,top+1,top+1.5,z0,z1,grout);
    for(let z=z0+30;z<z1;z+=30)kit.box('front',xa,xb,top+1,top+1.5,z-1.2,z+1.2,grout);
    for(let i=0;i<42;i++)for(let r=0,z=z0+(z1-z0>60?30:26);z<z1-15&&r<maxRows;z+=60,r++){
      const x=30+i*60+(r%2?30:0);if(x>=xb-35||x<xa+25)continue;
      kit.rbox('front',x,z,top+1.5,top+2.4,43,43,Math.PI/4,(i+r)%2?0x86898b:0xc27f80);
    }
  }
  const nose=(edge,top,xa,xb)=>{
    kit.box('front',xa,xb,top,top+2.4,edge-9,edge,0xffd43a);
    kit.box('front',xa,xb,top-7,top,edge,edge+1.6,0xffd43a);
  };
  zone(0,X0,1744,1796,bTop);zone(X0,XE,1744,1805,bTop);
  zone(0,X0,1796,1960,yTop);
  // Pavement over the slab: two diamond rows beside the shops, plain white tile out to the kerb strip.
  zone(X0,XE,1805,2115,sTop,2);
  nose(1744,floor,0,XE);nose(1796,bTop,0,X0);nose(1960,yTop,0,X0);nose(1805,bTop,X0,XE);
  kit.box('front',0,X0,t.gradeCm,t.gradeCm+20,1960,1974,0xc23a31);
  const eye=eyeLayer.frontEye?.({ground,transform:t});
  if(eye){kit.items.push(...eye.items);kit.blobs.push(...eye.blobs);}
  return kit;
}

// One procedural face, shared with the gate layer's existing disposal path.
export function addParkingPlate({THREE:T,transform:t,ground},group){
  if(!ground||!t?.worldToPlan||typeof document==='undefined')return;
  const canvas=document.createElement('canvas');
  canvas.width=340;canvas.height=520;
  const g=canvas.getContext('2d');
  if(!g?.fillText)return;
  g.fillStyle='#faf9f3';g.fillRect(0,0,340,520);
  g.textAlign='center';g.textBaseline='middle';
  g.strokeStyle=g.fillStyle='#bf2624';g.lineWidth=17;
  g.beginPath();g.arc(170,133,111,0,2*Math.PI);g.stroke();
  g.font='bold 158px sans-serif';g.fillText('停',170,140);
  g.fillStyle='#1c2730';g.font='bold 49px sans-serif';
  g.fillText('07:00-09:00',170,295);g.fillText('17:00-19:00',170,349);
  g.font='bold 38px sans-serif';
  // Small print reconstructed from the legible hours and parking notice (推估).
  g.fillText('黃線禁止停車',170,402);g.fillText('例假日開放停車',170,449);
  g.font='bold 31px sans-serif';g.fillText('No Parking',170,493);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const plate=new T.Mesh(new T.PlaneGeometry(66,102),new T.MeshBasicMaterial({map}));
  const [x,z]=t.worldToPlan(-14.6,25.54);
  plate.position.set(x,t.gradeCm+100*(ground(-14.6,25.54)-t.altitude)+235,z+2.8);
  group.add(plate);
}
