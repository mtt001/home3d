// Use the brain's bidirectional clearance grid. No toy is added to the layout.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function scentTrail(brain,id,requested,random=Math.random){
  const dog=brain.poses.find(d=>d.id===id);
  if(!dog)return null;
  function reachable(point){
    const q=brain.playPoint(point);
    if(!q||distance(q,point)>14.2)return null;
    const path=brain.findDogPath(id,q);
    return path.length&&distance(path.at(-1),q)<15?q:null;
  }
  const destination=requested&&reachable(requested);
  if(requested&&!destination)return null;
  const candidates=[];
  for(let n=0;n<32&&candidates.length<5;n++){
    const p=reachable({x:650+random()*254,y:83+random()*272});
    if(p&&distance(p,dog)>48&&(!destination||distance(p,destination)>48)&&candidates.every(q=>distance(p,q)>48))candidates.push(p);
  }
  const goal=destination||candidates.pop();
  if(!goal)return null;
  return [...candidates.slice(0,2),goal];
}

// Capture a single deliberate tap before camera, move-to-floor or furniture handlers.
export function placeToy(T,view,cx,cy,accept,cancel,groups){
  const canvas=view.controls.domElement,ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0);
  const abort=new AbortController(),opts={capture:true,signal:abort.signal};
  let start;
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel']){
    canvas.addEventListener(type,e=>{
      e.preventDefault();e.stopImmediatePropagation();
      if(type==='pointercancel'){abort.abort();cancel();return}
      if(type==='pointerdown'){start=e;canvas.setPointerCapture(e.pointerId);return}
      if(type!=='pointerup'||!start||start.pointerId!==e.pointerId)return;
      if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>10){start=null;return}
      const r=canvas.getBoundingClientRect(),v=new T.Vector3();
      ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},view.camera);
      abort.abort();
      if(!ray.ray.intersectPlane(floor,v)){cancel();return}
      const hit=ray.intersectObjects([...groups.values()].filter(g=>g.visible),true)[0];
      if(hit&&hit.distance<ray.ray.origin.distanceTo(v)-2){cancel();return}
      accept({x:v.x+cx,y:v.z+cy});
    },opts);
  }
  return ()=>abort.abort();
}
