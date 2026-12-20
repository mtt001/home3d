// Fit head, feet and both dogs in perspective, scoring projected separation and thirds.
export function portrait(T,camera,people,penalty=()=>0){
  const aim=new T.Box3().setFromPoints(people).getCenter(new T.Vector3());
  const probe=camera.clone(), tan=Math.tan(camera.fov*Math.PI/360)/camera.zoom;
  let best;
  for(const pitch of [.42,.68,.95])for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    const axis=new T.Vector3(Math.sin(a)*Math.cos(pitch),Math.sin(pitch),Math.cos(a)*Math.cos(pitch));
    probe.position.copy(aim);probe.lookAt(aim.clone().sub(axis));probe.updateMatrixWorld();
    let distance=180;
    for(const p of people){
      const q=probe.worldToLocal(p.clone());
      distance=Math.max(distance,q.z+Math.max((Math.abs(q.x)+35)/camera.aspect,Math.abs(q.y)+27)/(.85*tan));
    }
    const eye=aim.clone().addScaledVector(axis,distance);
    probe.position.copy(eye);probe.updateMatrixWorld();
    const [head,feet,...dogs]=people.map(p=>p.clone().project(probe));
    const line=new T.Line3(feet.setZ(0),head.setZ(0));
    const gap=Math.min(dogs[0].setZ(0).distanceTo(dogs[1].setZ(0)),
      ...dogs.map(p=>line.closestPointToPoint(p,true,new T.Vector3()).distanceTo(p)));
    const margin=Math.max(...dogs.map(p=>Math.max(0,-p.y-.46)));
    const score=Math.min(.48,gap)*4-Math.abs(Math.abs(head.x)-1/3)-pitch*.32-distance/2500
      -margin*1.7-penalty(eye);
    if(!best||score>best.score)best={eye,aim,score};
  }
  return best;
}

export function tour(T,cx,cy){
  const curve=points=>new T.CatmullRomCurve3(points.map(([x,h,z])=>new T.Vector3(x-cx,h,z-cy)));
  // Move from the entrance through the dining area and hall to the tatami, then the lounge.
  const eye=curve([[902,159,586],[807,152,495],[691,147,430],[551,146,410],[421,143,419],
    [404,134,335],[454,121,262],[508,137,342],[546,155,418],[678,150,412],[755,122,323],[739,107,233]]);
  const aim=curve([[696,114,441],[558,123,477],[414,99,443],[303,116,421],[421,85,262],
    [480,77,114],[540,81,181],[669,106,336],[768,95,349],[799,78,212],[804,64,114],[776,91,13]]);
  const titles=['回家 · Coming home','餐廳 · Dining room','走道 · The hall','和室 · Tatami room','午後 · Afternoon light','客廳 · Living room'];
  return seconds=>{
    const t=Math.min(1,Math.max(0,seconds/45)),u=t-Math.sin(2*Math.PI*t)*.065;
    const phase=t*titles.length;
    return {eye:eye.getPointAt(u),aim:aim.getPointAt(u),title:titles[Math.min(5,Math.floor(phase))],
      alpha:Math.min(1,Math.min(phase%1,1-phase%1)*8)};
  };
}
