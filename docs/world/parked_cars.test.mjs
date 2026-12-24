import test from 'node:test';
import assert from 'node:assert/strict';
import {carShape,buildParkedCars,CAR_TYPES} from './layers/parked_cars.js';
import {closeParking} from './layers/near_vehicles.js';

const three=process.env.HOME3D_THREE_MODULE;
const box=(a,from=0,count=a.count)=>{
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=from;i<from+count;i++)for(const [k,v] of [a.getX(i),a.getY(i),a.getZ(i)].entries()){lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);}
  return {lo,hi};
};

test('each body type: near about 2200 triangles at most, far under 600, wheels inside the body, nothing under the ground',{skip:!three},async()=>{
  const T=await import(three);
  for(const type of [...Object.keys(CAR_TYPES),'cover'])for(const level of ['near','far']){
    const g=carShape(T,type,level),a=g.attributes,triangles=a.position.count/3;
    assert.ok(triangles>100&&triangles<=(level==='near'?2300:600),`${type} ${level}: ${triangles}`);
    assert.ok(a.position.array.every(Number.isFinite)&&a.normal.array.every(Number.isFinite));
    const {lo,hi}=box(a.position);
    assert.ok(lo[1]>-.01,`${type} ${level} below ground ${lo[1]}`);
    const k=CAR_TYPES[type==='cover'?'hatch':type];
    assert.ok(hi[0]<=k.L/2+.03&&lo[0]>=-k.L/2-.03);
    // tyres (the only geometry near the ground) stay within the body's width
    for(let i=0;i<a.position.count;i++)if(a.position.getY(i)<.2)assert.ok(Math.abs(a.position.getZ(i))<=k.W/2,`${type} wheel sticks out`);
    assert.equal(a.paint.array.includes(1),type!=='cover');
  }
});

test('the near body is smooth and rounded: shared normals, bowed nose and tail, narrower corners',{skip:!three},async()=>{
  const T=await import(three);
  for(const type of Object.keys(CAR_TYPES)){
    const g=carShape(T,type,'near'),p=g.attributes.position,n=g.attributes.normal,L=CAR_TYPES[type].L/2,W=CAR_TYPES[type].W/2;
    let smooth=0,paint=0,nose=-9,corner=-9,side=0;
    for(let i=0;i<p.count;i+=3){
      const a=new T.Vector3().fromBufferAttribute(p,i),face=new T.Vector3().fromBufferAttribute(p,i+1).sub(a)
        .cross(new T.Vector3().fromBufferAttribute(p,i+2).sub(a)).normalize();
      for(let v=i;v<i+3;v++){
        const x=p.getX(v),y=p.getY(v),z=Math.abs(p.getZ(v));
        if(y>.4&&y<.7){side=Math.max(side,z);if(x>0&&z<.05)nose=Math.max(nose,x);if(x>0&&z>W-.2)corner=Math.max(corner,x);}
        if(g.attributes.paint.getX(v)){paint++;if(new T.Vector3().fromBufferAttribute(n,v).angleTo(face)>.03)smooth++;}
      }
    }
    assert.ok(smooth>paint*.6,`${type}: ${smooth} of ${paint} paint vertices are smoothed`);
    assert.ok(nose-corner>.07&&nose<=L+.03,`${type}: nose ${nose} corner ${corner}`);
    assert.ok(side<=W+.01);
  }
});

test('the far row is one mesh with one shadow, and only the cars beside the lens are swapped for near ones',{skip:!three},async()=>{
  const T=await import(three),group=new T.Group(),root=new T.Group();
  const cars=[0,6,12,40].map((x,i)=>({x,y:0,z:1,tx:1,tz:0,pitch:0,color:0x5a5f63,covered:i===3}));
  group.userData.parkedCars=buildParkedCars(T,group,cars,{origin:new T.Vector3(),scale:100,material:new T.MeshBasicMaterial()});
  assert.deepEqual(group.children.map(o=>o.name),['Parked cars','Parked car shadows']);
  const at=group.children[0].geometry.attributes.position,original=at.array.slice();
  assert.ok(at.count/3<=600*cars.length);
  const context={journeyOutdoor:true},lod=closeParking(T,{root,context,layers:new Map([['home-gate',{loaded:new Map([['g',group]])}]])});
  lod.tick(-1,0,1,0);
  assert.ok(root.children.length>=2&&root.children.every(m=>m.name.startsWith('Close parked cars ')));
  assert.ok(box(at,group.userData.parkedCars[0].start,group.userData.parkedCars[0].count).hi[1]<-1e6,'the far copy of a near car is hidden');
  assert.ok(box(at,group.userData.parkedCars[3].start,group.userData.parkedCars[3].count).hi[1]>0,'the covered one stays');
  context.journeyOutdoor=false;lod.tick(-1,0,1,0);
  assert.deepEqual(at.array,original);
  lod.dispose();assert.equal(root.children.length,0);
});

test('nobody sees through the wheel arch, and the tail lamps are there on both sides',{skip:!three},async()=>{
  const T=await import(three);
  for(const type of Object.keys(CAR_TYPES))for(const level of ['near','far']){
    const k=CAR_TYPES[type],g=carShape(T,type,level),mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})),ray=new T.Raycaster();
    for(const x of [-k.axle,k.axle])for(const dx of [-.15,0,.15]){
      ray.set(new T.Vector3(x+dx,k.R+Math.sqrt(k.arch**2-dx**2)-.03,3),new T.Vector3(0,0,-1));
      assert.ok(ray.intersectObject(mesh).length,`${type} ${level}: hole above the wheel at ${x+dx}`);
    }
    const red=new T.Color(0xa82a24),c=g.attributes.color,p=g.attributes.position,sides=new Set();
    for(let i=0;i<c.count;i++)if(Math.abs(c.getX(i)-red.r)<.01&&Math.abs(c.getY(i)-red.g)<.01&&p.getX(i)<-k.L/2+.3)sides.add(Math.sign(p.getZ(i)));
    assert.deepEqual([...sides].sort(),[-1,1],`${type} ${level}`);
  }
});
