import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { makeWardrobe, LOOKS } from './outfit_variants.js';

test('Stage A looks reuse the baked figure and restore every attribute', {skip:!process.env.HOME3D_THREE_MODULE}, async()=>{
  const url=pathToFileURL(process.env.HOME3D_THREE_MODULE);
  const THREE=await import(url.href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',url).href);
  const {attachAvatarOutfit}=await import('./avatar_outfit.js');
  const bytes=await readFile(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new Promise((ok,no)=>new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',ok,no));
  const root=new THREE.Group(),bones={};root.add(gltf.scene);
  gltf.scene.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  attachAvatarOutfit({THREE,normalized:root,bones,home:true});
  const mesh=root.getObjectByName('outfit-baked'),g=mesh.geometry,w=makeWardrobe(root);
  const names=['position','normal','color','bodyRegion'];
  const day=names.map(n=>g.attributes[n].array.slice());
  let draws=0;root.traverse(n=>{if(n.isMesh)draws++;});
  const count=g.index.count;
  for(const look of ['home','jacket','apron','christmas','sport','sleep']){
    assert.ok(look in LOOKS);
    const start=performance.now();
    assert.ok(w.wear(look));
    console.log(look, (performance.now()-start).toFixed(2)+' ms', count/3+' baked triangles');
    assert.equal(w.worn,look);
    const part=n=>mesh.userData.parts.find(p=>p.name==='outfit-'+n);
    const pos=g.attributes.position, region=g.attributes.bodyRegion;
    if(look==='home'){
      for(const side of ['l','r']){
        const {vertexStart:i}=part('continuous-trouser-'+side);
        // The inside fold returns to the hem plane before the bare knee.
        let y15=0,y16=0;
        for(let j=0;j<18;j++){y15+=pos.getY(i+15*18+j)/18;y16+=pos.getY(i+16*18+j)/18;}
        assert.ok(Math.abs(y15-y16)<1e-5,side+' folded hem');
      }
    }
    if(look==='apron'){
      const p=part('apron-panel-bib');
      let bottom=Infinity;
      for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++)bottom=Math.min(bottom,pos.getY(i));
      assert.ok(bottom < -1.3,'apron reaches the thigh');
    }
    if(look==='jacket'){
      assert.equal(region.getX(part('smooth-shirt-torso').vertexStart),254);
      const p=part('placket');
      for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++)assert.equal(pos.getX(i),pos.getX(p.vertexStart));
    }
    if(look==='christmas'){
      for(const n of ['smooth-shirt-torso','continuous-sleeve-l','continuous-sleeve-r'])
        assert.equal(region.getX(part(n).vertexStart),255,'shared stripe shader');
    }
    assert.ok(names.every(n=>g.attributes[n].array.every(Number.isFinite)),look);
    assert.ok(g.attributes.color.array.some((v,i)=>v!==day[2][i]),look);
    assert.equal(g.index.count,count);
    let now=0;root.traverse(n=>{if(n.isMesh)now++;});assert.equal(now,draws);
    w.wear('day');
    names.forEach((n,i)=>assert.deepEqual(g.attributes[n].array,day[i],look+' '+n));
  }
});
