// The kitchen slider stacks on the fixed panel. Match index.html panelSet:
// 104% panel width, 96% travel. Reserve shoulder and near-plane clearance
// on both sides while a guide crosses the track.
export function guidePassage(nav,model) {
  const door=model.openings.find(o=>o.type==='slide'&&o.style==='glass'&&o.name.startsWith('廚房'));
  if (!door) return {nav,eye:p=>p};
  const width=(door.x1-door.x0)/door.panels;
  const edge=door.x0+width*(1.5-.96+1.04/2);
  const mid=(edge+door.x1)/2;
  const safe={...nav,free(x,y){
    if (Math.abs(y-door.y0)<26 && x>door.x0-18 && x<door.x1+18 &&
        (x<edge+23 || x>door.x1-22)) return false;
    return nav.free(x,y);
  }};
  function eye(p) {
    const distance=Math.abs(p.y-door.y0);
    if (distance>=58 || p.x<edge || p.x>door.x1) return p;
    const t=Math.min(1,(58-distance)/40);
    const x=p.x+(mid-p.x)*t*t*(3-2*t);
    return safe.free(x,p.y)?{x,y:p.y}:p;
  }
  return {nav:safe,eye,edge};
}

// Preserve the player's input heading. Blend the temporary look direction
// back out after arrival or cancellation, including turns across ±pi.
export function guideAim() {
  let heading,tilt,weight=0;
  return (eye,dog,yaw,pitch,dt)=>{
    const k=1-Math.exp(-9*dt);
    const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));
    if (!weight) {heading=yaw;tilt=pitch;}
    weight+=((dog?1:0)-weight)*k;
    if (!dog && weight<.001) {weight=0;return null;}
    const x=dog?dog.x-eye.x:0,z=dog?dog.y-eye.y:0;
    const range=Math.hypot(x,z);
    const goal=dog?(range>14?Math.atan2(x,-z):heading):yaw;
    const down=dog?Math.atan2(42+(dog.elevation||0)-eye.height,Math.max(25,range)):pitch;
    heading+=delta(goal-heading)*k;
    tilt+=(down-tilt)*k;
    return {yaw:heading,pitch:tilt};
  };
}
