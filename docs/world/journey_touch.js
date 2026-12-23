// Touch gestures are scoped to the journey canvas. Coordinates are CSS pixels.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// One finger or the mouse drags the camera round the owner: yaw is free, the lens elevation stays within 10..80 degrees. The user's
// offset is kept (relative to the owner's heading, since it is applied to the automatic camera) until orbit reset.
export const ORBIT_MIN_ELEVATION=10*Math.PI/180,ORBIT_MAX_ELEVATION=85*Math.PI/180;
export function createJourneyGestures(onPinch=null,onTake=null){
  const pointers=new Map();
  let yaw=0,pitch=0,zoom=1,release=-Infinity,dragged=false,pinch=false;
  function span(){
    const [a,b]=[...pointers.values()];
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
  }
  return {
    down(id,x,y,now){
      if(!pointers.size){
        dragged=false;pinch=false;
        // Adopt the live azimuth on contact, before even the first drag.
        yaw+=onTake?.()||0;
      }
      pointers.set(id,{x,y,startX:x,startY:y,at:now});
      if(pointers.size>1)pinch=true;
    },
    move(id,x,y){
      const p=pointers.get(id);if(!p)return;
      const oldSpan=span(),dx=x-p.x,dy=y-p.y;
      p.x=x;p.y=y;
      if(Math.hypot(x-p.startX,y-p.startY)>8)dragged=true;
      if(pointers.size>1){
        const next=span();if(oldSpan>1&&next>1){zoom=clamp(zoom*oldSpan/next,.65,2);onPinch?.(oldSpan/next);}
      }else if(dragged){yaw+=dx*.006;pitch=clamp(pitch+dy*.005,-1.4,1.4);}
    },
    up(id,now,cancel=false){
      const p=pointers.get(id);if(!p)return false;
      const tap=!cancel&&!dragged&&!pinch&&now-p.at<350;
      pointers.delete(id);if(!pointers.size)release=now;
      return tap;
    },
    view(){return {yaw,pitch,zoom};},
    has:id=>pointers.has(id),
    reset(){pointers.clear();yaw=0;pitch=0;zoom=1;release=-Infinity;},
    // Back to the automatic camera (the ⟲ button).
    resetOrbit(){yaw=0;pitch=0;},
    get touching(){return pointers.size>0;},
    get orbited(){return yaw!==0||pitch!==0;},
    settle(){}
  };
}
export function touchFollowView(view,{yaw,zoom,pitch=0}){
  const {camera,target}=view,dx=camera[0]-target[0],dz=camera[2]-target[2];
  const c=Math.cos(yaw),s=Math.sin(yaw);
  let ox=(dx*c-dz*s)*zoom,oy=(camera[1]-target[1])*zoom,oz=(dx*s+dz*c)*zoom;
  if(pitch!==0){
    // Tilt about the owner: same distance, elevation = automatic elevation + pitch, kept within 10..80 degrees.
    const h=Math.hypot(ox,oz),R=Math.hypot(h,oy),e=clamp(Math.atan2(oy,h)+pitch,ORBIT_MIN_ELEVATION,ORBIT_MAX_ELEVATION);
    if(h>1e-6){const k=R*Math.cos(e)/h;ox*=k;oz*=k;}else{ox=R*Math.cos(e);}
    oy=R*Math.sin(e);
  }
  return {target,camera:[target[0]+ox,target[1]+oy,target[2]+oz]};
}
// onPinch(factor): spreading fingers gives factor<1 (zoom in). When given, the
// shared zoom controller owns distance, so the gesture no longer scales the view itself.
export function installJourneyTouch(canvas,isActive,toggle,onPinch=null,onTake=null){
  const gestures=createJourneyGestures(onPinch,onTake);let oldAction=null;
  const handle=e=>{
    const touch=e.pointerType==='touch';
    // Touch, a pen and the mouse's main button orbit; a tap pauses only for touch and pen (a mouse click never did).
    if(!isActive()||(!touch&&e.pointerType!=='pen'&&e.pointerType!=='mouse'))return;
    if(e.pointerType==='mouse'&&e.type==='pointerdown'&&e.button!==0)return;
    if(e.pointerType==='mouse'&&e.type!=='pointerdown'&&!gestures.has(e.pointerId))return;
    e.preventDefault();e.stopImmediatePropagation();
    const now=performance.now();
    if(e.type==='pointerdown'){
      canvas.setPointerCapture(e.pointerId);gestures.down(e.pointerId,e.clientX,e.clientY,now);
    }else if(e.type==='pointermove')gestures.move(e.pointerId,e.clientX,e.clientY);
    else if(gestures.up(e.pointerId,now,e.type==='pointercancel')&&touch)toggle();
  };
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])canvas.addEventListener(type,handle,true);
  return {
    enable(){oldAction=canvas.style.touchAction;canvas.style.touchAction='none';},
    disable(){canvas.style.touchAction=oldAction??'';gestures.reset();oldAction=null;},
    apply(view,now){const g=gestures.view(now);
      return touchFollowView(view,onPinch?{yaw:g.yaw,pitch:g.pitch,zoom:1}:g);},
    resetOrbit(){gestures.resetOrbit();},
    get offset(){return gestures.view();},
    get touching(){return gestures.touching;},
    get orbited(){return gestures.orbited;}
  };
}
