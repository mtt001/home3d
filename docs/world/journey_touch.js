// Touch gestures are scoped to the journey canvas. Coordinates are CSS pixels.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function createJourneyGestures(onPinch=null){
  const pointers=new Map();
  let yaw=0,zoom=1,release=-Infinity,dragged=false,pinch=false;
  function span(){
    const [a,b]=[...pointers.values()];
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
  }
  return {
    down(id,x,y,now){
      if(!pointers.size){dragged=false;pinch=false;}
      pointers.set(id,{x,y,startX:x,startY:y,at:now});
      if(pointers.size>1)pinch=true;
    },
    move(id,x,y){
      const p=pointers.get(id);if(!p)return;
      const oldSpan=span(),dx=x-p.x;
      p.x=x;p.y=y;
      if(Math.hypot(x-p.startX,y-p.startY)>8)dragged=true;
      if(pointers.size>1){
        const next=span();if(oldSpan>1&&next>1){zoom=clamp(zoom*oldSpan/next,.65,2);onPinch?.(oldSpan/next);}
      }else if(dragged)yaw+=dx*.006;
    },
    up(id,now,cancel=false){
      const p=pointers.get(id);if(!p)return false;
      const tap=!cancel&&!dragged&&!pinch&&now-p.at<350;
      pointers.delete(id);if(!pointers.size)release=now;
      return tap;
    },
    view(now){
      const decay=pointers.size?1:Math.max(0,Math.min(1,1-(now-release-2000)/600));
      return {yaw:yaw*decay,zoom};
    },
    reset(){pointers.clear();yaw=0;zoom=1;release=-Infinity;},
    // The orbit returns to its original angle after the idle period.
    settle(now){if(!pointers.size&&now-release>=2600)yaw=0;}
  };
}
export function touchFollowView(view,{yaw,zoom}){
  const {camera,target}=view,dx=camera[0]-target[0],dz=camera[2]-target[2];
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {target,camera:[target[0]+(dx*c-dz*s)*zoom,
    target[1]+(camera[1]-target[1])*zoom,target[2]+(dx*s+dz*c)*zoom]};
}
// onPinch(factor): spreading fingers gives factor<1 (zoom in). When given, the
// shared zoom controller owns distance, so the gesture no longer scales the view itself.
export function installJourneyTouch(canvas,isActive,toggle,onPinch=null){
  const gestures=createJourneyGestures(onPinch);let oldAction=null;
  const handle=e=>{
    if(!isActive()||e.pointerType!=='touch')return;
    e.preventDefault();e.stopImmediatePropagation();
    const now=performance.now();
    if(e.type==='pointerdown'){
      canvas.setPointerCapture(e.pointerId);gestures.down(e.pointerId,e.clientX,e.clientY,now);
    }else if(e.type==='pointermove')gestures.move(e.pointerId,e.clientX,e.clientY);
    else if(gestures.up(e.pointerId,now,e.type==='pointercancel'))toggle();
  };
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])canvas.addEventListener(type,handle,true);
  return {
    enable(){oldAction=canvas.style.touchAction;canvas.style.touchAction='none';},
    disable(){canvas.style.touchAction=oldAction??'';gestures.reset();oldAction=null;},
    apply(view,now){gestures.settle(now);const g=gestures.view(now);
      return touchFollowView(view,onPinch?{yaw:g.yaw,zoom:1}:g);}
  };
}
