import {stepSplash} from './step_splash.js';

// Short-lived wet impressions on the actual lakeside paving. Both soles
// and all eight paws share a fixed pool, one draw and a two-cell mask.
function tread(T){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=128;
  const c=canvas.getContext('2d');
  if(!c)throw new Error('No tread canvas');
  c.fillStyle='#fff';
  function oval(x,y,rx,ry,a=0){
    c.beginPath();c.ellipse(x,y,rx,ry,a,0,Math.PI*2);c.fill();
  }
  oval(64,86,29,22);oval(48,94,18,14);oval(80,94,18,14);
  oval(26,55,12,18,-.45);oval(51,34,12,19,-.16);
  oval(77,34,12,19,.16);oval(102,55,12,18,.45);
  oval(192,39,48,34);oval(192,94,41,27);
  c.globalCompositeOperation='destination-out';
  for(let y=17;y<120;y+=13){
    c.beginPath();c.moveTo(139,y);c.lineTo(192,y+7);c.lineTo(245,y);
    c.lineWidth=3;c.stroke();
  }
  c.fillRect(189,12,6,103);
  return new T.CanvasTexture(canvas);
}

const limit=80;
export function rainTracks(T,scene,map=tread(T)){
  const geo=new T.BufferGeometry(),indices=[];
  const attr=n=>new T.BufferAttribute(new Float32Array(limit*4*n),n).setUsage(T.DynamicDrawUsage);
  const pos=attr(3),uv=attr(2),color=attr(4);
  color.array.fill(1);
  for(let i=0;i<limit*4;i+=4)indices.push(i,i+2,i+1,i,i+3,i+2);
  geo.setIndex(indices);geo.setAttribute('position',pos);geo.setAttribute('uv',uv);geo.setAttribute('color',color);
  const marks=new T.Mesh(geo,new T.MeshBasicMaterial({map,vertexColors:true,color:0x413831,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  marks.name='Rain tracks';marks.frustumCulled=false;marks.visible=false;scene.add(marks);
  const pool=Array.from({length:limit},()=>({age:10}));
  const feet=new Map(),ray=new T.Raycaster(),hits=[];
  ray.ray.direction.set(0,-1,0);ray.far=1;
  const heights=new Float32Array(4);
  let next=0,surface=null,splash=null;
  function contact(key,p,dx,dz,lift,shoe){
    let foot=feet.get(key);
    if(!foot){foot={down:true,x:p.x,z:p.z};feet.set(key,foot);}
    if(lift>.38)foot.down=false;
    if(lift>.22||foot.down)return;
    foot.down=true;
    if(Math.hypot(p.x-foot.x,p.z-foot.z)<(shoe ? .33:.15))return;
    foot.x=p.x;foot.z=p.z;
    const length=shoe ? .14:.047,width=shoe ? .066:.044;
    // Sample all four corners, rejecting prints that would cross onto turf.
    const start=next*4;
    // A hind paw often lands in a forepaw print. Keep the first mark
    // instead of darkening that patch of stone with stacked alpha.
    if(!shoe&&pool.some(m=>m.age<2&&!m.shoe&&(m.x-p.x)**2+(m.z-p.z)**2<.072**2))return;
    for(let j=0;j<4;j++){
      const along=j<2?-length:length,across=j===0||j===3?-width:width;
      ray.ray.origin.set(p.x+along*dx+across*dz,p.y+.45,p.z+along*dz-across*dx);
      hits.length=0;ray.intersectObject(surface,false,hits);
      if(!hits.length)return;
      heights[j]=hits[0].point.y+.004;
    }
    for(let j=0;j<4;j++){
      const along=j<2?-length:length,across=j===0||j===3?-width:width;
      pos.setXYZ(start+j,p.x+along*dx+across*dz,heights[j],p.z+along*dz-across*dx);
      uv.setXY(start+j,(shoe ? .5:0)+(across>0 ? .5:0),j<2?0:1);
    }
    if(surface.userData.poolAt){
      ray.ray.origin.set(p.x,p.y+.45,p.z);
      hits.length=0;ray.intersectObject(surface,false,hits);
      if(hits.length){
        const depth=surface.userData.poolAt(hits[0].uv);
        if(depth>=.45){
          splash??=stepSplash(T,scene);
          splash.land(hits[0],dx,dz,shoe,depth);
        }
      }
    }
    const mark=pool[next];
    mark.age=0;mark.x=p.x;mark.z=p.z;mark.shoe=shoe;
    next=(next+1)%limit;
    pos.needsUpdate=uv.needsUpdate=true;
  }
  return (paving,rain,dt,reset)=>{
    surface=paving;
    splash?.update(dt,reset||!surface);
    let active=false;
    for(let i=0;i<limit;i++){
      const mark=pool[i];
      if(mark.age>=4)continue;
      mark.age=reset||!surface?4:Math.min(4,mark.age+dt*(rain?1:4));
      const remaining=1-mark.age/4;
      const alpha=.56*Math.min(1,mark.age/.09)*remaining*remaining*(3-2*remaining);
      for(let j=0;j<4;j++)color.setW(i*4+j,alpha);
      active||=alpha>0;
    }
    marks.visible=active;
    if(active)color.needsUpdate=true;
    if(!surface||!rain||reset){feet.clear();return null;}
    return contact;
  };
}
