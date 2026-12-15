import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint,World} from './world.js';
import {createTerrainContext} from './layers/terrain.js';
import {createPavementData,streetscapeLayer} from './layers/streetscape.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const transform=createTransform(homeFootprint(data),data.grid,0);
const terrain=createTerrainContext({MeshLambertMaterial:class{},DoubleSide:2},data,transform);
const home=transform.anchor;

test('real mapped pavement produces batched kerbs and crossings on E1 ground',()=>{
  const {cells,height,local}=createPavementData(data,terrain.ground,home);
  assert.ok(local.sidewalks.length>10);
  assert.ok(local.crosswalks.length>0);
  assert.ok(cells.size>1&&cells.size<40);
  let tops=0,raised=0,crossings=0;
  for(const cell of cells.values()){
    assert.equal(cell.positions.length,cell.colors.length*3);
    assert.equal(cell.colors.length%3,0);
    for(let i=0;i<cell.positions.length;i+=9){
      const color=cell.colors[i/3],p=cell.positions.slice(i,i+9);
      if(color===0xaaa294)continue; // vertical kerb faces
      const x=(p[0]+p[3]+p[6])/3,z=(p[2]+p[5]+p[8])/3,y=(p[1]+p[4]+p[7])/3;
      assert.ok(height(x,z)>=y-1e-5);
      assert.ok(y>=terrain.ground(x,z)+.10-1e-5);
      tops++;
      if(y>terrain.ground(x,z)+.19)raised++;
      if(color===0xfffdf1)crossings++;
    }
  }
  assert.ok(tops>100&&raised>0&&crossings>0);
  assert.equal(height(home[0]+10000,home[1]),-Infinity);
});

test('journey API returns ordered world-metre triples with surface elevations',()=>{
  const context={...terrain,transform};
  streetscapeLayer(context,()=>{});
  assert.equal(context.sidewalkPath(99),null);
  const pavement=createPavementData(data,terrain.ground,home,false);
  for(const index of [0,1]){
    const path=context.sidewalkPath(index);
    assert.equal(path.length,data.routes[index].p.length);
    assert.ok(path.every(p=>p.length===3&&p.every(Number.isFinite)));
    assert.notEqual(path,context.sidewalkPath(index));
    let onPavement=0;
    for(const [x,y,z] of path){
      const h=pavement.height(x,z);
      if(Number.isFinite(h)&&Math.hypot(x-home[0],z-home[1])<390){
        assert.ok(y>=h+.009-1e-5);onPavement++;
      }
    }
    assert.ok(onPavement>0);
    const end=path.at(-1),source=data.routes[index].p.at(-1);
    assert.deepEqual([end[0],end[2]],source);
  }
});

test('camera exit releases streamed requests and owned pavement',async()=>{
  let disposed=0,requested=0,aborted=0;
  class Group{
    children=[];userData={};
    add(o){this.children.push(o);}
    remove(o){this.children=this.children.filter(x=>x!==o);}
    traverse(fn){fn(this);for(const o of this.children)o.traverse?.(fn);}
  }
  class Geometry{
    setAttribute(){} computeVertexNormals(){} dispose(){disposed++;}
  }
  class Material{dispose(){disposed++;}}
  class Mesh extends Group{constructor(g,m){super();this.geometry=g;this.material=m;this.isMesh=true;}}
  const T={Group,Mesh,BufferGeometry:Geometry,Float32BufferAttribute:class{},
    MeshLambertMaterial:Material,DoubleSide:2,Color:class{r=1;g=1;b=1;}};
  const context={...terrain,transform,THREE:T,loadTile:(_key,signal)=>{
    requested++;
    signal.addEventListener('abort',()=>aborted++);
    return new Promise(()=>{});
  }};
  const root=new Group(),world=new World({root,context});
  world.addLayer(streetscapeLayer(context,()=>{}));
  world.setEnabled(true);world.update(...home);
  assert.equal(world.stats().streetscape.tiles,1);
  await Promise.resolve();
  assert.ok(requested>0);
  world.update(home[0]+401,home[1]);
  assert.equal(world.stats().streetscape.tiles,0);
  assert.equal(aborted,requested);
  assert.ok(disposed>0);
  assert.equal(root.children.length,0);
});
