// Distant slope. Approximate kerb line from OSM ways 221195129 / 311576793.
import {makeKit,headingYaw} from './detail_kit.js';
export function streetDistrict({ground,transform:t}){
  const kit=makeKit();
  if(!ground||!t?.worldToPlan)return kit;
  const line=[[-97,30],[-123,28.2],[-145.2,22],[-157,18.5],[-193.3,1.2],[-217.3,-19.2]];
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],[X,Z]=line[i],L=Math.hypot(X-x,Z-z),a=(X-x)/L,b=(Z-z)/L;
    const piece=(s,r,y,l,w,h,color)=>{
      const u=x+a*s-b*r,v=z+b*s+a*r,[p,q]=t.worldToPlan(u,v);
      const base=t.gradeCm+(ground(u,v)-t.altitude+y)*100;
      kit.rbox('front',p,q,base,base+h*100,l*100,w*100,headingYaw(a,b),color);
    };
    // Blank direction boards and short white parking bays downhill.
    if(i===2||i===4){
      piece(4,6.1,.2,.13,.13,3.3,0x737674);
      piece(4,6.1,2.9,1.8,.12,.62,0x335f87);
      for(let j=0;j<3;j++)piece(6*j+1,-11.4,.16,.09,2.1,.016,0xece9db);
      piece(7,-10.36,.16,12,.08,.016,0xece9db);
    }
    const n=Math.ceil(L/2.7),span=L/n;
    for(let k=0;k<n;k++){
      const s=(k+.5)*span;
      piece(s,-3.9,.11,span,.48,.27,0x999487);
      piece(s,-3.9,.38,.11,.28,.04,0xebba38);
      piece(s,5.5,.12,span,.13,.16,0xba4334);
      piece(s,6.8,.025,span,2.43,.21,k%3===0?0xad7d73:0xb6aaa1);
      piece(s,8.4,-.4,span,.62,3.9,k%4===0?0x576754:0x475f42);
      piece(s,8.05,0,.16,.2,3.56,0x807d72);
      piece(s,8.05,2.68,span,.2,.16,0x807d72);
      if(k%3===0){
        const u=x+a*s-b*9,v=z+b*s+a*9,[p,q]=t.worldToPlan(u,v);
        const y=t.gradeCm+100*(ground(u,v)-t.altitude);
        kit.blob('front',p,y+467,q,427,279,355,k%2?0x385b3e:0x46623d);
      }
    }
  }
  // Red-tiled housing near the western end. Approximate massing only.
  for(let i=0;i<4;i++){
    const x=-196+i*5.4,z=-39+i*.56,[p,q]=t.worldToPlan(x,z);
    const base=t.gradeCm+100*(ground(x,z)-t.altitude);
    const block=(dx,dz,y,w,d,h,c)=>kit.rbox('front',p+dx,q+dz,base+y,base+y+h,w,d,-.105,c);
    block(0,0,-65,528,620,1335,0xd4baa1);
    for(let k=0;k<4;k++){
      block(-90,325,100+k*298,181,20,172,0x456961);
      block(0,360,85+k*298,492,117,19,0xe0d9c4);
      block(0,408,169+k*298,492,14,14,0xf4efe3);
      for(let j=0;j<8;j++)block(-211+j*60,408,101+k*298,11,11,68,0xe7e1d2);
    }
    for(let j=0;j<4;j++)block(0,0,1270+27*j,550-100*j,650-95*j,28,0xa45339);
  }
  return kit;
}
