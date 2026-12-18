import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import * as shelter from './shelter.js';
import {CORE} from '../building_core.js';
import * as gate from './layers/gate.js';
import * as lobby from './layers/lobby.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);
import * as world from './world.js';
import {readFileSync} from 'node:fs';
const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const transform=world.createTransform?.(world.homeFootprint?.(data),data.grid,CORE.entrance.grade);
const {doorX0,doorX1,north}=CORE.entrance,mid=(doorX0+doorX1)/2;
for(const [name,create,x,z,depth] of [
  ['side entrance',gate.gateLayer,-38,260,30],
  ['lobby',lobby.lobbyLayer,mid,north-60,94]
])t3(name+' shields the footprint only, then unregisters',()=>{
  const context={THREE:T,transform,ground:()=>transform.altitude,data};
  const layer=create?.(),root=layer.build(context),reg=shelter.shelterRegistry?.(context);
  try{
    const [slab]=[...reg.sources.values()].flat();
    const set=shelter.createShelterSet?.();
    set.count=1;set.top[0]=slab.top;
    set.q.set(slab.pts.flat());
    const covered=(u,v,y=slab.top-1)=>{const [a,b]=transform.planToWorld(u,v);return shelter.sheltered?.(set,a,y,b);};
    assert.ok(covered(x,z));
    assert.ok(covered(x-depth+1,z)&&covered(x+depth-1,z));
    assert.equal(covered(x-depth-1,z),false);
    assert.equal(covered(x+depth+1,z),false);
    assert.equal(covered(x,z,slab.top+.01),false);
    assert.equal(covered(x,z-100),false);
    if(name==='lobby'){assert.ok(covered(x,north-113));assert.equal(covered(x,north-115),false);}
  }finally{layer.dispose(root);}
  assert.equal(reg.sources.size,0);
});

import * as courtyard from './layers/courtyard.js';
import * as verge from './layers/entry_verge.js';
import * as kit from './layers/detail_kit.js';
import * as dusk from './layers/dusk.js';

test('driveway is free of shrubs and apron slabs, with a grate before the descent',()=>{
  const layout=kit.makeKit?.();
  verge.addVerge?.(layout,0);
  for(const x of [911,1125,1339])for(const z of [-2524,-2380,-1800,-1341]){
    assert.equal(courtyard.plantingClear?.([x,z]),false);
    assert.ok(!layout.items.some(({c,s})=>Math.abs(c[0]-x)<s[0]/2&&Math.abs(c[2]-z)<s[2]/2));
  }
  assert.ok(layout.items.some(({c,s})=>c[2]===-2541 && s[0]===430));
  assert.equal(layout.items.filter(it=>it.slope>1 && it.s[0]>400).length,2);
});

t3('only low paving receives the live rain uniform',()=>{
  const layer=gate.gateLayer?.(),root=layer.build({THREE:T,transform,ground:()=>transform.altitude,data});
  try{
    const paving=root.getObjectByName('detail paving');
    assert.ok(paving?.isInstancedMesh && paving.count>0);
    const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader};
    paving.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.vergeWet,dusk.WET);
    assert.match(shader.fragmentShader,/float pool=smoothstep/);
    assert.equal(root.getObjectByName('detail front').material.onBeforeCompile,T.Material.prototype.onBeforeCompile);
  }finally{layer.dispose(root);}
});
