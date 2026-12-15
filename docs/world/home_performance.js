// Temporary render batches leave the editable home objects intact.
export function createHomePerformance({THREE:T,scene,homeObjects,openRoot,lowerFloors,furnitureRoot}){
  const batches=new T.Group();batches.name='Home render batches';scene.add(batches);
  let originals=[],hidden=[],worldEnabled=false,journey=null,editing=false,furnitureMeshes=[];
  function clearBatches(){
    for(const m of originals)m.visible=true;
    originals=[];furnitureMeshes=[];
    for(const m of [...batches.children]){batches.remove(m);m.geometry.dispose();}
  }
  function materialKey(m){
    if(!m||m.type!=='MeshLambertMaterial'||m.transparent||m.vertexColors||m.wireframe||
      m.map||m.alphaMap||m.aoMap||m.lightMap||m.envMap||m.bumpMap||m.normalMap||
      m.displacementMap||m.emissiveMap||m.clippingPlanes||m.alphaTest||
      m.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return null;
    return [m.color.getHex(),m.emissive.getHex(),m.emissiveIntensity,m.side,m.flatShading,
      m.depthTest,m.depthWrite,m.fog,m.toneMapped,m.polygonOffset,m.polygonOffsetFactor,
      m.polygonOffsetUnits,m.shadowSide,m.blending].join('/');
  }
  function rebuild(){
    clearBatches();
    if(!worldEnabled||journey==='outdoor'||(!journey&&editing))return;
    scene.updateMatrixWorld(true);
    const groups=new Map(),owners=new WeakMap(),inverse=new T.Matrix4().copy(scene.matrixWorld).invert();
    function visit(o,owner=null){
      if(!o.visible||o.userData?.isDog)return;
      if(o.isMesh&&!o.children.length&&!o.isInstancedMesh&&!o.isSkinnedMesh&&!Array.isArray(o.material)&&
        !o.morphTargetInfluences&&o.onBeforeRender===T.Object3D.prototype.onBeforeRender){
        const key=materialKey(o.material),g=o.geometry;
        if(key&&g?.attributes.position&&g.drawRange.start===0&&g.drawRange.count===Infinity){
          const e=o.matrixWorld.elements,tile=[12,14].map(i=>Math.floor(e[i]/1000)).join(',');
          const id=[tile,key,!!o.castShadow,!!o.receiveShadow,owner?.uuid??''].join('|');
          if(!groups.has(id))groups.set(id,[]);
          groups.get(id).push(o);
          if(owner)owners.set(o,owner);
        }
      }
      for(const child of o.children)visit(child,owner);
    }
    for(const root of homeObjects){
      if(root===furnitureRoot&&journey==='indoor'){
        for(const child of root.children)visit(child,child);
      }else visit(root);
    }
    // The apartment's fixed pieces are direct children. Door pivots, the
    // garden, trees and other moving groups remain separate.
    for(const object of openRoot.children)
      if(object.isMesh&&!object.children.length)visit(object);
    for(const meshes of groups.values()){
      if(meshes.length<2)continue;
      const pieces=[];let count=0;
      for(const m of meshes){
        const matrix=new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld);
        let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
        if(!g.attributes.normal)g.computeVertexNormals();
        g.applyMatrix4(matrix);
        pieces.push({g,flip:matrix.determinant()<0});count+=g.attributes.position.count;
      }
      const pos=new Float32Array(count*3),norm=new Float32Array(count*3);let at=0;
      for(const {g,flip} of pieces){
        const p=g.attributes.position,n=g.attributes.normal;
        for(let i=0;i<p.count;i++){
          const j=flip?i-i%3+[0,2,1][i%3]:i;
          pos.set([p.getX(j),p.getY(j),p.getZ(j)],at);
          norm.set([n.getX(j),n.getY(j),n.getZ(j)],at);at+=3;
        }
        g.dispose();
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(pos,3));
      geometry.setAttribute('normal',new T.BufferAttribute(norm,3));
      geometry.computeBoundingSphere();
      const first=meshes[0],mesh=new T.Mesh(geometry,first.material);
      mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
      mesh.userData.journeyOwner=owners.get(first)??null;
      batches.add(mesh);
      for(const original of meshes){original.visible=false;originals.push(original);}
    }
    if(journey==='indoor'&&furnitureRoot){
      const byOwner=new Map(furnitureRoot.children.map(o=>[o,[]]));
      function collect(o,owner,visible=true){
        visible=visible&&o.visible;
        if(visible&&o.isMesh)byOwner.get(owner)?.push(o);
        for(const child of o.children)collect(child,owner,visible);
      }
      for(const [owner] of byOwner)collect(owner,owner);
      for(const mesh of batches.children)byOwner.get(mesh.userData.journeyOwner)?.push(mesh);
      furnitureMeshes=[...byOwner.values()].filter(meshes=>meshes.length);
      batches.updateMatrixWorld(true);
    }
  }
  function restoreOutside(){
    for(const [o,visible] of hidden)o.visible=visible;
    hidden=[];
  }
  function setJourney(mode){
    if(journey===mode)return;
    clearBatches();restoreOutside();journey=mode;editing=false;
    if(mode==='outdoor'){
      const roots=[...homeObjects,lowerFloors,...openRoot.children.filter(o=>o.name!=='Site · shared plan coordinates')];
      hidden=roots.map(o=>[o,o.visible]);
      roots.forEach(o=>{o.visible=false;});
    }else rebuild();
  }
  function setWorld(enabled){
    if(worldEnabled===enabled)return;
    worldEnabled=enabled;editing=false;rebuild();
  }
  // Restore editable meshes before picking or changing home objects.
  function beginEdit(){
    if(worldEnabled&&!journey&&!editing){editing=true;clearBatches();}
  }
  return {setJourney,setWorld,beginEdit,get furnitureMeshes(){return furnitureMeshes;},get outside(){return journey==='outdoor';}};
}
