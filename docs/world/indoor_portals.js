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
  let open=0;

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
    // Unculled objects (sky, rain, pools) have no trustworthy bounds.
    if(!o.frustumCulled||o.isSkinnedMesh){if(open)return;}
    else{
      const box=worldBox(o);
      if(interiors.some(room=>room.intersectsBox(box)))return;
      for(let i=0;i<open;i++)if(frusta[i].intersectsBox(box))return;
    }
    masks.push(o.layers.mask);masked.push(o);o.layers.mask=0;
  }
  function end(){
    for(let i=0;i<masked.length;i++)masked[i].layers.mask=masks[i];
    masked.length=masks.length=0;
  }
  function begin(camera){
    end();                               // a render that threw left masks behind
    const outdoor=root();
    const through=seeThrough();          // learn the opaque walls even while off
    if(!outdoor?.visible||through||!enabled())return 0;
    camera.updateMatrixWorld();
    camera.getWorldPosition(eye);
    if(!(eye.y>0&&eye.y<height)||!rooms.some(r=>contains(r.points,eye.x+cx,eye.z+cy)))return 0;
    open=0;
    for(const box of openings)portal(box,camera);
    outdoor.traverseVisible(hide);
    return masked.length;
  }
  return {begin,end};
}
