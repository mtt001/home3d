// Static kitchen fittings in cabinet-local centimetres. Front is -z.
export function mergeKitchen(T, group) {
  group.updateMatrixWorld(true);
  const inverse=group.matrixWorld.clone().invert(), batches=new Map();
  group.traverse(o=>{
    if(!o.isMesh) return;
    const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    geo.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    const mat=o.material, metal=mat.metalness>.35 ? .5 : 0;
    const key=[mat.type,mat.transparent?mat.opacity:1,metal].join(':');
    if(!batches.has(key)){
      const combined=mat.clone();combined.color.set(0xffffff);
      combined.vertexColors=true;combined.metalness=metal;
      batches.set(key,{mat:combined,geos:[]});
    }
    const colors=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3) mat.color.toArray(colors,i);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    batches.get(key).geos.push(geo);
  });
  group.clear();
  for(const {mat,geos} of batches.values()){
    const count=geos.reduce((n,g)=>n+g.attributes.position.count,0);
    const pos=new Float32Array(count*3), norm=new Float32Array(count*3), colors=new Float32Array(count*3);
    let at=0;
    for(const g of geos){
      pos.set(g.attributes.position.array,at);
      norm.set(g.attributes.normal.array,at);
      colors.set(g.attributes.color.array,at);
      at+=g.attributes.position.array.length;
      g.dispose();
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    geo.setAttribute('normal',new T.BufferAttribute(norm,3));
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    const mesh=new T.Mesh(geo,mat);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}
// The parked kettle is replaced by the held kettle during the existing brew scene.
let activity=null;
const parked=new Set(),cups=new Set(),brewSets=new Set(),brewMugs=new Set();
let mugTaken=false;
export function registerBrewMug(group){
 brewMugs.add(new WeakRef(group));group.visible=!mugTaken;
}
export function setBrewMugTaken(taken){
 if(mugTaken===taken)return;
 mugTaken=taken;
 for(const ref of brewMugs){const group=ref.deref();if(group)group.visible=!taken;else brewMugs.delete(ref);}
 for(const ref of cups){const group=ref.deref()?.parent;if(group?.name==='parked-brew-cup-fill')group.visible=!taken&&activity!=='brew';}
}
let onPlate=false;
export function setBrewOnPlate(value){onPlate=!!value;}
function settleBrewSet(entry) {
 const cone=entry.cone.deref(),beaker=entry.beaker.deref();
 if(!cone||!beaker)return false;
 // The merged cone is expressed in counter coordinates. Move the complete
 // filter assembly onto the dry landing used by the brew animation.
 cone.position.copy(entry.coneHome);
 if(onPlate){cone.position.x+=12;cone.position.y-=13.4;cone.position.z-=19;}
 entry.wet.deref().visible=onPlate;
 const remaining=entry.remaining.deref(),level=8.5*(1-.7*served);
 remaining.visible=onPlate;
 remaining.scale.y=level;remaining.position.y=2.2+.45+level/2;
 return true;
}
let served=0;
export function registerBrewCup(mesh){
 cups.add(new WeakRef(mesh));fitCup(mesh);
 const corner=mesh.parent?.parent,cone=corner?.getObjectByName('brew-cone'),beaker=corner?.getObjectByName('brew-beaker');
 if(cone&&beaker){
  const wet=mesh.clone(),remaining=mesh.clone();
  wet.material=wet.material.clone();wet.material.color.set(0x51301b);
  wet.name='parked-wet-filter';wet.position.set(-12,20.5,-3);wet.scale.set(3.9/3.8,1.2,3.9/3.8);
  remaining.name='parked-beaker-coffee';remaining.position.set(-12,3.925,-3);remaining.scale.set(3.75/3.8,2.55,3.75/3.8);
  wet.visible=remaining.visible=false;cone.add(wet);beaker.add(remaining);
  brewSets.add({cone:new WeakRef(cone),beaker:new WeakRef(beaker),coneHome:cone.position.clone(),wet:new WeakRef(wet),remaining:new WeakRef(remaining)});
 }
}
function fitCup(mesh){
 mesh.visible=served>.001;mesh.scale.y=Math.max(.001,7*served);mesh.position.set(-12,.5+3.5*served,-20);
}
export function setBrewServed(value){
 if(value===served)return;
 served=value;
 for(const ref of cups){const m=ref.deref();if(m)fitCup(m);else cups.delete(ref);}
}
// What the last meal left in the two dishes (kitchen_dogmeal.js). Their one mesh is in the order
// dish, greens, chicken, kibble, and he puts the chicken in first: drawing less of it takes food out.
const fill=new Map();
function fillDish(group){
  const some=fill.get(group.name),cut=group.userData.upTo;
  if(some&&cut)for(const m of group.children)m.geometry.setDrawRange(0,!some.chicken?cut.chicken:!some.kibble?cut.kibble:Infinity);
}
export function setDishFill(key,chicken,kibble){
  const name='parked-'+key,was=fill.get(name);
  if(was&&was.chicken===chicken&&was.kibble===kibble)return;
  fill.set(name,{chicken,kibble});
  for(const {ref} of parked){const g=ref.deref();if(g?.name===name)fillDish(g);}
}
// The second dish waits behind the grinder until the meal uses the front strip: at its working
// place it would stand in the bean jar.
function parkDish(group){
  if(group.name==='parked-bowlB'){
    if(mealSet||activity==='bowls')group.position.set(0,0,0);
    else group.position.set(9,0,35.3);
  }
}
// The counter stays laid for the meal (dish B at its place, the bean jar away) from the frame of the cut
// to it until he has left the kitchen (fpv.js).
let mealSet=false;
const laid=group=>mealSet&&group.name==='brew-beans';
export function setMealSet(on){
  if(on===mealSet)return;
  mealSet=on;
  for(const entry of parked){
    const g=entry.ref.deref();
    if(g){parkDish(g);if(g.name==='brew-beans')g.visible=!on&&!entry.hiddenDuring.includes(activity);}
  }
}
export function parkKitchen(group,hiddenDuring){
  group.userData.switches=true;   // shown, hidden and moved later: never part of a static batch
  parkDish(group);
  if(group.name==='parked-brew-mug'){
    registerBrewMug(group);
    return group;
  }
  if(group.name==='parked-brew-cup-fill')hiddenDuring=hiddenDuring.filter(id=>id!=='coffee');
  group.visible=!hiddenDuring.includes(activity);
  fillDish(group);
  if(group.name==='parked-brew-cup-fill'&&mugTaken)group.visible=false;
  parked.add({ref:new WeakRef(group),hiddenDuring});
  return group;
}
export function setKitchenActivity(id){
  if(id===activity)return;
  activity=id;
  if(id==='brew'||id==='bowls'){onPlate=false;setBrewServed(0);}
  for(const entry of brewSets)if(!settleBrewSet(entry))brewSets.delete(entry);
  for(const entry of parked){const g=entry.ref.deref();if(g){parkDish(g);g.visible=!entry.hiddenDuring.includes(id)&&!laid(g)&&!(g.name==='parked-brew-cup-fill'&&mugTaken);}else parked.delete(entry);}
}
function rounded(T,w,d,r) {
  const s=new T.Shape(), x=-w/2, y=-d/2;
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+d-r);s.quadraticCurveTo(x+w,y+d,x+w-r,y+d);
  s.lineTo(x+r,y+d);s.quadraticCurveTo(x,y+d,x,y+d-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
  return s;
}
export function kitchenSink(T,w,d,h,register=true){
  const g=new T.Group();g.name='recessed-kitchen-sink';
  const cache=new Map();
  const mat=(c,metal=0)=>{const key=c+metal;if(!cache.has(key)) cache.set(key,new T.MeshStandardMaterial({color:c,metalness:metal,roughness:metal?.29:.65,side:T.DoubleSide}));return cache.get(key);};
  const add=(geo,c,x,y,z,metal=0)=>{const m=new T.Mesh(geo,mat(c,metal));m.position.set(x,y,z);g.add(m);return m;};
  const box=(a,b,c,col,x,y,z,mt=0)=>add(new T.BoxGeometry(a,b,c),col,x,y,z,mt);
  const cyl=(a,b,l,col,x,y,z,mt=0,n=24,open=false)=>add(new T.CylinderGeometry(a,b,l,n,1,open),col,x,y,z,mt);
  const tube=(pts,r,col,mt)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),14,r,6,false),col,0,0,0,mt);
  const steel='#aab5ba', bright='#c9d2d5', dark='#505b60';
  // Extruded counter with an actual opening. Shape XY maps to world X,-Z.
  const top=rounded(T,w+.02,d,.05);
  const hole=rounded(T,48,37,5);
  const points=hole.getPoints(5).map(p=>new T.Vector2(p.x-6,p.y+2));
  top.holes.push(new T.Path(points));
  const slab=new T.Mesh(new T.ExtrudeGeometry(top,{depth:4,bevelEnabled:false,curveSegments:5}),new T.MeshLambertMaterial({color:'#585a5b'}));
  g.add(slab); slab.position.set(0,h-4,0);
  slab.rotation.x=-Math.PI/2;
  // Rounded stainless lip, sloped walls, floor. Rings are continuous.
  const outline=(ww,dd,rr)=>rounded(T,ww,dd,rr).getPoints(5).slice(0,-1);
  function ringSurface(a,ay,b,by,col,mt){
    const p=[],idx=[];
    for(const [arr,y] of [[a,ay],[b,by]]) for(const q of arr) p.push(q.x-6,y,-q.y-2);
    const n=a.length;
    for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,j,n+i,j,n+j,n+i);}
    const geo=new T.BufferGeometry();geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.computeVertexNormals();
    add(geo,col,0,0,0,mt);
  }
  const outer=outline(50,39,6), inner=outline(47,36,5), bottom=outline(39,28,6);
  ringSurface(outer,h+.18,inner,h+.18,bright,.55);
  ringSurface(inner,h+.18,bottom,h-15,steel,.5);
  const floor=add(new T.ShapeGeometry(rounded(T,39,28,6),5),steel,-6,h-15,-2,.5);
  floor.rotation.x=-Math.PI/2;
  cyl(4.2,4.2,.45,bright,-6,h-14.7,-2,.55);
  cyl(3.5,3.5,.48,dark,-6,h-14.4,-2,.4);
  for(let i=-2;i<=2;i++) box(.35,.18,Math.sqrt(10-i*i)*1.7,steel,-6+i*1.05,h-14.08,-2,.5);
  // Narrow steel drainer lip with recessed-looking pressed channels.
  box(5.6,.3,36,steel,-w/2+3,h+.15,-2,.5);
  for(let i=0;i<6;i++) box(4,.12,.35,'#626e73',-w/2+3,h+.34,-16+i*5,.4);
  // Low single-lever mixer, bent spout faces the basin.
  const z=d/2-5, x=0;
  cyl(3.3,3.3,1.1,bright,x,h+.55,z,.6);
  cyl(2.1,2.5,12,steel,x,h+6.5,z,.6);
  tube([[x,h+8,z],[x,h+17,z-1],[x,h+22,z-8],[x,h+21,z-16],[x,h+20,z-16]],1.45,bright,.6);
  cyl(1.6,1.6,1.5,dark,x,h+19.75,z-16,.5);
  box(1.6,1.5,9,bright,x+2.2,h+13,z-2,.6);
  // Gooseneck kettle on the narrow dry strip beside the sink.
  const kettleStart=g.children.length;
  const kx=28,kz=-12;
  cyl(4.6,4.2,10,steel,kx,h+5,kz,.65,24,true);
  cyl(4.65,4.65,.55,bright,kx,h+10,kz,.65,24,true);
  cyl(4.2,4.2,.3,dark,kx,h+8.5,kz,.25);
  tube([[kx+3,h+2,kz],[kx+6,h+3,kz],[kx+8,h+9,kz],[kx+10,h+11,kz]],.65,bright,.6);
  tube([[kx-4,h+8,kz],[kx-7,h+8,kz],[kx-7,h+2,kz],[kx-4,h+2,kz]],.9,bright,.6);
  // The thermometer rises from the edge of the pot and faces the cook.
  box(.35,3,.35,steel,kx-4,h+10.8,kz-1,.5);
  const dial=cyl(1.8,1.8,.7,bright,kx-4,h+12,kz-1,.5);
  dial.rotation.x=Math.PI/2;
  const face=cyl(1.45,1.45,.1,'#f4f1e8',kx-4,h+12,kz-1.4);
  face.rotation.x=Math.PI/2;
  box(.18,1.65,.12,'#a63e32',kx-4,h+12,kz-1.5).rotation.z=-.55;
  const kettle=new T.Group();
  for(const m of g.children.slice(kettleStart))kettle.add(m);
  mergeKitchen(T,kettle);
  // Wall-mounted immersion blender. Grip above shaft and flared blade guard.
  const bx=29,bz=d/2-2.7;
  box(7,9,1.4,'#697277',bx,h+39,bz+2);
  box(5,3,5,dark,bx,h+42,bz-.1);
  box(6,5,2,dark,bx,h+39,bz+1);
  cyl(2.4,2.8,12,'#25282a',bx,h+39,bz-1,.15);
  cyl(2.7,2.4,2,'#25282a',bx,h+46,bz-1,.15);
  box(1.5,4,.6,'#46494b',bx,h+42,bz-3.5);
  cyl(2.55,2.55,1,'#75bd43',bx,h+31.5,bz-1);
  cyl(2.1,1.45,12,steel,bx,h+25,bz-1,.65);
  cyl(1.5,3.1,4,bright,bx,h+17,bz-1,.65,20,true);
  cyl(3.05,3.05,.45,steel,bx,h+15,bz-1,.65,20,true);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;box(.6,1.8,.6,dark,bx+2.3*Math.cos(a),h+16,bz-1+2.3*Math.sin(a));}
  mergeKitchen(T,g);
  kettle.name='kitchen-parked-kettle';if(register)parkKitchen(kettle,['brew','wash']);
  g.add(kettle);
  return g;
}
