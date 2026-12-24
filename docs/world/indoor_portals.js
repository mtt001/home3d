// Indoors the street can only be seen through an opening. For one camera,
// skip the outdoor meshes that no window or outside door can show. This is a
// draw-time layer mask: nothing streams, unloads or changes visibility, so a
// turn, a lean out of the window or a walk outside finds everything in place.
const OUTSIDE_ROOM='後陽台';          // open to the sky: draw everything from it
const SIDE=20,LIFT=10,SKIN=2;       // cm of slack around each opening
const REACH=100;                    // cm; wind and water shaders move vertices

function contains(points,x,y){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}

// Windows and doors with a room on one side only, as boxes in scene coordinates.
export function openingBoxes(T,model,cx,cy){
  const rooms=model.rooms.filter(r=>r.name!==OUTSIDE_ROOM);
  const inRoom=(x,y)=>rooms.some(r=>contains(r.points,x,y));
  return model.openings.filter(o=>{
    if(o.type!=='window'&&o.type!=='door')return false;
    const length=Math.hypot(o.x1-o.x0,o.y1-o.y0),step=(o.t??15)+5;
    const x=(o.x0+o.x1)/2,y=(o.y0+o.y1)/2,nx=(o.y0-o.y1)/length*step,ny=(o.x1-o.x0)/length*step;
    return !(inRoom(x+nx,y+ny)&&inRoom(x-nx,y-ny));
  }).map(o=>{
    const along=o.y0===o.y1,deep=(o.t??15)/2+SKIN,px=along?SIDE:deep,pz=along?deep:SIDE;
    return new T.Box3(
      new T.Vector3(Math.min(o.x0,o.x1)-px-cx,(o.sill??0)-LIFT,Math.min(o.y0,o.y1)-pz-cy),
      new T.Vector3(Math.max(o.x0,o.x1)+px-cx,(o.top??model.wallHeight)+LIFT,Math.max(o.y0,o.y1)+pz-cy));
  });
}

// A merged street or a forest of instances has one box that some window always touches. Such a mesh gets a stand-in
// that draws only the parts a window can show: its triangles (or instances) sorted into cells once, the visible cells
// copied when the view changes. The original is untouched, so walking out or a lean has everything at once.
export const CHUNK={width:500,height:250};       // cm
export const HEAVY={mesh:1500,instanced:3000};   // triangles
export const INDOOR_DETAIL=4500;                 // cm; beyond this the low tree and planting levels do from indoors

const cellKey=(x,y,z)=>Math.floor(x/CHUNK.width)+','+Math.floor(y/CHUNK.height)+','+Math.floor(z/CHUNK.width);
const triangles=g=>(g.index?g.index.count:g.attributes.position.count)/3;

function splitMesh(T,mesh){
  const g=mesh.geometry,position=g.attributes.position,index=g.index?.array,count=triangles(g)*3,cells=new Map();
  const p=new T.Vector3(),corner=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  // A mesh with several materials keeps one run of indices for each of its groups.
  const ranges=Array.isArray(mesh.material)?g.groups:[{start:0,count}];
  ranges.forEach(({start,count:length},part)=>{
    for(let t=start;t<Math.min(start+length,count);t+=3){
      for(let k=0;k<3;k++)corner[k].fromBufferAttribute(position,index?index[t+k]:t+k).applyMatrix4(mesh.matrixWorld);
      p.copy(corner[0]).add(corner[1]).add(corner[2]).divideScalar(3);
      const key=cellKey(p.x,p.y,p.z);
      let cell=cells.get(key);
      if(!cell)cells.set(key,cell={box:new T.Box3(),items:ranges.map(()=>[])});
      for(const c of corner)cell.box.expandByPoint(c);
      for(let k=0;k<3;k++)cell.items[part].push(index?index[t+k]:t+k);
    }
  });
  const proxyGeometry=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(g.attributes))proxyGeometry.setAttribute(name,attribute);
  const out=new T.BufferAttribute(new Uint32Array(count),1);
  out.setUsage(T.DynamicDrawUsage);proxyGeometry.setIndex(out);
  g.boundingSphere??g.computeBoundingSphere();proxyGeometry.boundingSphere=g.boundingSphere;
  const proxy=new T.Mesh(proxyGeometry,mesh.material);
  const write=list=>{
    let n=0;
    proxyGeometry.clearGroups();
    ranges.forEach(({materialIndex},part)=>{
      const from=n;
      for(const cell of list)for(const i of cell.items[part])out.array[n++]=i;
      if(Array.isArray(mesh.material)&&n>from)proxyGeometry.addGroup(from,n-from,materialIndex);
    });
    out.needsUpdate=true;proxyGeometry.setDrawRange(0,n);
  };
  const free=()=>proxyGeometry.dispose();
  g.addEventListener('dispose',free);
  return {proxy,cells:[...cells.values()],write,version:()=>position.version};
}
function splitInstances(T,mesh){
  const g=mesh.geometry,cells=new Map(),m=new T.Matrix4(),box=new T.Box3();
  g.boundingBox??g.computeBoundingBox();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);box.copy(g.boundingBox).applyMatrix4(m.premultiply(mesh.matrixWorld));
    const c=box.getCenter(new T.Vector3()),key=cellKey(c.x,c.y,c.z);
    let cell=cells.get(key);
    if(!cell)cells.set(key,cell={box:new T.Box3(),items:[]});
    cell.box.union(box);cell.items.push(i);
  }
  // Indoors a builder's cheaper shape may stand in, at the same places.
  const proxy=new T.InstancedMesh(mesh.userData.indoorGeometry??g,mesh.material,mesh.count);
  if(mesh.instanceColor)proxy.instanceColor=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceColor.array.length),3);
  const write=list=>{
    let n=0;
    for(const cell of list)for(const i of cell.items){
      proxy.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(i*16,i*16+16),n*16);
      if(mesh.instanceColor)proxy.instanceColor.array.set(mesh.instanceColor.array.subarray(i*3,i*3+3),n*3);
      n++;
    }
    proxy.count=n;proxy.instanceMatrix.needsUpdate=true;if(proxy.instanceColor)proxy.instanceColor.needsUpdate=true;
  };
  mesh.addEventListener('dispose',()=>proxy.dispose());
  const version=()=>mesh.instanceMatrix.version+'/'+mesh.count+'/'+(mesh.instanceColor?.version??0);
  return {proxy,cells:[...cells.values()],write,version};
}

export function createIndoorPortals(T,{model,cx,cy,root,enabled=()=>true,shell=()=>[]}){
  const rooms=model.rooms.filter(r=>r.name!==OUTSIDE_ROOM);
  const height=model.wallHeight;
  const openings=openingBoxes(T,model,cx,cy);
  // Outdoor geometry reaching into a room is seen without any window.
  const interiors=rooms.map(r=>{
    const xs=r.points.map(p=>p[0]),ys=r.points.map(p=>p[1]);
    return new T.Box3(new T.Vector3(Math.min(...xs)+10-cx,2,Math.min(...ys)+10-cy),
      new T.Vector3(Math.max(...xs)-10-cx,height-2,Math.max(...ys)-10-cy));
  });
  const eye=new T.Vector3(),crop=new T.Matrix4(),view=new T.Matrix4(),bounds=new T.Box3();
  const corners=Array.from({length:8},()=>new T.Vector3()),cut=new T.Vector3(),projected=new T.Vector3();
  const frusta=openings.map(()=>new T.Frustum());
  const masked=[],masks=[],stamps=new WeakMap(),solid=new WeakSet();
  let open=0,budget=0,street=true;   // street: walking the first root, the world itself
  const splits=new WeakMap(),shown=[],lods=[];

  // The screen rectangle of one opening, as a frustum narrowed to it.
  function portal(box,camera){
    for(let i=0;i<8;i++)corners[i].set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,
      i&4?box.max.z:box.min.z).applyMatrix4(camera.matrixWorldInverse);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    const near=-camera.near;
    const add=p=>{
      projected.copy(p).applyMatrix4(camera.projectionMatrix);
      x0=Math.min(x0,projected.x);x1=Math.max(x1,projected.x);
      y0=Math.min(y0,projected.y);y1=Math.max(y1,projected.y);
    };
    for(let i=0;i<8;i++){
      const a=corners[i];
      if(a.z<=near)add(a);
      // Where a segment crosses the near plane, keep the crossing point.
      for(let j=i+1;j<8;j++){
        const b=corners[j];
        if((a.z<=near)!==(b.z<=near))add(cut.lerpVectors(a,b,(near-a.z)/(b.z-a.z)));
      }
    }
    x0=Math.max(-1,x0);y0=Math.max(-1,y0);x1=Math.min(1,x1);y1=Math.min(1,y1);
    if(!(x1>x0&&y1>y0))return;
    crop.set(2/(x1-x0),0,0,-(x1+x0)/(x1-x0), 0,2/(y1-y0),0,-(y1+y0)/(y1-y0), 0,0,1,0, 0,0,0,1);
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frusta[open++].setFromProjectionMatrix(crop.multiply(view));
  }
  // Traffic moves inside one InstancedMesh, so its bounds follow the buffer.
  function worldBox(o){
    const g=o.geometry,own=o.isInstancedMesh?o:g;
    const position=g.attributes.position.version;
    const stamp=o.isInstancedMesh?position+'/'+o.instanceMatrix.version+'/'+o.count:position;
    if(stamps.get(own)!==stamp||!own.boundingBox){own.computeBoundingBox();stamps.set(own,stamp);}
    return bounds.copy(own.boundingBox).applyMatrix4(o.matrixWorld).expandByScalar(REACH);
  }
  // A wall faded out of the camera's way is a window too.
  function seeThrough(){
    for(const mesh of shell()){
      const m=mesh.material;
      if(!m||Array.isArray(m))continue;
      if(!m.transparent)solid.add(mesh);
      else if(solid.has(mesh))return true;
    }
    return false;
  }
  function hide(o){
    if(!(o.isMesh||o.isLine||o.isPoints)||!o.geometry.attributes.position)return;
    // Unculled objects in the world (sky, rain, pools) have no trustworthy bounds. The floors below and the
    // courtyard also hold unculled batches that stand still and show without a window, so their bounds decide.
    if(o.isSkinnedMesh||street&&!o.frustumCulled){if(open)return;}
    else{
      const box=worldBox(o);
      if(interiors.some(room=>room.intersectsBox(box)))return narrow(o);   // a tile around the home: its cells decide
      for(let i=0;i<open;i++)if(frusta[i].intersectsBox(box))return narrow(o);
    }
    masks.push(o.layers.mask);masked.push(o);o.layers.mask=0;
  }
  const seen=box=>interiors.some(room=>room.intersectsBox(box))||frusta.slice(0,open).some(f=>f.intersectsBox(box));
  const grown=new T.Box3();
  // Draw only the visible cells of a heavy mesh, through its stand-in.
  function narrow(o){
    if(!o.isMesh||o.isSkinnedMesh||o.userData.standIn)return;
    const g=o.geometry,heavy=o.isInstancedMesh?triangles(g)*o.count>HEAVY.instanced:
      triangles(g)>HEAVY.mesh&&g.drawRange.start===0&&g.drawRange.count===Infinity&&!Object.keys(g.morphAttributes).length;
    if(!heavy)return;
    let split=splits.get(o);
    if(split&&(split.made!==split.version()||split.geometry!==g)){split.proxy.removeFromParent();splits.delete(o);split=null;}
    if(!split){
      // One or two meshes are sorted a frame; until then a mesh is drawn whole, as before.
      if(budget<=0||!o.parent)return;
      budget--;
      split=(o.isInstancedMesh?splitInstances:splitMesh)(T,o);
      split.made=split.version();split.geometry=g;split.signature=null;
      const proxy=split.proxy;
      proxy.userData.standIn=true;proxy.userData.of=o;proxy.layers.mask=0;proxy.frustumCulled=false;proxy.matrixAutoUpdate=false;
      splits.set(o,split);
    }
    const list=split.cells.filter(cell=>seen(grown.copy(cell.box).expandByScalar(REACH)));
    if(list.length===split.cells.length&&!o.userData.indoorGeometry)return;
    const signature=list.map(cell=>split.cells.indexOf(cell)).join();
    if(signature!==split.signature){split.signature=signature;split.write(list);}
    shown.push([o,split.proxy]);
  }
  // The parents are changed after the walk over them, not during it.
  function swap(){
    for(const [o,proxy] of shown){
      proxy.matrix.copy(o.matrix);proxy.renderOrder=o.renderOrder;proxy.receiveShadow=o.receiveShadow;
      proxy.onBeforeRender=o.onBeforeRender;o.parent.add(proxy);proxy.updateMatrixWorld(true);
      proxy.layers.mask=o.layers.mask;proxy.visible=true;
      masks.push(o.layers.mask);masked.push(o);o.layers.mask=0;
    }
  }
  function end(){
    // Stand-ins exist only inside the pass: nothing else finds them in the scene.
    for(const [,proxy] of shown){proxy.layers.mask=0;proxy.removeFromParent();}
    shown.length=0;
    for(const [level,distance] of lods)level.distance=distance;
    lods.length=0;
    for(let i=0;i<masked.length;i++)masked[i].layers.mask=masks[i];
    masked.length=masks.length=0;
  }
  function begin(camera){
    end();                               // a render that threw left masks behind
    const outdoor=[root()].flat().filter(g=>g?.visible);
    const through=seeThrough();          // learn the opaque walls even while off
    if(!outdoor.length||through||!enabled())return 0;
    camera.updateMatrixWorld();
    camera.getWorldPosition(eye);
    if(!(eye.y>0&&eye.y<height)||!rooms.some(r=>contains(r.points,eye.x+cx,eye.z+cy)))return 0;
    open=0;
    for(const box of openings)portal(box,camera);
    budget=2;
    for(const group of outdoor){
      group.traverse(o=>{
        if(o.isLOD)for(const level of o.levels.slice(1))if(level.distance>INDOOR_DETAIL){lods.push([level,level.distance]);level.distance=INDOOR_DETAIL;}
      });
      street=group===outdoor[0];
      group.traverseVisible(hide);
    }
    swap();
    return masked.length;
  }
  return {begin,end};
}
