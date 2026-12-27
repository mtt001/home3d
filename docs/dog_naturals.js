import {jawWeight,jawPoint,ballFaceX,ballSideZ,JAW_COS,JAW_SIN} from './dog_jaw.js';
// Timings in seconds. Keep the navigation anchor fixed on a tight nesting turn.
export const idleClips = {
  sniff:['sniff',2.6], lick:['stand',1.8],
  shake:['stand',1.6], scratch:['sit',3.1], stretch:['stretch',2.4],
  backStretch:['stand',3], yawn:['stand',2.4], belly:['down',6], nest:['stand',15], groom:['stand',5]
};
// Not one of the rota: only when he is near (dog_life.js).
export const gazeClip=['sit',7];   // the turn, then about four seconds of looking
export function chooseIdle(a){
  const sequence=a.index
    ? ['yawn','nest','scratch','backStretch','stretch','shake','nest','belly','lick','sniff']
    : ['shake','sniff','stretch','belly','lick','scratch','backStretch','nest','yawn','groom','sniff'];
  a.idleIndex=((a.idleIndex??-1)+1)%sequence.length;
  return sequence[a.idleIndex];
}
export function nesting(t){
  const u=Math.min(1,Math.max(0,t/6));
  return 4*Math.PI*u*u*(3-2*u);
}
export function expression(sara){
  let listen=0, confidence=0, tilt=0, roll=0, reach=0;
  return (dt,pose)=>{
    const t=pose.actionTime||0;
    if(pose.sound||pose.ownerTalking)listen=1.45;
    listen=Math.max(0,listen-dt);
    const follow=1-Math.exp(-dt*6);
    const mood=pose.mood==='unsure'?-1:pose.mood==='happy'||pose.playMood==='pet'?1:
      listen?(sara?-.78:.75):pose.activity==='street'?(sara?-.4:.62):0;
    confidence+=(mood-confidence)*follow;
    tilt+=((listen||pose.consider?(sara?-.4:.27):0)-tilt)*follow;
    const envelope=(start,end,ramp)=>{
      const u=Math.max(0,Math.min(1,(t-start)/ramp,(end-t)/ramp));
      return u*u*(3-2*u);
    };
    const target=pose.activity==='belly'?envelope(.85,5.7,1.45):0;
    roll+=Math.max(-dt,Math.min(dt,target-roll));
    reach+=((pose.activity==='scratch'?envelope(.48,3,.55):0)-reach)*(1-Math.exp(-dt*14));
    return {confidence,tilt,roll,reach};
  };
}

// A standing dog is never quite still: weight from leg to leg, a look round, a short sniff, an ear.
// Irregular timing, and each dog draws its own numbers. One record, filled in place every frame.
export function standing(sara){
  let dice=sara?91733:40127,shift=sara?2.6:1.1,look=sara?1.7:3.4,sniffAt=sara?13:8,flick=sara?4.2:2.3,sniff=-1,side=sara?1:-1,looks=0,way=side;
  const roll=()=>(dice=dice*48271%2147483647)/2147483647;
  const aim={x:0,z:0,yaw:0,pitch:0,mate:0},out={x:0,z:0,roll:0,yaw:0,pitch:0,mate:0,sniff:0,flick:0};
  const mid={x:0,z:0,yaw:0,pitch:0,mate:0};
  return (dt,free,quiet)=>{
    out.flick=0;
    if(!free)sniff=-1;
    else{
      if((shift-=dt)<=0){
        shift=2.6+roll()*4;side=roll()<.75?-side:side;
        aim.x=(roll()-.5)*2.6;aim.z=side*(.6+roll()*.9);
      }
      if((look-=dt)<=0){
        look=1.8+roll()*4.5;
        const kind=looks++<2?.4:roll();   // first one way, then the other
        aim.mate=kind<.25?1:0;
        aim.yaw=kind<.25||kind>.62?0:(way=-way)*(.3+roll()*.35);
        aim.pitch=aim.yaw||aim.mate?(roll()-.35)*.2:0;
      }
      if((flick-=dt)<=0){flick=2.5+roll()*6;out.flick=roll()<.5?-1:1;}
      if(sniff<0&&(sniffAt-=dt)<=0&&!quiet)sniff=0;
      if(sniff>=0&&(sniff+=dt)>1.5){sniff=-1;sniffAt=9+roll()*14;}
    }
    const k=1-Math.exp(-dt*4);
    for(const key in mid){mid[key]+=(aim[key]-mid[key])*k;out[key]+=(mid[key]-out[key])*k;}
    out.roll=-out.z*.022;
    out.sniff=sniff<0?0:Math.sin(Math.PI*sniff/1.5)**2;
    return out;
  };
}

// Sculpt ears share the skull mesh. Weight only the outer folds, in author cm.
export function sculptFace(mesh,sara){
  const g=mesh.geometry=mesh.geometry.clone(),p=g.attributes.position;
  const rest=p.array.slice(),folds=[],jaw=[],gripJaw=[],ballRim=[],eyes=[],tongue=[];
  const lipStart=Number.isInteger(mesh.userData.mouthSample)?mesh.userData.mouthSample-83:-1;
  // Local centres in the two authored sculpts. Select the dark shells and
  // both glints by pigment too, leaving the surrounding markings untouched.
  const eyeY=sara?6.93:5.15,c=g.attributes.color;
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],y=rest[i+1],z=Math.abs(rest[i+2]);
    // The replacement lip strip has its own jaw deformation.
    if(lipStart>=0&&i/3>=lipStart&&i/3<lipStart+165)continue;
    if(c&&x>8&&x<12&&z>2.5&&z<6.1&&Math.abs(y-eyeY)<1.4){
      const r=c.getX(i/3),b=c.getZ(i/3);
      const glint=r>.95&&b>.86||Math.abs(r-.597)<.01&&Math.abs(b-.753)<.01;
      if(glint||r<.14&&b<.04)eyes.push([i,glint]);
    }
    if(z>7&&x<8)folds.push([i,Math.min(1,(z-7)/3)]);
    if(x>13&&y<1&&c&&c.getX(i/3)>.25&&c.getY(i/3)<c.getX(i/3)*.55&&c.getZ(i/3)>c.getY(i/3)*1.15)tongue.push([i,y<0?Math.min(1,(x-9)/5)*Math.min(1,-y/3):0]);
    if(x>9&&y<0)jaw.push([i,Math.min(1,(x-9)/5)*Math.min(1,-y/3)]);
    const grip=jawWeight(x,y,sara);
    if(grip>0)gripJaw.push([i,grip]);
    if(x>13&&y>-5&&y<0&&z<4)ballRim.push(i);
  }
  let last=0,open=0,lid=0,closed=0,shown=-1,held=0;
  // `shut` closes the mouth: the jaw comes up (asleep, or nose to the floor). `out` shows the tongue, warm
  // or just after play: short and soft, curving down inside the lower lip line. Otherwise it stays in.
  return (ear,yawn,blink=0,shut=0,out=0,grip=0)=>{
    if(lid!==blink){
      lid=blink;
      for(const [i,glint] of eyes){
        const seam=eyeY+.13*(Math.abs(rest[i+2])-4);
        p.array[i]=rest[i]-blink*(glint?1.23:.28);
        p.array[i+1]=rest[i+1]+(seam-rest[i+1])*blink*.96;
      }
      p.needsUpdate=true;
    }
    if(Math.abs(ear-last)+Math.abs(yawn-open)+Math.abs(shut-closed)+Math.abs(out-shown)+Math.abs(grip-held)<.012)return;
    last=ear;open=yawn;closed=shut;shown=out;held=grip;
    for(const [i,w] of folds){p.array[i]=rest[i]+ear*w*1.8;p.array[i+1]=rest[i+1]+ear*w;}
    for(const i of ballRim){p.array[i]=rest[i];p.array[i+2]=rest[i+2];}
    for(const [i] of gripJaw){p.array[i]=rest[i];p.array[i+1]=rest[i+1];}
    for(const [i,w] of jaw)p.array[i+1]=rest[i+1]-2*w*(yawn-.45*shut);
    for(const [i,w] of gripJaw){
      if(!grip)break;
      const x=rest[i],y=p.array[i+1];
      const [nx,ny]=jawPoint(x,y,w*grip,JAW_COS,JAW_SIN);
      const limit=rest[i+1]<-3.5?ballFaceX(ny,p.array[i+2]):Infinity;
      p.array[i]=nx+Math.min(0,limit-nx)*grip;p.array[i+1]=ny;
    }
    for(const [i,w] of tongue){
      const t=out*(1-shut),x=Math.min(rest[i],17.4),curve=.6+1.6*(Math.max(0,x-14.5)/3)**2;
      p.array[i]=11.5+(x-11.5)*t;
      p.array[i+1]=(sara?.1:-1.6)*(1-t)+(rest[i+1]-2*w*yawn-curve)*t;
      p.array[i+2]=rest[i+2]*(.2+.7*t);
    }
    for(const i of ballRim)if(grip){
      const y=p.array[i+1],limit=ballFaceX(y,p.array[i+2]);
      if(y< -1&&p.array[i]>limit)p.array[i]+=(limit-p.array[i])*grip;
      p.array[i+2]=ballSideZ(p.array[i],y,rest[i+2],grip);
    }
    p.needsUpdate=true;
  };
}

// Shade short, tapered fins in object space at grazing angles. Both sides
// of the fibre use the existing fragment, keeping the 14k triangle budget.
export function coat(mesh){
  const mat=mesh.material;
  if(!mat?.isMeshStandardMaterial||!mesh.geometry.attributes.normal)return;
  mesh.material=mat.clone();
  const dressed=mat.onBeforeCompile;
  mesh.material.onBeforeCompile=s=>{
    dressed(s);
    const varying='varying vec3 dogLocal;\n';
    s.vertexShader=varying+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndogLocal=position;');
    s.fragmentShader=varying+s.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
      vec2 uvFur=vec2(dogLocal.x*.9,dogLocal.y*4.0+dogLocal.z*3.2+dogLocal.x*.6);
      float fibre=fract(sin(dot(floor(uvFur),vec2(12.9,4.6)))*412.6);
      float fin=(1.0-fract(uvFur.x))*smoothstep(.28,.5,abs(fract(uvFur.y)-.5));
      float fade=1.0-smoothstep(.4,1.6,fwidth(uvFur.y));
      outgoingLight+=vec3(.16,.14,.11)*rim*rim*(.24+diffuseColor.rgb)
        *(1.0+fade*(fin*fibre-.1));
      #include <opaque_fragment>`);
  };
}
