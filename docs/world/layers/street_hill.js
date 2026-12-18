// 326巷 uphill lane details. Geometry and planting are estimated from the
// owner-authorized street description; positions follow existing world metres.
import {makeKit,headingYaw} from './detail_kit.js';
import * as farBand from './street_far_band.js';

// OSM 420466834 / 439390361. Keep the two upper bends rather than
// extrapolating the first grade through the retaining wall.
const spine=[[-216.1,-31.5],[-104.3,-19.7],[-87.1,-18.9],[-38.4,-27.5],[-10.5,-27.1],[84.8,-25.7]];
export function uphillEdge(x){
  for(let i=1;i<spine.length;i++){
    const [a,b]=spine[i-1],[c,d]=spine[i];
    if(x<=c)return b+(d-b)*(x-a)/(c-a);
  }
  return spine.at(-1)[1];
}

export function streetHill(context){
  const {ground,transform:t}=context;
  const kit=makeKit();
  if(!ground||!t.worldToPlan)return kit;
  const point=(x,z)=>{const [u,v]=t.worldToPlan(x,z);return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];};
  const strip=(x,z,X,Z,width,base,height,color)=>{
    const [u,v,h]=point((x+X)/2,(z+Z)/2);
    const run=Math.hypot(X-x,Z-z),rise=height<=12?ground(X,Z)-ground(x,z):0;
    kit.rbox('front',u,v,h+base,h+base+height,Math.hypot(run,rise)*100+.3,width*100,headingYaw(X-x,Z-z),color);
    if(rise)kit.items.at(-1).slope=Math.atan2(rise,run);
  };
  const shrub=(x,z,r,h,color)=>{const [u,v,y]=point(x,z);kit.blob('front',u,y+h*50,v,r*100,h*50,r*100,color);};
  // OSM 420466834 and 439390361. The cross lane runs east-west, then bends.
  const edge=uphillEdge;
  const wall=0x938e85,iron=0x3c514d,white=0xf2ecdb;
  function row(x,len,d,w,y,h,c){
    strip(x,edge(x)+d,x+len,edge(x+len)+d,w,y,h,c);
  }
  // Low uphill retaining panels, dimensions estimated. Each panel uses
  // a single tangent frame: streaks, drain mouths and braces stay together.
  function plantedBay(x,i){
    const [u,v,y]=point(x+.755,edge(x+.755)-3.84);
    const yaw=headingYaw(1,edge(x+1)-edge(x)),c=Math.cos(yaw),s=Math.sin(yaw);
    const piece=(a,h,d,len,high,depth,tint,tilt=0)=>{
      kit.rbox('front',u+c*a+s*d,v-s*a+c*d,y+h-high/2,y+h+high/2,len,depth,yaw,tint);
      if(tilt)kit.items.at(-1).slope=tilt;
    };
    const moss=[0x667052,0x73805c,0x667458,0x818466];
    piece(0,61,17,150,121,1.5,moss[i%4]);
    // Four sloping sides, joined into a diamond rather than a square cross.
    for(const side of [-1,1])for(const top of [-1,1])
      piece(37*side,62+top*29,20,97,7,6,0xaca999,-side*top*.665);
    piece(-74,62,20,7,124,7,0x949481);
    if(i%2===0){
      const a=i%4===0?-8:12;
      for(let j=0;j<4;j++){
        const h=22+(i*13+j*7)%21;
        piece(a+j*4-6,48-h/2,18.6,4,h,.9,j%2?0x343f2d:0x445135);
      }
      for(const [d,r,color] of [[19,8,0x998e79],[21,5.6,0x32372e]])
        kit.blob('front',u+c*a+s*d,y+48,v-s*a+c*d,r,r,2.3,color);
    }
    // Dark runoff from the cap at selected joints.
    if(i%3!==1)for(let j=0;j<4;j++){
      const h=15+((i*5+j*11)%31);
      piece(19+j*4,123-h/2,18.1,4,h,.6,j%2?0x4a553b:0x545d42);
    }
    // Small sprays of fern blades at damp joints, within the front batch.
    for(const [a,h] of [[-54,98],[52,25]].slice(0,1+i%2)){
      for(let j=-2;j<=2;j++)
        piece(a+j*6,h+8-Math.abs(j)*3,24+Math.abs(j),23+i%6,3,5,
          [0x638446,0x77994d,0x446334,0x59783b,0x789646][j+2],1.57-j*.63);
    }
  }
  // Drain covers are part of the road mesh in lanes.js.
  for(let i=0;i<48;i++){
    const x=-16-i*1.5;
    row(x,1.51,2.83,.11,15.6,.4,0xaf4039);

    if(i>=18){
      // Keep the roller shutter clear. Cap the retaining wall, then
      // step it down to carry the stone balustrade in the next bay.
      if(x<-64 || x>=-59.5){
        const h=x>=-59.5&&x<-53.5?24:124;
        row(x,1.51,-3.84,.34,-8,h+8,wall);
        row(x,1.51,-3.84,.39,h,6,0xbfb5a3);
        if(h===124)plantedBay(x,i);
      }
      if(x<=-60)row(x,1.5,3.93,.32,-4,64,0xc5bba6);
      // Leave the stone arcade entrances open to the pavement.
      if(x>-60)continue;
      for(const h of [63,132])row(x,1.5,3.93,.07,h,5,iron);
      for(let j=0;j<7;j++)row(x+j*1.5/7,.035,3.93,.045,65,70,iron);
      if(i%3===0)row(x,.4,3.93,.45,0,157,wall);
    }
  }
  for(let i=0;i<=12;i++)row(-30+i*.94,.055,2.05,1.7,15,.5,white);
  for(let i=0;i<12;i++)row(-30+i*.94,.94,1.2,.055,15,.5,white);
  for(const x of [-33,-19,1,25]){
    const [u,v,y]=point(x,edge(x));
    kit.blob('front',u,y+14,v,34,1.4,34,0x383736);
    kit.blob('front',u,y+15,v,29,1,29,0x666665);
    for(const dz of [-.12,0,.12])row(x-.165,.33,dz,.022,16,.25,0x414142);
  }
  // Low red tile utility roof, steel fence and yellow 30 facing uphill traffic.
  row(-21,4,-4.92,3,0,226,0xa36753);
  // Brick courses, lintel and a recessed dark metal service opening.
  for(let i=0;i<15;i++)row(-21,4,-3.41,.025,8+i*15,1.2,0xc48e75);
  row(-20.25,2.5,-3.375,.06,7,194,0x383939);
  for(let j=0;j<14;j++)row(-20.18+j*.17,.04,-3.337,.025,9,190,0x555453);
  row(-20.37,2.74,-3.36,.15,201,13,wall);
  for(const side of [-1,1])for(let j=0;j<8;j++){
    row(-21.25,4.5,-4.92+side*(j+.5)*.22,.235,277-j*7.5,10,0x994333);
    for(const x of [-21,-17.12])row(x,.12,-4.92+side*(j+.5)*.22,.23,218,60-j*7.5,0xa36753);
  }
  // Close the eaves and return the brick courses around the exposed gable.
  row(-21.3,4.6,-4.92,.17,284,10,0x723b31);
  for(const side of [-1,1])row(-21.27,4.54,-4.92+side*1.76,.11,215,12,0x693d35);
  for(let j=0;j<15;j++)row(-17.008,.022,-4.92,3,8+j*15,1.2,0xc48e75);
  row(-17.15,.084,-3.31,.084,3,215,0x635b53);
  row(-17.15,.084,-3.23,.22,211,7,0x635b53);
  for(let i=0;i<18;i++)row(-16.6+i*.17,.065,-3.6,.08,0,172,0x3b4042);
  for(const h of [30,155])row(-16.6,3,-3.57,.055,h,5,0x383c40);
  for(const [i,segments] of ['abgcd','abcdef'].entries()){
    const x=-17.2,z=edge(x)+.46-i*.92;
    for(const key of segments){
      const n='agd'.indexOf(key);
      if(n>=0)strip(x-.68+n*.68,z-.33,x-.68+n*.68,z+.33,.1,14,1,0xe4bb3a);
      else {const Z=z+('bc'.includes(key)?-.33:.33),X=x+('bf'.includes(key)?-.68:0);
        strip(X,Z,X+.68,Z,.095,14,1,0xe4bb3a);}
    }
  }
  for(const x of [-28,-24,-20,11]){
    const z=edge(x)+4.75;strip(x,z,x+.24,z,.24,-8,389,0x655039);
    shrub(x,z,1.12,1.25,0x456439);shrub(x+.5,z,.85,.97,0x6c873e);
    const [u,v,y]=point(x,z);kit.blob('front',u,y+419,v,193,155,177,0x456533);
  }
  // Dense hedge and forked frangipani crowns, kept behind the twelve bays.
  for(let i=0;i<22;i++){
    const x=-30+i*.69,z=edge(x)+3.66;
    shrub(x,z,.56,1.12+.09*Math.sin(i*3),i%2?0x426538:0x50743e);
  }
  for(const x of [-28,-24,-20]){
    const z=edge(x)+4.75;
    for(const side of [-1,1]){
      const [u,v,y]=point(x,z);
      kit.rbox('front',u+side*43,v,y+263,y+277,140,12,0,0x705641);
      kit.items.at(-1).slope=side*.86;
      kit.blob('front',u+side*109,y+380,v-54,115,104,124,side>0?0x638044:0x577538);
      kit.blob('front',u+side*121,y+425,v-136,23,13,22,0xfff0c3);
    }
  }
  // Lower wall, broken by the projecting crowns and hedge.
  for(let i=0;i<10;i++){
    row(-30+i*1.5,1.51,3.99,.24,-6,84,0x8b8a84);
    row(-30+i*1.5,1.51,3.99,.3,78,6,0xbab8ae);
  }
  // Slatted garage along the lower approach.
  row(-38,4,-3.98,.32,0,245,0x474544);
  for(let i=0;i<15;i++)row(-38+i*.27,.045,-3.8,.06,0,232,0x8d8982);
  // The actual building frontage supplies the arches and semicircular
  // steps. Do not add a second freestanding row blocking the entrances.
  // Orange convex traffic mirrors (restored): orange pole, orange rim, grey face.
  context.mirrorPosts=[-38,81].map(x=>({x,z:edge(x)-3.22}));
  for(const x of [-38,81]){
    row(x,.12,-3.22,.13,0,250,0xde7a33);
    for(const [r,offset,c] of [[40,0,0xdc7427],[34,.06,0xb1c2cb]]){
      const [u,v,y]=point(x,edge(x)-3.22+offset);kit.blob('front',u,y+243,v,r,r,5,c);
    }
  }
  // Tie the slatted garage back to the wall instead of leaving a lone screen.
  for(const x of [-38.2,-34])row(x,.2,-4.05,.75,-8,264,wall);
  row(-38.2,4.4,-4.12,1.2,245,15,0x616261);
  row(-38.2,4.4,-3.53,1.05,0,12,0x9b9893);
  // Return the garage jambs on the property side, with a recessed plinth.
  for(const x of [-38.2,-34]){
    row(x,.2,-5.12,1.5,-10,260,0x777673);
    row(x,.24,-4.84,2.25,-6,39,0x545554);
    row(x,.22,-5.17,1.34,244,16,0x616261);
    for(let j=0;j<6;j++)row(x-.012,.224,-4.83,2.04,48+j*32,1.8,0x66635f);
  }
  // A stepped return closes the exposed end of the planted bank.
  for(let j=0;j<3;j++){
    const depth=-3.9-j*.57,h=123-j*28;
    row(-41.67,.24,depth,.59,-14,h+14,wall);
    row(-41.71,.32,depth,.61,h,8,0xbfb5a3);
    for(let k=1;k*24<h;k++)row(-41.44,.024,depth,.56,k*24,2,0x68685e);
    shrub(-41.95,edge(-41.95)+depth-.38,.35,.63+j*.1,0x597340);
  }
  // Yellow warning sleeves on the two sides of the junction mirror.
  for(const x of [-39.1,-37.1]){
    row(x,.15,-3.27,.15,0,92,0xe3af33);
    for(let i=0;i<4;i++){
      row(x,.17,-3.19,.016,14+i*19,8,0x2a2d2e);
      kit.items.at(-1).slope=.5;
    }
  }
  // Paired verge details on the uphill approach, never over the travel lane.
  for(const x of [-78,-74,-70,-66]){
    row(x,.18,4.6,.21,0,245,iron);
    const [u,v,y]=point(x,edge(x)+4.6);kit.blob('front',u,y+259,v,19,24,19,0xf7eac8);
  }
  for(const x of [-81,-73,-65]){
    row(x,.28,5.8,.28,-8,448,0x715544);
    const [u,v,y]=point(x,edge(x)+5.8);
    kit.blob('front',u,y+469,v,208,179,193,0x698244);
    kit.blob('front',u,y+577,v,164,103,150,0xdedfc4);
  }
  // Gabled red portal and pennants. No lettering.
  for(const x of [-91,-88]){
    row(x,.24,-4,.28,0,306,0xb13c2a);
    row(x-.13,.5,-4,.56,-9,35,0x655f55);
    row(x-.09,.42,-4,.46,26,15,0x999181);
    row(x-.08,.4,-4,.44,245,12,0x873728);
    row(x-.22,.68,-4,.58,257,13,0xbf522f);
    row(x-.36,.96,-4,.68,270,11,0x733525);
    row(x,.05,-3.67,.06,0,321,0x64523d);
    row(x,.5,-3.65,.04,235,80,0xe6ad39);
  }
  row(-91.6,4.4,-4,.81,281,25,0xa13a27);
  row(-91.2,3.6,-4,.63,306,17,0xe58338);
  row(-90.8,2.8,-4,.52,323,14,0x8a3826);
  row(-91.65,4.5,-4,.86,300,7,0x783d2c);
  for(const side of [-1,1]){
    row(-89.4+side*2.12-.19,.38,-4,.83,306,10,0xb65129);
    row(-89.4+side*2.24-.09,.18,-4,.83,316,9,0xda7631);
  }
  // Garage shutter and bottle balusters.
  row(-64,4.5,-4.08,.24,-5,253,0x454847);
  row(-64,4.5,-3.55,1.1,0,13,0xafa99e);
  for(let j=0;j<14;j++)row(-63.8,4.1,-3.91,.12,13+j*16,15,j%2?0x777675:0x888582);
  for(const x of [-64,-59.7])row(x,.2,-3.86,.37,-4,252,wall);
  row(-64,4.5,-3.89,.62,240,16,0x888582);
  for(let j=0;j<14;j++){
    const x=-59+j*.42;
    row(x,.1,-3.84,.15,22,63,white);row(x-.04,.18,-3.84,.2,34,22,white);
  }
  row(-59,5.8,-3.84,.25,85,12,white);
  // 80-150 m band: railings, lamps, white-flowering trees, brick hut, median trees, bungalows, bus stop.
  const far=farBand.streetFarBand?.(context);
  if(far){kit.items.push(...far.items);kit.blobs.push(...far.blobs);}
  return kit;
}
