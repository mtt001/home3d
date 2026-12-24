import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createIndoorPortals,openingBoxes} from './indoor_portals.js';

const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
const skip=!T&&'needs HOME3D_THREE_MODULE';
const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url),'utf8'));
const cx=435,cy=308;

test('every window and outside door counts, inside doors do not',{skip},()=>{
  const want=model.openings.filter(o=>o.type==='window'||/大門|後門/.test(o.name)).length;
  assert.equal(openingBoxes(T,model,cx,cy).length,want);
  assert.equal(model.openings.filter(o=>o.type==='door').length,4,'a new door needs a look at this test');
});

function setup({enabled=()=>true,shell=()=>[]}={}){
  const scene=new T.Scene(),root=new T.Group();scene.add(root);
  const put=(x,y,z,size=50)=>{
    const m=new T.Mesh(new T.BoxGeometry(size,size,size),new T.MeshBasicMaterial());
    m.position.set(x-cx,y,z-cy);root.add(m);return m;
  };
  const street=put(783,100,-900),     // out beyond the living-room window
    behind=put(783,100,1600),         // beyond the south wall: no opening there
    under=put(783,-1000,190),inside=put(783,100,190),sky=put(0,0,0,100000);
  sky.frustumCulled=false;
  scene.updateMatrixWorld();
  const camera=new T.PerspectiveCamera(45,4/3,10,30000);
  const look=(px,py,y=160,h=160)=>{camera.position.set(783-cx,y,190-cy);camera.lookAt(px-cx,h,py-cy);camera.updateMatrixWorld();};
  const portals=createIndoorPortals(T,{model,cx,cy,root:()=>root,enabled,shell});
  const drawn=()=>{portals.begin(camera);const d=m=>m.layers.mask!==0;
    const r={street:d(street),behind:d(behind),under:d(under),inside:d(inside),sky:d(sky)};portals.end();
    assert.ok(root.children.every(m=>m.layers.mask===1&&m.visible),'the mask lasts one draw');return r;};
  return {camera,look,drawn};
}

test('facing the window the street is drawn and what no opening shows is not',{skip},()=>{
  const {look,drawn}=setup();
  look(783,-900);
  assert.deepEqual(drawn(),{street:true,behind:false,under:false,inside:true,sky:true});
});

test('facing a blank wall nothing outdoors is drawn',{skip},()=>{
  const {camera,drawn}=setup();
  camera.position.set(930-cx,160,200-cy);camera.lookAt(2000-cx,160,200-cy);camera.updateMatrixWorld();
  const r=drawn();
  assert.equal(r.street,false);assert.equal(r.sky,false);assert.equal(r.inside,true);
});

test('outside the rooms, on the back balcony or switched off, everything is drawn',{skip},()=>{
  const all={street:true,behind:true,under:true,inside:true,sky:true};
  const {camera,drawn}=setup();
  for(const [x,y,z] of [[783,160,-60],[-20,160,500],[783,400,190]]){     // lean, balcony, above
    camera.position.set(x-cx,y,z-cy);camera.lookAt(x-cx,y,2000);camera.updateMatrixWorld();
    assert.deepEqual(drawn(),all);
  }
  const off=setup({enabled:()=>false});off.look(783,1600);
  assert.deepEqual(off.drawn(),all);
});

test('a wall faded out of the way draws the whole street again',{skip},()=>{
  const wall={material:{transparent:false}};
  const {look,drawn}=setup({shell:()=>[wall,{material:{transparent:true}}]});
  look(783,-900);
  assert.equal(drawn().behind,false,'glass that was never solid changes nothing');
  wall.material={transparent:true};
  assert.equal(drawn().behind,true);
});

test('a heavy mesh and a heavy set of instances draw only the cells a window shows, and are whole again after',{skip},()=>{
  const scene=new T.Scene(),root=new T.Group();scene.add(root);
  // One merged buffer: a patch out beyond the living-room window and a patch behind the south wall.
  const patch=(x,z)=>new T.PlaneGeometry(200,200,30,30).rotateX(-Math.PI/2).translate(x-cx,100,z-cy).toNonIndexed();
  const a=patch(783,-900),b=patch(783,3000),g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([...a.attributes.position.array,...b.attributes.position.array],3));
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial());root.add(mesh);
  const trees=new T.InstancedMesh(new T.SphereGeometry(40,16,12),new T.MeshBasicMaterial(),20);
  for(let i=0;i<20;i++)trees.setMatrixAt(i,new T.Matrix4().setPosition(783-cx+i,100,(i<8?-900:3000)-cy));
  root.add(trees);scene.updateMatrixWorld();
  const camera=new T.PerspectiveCamera(45,4/3,10,30000);
  camera.position.set(783-cx,160,190-cy);camera.lookAt(783-cx,100,-900-cy);camera.updateMatrixWorld();
  const portals=createIndoorPortals(T,{model,cx,cy,root:()=>root});
  portals.begin(camera);
  const drawn=root.children.filter(o=>o.layers.mask!==0);
  assert.equal(drawn.length,2);assert.ok(drawn.every(o=>o.userData.standIn));
  assert.equal(drawn.find(o=>o.isInstancedMesh).count,8);
  assert.equal(drawn.find(o=>!o.isInstancedMesh).geometry.drawRange.count,a.attributes.position.count);
  portals.end();
  assert.deepEqual([mesh.layers.mask,trees.layers.mask,trees.count,mesh.geometry],[1,1,20,g]);
  assert.ok(drawn.every(o=>o.layers.mask===0),'stand-ins never show outside the pass');
  portals.begin(camera);                              // and they are back for every later frame
  assert.equal(root.children.filter(o=>o.layers.mask!==0&&o.userData.standIn).length,2);portals.end();
  // Outside the flat nothing is narrowed.
  camera.position.set(783-cx,1000,190-cy);camera.updateMatrixWorld();
  assert.equal(portals.begin(camera),0);assert.equal(mesh.layers.mask,1);portals.end();
});

test('several roots, material groups, and a cheaper indoor shape that stays when every cell is seen',{skip},()=>{
  const scene=new T.Scene(),root=new T.Group(),below=new T.Group();scene.add(root,below);
  const g=new T.BoxGeometry(200,200,6000,8,8,60);                    // six groups, one end behind the home
  const mesh=new T.Mesh(g,g.groups.map(()=>new T.MeshBasicMaterial()));mesh.position.set(783-cx,-200,1500-cy);below.add(mesh);
  const trees=new T.InstancedMesh(new T.SphereGeometry(40,16,12),new T.MeshBasicMaterial(),10);
  for(let i=0;i<10;i++)trees.setMatrixAt(i,new T.Matrix4().setPosition(783-cx+i,100,-900-cy));
  trees.userData.indoorGeometry=new T.IcosahedronGeometry(40,0);
  root.add(trees);scene.updateMatrixWorld();
  const camera=new T.PerspectiveCamera(45,4/3,10,30000);
  camera.position.set(783-cx,160,190-cy);camera.lookAt(783-cx,100,-900-cy);camera.updateMatrixWorld();
  const portals=createIndoorPortals(T,{model,cx,cy,root:()=>[root,undefined,below]});
  portals.begin(camera);
  const far=root.children.find(o=>o.userData.standIn),box=below.children.find(o=>o.userData.standIn);
  assert.equal(far.geometry,trees.userData.indoorGeometry);assert.equal(far.count,10);
  assert.equal(trees.layers.mask,0);assert.equal(mesh.layers.mask,0);
  const drawn=box.geometry.drawRange.count;
  assert.ok(drawn>0&&drawn<g.index.count);
  assert.equal(box.geometry.groups.reduce((n,x)=>n+x.count,0),drawn);
  assert.ok(box.geometry.groups.every((x,i,all)=>x.start===(i?all[i-1].start+all[i-1].count:0)&&x.materialIndex<6));
  portals.end();
  assert.deepEqual([root.children.length,below.children.length,trees.layers.mask,mesh.layers.mask],[1,1,1,1]);
});

test('an unculled batch beside the home stays without a window; the same in the world root does not',{skip},()=>{
  const scene=new T.Scene(),root=new T.Group(),below=new T.Group();scene.add(root,below);
  const batch=group=>{const m=new T.Mesh(new T.BoxGeometry(15,280,500),new T.MeshBasicMaterial());
    m.position.set(948-cx,140,200-cy);m.frustumCulled=false;group.add(m);return m;};
  const sky=batch(root),wall=batch(below);scene.updateMatrixWorld();
  const camera=new T.PerspectiveCamera(45,4/3,10,30000);
  camera.position.set(783-cx,160,200-cy);camera.lookAt(2000-cx,160,200-cy);camera.updateMatrixWorld();
  const portals=createIndoorPortals(T,{model,cx,cy,root:()=>[root,below]});
  portals.begin(camera);
  assert.equal(sky.layers.mask,0);assert.equal(wall.layers.mask,1);
  portals.end();
});
