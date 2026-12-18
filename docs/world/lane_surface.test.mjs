import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as roads from './layers/roads.js';
import * as lanes from './layers/lanes.js';
import * as world from './world.js';
import * as terrain from './layers/terrain.js';
import {pathToFileURL} from 'node:url';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const threePath=process.env.HOME3D_THREE_MODULE;
const T=threePath?await import(pathToFileURL(threePath).href):null;
const transform=world.createTransform?.(world.homeFootprint?.(data),data.grid,0);
const context=T?terrain.createTerrainContext?.(T,data,transform):null;

const district=data.roads.filter(r=>lanes.isLane?.(r));
test('lane checks include both ends of 326 and the full 358 lane',()=>{
  for(const id of ['420466834','420466835','439390361'])
    assert.ok(district.some(l=>l.id==='road:'+id));
});

// Index sample points, not triangles. Test the built mesh with the same
// piecewise planar interpolation as the DEM, even at tile boundaries.
test('the wettable asphalt mesh clears the DEM at every lane midpoint and driveway approach',
  {skip:!T&&'Set HOME3D_THREE_MODULE for mesh checks'},()=>{
  const cells=new Map(),samples=[];
  const key=(x,z)=>Math.floor(x)*10000+Math.floor(z);
  function sample(id,x,z){
    const p={id,x,z,clearance:-Infinity},k=key(x,z);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(p);samples.push(p);
  }
  for(const r of district)for(let i=1;i<r.p.length;i++){
    const [x,z]=r.p[i-1],[u,v]=r.p[i];
    sample(r.id+'/'+i,(x+u)/2,(z+v)/2);
  }
  const count=samples.length;
  for(const lane of lanes.laneNetwork?.(data).lanes)for(let i=1;i<lane.pts.length;i++){
    const a=lane.pts[i-1],b=lane.pts[i];
    sample(lane.id,(a.x+b.x)/2,(a.z+b.z)/2);
  }
  const dense=samples.length-count;
  for(let x=-300;x<=2400;x+=50)for(const z of [-2795,-2900,-3000])
    sample('apron',...transform.planToWorld(x,z));
  const layer=roads.roadsLayer?.();
  const grey=new T.Color(0x858989),main=new T.Color(0x63686c);
  for(const tile of layer.region(context)){
    const mesh=layer.build(context,tile);
    if(!mesh)continue;
    if(mesh.material!==context.roadMaterial){layer.dispose(mesh);continue;}
    const {position,color}=mesh.geometry.attributes,a=position.array;
    for(let i=0;i<a.length;i+=9){
      const c=new T.Color().fromBufferAttribute(color,i/3);
      if(![grey,main].some(g=>Math.abs(g.r-c.r)+Math.abs(g.g-c.g)+Math.abs(g.b-c.b)<1e-5))continue;
      const ax=a[i],az=a[i+2],bx=a[i+3],bz=a[i+5],cx=a[i+6],cz=a[i+8];
      const den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
      if(Math.abs(den)<1e-10)continue;
      for(let x=Math.floor(Math.min(ax,bx,cx));x<=Math.max(ax,bx,cx);x++)
        for(let z=Math.floor(Math.min(az,bz,cz));z<=Math.max(az,bz,cz);z++)
          for(const p of cells.get(key(x,z))??[]){
            const u=((bz-cz)*(p.x-cx)+(cx-bx)*(p.z-cz))/den;
            const v=((cz-az)*(p.x-cx)+(ax-cx)*(p.z-cz))/den;
            if(u>=-1e-4&&v>=-1e-4&&u+v<=1.0001)
              p.clearance=Math.max(p.clearance,u*a[i+1]+v*a[i+4]+(1-u-v)*a[i+7]-context.ground(p.x,p.z));
          }
    }
    layer.dispose(mesh);
  }
  const gaps=samples.filter(p=>p.clearance<=0);
  console.log({lanes:district.length,count,dense,missing:gaps.length,apron:samples.length-count-dense});
  assert.equal(gaps.length,0,JSON.stringify(gaps.slice(0,6)));
});
