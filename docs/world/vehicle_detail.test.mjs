import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const T=modulePath?await import(pathToFileURL(modulePath).href):null;
import * as traffic from './layers/traffic.js';
const kinds=['blue','taxi','sand','van','bus'];
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);
const position=(g,i)=>[g.getX(i),g.getY(i),g.getZ(i)];

t3('vehicle kinds have distinct geometry',()=>{
  const signatures=kinds.map(kind=>{
    const g=traffic.vehicleModel?.(T,kind),p=g.attributes.position;
    return `${p.count}:${Array.from(p.array).join(',')}`;
  });
  assert.equal(new Set(signatures).size,kinds.length);
});

t3('vehicle geometry stays within triangle budget',()=>{
  for(const kind of kinds){
    const g=traffic.vehicleModel?.(T,kind);
    assert.ok(g.attributes.position.count/3<550,`${kind}: ${g.attributes.position.count/3} triangles`);
  }
});

t3('tires have at least twelve sides and touch ground at y zero',()=>{
  for(const kind of kinds){
    const p=traffic.vehicleModel?.(T,kind).attributes.position;
    const wheels=new Map(),radius=kind==='bus' ? .47:kind==='van' ? .36:kind==='sand' ? .35:.32;
    for(let i=0;i<p.count;i++){
      const [x,y,z]=position(p,i);
      assert.ok(y>=-1e-6);
      if(y<0.00001)wheels.set(Math.sign(x)+':'+Math.sign(z),z);
    }
    assert.equal(wheels.size,4,kind);
    for(const [key,center] of wheels){
      const ring=new Set();
      for(let i=0;i<p.count;i++){
        const [x,y,z]=position(p,i);
        if(Math.sign(x)+':'+Math.sign(z)===key && Math.abs(Math.hypot(z-center,y-radius)-radius)<1e-5)
          ring.add(y.toFixed(4)+','+z.toFixed(4));
      }
      assert.ok(ring.size>=12,kind);
    }
  }
});

t3('every specified lamp anchor has nearby model vertices',()=>{
  for(const kind of kinds){
    const spec=traffic.LIGHT_SPEC[kind],p=traffic.vehicleModel?.(T,kind).attributes.position;
    const front=spec.front,half=spec.half??.7;
    for(const anchor of [[-half,.7,front],[half,.7,front],[-half,.7,-spec.back],[half,.7,-spec.back]]){
      let nearest=Infinity;
      for(let i=0;i<p.count;i++)nearest=Math.min(nearest,Math.hypot(p.getX(i)-anchor[0],p.getY(i)-anchor[1],p.getZ(i)-anchor[2]));
      assert.ok(nearest<=.26,`${kind} lamp anchor ${anchor} nearest ${nearest}`);
    }
  }
});

t3('passenger cars have sloped front glass',()=>{
  for(const kind of ['blue','taxi','sand']){
    const {position:p,color}=traffic.vehicleModel?.(T,kind).attributes;
    const glass=new T.Color(0x375569);
    let slope=false;
    for(let i=0;i<p.count;i+=3){
      if(Math.abs(color.getX(i)-glass.r)>1e-6)continue;
      const points=[i,i+1,i+2].map(j=>position(p,j));
      if(points.every(v=>v[2]>0)&&Math.min(...points.map(v=>v[0]))<0&&Math.max(...points.map(v=>v[0]))>0){
        points.sort((a,b)=>a[1]-b[1]);
        slope ||= points[2][1]-points[0][1]>.35&&points[0][2]-points[2][2]>.4;
      }
    }
    assert.ok(slope,kind);
  }
});

t3('all 30 traffic slots including four taxis survive batching',async()=>{
  const {readFileSync}=await import('node:fs');
  const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
  const layer=traffic.trafficLayer?.();
  const root=layer.build({THREE:T,data,ground:()=>0,transform:{anchor:[0,0]}});
  try{
    const fleet=root.children.filter(m=>m.isInstancedMesh&&[...kinds,'scooter'].includes(m.name));
    assert.equal(fleet.length,6);
    assert.equal(fleet.reduce((n,m)=>n+m.count,0),30);
    assert.equal(fleet.find(m=>m.name==='taxi').count,4);
    root.userData.animate?.(.05);
    for(const m of fleet)assert.ok(m.instanceMatrix.array.every(Number.isFinite));
  }finally{layer.dispose(root);}
});
