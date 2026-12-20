import {lilyBeds} from './lake_lilies.js';

// One batch for the shower around the flock. Only new drops follow the
// moving cove camera. Each ring stays at its own point of impact.
const COUNT=180,STEPS=18;
export function coveRain(T,water,inside){
  const geometry=new T.BufferGeometry(),indices=[],circle=[];
  for(let i=0;i<STEPS;i++)circle.push([Math.cos(2*Math.PI*i/STEPS),Math.sin(2*Math.PI*i/STEPS)]);
  const stride=2*STEPS+6;
  for(let i=0;i<COUNT;i++){
    const start=i*stride;
    for(let j=0;j<STEPS;j++){
      const a=start+j*2,b=start+2*((j+1)%STEPS);
      indices.push(a,b,a+1,b,b+1,a+1);
    }
    const k=start+2*STEPS;
    indices.push(k,k+1,k+2,k+3,k+4,k+5);
  }
  const pos=new T.BufferAttribute(new Float32Array(COUNT*stride*3),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(COUNT*stride*4).fill(1),4).setUsage(T.DynamicDrawUsage);
  geometry.setIndex(indices);geometry.setAttribute('position',pos);geometry.setAttribute('color',rgba);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xc8efff,vertexColors:true,
    transparent:true,depthWrite:false,side:T.DoubleSide,opacity:0}));
  mesh.material.forceSinglePass=true;mesh.name='Cove rain';mesh.frustumCulled=false;mesh.visible=false;
  let seed=381,wet=0;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const drops=Array.from({length:COUNT},()=>({age:0,life:0,valid:false}));
  function start(d,lead){
    const t=random()*Math.PI*2,r=3.9*Math.sqrt(random());
    d.x=lead.x+r*Math.cos(t);d.z=lead.z+r*Math.sin(t);
    d.age=d.life?d.age-d.life:random()*.68;
    d.life=.73+random()*.33;d.power=.62+random()*.38;
    d.valid=inside(d.x-.21,d.z-.21,water.p)&&inside(d.x+.21,d.z-.21,water.p)&&
      inside(d.x-.21,d.z+.21,water.p)&&inside(d.x+.21,d.z+.21,water.p)&&
      !lilyBeds.some(([x,z,s])=>(d.x-x)**2+(d.z-z)**2<(.41*s+.21)**2);
  }
  function point(i,x,y,z,alpha){
    pos.setXYZ(i,x,y,z);rgba.setW(i,alpha);
  }
  return {mesh,update(dt,rain,night,poses){
    dt=Math.min(dt,.1);
    wet+=((rain?1:0)-wet)*-Math.expm1(-dt*4);
    mesh.visible=wet>.002;
    if(!mesh.visible)return;
    mesh.material.opacity+=((night ? .43 : .69)*wet-mesh.material.opacity)*-Math.expm1(-dt*7);
    let cursor=0;
    for(const d of drops){
      d.age+=dt;
      if(d.age>=d.life)start(d,poses[0]);
      if(!d.valid)continue;
      const {x,z,power}=d;
      let clear=1;
      for(let j=0;j<poses.length;j++){
        const q=poses[j],dist2=(q.x-x)**2+(q.z-z)**2;
        clear=Math.min(clear,Math.max(0,(dist2-(j ? .065 : .23))/.19));
      }
      const t=d.age/d.life,radius=.012+power*.184*t;
      const alpha=clear*power*Math.min(1,t*14)*(1-t*t);
      for(let j=0;j<STEPS;j++){
        const [u,v]=circle[j];
        point(cursor++,x+radius*u,.007,z+radius*v,alpha);
        point(cursor++,x+(radius+.009)*u,.007,z+(radius+.009)*v,alpha*.53);
      }
      // Two small jets follow a short ballistic arc before rejoining the lake.
      const h=Math.max(0,d.age*(.91*power-4.905*d.age)),offset=.018+.21*d.age;
      for(let j=-1;j<=1;j+=2){
        const a=x+offset*j,c=z+offset*j*.71;
        const opacity=clear*Math.min(1,h*56);
        point(cursor++,a-.009,h+.009,c+.008,opacity);
        point(cursor++,a+.009,h+.009,c-.008,opacity);
        point(cursor++,a+.008*j,h+.03,c+.006*j,opacity);
      }
    }
    geometry.setDrawRange(0,cursor/stride*(6*STEPS+6));
    pos.needsUpdate=rgba.needsUpdate=true;
  }};
}
