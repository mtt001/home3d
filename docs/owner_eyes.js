// Where his eyes point in the scanned head (owner's own iris travel: .022 to the side and .013 down
// look natural, more reads as a side-eye). The upper lids follow a look down.
const DOWN={read:1,pad:1,desk:.35,brew:.9,juice:.7,wash:.9,bowls:1,cook:.9,feed:1,fold:.9,eat:.7,phone:0};
export const EYE_SIDE=.022,EYE_DOWN=.013,LID=.2;

export function createEyes(){
  const out={x:0,y:0,lid:0};
  let down=0;
  // gaze, sink: what the face already aims at (head widths); look: small saccades; life: his activity;
  // away: he looks up from it, at a dog or the room. watch, scan: how far his eyes follow a page,
  // the screen or the pan, and where they are on it.
  return (dt,gaze=0,sink=0,look=0,life=null,away=false,watch=0,scan=0)=>{
    // Tiny idle saccades stay as they are; a real look at something travels further.
    const far=Math.sign(gaze)*Math.max(0,Math.abs(gaze)-.003);
    // On the television his eyes wander over the picture: the idle saccades, drawn out.
    const screen=life?.id==='tv'&&!away?1.3*Math.max(0,Math.min(1,life.weight??1)):0;
    const aim=gaze*(1+screen)+2.1*far+look,follow=away?0:Math.max(0,Math.min(1,watch||0));
    out.x=EYE_SIDE*Math.tanh((aim+(1.4*scan-aim)*follow)/EYE_SIDE);
    const busy=life?Math.max(0,Math.min(1,life.weight??1)):0;
    const task=(DOWN[life?.id]||0)*busy*(away?.25:1);
    const goal=Math.max(EYE_DOWN*task,Math.min(EYE_DOWN,sink*1.4)*(away?1:1-busy));
    if(dt>0)down+=(goal-down)*(1-Math.exp(-Math.min(dt,.1)*10));
    out.y=-down;
    out.lid=LID*down/EYE_DOWN;
    return out;
  };
}
