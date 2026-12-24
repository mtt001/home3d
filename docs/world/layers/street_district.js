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
        kit.blob('front',p,y+467,q,427,279,355,k%2?0x385b3e:0x46623d,true);
      }
    }
  }
  // West side of the gate lane. Inferred courtyard screen and paved returns
  // between the mapped corner block and the existing wooden sliding gate.
  const west=(x,z,w,d,h,H,color)=>{
    const [u,v]=t.worldToPlan(x,z),g=t.gradeCm+100*(ground(x,z)-t.altitude);
    kit.rbox('front',u,v,g+h*100,g+H*100,w*100,d*100,0,color);
  };
  for(let j=0;j<14;j++){
    const z=-2.5+j;
    west(-16.24,z,1.75,1.005,-.18,.125,j%2?0xaaa89f:0xb1aca4);
    west(-17.14,z,.34,1.01,-.12,.54,0x777777);
    west(-17.14,z,.39,1.01,.54,.62,0xbdb8ad);
    west(-17.14,z,.075,1.01,1.68,1.74,0x353735);
    for(let k=-2;k<=2;k++)west(-17.14,z+k*.2,.07,.049,.62,1.69,0x3e4240);
    const [u,v]=t.worldToPlan(-17.64,z);
    kit.blob('front',u,t.gradeCm+100*(ground(-17.64,z)-t.altitude)+109,v,46,79+(j%4)*13,69,j%2?0x445e37:0x577245);
  }
  for(const z of [-10.82,-7.98]){
    west(-14.51,z,.58,.36,-.16,2.59,0x5c5650);
    west(-14.51,z,.63,.41,.08,.41,0x393a39);
    west(-14.51,z,.64,.42,2.52,2.71,0x363739);
    west(-15.78,z,2.14,.23,-.1,2.53,0x60554f);
  }
  west(-15.31,-9.4,3.08,3.47,2.64,2.75,0x3a3a3b);
  west(-13.94,-9.4,.05,3.37,2.645,2.69,0x918678);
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
