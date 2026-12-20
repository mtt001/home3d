import {modelBuilder} from '../world/mobility_geometry.js';
import {fadeObstruction} from '../world/walk_fade.js';

// One atlas for both approaches. The five red frames count down to the
// same instant as signalStep. Green remains lit while the party clears.
const W=128,H=192,steps=12;
export function signalFrame(signal){
  return signal.green?5+Math.floor(signal.clock*steps)%steps:signal.seconds-1;
}

function drawFace(c,frame){
  const walk=frame>=5,phase=(frame-5)*2*Math.PI/steps;
  c.fillStyle='#071416';c.fillRect(0,0,W,H);
  const ink=walk?'#48ff9b':'#ff493d';
  c.fillStyle=c.strokeStyle=ink;
  c.lineWidth=12;c.lineCap=c.lineJoin='round';
  c.shadowBlur=9;c.shadowColor=ink;
  function stroke(...xy){
    c.beginPath();c.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
    c.stroke();
  }
  function dot(x,y,r){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();}
  if(!walk){
    // Seven segments, no font dependencies.
    const lines=[[46,14,82,14],[85,18,85,38],[85,47,85,67],[46,71,82,71],
      [43,47,43,67],[43,18,43,38],[46,42,82,42]];
    for(const i of ['12','01643','01623','5612','05623'][frame])stroke(...lines[i]);
    dot(64,96,11);
    stroke(38,137,43,115,85,115,90,137);
    stroke(54,115,54,176);stroke(74,115,74,176);stroke(54,141,74,141);
  }else{
    const swing=Math.sin(phase),bob=4*Math.cos(2*phase);
    c.translate(0,bob);
    dot(76,35,15);
    c.lineWidth=19;stroke(69,62,58,102);
    c.lineWidth=13;
    for(const side of [-1,1]){
      const a=side*swing;
      stroke(66,65,64-24*a,84,74-39*a,97-12*a);
      stroke(58,104,64+22*a,133,58+41*a,161-14*Math.max(0,-side*Math.cos(phase)));
    }
  }
}

function faces(T){
  const canvas=globalThis.document?.createElement('canvas');
  if(!canvas)return null;
  canvas.width=4*W;canvas.height=5*H;
  const c=canvas.getContext('2d');
  if(!c)return null;
  for(let i=0;i<5+steps;i++){
    c.save();c.translate(i%4*W,Math.floor(i/4)*H);
    c.beginPath();c.rect(0,0,W,H);c.clip();
    drawFace(c,i);c.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.repeat.set(.25,.2);
  return map;
}

export function crossingSignal(T,ground){
  const root=new T.Group(),b=modelBuilder(T);
  root.name='Pedestrian signals';root.visible=false;
  const metal=0x38484b;
  b.round(0,.9,0,.046,.056,1.8,metal);
  b.round(0,.14,0,.098,.13,.28,0x53615f);
  b.box(0,2.04,0,.55,.82,.21,metal);
  b.box(0,2.04,.11,.51,.78,.04,0x101b20);
  b.box(0,2.45,.09,.59,.035,.45,metal);
  for(const s of [-1,1])b.box(s*.262,2.04,.19,.025,.79,.15,metal);
  const cases=new T.InstancedMesh(b.finish(),fadeObstruction(new T.MeshLambertMaterial({vertexColors:true})),2);
  let map;
  try{map=faces(T);}catch{map=null;}
  const face=map?new T.PlaneGeometry(.48,.72):new T.CircleGeometry(.17,16);
  face.translate(0,2.04,.133);
  const lights=new T.InstancedMesh(face,new T.MeshBasicMaterial({map}),2);
  root.add(cases,lights);
  const pose=new T.Object3D();
  let current=null;
  function update(signal,route){
    root.visible=!!signal.zone;
    if(!root.visible)return;
    if(current!==signal.zone){
      current=signal.zone;
      const a=route.sample(current.at),b=route.sample(current.end);
      const yaw=Math.atan2(a.x-b.x,a.z-b.z);
      for(let i=0;i<2;i++){
        const q=i?a:b,angle=yaw+i*Math.PI;
        const x=q.x+Math.cos(angle)*1.55,z=q.z-Math.sin(angle)*1.55;
        pose.position.set(x,ground(x,z),z);pose.rotation.y=angle;pose.updateMatrix();
        cases.setMatrixAt(i,pose.matrix);lights.setMatrixAt(i,pose.matrix);
      }
      for(const mesh of [cases,lights]){
        mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
      }
    }
    if(map){
      const i=signalFrame(signal);
      map.offset.set(i%4/4,(4-Math.floor(i/4))/5);
    }else lights.material.color.setHex(signal.green?0x35ff98:0xff503c);
  }
  return {root,update};
}
