// OSM 6 m lane, centre (-10.5,-27.1) at the T. Kerb radii, forecourt
// slopes and planting are 推估 from the upstairs views. World metres.
import {makeKit,headingYaw} from './detail_kit.js';

export const gateLane=(x,z)=>Math.abs(x+10.55)<.45&&z>-25&&z<.3;
export function frontBend({ground,transform:t}){
  const kit=makeKit();
  if(!ground||!t.worldToPlan)return kit;
  function point(x,z){
    const [u,v]=t.worldToPlan(x,z);
    return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];
  }
  function strip(x,z,X,Z,width,base,height,color){
    const [u,v,h]=point((x+X)/2,(z+Z)/2);
    kit.rbox('front',u,v,h+base,h+base+height,Math.hypot(X-x,Z-z)*100+.4,width*100,headingYaw(X-x,Z-z),color);
  }
  function crown(x,z,y,r,h,color){
    const [u,v,g]=point(x,z);
    kit.blob('front',u,g+y*100,v,100*r,h*100,90*r,color);
  }
  // Flare both shoulders out to the cross street. Short chord strips
  // sample the same ground as the asphalt and leave the lane centre clear.
  for(const side of [-1,1]){
    const r=side<0?3:1.6,cx=-10.55+side*(3+r),cz=-24.1+r;
    const arc=a=>[cx-side*r*Math.cos(a),cz-r*Math.sin(a)];
    for(let i=0;i<16;i++){
      const [x,z]=arc(i*Math.PI/32),[X,Z]=arc((i+1)*Math.PI/32);
      strip(x,z,X,Z,.18,0,23,0xb6afa4);
      const end=-24.1;
      const mid=(x+X)/2;
      strip(mid,end-.02,mid,(z+Z)/2,Math.abs(X-x),2,15,0x656566);
    }
    for(let i=0;i<Math.ceil(cz*-1);i++){
      const z=cz+i,x=-10.55+side*3;
      if(side>0&&z>-8&&z<1)continue;
      strip(x,z,x,z+1,.18,0,23,0xaaa59c);
      strip(x-side*.19,z,x-side*.19,z+1,.1,15,1,0xad4b46);
    }
  }
  // Resurface the approach above the generic wheel tracks and below
  // the yellow paint. Preserve the existing rail and collision opening.
  for(let i=0;i<46;i++){
    const z=-23.95+.5*i,x=-10.5-(z+27.1)*.1/50.9;
    if(gateLane(x,z))strip(x-2.77,z,x+2.77,z,.5,12,5,0x656566);
  }
  // Paving behind the rounded kerb. Leave a gap across the driveway.
  for(let i=0;i<26;i++){
    const z=-21+i*.5;
    strip(-7.44,z,-6.3,z,.5,0,19,0xa79785);
    strip(-7.45,z,-7.36,z,.48,19,1,0xd1bda4);
  }
  // Sloped apron at the driveway: rotate each tread about its local Z.
  for(let i=0;i<10;i++){
    const z=-6.7+i*.42;
    strip(-7.55,z,-5.55,z,.42,8,13,0x807b73);
    kit.items.at(-1).slope=.05;
    // Set the slab tops in the same sloping plane, leaving recessed grout.
    const [u,v,h]=point(-6.55,z);
    for(let k=-1;k<=1;k++){
      const y=h+21+k*66*Math.tan(.05);
      kit.rbox('front',u+k*66,v,y-1,y+1,65,40,0,k===0?0xc3bdb2:0xbcb5a9);
      kit.items.at(-1).slope=.05;
    }
  }
  for(let i=0;i<32;i++){
    const z=-20+i*.6,x=-14.94+.1*Math.cos(i);
    if(z>-11&&z<-7.8)continue; // Keep the recessed garage entrance open.
    strip(-14.15,z,-14.15,z+.6,.3,0,57,0x87827c);
    crown(x,z,.88,.8,.64+.09*Math.sin(i),i%3?0x486832:0x59783c);
    if(i%3===0)for(let j=0;j<4;j++)
      crown(x+.52,z+j*.12,1.25+.08*Math.sin(j),.14,.11,j%2?0xc05d78:0xe28b9e);
  }
  for(let i=0;i<19;i++){
    const z=-18+i*.85;
    crown(z< -6.5?9.02:8.32,z,1.1,.62,1.36+.2*Math.cos(i),i%2?0x355831:0x456434);
  }
  strip(-16.2,-20,-15.9,-20,.36,0,410,0x594c3d);
  for(let i=0;i<7;i++)crown(-16+Math.cos(i),-20+Math.sin(i),4.7+.75*Math.sin(3*i),1.42,1.6,i%2?0x42603a:0x557640);
  return kit;
}
