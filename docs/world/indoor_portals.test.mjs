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
