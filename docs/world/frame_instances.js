// Compact compatible, already-visible solids for a single camera pass. The
// originals stay in their parents, so moving doors, picks and material fades
// keep their identity. Restore masks even when a renderer throws.
// With a renderer, a new batch's shader is linked in the background first: a program built
// inside the draw stopped the first walk for most of a second. Until then the originals are
// drawn as they are, so the picture is the same.
export function createFrameInstances(T,scene,renderer=null){
  const link=!!renderer?.compileAsync,fresh=[];
  let view=null,target=null;
  const cube=new T.BoxGeometry(),sizes=new WeakMap(),pool=new Map(),bounds=new T.Box3();
  // Lists are counted, not emptied: an emptied array is grown again every frame.
  const masked=[],masks=[];
  let hidden=0;
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),part=new T.Matrix4();
  const tint=new T.Color(),white=new T.Color(),prototype=T.Object3D.prototype;
  let epoch=0;
  // A still room packs the same numbers every frame: write only what differs
  // and upload only that span. Instances past `count` are never read.
  function span(){
    let from=Infinity,to=0;
    return {
      reset(){from=Infinity;to=0;},
      put(array,values,at){
        for(let k=0;k<values.length;k++){
          const v=Math.fround(values[k]);
          if(array[at+k]!==v){array[at+k]=v;from=Math.min(from,at+k);to=Math.max(to,at+k+1);}
        }
      },
      send(attribute){
        if(!to)return;
        // Ranges wait until the batch is drawn: keep one, or a batch out of view collects them forever.
        for(const r of attribute.updateRanges){from=Math.min(from,r.start);to=Math.max(to,r.start+r.count);}
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(from,to-from);attribute.needsUpdate=true;
      }
    };
  }
  const matrices=span(),colors=span(),rgb=[0,0,0];
  // Dynamic pedestrians and traffic may move within one InstancedMesh.
  // Do not reuse bounds from the previous instance buffer.
  const versions=new WeakMap(),drawn=new WeakMap();
  function outside(o){
    const g=o.geometry,shape=o.isInstancedMesh?o:g;
    const position=g.attributes.position.version;
    let changed=versions.get(shape)!==position;
    if(o.isInstancedMesh){
      let last=drawn.get(shape);
      if(!last){drawn.set(shape,last={matrix:-1,count:-1});changed=true;}
      if(last.matrix!==o.instanceMatrix.version||last.count!==o.count){last.matrix=o.instanceMatrix.version;last.count=o.count;changed=true;}
    }
    if(changed||!shape.boundingBox){
      if(versions.get(g)!==g.attributes.position.version){
        g.computeBoundingBox();versions.set(g,g.attributes.position.version);
      }
      if(o.isInstancedMesh)o.computeBoundingBox();
      versions.set(shape,position);
    }
    return !frustum.intersectsBox(bounds.copy(shape.boundingBox).applyMatrix4(o.matrixWorld));
  }
  // A single batch may span nine storeys. Test individual boxes while
  // packing it; the three transformed half-axes bound even sheared boxes.
  const sphere=new T.Sphere();
  function boxInView(m){
    const e=m.elements;
    sphere.center.setFromMatrixPosition(m);
    const x=Math.abs(e[0])+Math.abs(e[4])+Math.abs(e[8]);
    const y=Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9]);
    const z=Math.abs(e[2])+Math.abs(e[6])+Math.abs(e[10]);
    sphere.radius=.5*Math.sqrt(x*x+y*y+z*z);
    return frustum.intersectsSphere(sphere);
  }
  const solid=new T.DodecahedronGeometry(1,1);
  // The two checks live apart from size(): the functions inside them would make
  // every call of size() keep its variables on the heap, for every box, every frame.
  function size(g){
    if(g.type==='DodecahedronGeometry'&&g.parameters.detail===1&&!g.index){
      const old=sizes.get(g);
      return old&&old.version===g.attributes.position.version?old.size:foliage(g);
    }
    if(g.type!=='BoxGeometry')return null;
    const old=sizes.get(g);
    return old&&old.version===g.attributes.position.version?old.size:box(g);
  }
  function foliage(g){
    const r=g.parameters.radius,a=g.attributes;
    // Compare attributes as the constructor type survives arbitrary edits.
    const valid=r>0&&['position','normal','uv'].every(name=>{
      const src=a[name]?.array,ref=solid.attributes[name].array;
      const scale=name==='position'?r:1;
      return src?.length===ref.length&&ref.every((v,i)=>Math.abs(src[i]-v*scale)<1e-6*scale);
    });
    const size=valid?new T.Vector3(r,r,r):null;
    sizes.set(g,{version:a.position.version,size});return size;
  }
  function box(g){
    const a=g.attributes;
    const {width:x,height:y,depth:z}=g.parameters;
    const valid=x>0&&y>0&&z>0&&g.index?.count===36&&a.position.count===24&&
      ['position','normal','uv','index'].every(key=>{
        const src=(key==='index'?g.index:a[key])?.array;
        const ref=(key==='index'?cube.index:cube.attributes[key]).array;
        return src?.length===ref.length&&ref.every((v,i)=>
          src[i]===Math.fround(key==='position'?v*[x,y,z][i%3]:v));
      });
    const size=valid?new T.Vector3(x,y,z):null;
    sizes.set(g,{version:a.position.version,size});return size;
  }
  // Every box is asked for its batch name on every frame. Building that string anew
  // each time was most of the page's garbage, so a mesh keeps the last one and it is
  // rebuilt only when one of the values in it has changed.
  const names=new WeakMap(),now=[];
  function key(o,m,shadows){
    // Plaster shares a single Standard material and roughness texture.
    // Opaque clones can share a batch only when their PBR settings agree.
    const plaster=m?.isMeshStandardMaterial&&m.userData.indoorPlaster;
    if(!(plaster||m?.isMeshLambertMaterial||m?.isMeshBasicMaterial||m?.isMeshPhongMaterial)||
       !m.visible||m.transparent||m.vertexColors||m.wireframe||m.alphaTest||m.alphaMap||
       m.normalMap||m.bumpMap||m.lightMap||m.aoMap||m.emissiveMap||m.envMap||m.specularMap||
       m.displacementMap||m.clippingPlanes||m.onBeforeCompile!==T.Material.prototype.onBeforeCompile||
       m.blending!==T.NormalBlending||m.stencilWrite||m.userData?.seasonal)return;
    let n=0;
    now[n++]=o.geometry.type;now[n++]=m.type;
    now[n++]=plaster?m.roughnessMap?.uuid:null;now[n++]=plaster?m.roughness:null;now[n++]=plaster?m.metalness:null;
    now[n++]=plaster?m.envMapIntensity:null;now[n++]=plaster?o.receiveShadow:null;
    now[n++]=m.map?.uuid;now[n++]=m.side;now[n++]=m.shadowSide;now[n++]=m.opacity;now[n++]=m.depthTest;now[n++]=m.depthWrite;now[n++]=m.depthFunc;
    now[n++]=m.colorWrite;now[n++]=m.polygonOffset;now[n++]=m.polygonOffsetFactor;now[n++]=m.polygonOffsetUnits;now[n++]=m.fog;now[n++]=m.flatShading;
    now[n++]=m.toneMapped;now[n++]=m.emissive?.r;now[n++]=m.emissive?.g;now[n++]=m.emissive?.b;now[n++]=m.emissiveIntensity;
    now[n++]=m.specular?.r;now[n++]=m.specular?.g;now[n++]=m.specular?.b;now[n++]=m.shininess;
    now[n++]=o.renderOrder;now[n++]=o.layers.mask;now[n++]=shadows&&o.castShadow;now[n++]=shadows&&o.receiveShadow;
    let last=names.get(o);
    if(!last){last={values:[],name:''};names.set(o,last);}
    const values=last.values;
    let same=values.length===n;
    for(let i=0;same&&i<n;i++)same=Object.is(values[i],now[i]);
    if(!same){for(let i=0;i<n;i++)values[i]=now[i];last.name=values.join('|');}
    return last.name;
  }
  function release(b){
    if(!b.mesh)return;
    scene.remove(b.mesh);
    // three still polls a linking material: freeing it now would throw there.
    if(b.mesh.userData.pending)b.mesh.userData.dead=true;
    else free(b.mesh);
    b.mesh=null;
  }
  function free(mesh){mesh.material.dispose();mesh.dispose();}
  function compile(mesh){
    const done=()=>{mesh.userData.pending=mesh.userData.linking=false;if(mesh.userData.dead)free(mesh);};
    mesh.userData.pending=true;
    renderer.compileAsync({traverse:visit=>visit(mesh),traverseVisible(){}},view,scene).then(done,done);
  }
  function linkFresh(){
    if(!fresh.length)return;
    const previous=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(target);   // the post pass draws another program variant
      for(const mesh of fresh)if(!mesh.userData.dead)compile(mesh);
    }finally{fresh.length=0;renderer.setRenderTarget(previous);}
  }
  function end(){
    for(let i=0;i<hidden;i++)masked[i].layers.mask=masks[i];
    hidden=0;
    for(const b of pool.values())if(b.mesh?.visible){b.mesh.visible=false;scene.remove(b.mesh);}
    if(link)linkFresh();
  }
  function mask(o){masks[hidden]=o.layers.mask;masked[hidden++]=o;o.layers.mask=0;}
  function begin(camera,shadows=false){
    epoch++;
    if(link){view=camera;target=renderer.getRenderTarget();}
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    scene.traverseVisible(o=>{
      if(!o.isMesh||o.isSkinnedMesh||o.morphTargetInfluences||o.customDepthMaterial||
        !o.layers.test(camera.layers)||o.onBeforeRender!==prototype.onBeforeRender||
        o.onAfterRender!==prototype.onAfterRender||o.geometry.drawRange.start||
        o.geometry.drawRange.count!==Infinity||o.customDistanceMaterial||!o.geometry.attributes.position)return;
      if(o.frustumCulled){
        if(!frustum.intersectsObject(o))return;
        if(!shadows && o.material?.isMeshLambertMaterial&&!o.material.displacementMap&&
           o.material.onBeforeCompile===T.Material.prototype.onBeforeCompile){
          if(outside(o)){mask(o);return;}
        }
      }
      if(!size(o.geometry)||o.matrixWorld.determinant()<0)return;
      const k=key(o,o.material,shadows);
      if(!k)return;
      let b=pool.get(k);
      if(!b){b={items:[],used:0,count:0};pool.set(k,b);}
      b.epoch=epoch;b.items[b.used++]=o;b.count+=o.isInstancedMesh?o.count:1;
    });
    for(const [k,b] of pool){
      if(epoch-b.epoch>60){release(b);pool.delete(k);continue;}
      // Forget meshes that left this batch, so that they can be freed.
      if(b.items.length>b.used)b.items.length=b.used;
      if(b.used>1&&b.count>0){
        const first=b.items[0];
        if(!b.mesh||b.mesh.instanceMatrix.count<b.count){
          release(b);
          const m=first.material.clone();m.color.copy(white);
          const geometry=first.geometry.type==='BoxGeometry'?cube:solid;
          const mesh=b.mesh=new T.InstancedMesh(geometry,m,2**Math.ceil(Math.log2(b.count)));
          mesh.name=geometry===cube?'Frame boxes':'Frame foliage';mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;
          mesh.renderOrder=first.renderOrder;mesh.layers.mask=first.layers.mask;
          mesh.castShadow=shadows&&first.castShadow;mesh.receiveShadow=(shadows||!!m.userData.indoorPlaster)&&first.receiveShadow;
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
          mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*3),3);
          mesh.instanceColor.setUsage(T.DynamicDrawUsage);
          if(link){mesh.userData.linking=true;mesh.visible=false;fresh.push(mesh);}
        }
        const mesh=b.mesh;
        if(mesh.userData.linking){b.used=0;b.count=0;continue;}
        matrices.reset();colors.reset();
        let i=0;
        for(const o of b.items){
          const scale=size(o.geometry);
          const cull=mesh.geometry===cube && o.isInstancedMesh && o.count>=32 && !(shadows&&o.castShadow);
          for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
            matrix.copy(o.matrixWorld);
            if(o.isInstancedMesh){o.getMatrixAt(j,part);matrix.multiply(part);}
            matrix.scale(scale);
            if(cull&&!boxInView(matrix))continue;
            tint.copy(o.material.color);
            if(o.instanceColor){o.getColorAt(j,partColor);tint.multiply(partColor);}
            matrices.put(mesh.instanceMatrix.array,matrix.elements,i*16);
            colors.put(mesh.instanceColor.array,tint.toArray(rgb),i*3);i++;
          }
          mask(o);
        }
        mesh.count=i;
        matrices.send(mesh.instanceMatrix);colors.send(mesh.instanceColor);
        mesh.visible=i>0;if(i)scene.add(mesh);
      }
      b.used=0;b.count=0;
    }
  }
  const partColor=new T.Color();
  function dispose(){fresh.length=0;end();masked.length=masks.length=0;for(const b of pool.values())release(b);pool.clear();cube.dispose();solid.dispose();}
  return {begin,end,dispose};
}
