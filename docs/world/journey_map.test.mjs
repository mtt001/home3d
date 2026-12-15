import test from 'node:test';
import assert from 'node:assert/strict';
import {mapProjection,pickMapRoute,createBakeCache,renderTerrainPixels,invertProjection,paintMinimapBackground} from './journey_map.js';
import {createJourney} from './journey.js';
test('map picks the nearest route segment and ignores empty space',()=>{
 const p=[[0,0],[100,0],[100,100]],project=mapProjection(p,440,320);
 const point=pickMapRoute(p,project,project([50,0]));
 assert.ok(Math.abs(point[0]-50)<1e-6);assert.equal(point[1],0);
 assert.equal(pickMapRoute(p,project,[0,319],5),null);
});
test('map seek maps the selected location to journey time',()=>{
 const j=createJourney({route:{p:[[0,0],[100,0],[100,100]],total:200},
   toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>0});
 const out=j.segments.find(s=>s.type==='outdoor-route');j.seek(out.start+1);
 const t=j.outdoorTime([100,50]);assert.ok(t>out.start&&t<out.start+out.duration);
 const s=j.seek(t);assert.ok(Math.abs(s.position[2]/100-50)<.001);
});
test('minimap background cache builds each key once',()=>{
 const c=createBakeCache();let n=0;
 const a=c.get('r1',()=>({n:++n})),b=c.get('r1',()=>({n:++n}));
 assert.equal(a,b);assert.equal(c.builds,1);c.get('r2',()=>({n:++n}));assert.equal(c.builds,2);
});
test('terrain shading is darker on high ground and transparent off the DEM',()=>{
 const nx=20,nz=20,h=[];for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)h.push(10+i*5);
 const grid={x0:0,z0:0,step:10,nx,nz,h};
 const px=renderTerrainPixels(grid,([x,y])=>[x*4,y*4],40,40);
 const at=(x,y)=>px.slice((y*40+x)*4,(y*40+x)*4+4);
 assert.ok(at(30,20)[1]<at(3,20)[1]);assert.equal(at(30,20)[3],255);
 const off=renderTerrainPixels(grid,([x,y])=>[x*40,y*40],40,40);
 assert.equal(off[(10*40+30)*4+3],0);
 const p=mapProjection([[0,0],[100,50]],440,320),inv=invertProjection(p),w=inv(p([30,20]));
 assert.ok(Math.abs(w[0]-30)<1e-6&&Math.abs(w[1]-20)<1e-6);
});
test('minimap paints water, roads, home and summit without a DOM',()=>{
 const calls=[];const ctx=new Proxy({},{get:(_,k)=>k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):(...a)=>{calls.push(k);},set(){return true;}});
 const world={water:[{p:[[0,0],[10,0],[10,10]],n:'湖'}],roads:[{p:[[0,0],[50,50]],k:'secondary'}],poi:[{k:'peak',n:'山',p:[20,20]}]};
 paintMinimapBackground(ctx,world,mapProjection([[0,0],[100,100]],440,320),440,320);
 assert.ok(calls.includes('fill')&&calls.includes('stroke')&&calls.includes('fillText'));
});
