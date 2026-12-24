import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';
import {dogCamera} from './home_dog_journey.js';
import {renderDogView} from './dog_view_camera.js';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const three=process.env.HOME3D_THREE_MODULE;

test('FPV supplies the actual selected or fallback dog to the whole render pass',()=>{
  assert.match(read('./fpv.js'),/if\s*\(view\)\s*\{\s*lensDogId=pose.id/);
  assert.match(read('./index.html'),/renderDogView\(groups,fpv.lensDogId,\(\)=>renderFrame\(xrPresenting\)\)/);
});
test('dog view restores even after a failed render, hidden dogs stay hidden',()=>{
  const dog={visible:true}, groups=new Map([['a',dog]]);
  assert.throws(()=>renderDogView(groups,'a',()=>{assert.equal(dog.visible,false);throw Error('draw');}),/draw/);
  assert.equal(dog.visible,true);
  dog.visible=false;
  renderDogView(groups,'a',()=>{});
  assert.equal(dog.visible,false);
});
test('both 4C rigs occlude their own lens before masking and clear it when entering or switching POV',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const dogs=JSON.parse(read('./model.json')).furniture.filter(f=>f.category==='dog');
  const rigs=dogs.map(f=>makeDogRig(T,f)), groups=new Map(dogs.map((d,i)=>[d.id,rigs[i].root]));
  for (const [i,d] of dogs.entries()) {
    const {root,update}=rigs[i];
    for(const [x,y] of [[d.x,d.y],[800,40],[924,253],[755,187]]) for(const heading of [0,1.5,-2.6,Math.PI]){
      update(.05,{x,y,heading,state:'stand',standImmediate:true});   // placed there, not turning there
      root.updateMatrixWorld(true);
      const lens=dogCamera({x,y,heading},0,0);
      const ray=new T.Raycaster(new T.Vector3(lens.x,lens.y,lens.z),new T.Vector3(Math.cos(heading),0,Math.sin(heading)),2,65);
      const hits=()=>{
        const meshes=[];root.traverseVisible(o=>{if(o.isMesh)meshes.push(o);});
        return ray.intersectObjects(meshes,false).length;
      };
      assert.ok(hits()>0,d.name+' baseline fur');
      renderDogView(groups,d.id,()=>{
        assert.equal(hits(),0);
        assert.equal(rigs[1-i].root.visible,true);
      });
      assert.equal(root.visible,true);
    }
  }
});
