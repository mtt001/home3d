// 326巷 uphill lane details. Geometry and planting are estimated from the
// owner-authorized street description; positions follow existing world metres.
import {makeKit,headingYaw} from './detail_kit.js';
import * as farBand from './street_far_band.js';

export function streetHill(context){
  const {ground,transform:t}=context;
  const kit=makeKit();
  if(!ground||!t.worldToPlan)return kit;
  const point=(x,z)=>{const [u,v]=t.worldToPlan(x,z);return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];};
  const strip=(x,z,X,Z,width,base,height,color)=>{
    const [u,v,h]=point((x+X)/2,(z+Z)/2);
    kit.rbox('front',u,v,h+base,h+base+height,Math.hypot(X-x,Z-z)*100+.3,width*100,headingYaw(X-x,Z-z),color);
  };
  const shrub=(x,z,r,h,color)=>{const [u,v,y]=point(x,z);kit.blob('front',u,y+h*50,v,r*100,h*50,r*100,color);};
  // OSM 420466834 and 439390361. The cross lane runs east-west, then bends.
  const edge=x=>x>=-38.4?-27.1+(x+10.5)*.0146:-27.5-(x+38.4)*.1766;
  const wall=0x938e85,iron=0x3c514d,white=0xf2ecdb;
  function row(x,len,d,w,y,h,c){
    strip(x,edge(x)+d,x+len,edge(x+len)+d,w,y,h,c);
  }
  // Interrupted red kerbs, grate slats, bays on the wall side.
  for(let i=0;i<48;i++){
    const x=-16-i*1.5;
    row(x,1.5,2.83,.11,14,1,0xaa3735);
    row(x,.55,-2.76,.26,14,1,0x464842);
    for(let j=0;j<3;j++)row(x+j*.16,.04,-2.76,.26,15,1,0x898984);
    if(i>=18){
      row(x,1.5,-3.84,.34,0,124,wall);
      row(x,1.5,3.93,.32,0,60,0xc5bba6);
      row(x,1.5,3.93,.14,60,76,iron);
      if(i%3===0)row(x,.4,3.93,.45,0,157,wall);
    }
  }
  for(let i=0;i<=12;i++)row(-30+i*.94,.055,2.1,1.58,14,1,white);
  row(-30,11.28,1.32,.055,14,1,white);
  for(const x of [-33,-19,1,25]){
    const [u,v,y]=point(x,edge(x));
    kit.blob('front',u,y+15,v,32,1,32,0x484643);
  }
  // Low red tile utility roof, steel fence and an unlettered speed marking.
  row(-21,4,-4.92,3,0,226,0xa36753);
  for(const side of [-1,1])for(let j=0;j<6;j++)
    row(-21.25,4.5,-4.92+side*(j+.5)*.29,.32,280-j*10,10,0x994333);
  for(let i=0;i<18;i++)row(-16.6+i*.17,.08,-3.6,.08,0,172,iron);
  for(const [i,segments] of ['abgcd','abcdef'].entries()){
    const x=-17.2,z=edge(x)+i*.92-.45;
    for(const key of segments){
      const n='agd'.indexOf(key);
      if(n>=0)strip(x-.68+n*.68,z-.33,x-.68+n*.68,z+.33,.1,14,1,0xe4bb3a);
      else {const Z=z+('bc'.includes(key)?.33:-.33),X=x+('bf'.includes(key)?-.68:0);
        strip(X,Z,X+.68,Z,.095,14,1,0xe4bb3a);}
    }
  }
  for(const x of [-28,-24,-20,6,11]){
    const z=edge(x)+4.75;strip(x,z,x+.19,z,.2,0,352,0x655039);
    shrub(x,z,1.12,1.25,0x456439);shrub(x+.5,z,.85,.97,0x6c873e);
    const [u,v,y]=point(x,z);kit.blob('front',u,y+375,v,170,133,148,0x456533);
  }
  // Slatted garage and stone archways along the lower approach.
  row(-38,4,-3.98,.32,0,245,0x474544);
  for(let i=0;i<15;i++)row(-38+i*.27,.045,-3.8,.06,0,232,0x8d8982);
  for(let i=0;i<3;i++){
    const x=-58+i*3;
    row(x,.36,4.65,.5,0,275,wall);
    for(let j=0;j<10;j++)row(x+.18+j*.3,.31,4.65,.46,213+62*Math.sin((j+.5)*Math.PI/10),28,0xc7b6a7);
  }
  row(-49,.36,4.65,.5,0,275,wall);
  // Orange convex traffic mirrors (restored): orange pole, orange rim, grey face.
  for(const x of [-38,81]){
    row(x,.12,-3.22,.13,0,250,0xde7a33);
    for(const [r,offset,c] of [[40,0,0xdc7427],[34,.06,0xb1c2cb]]){
      const [u,v,y]=point(x,edge(x)-3.22+offset);kit.blob('front',u,y+243,v,r,r,5,c);
    }
  }
  // Paired verge details on the uphill approach, never over the travel lane.
  for(const x of [-78,-74,-70,-66]){
    row(x,.18,4.6,.21,0,245,iron);
    const [u,v,y]=point(x,edge(x)+4.6);kit.blob('front',u,y+259,v,19,24,19,0xf7eac8);
  }
  for(const x of [-81,-73,-65]){
    row(x,.21,5.8,.21,0,365,0x715544);
    const [u,v,y]=point(x,edge(x)+5.8);
    kit.blob('front',u,y+365,v,192,155,176,0x698244);
    kit.blob('front',u,y+454,v,152,80,144,0xdedfc4);
  }
  // Gabled red portal and pennants. No lettering.
  for(const x of [-91,-88]){
    row(x,.24,-4,.28,0,306,0xb13c2a);
    row(x,.05,-3.67,.06,0,321,0x64523d);
    row(x,.5,-3.65,.04,235,80,0xe6ad39);
  }
  row(-91.6,4.4,-4,.81,281,25,0xa13a27);
  row(-91.2,3.6,-4,.63,306,17,0xe58338);
  row(-90.8,2.8,-4,.52,323,14,0x8a3826);
  // Garage shutter and bottle balusters.
  for(let j=0;j<14;j++)row(-64,4,-4.2,.1,15+j*16,15,j%2?0x777675:0x888582);
  for(let j=0;j<14;j++){
    const x=-59+j*.42;
    row(x,.1,-3.64,.15,22,63,white);row(x-.04,.18,-3.64,.2,34,22,white);
  }
  row(-59,5.8,-3.64,.25,85,12,white);
  // 80-150 m band: railings, lamps, white-flowering trees, brick hut, median trees, bungalows, bus stop.
  const far=farBand.streetFarBand?.(context);
  if(far){kit.items.push(...far.items);kit.blobs.push(...far.blobs);}
  return kit;
}
