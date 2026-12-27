import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { makeWardrobe, LOOKS, rgb } from './outfit_variants.js';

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
    if(look==='jacket'){
      // Widening it at the armholes tore a gap to the sleeves (12/27): the wall showed through.
      const shirt=part('smooth-shirt-torso');let wider=0;
      for(let i=shirt.vertexStart;i<shirt.vertexStart+shirt.vertexCount;i++){
        const moved=Math.abs(pos.getX(i)-day[0][3*i]);
        if(day[0][3*i+1]>.12)assert.ok(moved<1e-6,'shoulders stay on the sleeves');else wider=Math.max(wider,moved);
      }
      assert.ok(wider>.01,'still wider below the chest');
    }
    if(look==='apron'){
      const apron=root.getObjectByName('outfit-apron'),p=apron.geometry.attributes.position;
      assert.ok(apron.visible,'the separate apron is drawn only while worn');
      let bottom=Infinity;
      for(let i=0;i<p.count;i++)bottom=Math.min(bottom,p.getY(i));
      assert.ok(bottom < -1.3,'apron reaches the thigh');
      const shirt=part('smooth-shirt-torso');
      assert.ok(pos.array.slice(3*shirt.vertexStart,3*(shirt.vertexStart+shirt.vertexCount))
        .some((v,i)=>v!==day[0][3*shirt.vertexStart+i]),'front hem tucks beneath the apron');
    }
    if(look==='jacket'){
      assert.equal(region.getX(part('smooth-shirt-torso').vertexStart),254);
      const p=part('placket');
      for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++)assert.equal(pos.getX(i),pos.getX(p.vertexStart));
      for(const side of ['l','r']){
        const i=part('continuous-sleeve-'+side).vertexStart+25*18;
        const colour=[0,1,2].map(k=>g.attributes.color.getComponent(i,k));
        assert.ok(colour.every((v,k)=>Math.abs(v-rgb(LOOKS.jacket.rib)[k])<1e-6),'dark cuff edge');
        const cap=part('shoulder-cap-'+side);
        if(cap)assert.notDeepEqual([...g.attributes.color.array.slice(3*cap.vertexStart,3*cap.vertexStart+3)],
          [...day[2].slice(3*cap.vertexStart,3*cap.vertexStart+3)],'shoulder matches the jacket');
      }
    }
    if(look==='christmas'){
      for(const n of ['smooth-shirt-torso','continuous-sleeve-l','continuous-sleeve-r'])
        assert.equal(region.getX(part(n).vertexStart),255,'shared stripe shader');
    }
    assert.ok(names.every(n=>g.attributes[n].array.every(Number.isFinite)),look);
    if(look==='apron')assert.ok(root.getObjectByName('outfit-apron').visible,'apron surface is visible');
    else assert.ok(g.attributes.color.array.some((v,i)=>v!==day[2][i]),look);
    assert.equal(g.index.count,count);
    let now=0;root.traverse(n=>{if(n.isMesh)now++;});assert.equal(now,draws);
    w.wear('day');
    assert.equal(root.getObjectByName('outfit-apron').visible,false);
    names.forEach((n,i)=>assert.deepEqual(g.attributes[n].array,day[i],look+' '+n));
  }
});
