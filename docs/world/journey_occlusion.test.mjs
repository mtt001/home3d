import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyOcclusion} from './journey_occlusion.js';
class Vector {
 constructor(x=0){this.x=x;}
 copy(v){this.x=v.x;return this;}
 sub(v){this.x-=v.x;return this;}
 length(){return Math.abs(this.x);}
 normalize(){this.x=Math.sign(this.x);return this;}
}
class Ray {
 set(){} intersectObjects(meshes){return meshes.some(m=>m.blocks)?[{}]:[];}
}
function material(){return {opacity:1,transparent:false,clone(){return {...this,dispose(){}};}};}
test('only obstructing furniture fades and original shared materials are restored',()=>{
 const shared=material(),a={material:shared,blocks:true},b={material:shared,blocks:false};
 const c={getWorldPosition(v){v.x=0;}};
 const occlusion=createJourneyOcclusion({Raycaster:Ray,Vector3:Vector});
 const groups=[[a],[b]];
 occlusion.update(c,[new Vector(100)],groups,100);
 assert.equal(a.material.opacity,.25);assert.equal(b.material,shared);assert.equal(shared.opacity,1);
 a.blocks=false;occlusion.update(c,[new Vector(100)],groups,200);
 assert.equal(a.material,shared);
 a.blocks=true;occlusion.update(c,[new Vector(100)],groups,300);occlusion.reset();
 assert.equal(a.material,shared);
});
