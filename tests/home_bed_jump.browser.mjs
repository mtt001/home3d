import {runHomeJumps} from '../tools/home_jumps.mjs';
import {drawnFeet,bedKneeDepth} from '../tools/home_jump_fixture.mjs';

export async function checkBedLanding(D) {
  const M=await (await fetch('/docs/model.json')).json();
  const bed=M.furniture.find(f=>f.id==='和室-4');
  const local={...bed,x:bed.x-D.cx,y:bed.y-D.cy};
  let soles,depth,planted=-Infinity,lowest=Infinity,knee=-Infinity,n=0,air=-Infinity,stillAir=-Infinity,slide=0,previous,airAt;
  const contacts=[null,null];let contactSlip=0,stillSlip=0,contactAt,stillAt;
  await runHomeJumps(D,{commands:['整理床鋪'],frames:2600,onFrame:({cur})=>{
    if(!soles){
      soles=drawnFeet(D.THREE,{root:D.fpv.avatarRoot},[cur.bones.footl,cur.bones.footr]);
      depth=['lowerlegl','lowerlegr'].map(k=>bedKneeDepth(D.THREE,cur.bones[k],local));
    }
    if(cur.activity!=='bed')return;
    if(cur.t>=.4&&cur.t<=1.2||cur.t>=9.1&&cur.t<=10.3){
      const h=soles(),p=cur.feet;
      if(previous&&cur.t-previous.t>=.03)contacts.fill(null);
      if(Math.min(...h)>air){air=Math.min(...h);airAt={t:cur.t,h,walking:!!D.fpv.walkPath};}
      if(!D.fpv.walkPath)stillAir=Math.max(stillAir,Math.min(...h));
      for(let j=0;j<2;j++){
        const old=contacts[j],point=old&&soles.point(j,old.index);
        if(old&&point.y<.5){
          const slip=Math.hypot(point.x-old.point.x,point.z-old.point.z);
          if(!D.fpv.walkPath&&slip>stillSlip){
            stillSlip=slip;stillAt={from:old.t,t:cur.t,foot:j,height:point.y,fromWalking:old.walking};
          }
          if(slip>contactSlip){contactSlip=slip;contactAt={t:cur.t,foot:j,walking:!!D.fpv.walkPath};}
        }else{
          const contact=soles.contact(j);
          contacts[j]=contact.point.y<.5?{...contact,t:cur.t,walking:!!D.fpv.walkPath}:null;
        }
      }
      for(let j=0;j<2;j++){
        if(h[j]>=.5)contacts[j]=null;
      }
      if(previous&&cur.t-previous.t<.03)for(let j=0;j<2;j++)
        if(h[j]<.5&&previous.h[j]<.5)
          slide=Math.max(slide,Math.hypot(p[j].x-previous.p[j].x,p[j].z-previous.p[j].z));
      previous={h,p,t:cur.t};
    }
    if(Math.abs(cur.t-10.2)>.05)return;
    const h=soles();n++;
    planted=Math.max(planted,Math.min(...h));
    lowest=Math.min(lowest,...h);knee=Math.max(knee,...depth.map(fn=>fn()));
  },stop:({cur})=>cur.activity==='bed'&&cur.t>10.3});
  const result={n,planted,lowest,knee,air,airAt,stillAir,slide,contactSlip,stillSlip,contactAt,stillAt};
  if(n<4||planted>1||lowest<-.8||knee> -5||stillAir>1||slide>1)
    throw Error('Bed landing: '+JSON.stringify(result));
  return result;
}
