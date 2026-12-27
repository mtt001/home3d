import {roomBatches} from './room_batches.js';
// Temporary render batches leave the editable home objects intact.
// isIdle() says whether the page is back in the plain bird view (no edit panel,
// no FPV). After an edit, the batches return once the page has been idle for
// idleMs with no further input.
export function createHomePerformance({THREE:T,scene,rooms,cx=0,cy=0,homeObjects,openRoot,lowerFloors,furnitureRoot,isIdle=()=>true,idleMs=1500,timers={set:(f,ms)=>setTimeout(f,ms),clear:id=>clearTimeout(id)}}){
  const batches=new T.Group();batches.name='Home render batches';scene.add(batches);
  let originals=[],hidden=[],worldEnabled=false,journey=null,editing=0,furnitureMeshes=[],fpv=false;
  let tower=false;
  let timer=null;
  function cancelRebatch(){if(timer!==null){timers.clear(timer);timer=null;}}
  function armRebatch(){
    cancelRebatch();
    if(!worldEnabled||journey||!editing)return;
    timer=timers.set(()=>{
      timer=null;
      if(!worldEnabled||journey||!editing)return;
      if(!isIdle()){armRebatch();return;}   // edit panel open or FPV active: look again later
      editing=0;rebuild();
    },idleMs);
  }
  // Later async loads can replace the visible chair/wall meshes without
  // changing any furniture id. Raycasting clients need the new mesh identities.
  let roomPass, visibilityRevision=0;
  function clearBatches(){
    visibilityRevision++;
    roomPass=null;
    for(const m of originals)m.visible=true;
    originals=[];furnitureMeshes=[];
    for(const m of [...batches.children]){batches.remove(m);m.geometry.dispose();}
    for(const m of sharedMaterials.values())m.dispose();
    sharedMaterials.clear();
  }
  // Lambert and Standard pieces merge; colour and plaster roughness maps are allowed (one
  // batch per texture, the uv attribute is carried over). Every other map,
  // per-object shader hook or clipping keeps a mesh on its own.
  function materialKey(m){
    if(!m||m.userData?.seasonal||m.vertexColors||m.wireframe||
      m.alphaMap||m.aoMap||m.lightMap||m.envMap||m.bumpMap||m.normalMap||
      m.displacementMap||m.emissiveMap||m.clippingPlanes||m.alphaTest||
      (m.onBeforeCompile!==T.Material.prototype.onBeforeCompile&&!m.userData?.windowGlow))return null;
    let kind;
    if(m.type==='MeshLambertMaterial')kind='L';
    else if(m.type==='MeshStandardMaterial'&&(!m.roughnessMap||m.userData?.indoorPlaster)&&!m.metalnessMap)kind=['S',m.roughness,m.metalness,m.envMapIntensity,m.roughnessMap?.uuid].join(',');
    else return null;
    if(m.userData?.windowGlow)kind+=',windowGlow';
    if(m.map)kind+=',map:'+m.map.uuid;
    return [kind,m.transparent,m.transparent?m.opacity:1,m.emissive.getHex(),m.emissiveIntensity,m.side,m.flatShading,
      m.depthTest,m.depthWrite,m.fog,m.toneMapped,m.polygonOffset,m.polygonOffsetFactor,
      m.polygonOffsetUnits,m.shadowSide,m.blending].join('/');
  }
  // Colours live in a vertex attribute, so every opaque Lambert piece of a
  // tile merges into one draw whatever its colour. Furniture batches are
  // flagged so a canvas click restores only the pieces that can be dragged.
  const sharedMaterials=new Map();
  function sharedMaterial(key,source){
    if(!sharedMaterials.has(key)){
      const m=source.clone();m.color.setRGB(1,1,1);m.vertexColors=true;m.needsUpdate=true;
      // All panes use the same world-height shader and daylight uniform.
      if(source.userData?.windowGlow)m.onBeforeCompile=source.onBeforeCompile;
      sharedMaterials.set(key,m);
    }
    return sharedMaterials.get(key);
  }
  function rebuild(siteOnly=false){
    clearBatches();
    if(!worldEnabled||(!siteOnly&&(journey==='outdoor'||(!journey&&!fpv&&editing===2))))return;
    if(tower)siteOnly=true;
    scene.updateMatrixWorld(true);
    const groups=new Map(),owners=new WeakMap(),inverse=new T.Matrix4().copy(scene.matrixWorld).invert();
    // The default overview (no journey, not editing) also merges the static
    // sub-groups of the fixed shell and the yard, door leaves and gate leaves
    // included: nothing moves them until a walk starts, and every walk or UI
    // event restores the editable meshes first (setJourney, beginEdit).
    const deep=!siteOnly&&!journey&&!fpv;
    // First person: only furniture (one batch per item, tagged with the item
    // id so the reticle and seat picking still resolve it) and the static yard
    // merge. Walls, windows and every door stay real meshes: FPV moves doors,
    // raycasts them by name and fades walls that block the avatar.
    // The two chairs stand aside, or out of the picture, at the living-room window (window_lean.js).
    const movable=o=>{const u=o.userData;return !!u&&(u.id==='客廳-1'||u.id==='客廳-3'||u.doorName||u.walkDoor||u.setGateOpen||u.setOfficeGateOpen||u.setJourneyEntry);};
    // Outdoor walk: the yard stays still except door leaves and gate pivots
    // (the office gate opens as the party passes). A gate that tags its
    // pivots (gatePivotsTagged) merges its fixed frame and building; an
    // untagged gate stays whole and apart.
    const outdoor=siteOnly&&journey==='outdoor';
    const swings=o=>{const u=o.userData;return !!u&&(u.doorName||u.walkDoor||u.gatePivot||u.setJourneyEntry||
      ((u.setGateOpen||u.setOfficeGateOpen)&&!u.gatePivotsTagged));};
    function visit(o,owner=null,furniture=false){
      // Entry opacity changes after FPV restores the overview. Do not freeze it into a static batch.
      if(!o.visible||o.userData?.entryFacade||o.userData?.isDog||o.userData?.switches||(fpv&&movable(o))||(outdoor&&swings(o)))return;
      if(o.isMesh&&!o.children.length&&!o.isInstancedMesh&&!o.isSkinnedMesh&&!Array.isArray(o.material)&&
        !o.morphTargetInfluences&&o.onBeforeRender===T.Object3D.prototype.onBeforeRender){
        const key=materialKey(o.material),g=o.geometry;
        if(key&&g?.attributes.position&&(!(o.material.map||o.material.roughnessMap)||g.attributes.uv)&&g.drawRange.start===0&&g.drawRange.count===Infinity){
          // Keep glass in the original depth-sort cells. Group opaque interior
          // pieces across the plan origin instead of splitting at both axes.
          const e=o.matrixWorld.elements,tile=[12,14].map(i=>o.material.transparent?Math.floor(e[i]/1000):Math.round(e[i]/4000)).join(',');
          const id=[tile,key,o.renderOrder,!!o.castShadow,!!o.receiveShadow,owner?.uuid??'',furniture?'f':'s'].join('|');
          if(!groups.has(id))groups.set(id,[]);
          groups.get(id).push(o);
          if(owner)owners.set(o,owner);
        }
      }
      for(const child of o.children)visit(child,owner,furniture);
    }
    if(!siteOnly)for(const root of homeObjects){
      if(fpv){
        if(root===furnitureRoot)for(const child of root.children)visit(child,child,true);
      }else if(root===furnitureRoot&&journey==='indoor'){
        for(const child of root.children)visit(child,child,true);
      }else visit(root,null,root===furnitureRoot);
    }
    // The apartment's fixed pieces are direct children. Door pivots, the
    // garden, trees and other moving groups remain separate.
    for(const object of openRoot.children){
      if(fpv&&object.name!=='Site · shared plan coordinates')continue;
      if(object.isMesh&&!object.children.length){if(!siteOnly)visit(object);}
      else if(deep&&object.visible&&object.name!=='Site · shared plan coordinates')visit(object);
      // Outdoors the yard is the whole home: merge it even when the walk's
      // upper-core cull still hides it for this one frame (a seek from the 4F
      // lobby straight to the street switches mode before the cull lifts).
      else if(object.name==='Site · shared plan coordinates'&&(object.visible||outdoor)){
        // The yard's fixed pieces are direct children; the office gate keeps
        // its swinging leaves (inside pivots) apart from its fixed frame.
        for(const part of object.children){
          if(deep||fpv||tower)visit(part);
          else if(outdoor&&!swings(part))visit(part);
          else if(part.isMesh&&!part.children.length)visit(part);
          else if(part.userData?.setGateOpen)
            for(const fixed of part.children)if(fixed.isMesh&&!fixed.children.length)visit(fixed);
        }
      }
    }
    for(const [gid,meshes] of groups){
      if(meshes.length<2)continue;
      const pieces=[],textured=!!(meshes[0].material.map||meshes[0].material.roughnessMap);let count=0;
      for(const m of meshes){
        const matrix=new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld);
        let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
        if(!g.attributes.normal)g.computeVertexNormals();
        g.applyMatrix4(matrix);
        pieces.push({g,flip:matrix.determinant()<0,color:m.material.color});count+=g.attributes.position.count;
      }
      const pos=new Float32Array(count*3),norm=new Float32Array(count*3),col=new Float32Array(count*3),uvs=textured?new Float32Array(count*2):null;
      let at=0;
      for(const {g,flip,color} of pieces){
        const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
        for(let i=0;i<p.count;i++){
          const j=flip?i-i%3+(i%3===0?0:3-i%3):i;
          pos[at]=p.getX(j);pos[at+1]=p.getY(j);pos[at+2]=p.getZ(j);
          norm[at]=n.getX(j);norm[at+1]=n.getY(j);norm[at+2]=n.getZ(j);
          col[at]=color.r;col[at+1]=color.g;col[at+2]=color.b;
          if(uvs){const k=at/3*2;uvs[k]=uv.getX(j);uvs[k+1]=uv.getY(j);}
          at+=3;
        }
        g.dispose();
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(pos,3));
      geometry.setAttribute('normal',new T.BufferAttribute(norm,3));
      geometry.setAttribute('color',new T.BufferAttribute(col,3));
      if(uvs)geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));
      geometry.computeBoundingSphere();
      const first=meshes[0],mesh=new T.Mesh(geometry,sharedMaterial(materialKey(first.material),first.material));
      mesh.renderOrder=first.renderOrder;mesh.userData.furniture=gid.endsWith('|f');mesh.userData.members=meshes;
      mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
      mesh.userData.journeyOwner=owners.get(first)??null;
      if(fpv&&mesh.userData.journeyOwner){
        for(let p=first;p&&p!==furnitureRoot&&mesh.userData.id===undefined;p=p.parent)mesh.userData.id=p.userData?.id;
      }
      batches.add(mesh);
      for(const original of meshes){original.visible=false;originals.push(original);}
    }
    if(fpv&&rooms?.length&&!journey)roomPass=roomBatches(T,batches,rooms,cx,cy);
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
    cancelRebatch();clearBatches();restoreOutside();journey=mode;editing=0;
    if(mode==='outdoor'){
      const roots=[...homeObjects,lowerFloors,...openRoot.children.filter(o=>o.name!=='Site · shared plan coordinates')];
      hidden=roots.map(o=>[o,o.visible]);
      roots.forEach(o=>{o.visible=false;});
      rebuild(true);
    }else rebuild();
  }
  function setFpv(active){
    active=!!active;
    if(fpv===active)return;
    cancelRebatch();clearBatches();fpv=active;editing=0;
    if(worldEnabled&&!journey)rebuild();
  }
  function setWorld(enabled){
    if(worldEnabled===enabled)return;
    cancelRebatch();worldEnabled=enabled;editing=0;rebuild();
  }
  // Restore editable meshes before picking or changing home objects.
  // Orbiting the canvas changes nothing, and picking raycasts the hidden
  // originals, so only a furniture hit (type 'furniture') restores furniture;
  // the fixed shell stays batched. Any other input restores everything.
  function beginEdit(event){beginEditNow(event);armRebatch();}
  function beginEditNow(event){
    // Petting/calling only animates the unbatched dogs and owner.
    if(event?.target?.closest?.('.dog-play [data-play="pet"],.dog-play [data-play="call"],.dog-play [aria-controls="dogActions"]'))return;
    if(fpv)return;   // first person keeps its own batches; setFpv restores them on exit
    if(!worldEnabled||journey||editing===2)return;
    if(event?.type==='pointerdown'&&event.target?.tagName==='CANVAS')return;
    if(event?.type==='furniture'){
      if(editing===1)return;
      editing=1;
      const restored=new Set();
      for(const m of [...batches.children])if(m.userData.furniture){
        batches.remove(m);m.geometry.dispose();
        for(const o of m.userData.members){o.visible=true;restored.add(o);}
      }
      originals=originals.filter(o=>!restored.has(o));
      return;
    }
    editing=2;clearBatches();
  }
  // Tower shows only the yard. Restore originals before the caller snapshots
  // visibility, and never include hidden apartment meshes in the yard batch.
  function setTower(active){
    cancelRebatch();editing=0;tower=active;
    rebuild();
  }
  return {get visibilityRevision(){return visibilityRevision;},get roomPass(){return roomPass;},setTower,batches,setJourney,setWorld,setFpv,beginEdit,get furnitureMeshes(){return furnitureMeshes;},get outside(){return journey==='outdoor';}};
}
