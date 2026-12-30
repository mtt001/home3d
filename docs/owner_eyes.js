// Where his eyes point in the scanned head (owner's own iris travel: .022 to the side and .013 down
// look natural, more reads as a side-eye). The upper lids follow a look down.
const DOWN={read:1,pad:1,desk:.35,brew:.9,juice:.7,wash:.9,bowls:1,cook:.9,feed:1,fold:.9,eat:.7,phone:0};
export const EYE_SIDE=.022,EYE_DOWN=.013,LID=.2;

export function createEyes(){
  const out={x:0,y:0,lid:0};
  let down=0,work=0,following=0;
  // gaze, sink: what the face already aims at (head widths); look: small saccades; life: his activity;
  // away: he looks up from it, at a dog or the room. watch, scan: how far his eyes follow a page,
  // the dishes or the pan, and where they are on it.
  return (dt,gaze=0,sink=0,look=0,life=null,away=false,watch=0,scan=0)=>{
    const step=dt>0?Math.min(dt,.1):0,busy=life?Math.max(0,Math.min(1,life.weight??1)):0;
    // Busy with something he does not turn his eyes to the camera.
    if(!away)gaze+=(Math.max(-.003,Math.min(.003,gaze))-gaze)*busy;
    // Tiny idle saccades stay as they are; a real look at something travels further.
    const far=Math.sign(gaze)*Math.max(0,Math.abs(gaze)-.003);
    // On the television his eyes wander over the picture: the idle saccades, drawn out.
    const screen=life?.id==='tv'&&!away?1.3*busy:0;
    const aim=gaze*(1+screen)+2.1*far+look;
    following+=((away?0:Math.max(0,Math.min(1,watch||0)))-following)*(1-Math.exp(-step*25));
    out.x=EYE_SIDE*Math.tanh((aim+(1.4*scan-aim)*following)/EYE_SIDE);
    const task=(DOWN[life?.id]||0)*busy*(away?.25:1);
    const goal=Math.max(EYE_DOWN*task,Math.min(EYE_DOWN,sink*1.4)*(away?1:1-busy)),k=1-Math.exp(-step*10);
    down+=(goal-down)*k;
    // Only work lowers the lids: standing or training beside a dog he keeps them open.
    work+=(task-work)*k;
    out.y=-down;
    out.lid=LID*work;
    return out;
  };
}
