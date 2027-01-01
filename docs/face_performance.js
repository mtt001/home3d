import { taskLook, watchSide, plantSide, stoveSide, readerSide } from './life_feed_gaze.js';
import {expressionClock} from './face_context.js';
import {makePortrait} from './avatar_face.js';

// Extend the existing sparse portrait range. All offsets are relative to the
// fresh portrait pass, never to the previous frame.
export function facePerformance(T,mesh,fit,grain,surface){
  const step=makePortrait(T,mesh,fit,grain);
  if(!step || !grain)return step;
  const pos=mesh.geometry.attributes.position;
  const matrix=new T.Matrix4().copy(mesh.matrixWorld).invert().multiply(fit.matrixWorld);
  const inv=matrix.clone().invert(), m=matrix.elements, point=new T.Vector3();
  const cards=[], advance=expressionClock();
  const enabled=!new URLSearchParams(globalThis.location?.search).has('stillFace');
  const lids=mesh.userData.parts.some(p=>p.name==='outfit-lower-lid');
  let previous=0;
  for(const part of mesh.userData.parts){
    const name=part.name.slice(7);
    if(!['eyelid','eye-glint','eye-white','almond-eye','smile','lip','brow','mouth-opening'].includes(name))continue;
    for(let j=0;j<part.vertexCount;j++){
      const i=part.vertexStart+j;
      point.fromBufferAttribute(pos,i).applyMatrix4(inv);
      const x=Math.abs(point.x);
      const rest=name==='mouth-opening' ? [pos.getX(i),pos.getY(i),pos.getZ(i)] : null;
      cards.push({i,name,rest,x,signed:point.x,y:point.y,v:Math.floor(j/19)/4,
        arc:name==='eyelid' ? Math.sin(Math.PI*Math.floor(j/4)/(part.vertexCount/4-1)) : 0,
        edge:Math.max(0,1-((x-.202)/.079)**2),row:j%4});
    }
  }
  return (dt,play,effort,dogYaw,idle,turn,life,distance,pose,night,carryLook=0)=>{
    const watching=enabled && taskLook(life);
    const context=enabled ? advance(dt,life,distance,effort,pose,watching ? 0 : idle,play,night) : null;
    const state=step(dt,play,pose && context ? context.effort : effort,dogYaw,idle,turn,life);
    // Eyes a little lower on the carried dog.
    if(dt>0)state.down+=.004*Math.max(0,Math.min(1,carryLook));
    if(!(dt>0))return state;
    const side=life?.id==='read' ? readerSide : life?.id==='pad' ? ()=>.5 : life?.id==='cook' ? stoveSide : life?.id==='balcony' ? plantSide : watchSide;
    const glance=life?.readerGlance??0;
    const horizontal=watching ? side(life.t+.12) : 0;
    const targetX=.008*(1-2*(horizontal+(1-horizontal)*glance));
    // The scanned head draws its own eyes from this, at any distance.
    state.watch=watching;state.scan=targetX;
    const w=grain.value;
    state.context=context;
    if(!w && !previous)return state;
    previous=w;
    const smile=context?.smile||0, focus=context?.focus||0, yawn=context?.yawn||0;
    const effortFace=context ? state.strain : 0;
    const parting=Math.min(1,yawn+.17*effortFace);
    const blink=state.blink, close=(1-blink)*Math.min(1,.15*smile+.25*focus+.93*yawn+.21*effortFace);
    const shut=blink+close;
    for(const p of cards){
      let dx=0,dy=0,dz=0;
      if(p.name==='mouth-opening'){
        if(!w || parting<.0001){pos.setXYZ(p.i,...p.rest);continue;}
        const x=p.signed, arc=Math.sqrt(Math.max(0,1-(x/.091)**2));
        const y=-.229+(.026-.107*p.v)*arc*parting*w;
        point.set(x,y,surface(x,y)-.018+Math.min(1,parting*w*12)*.024).applyMatrix4(matrix);
        pos.setXYZ(p.i,point.x,point.y,point.z);
        continue;
      }
      if(p.name==='eyelid'){
        dy=p.edge*(blink*(p.row===3 ? .032 : -.009)-(p.row===3 ? 0 : .041*close));
        dz=.007*p.edge*shut;
        if(lids){
          // Align both arcs at closure, including the inner and outer corners.
          if(p.row!==3)dy+=.041*(p.edge-p.arc)*shut;
          dz-=.007*p.edge*shut;
        }
      }else if(p.name==='eye-glint'||p.name==='almond-eye'||p.name==='eye-white'){
        const iris=p.name!=='eye-white';
        dx=iris ? (context?.look||0)*(1-blink-close) : 0;
        dy=(.145-p.y)*close-(iris ? .006*focus*(1-blink-close) : 0);
        if(iris && watching){
          dx+=(targetX-state.gaze-(context?.look||0))*watching*(1-shut);
          dy-=(.011-state.down)*watching*(1-shut);
        }
        dz=-.024*shut**2-dx*Math.sign(p.signed)*.49;
        if(lids){
          // The upper lid travels down, the lower margin stays put. Preserve
          // globe volume until the lash covers it, then recess the catchlight.
          dy+=-.016*shut+(p.y-.129)*shut*(1-shut)*.65;
          dz+=.022*blink-.016*shut**2;
          if(p.name==='eye-glint')dz-=.015*shut;
        }
      }else if(p.name==='brow'){
        dy=.01*smile-.018*focus+.022*yawn-.023*effortFace*Math.max(0,1-p.x/.27);
      }else{
        const corner=(p.x/.156)**2;
        const rim=Math.sqrt(Math.max(0,1-(p.x/.091)**2));
        dy=p.name==='lip' ? -.069*parting*rim+.006*smile :
          (.034*smile-.022*focus-.028*yawn)*corner+.025*parting*rim;
        // Follow the sculpt rather than lifting the lip away from the profile.
        dz=surface(p.signed,p.y+dy)-surface(p.signed,p.y);
      }
      const i=p.i;
      pos.setXYZ(i,pos.getX(i)+w*(m[0]*dx+m[4]*dy+m[8]*dz),
        pos.getY(i)+w*(m[1]*dx+m[5]*dy+m[9]*dz),pos.getZ(i)+w*(m[2]*dx+m[6]*dy+m[10]*dz));
    }
    return state;
  };
}
