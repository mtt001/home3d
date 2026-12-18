import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {SHOPFRONT,shopfrontLayout,shopfrontLayer,bayEdges} from './layers/shopfront.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

// Printed 1F plan dimensions along the 20M road (cm), west to east: shops D, C, B, A.
const DRAWING={D:668,C:623,B:680,A:565,total:2536};

test('shop widths match the 1F plan table and the existing bay divisions',()=>{
  assert.deepEqual(SHOPFRONT.shops.map(s=>s.id),['D','C','B','A']);
  for(const s of SHOPFRONT.shops)assert.equal(s.width,DRAWING[s.id]);
  assert.equal(SHOPFRONT.shops.reduce((n,s)=>n+s.width,0),DRAWING.total);
  assert.deepEqual(bayEdges(),[0,668,1291,1971,2536]);
  const L=shopfrontLayout();
  L.bays.forEach((b,i)=>assert.equal(b.b-b.a,SHOPFRONT.shops[i].width));
});

test('each shop has door, mullions, signboard, interior hint; paving covers the frontage',()=>{
  const L=shopfrontLayout(),by=f=>L.items.filter(i=>i.finish===f);
  for(const b of L.bays){
    assert.ok(b.d0>b.a+40&&b.d1<b.b-40);
    const inBay=by('frame').filter(i=>i.c[0]>b.a&&i.c[0]<b.b&&i.s[0]<=6&&i.s[1]>150);
    assert.ok(inBay.length>=6,'mullions '+b.id);
    assert.ok(by('counter').some(i=>i.c[0]>b.a&&i.c[0]<b.b));
    assert.ok(by('floor').some(i=>i.c[0]>b.a&&i.c[0]<b.b));
  }
  const span=f=>by(f).filter(i=>i.s[0]===SHOPFRONT.total);
  assert.ok(span('balcony').length===1&&span('yard').length===1);
  const g=SHOPFRONT.grade,bal=span('balcony')[0],yard=span('yard')[0];
  assert.equal(bal.c[1]+bal.s[1]/2,g+30);assert.equal(yard.c[1]+yard.s[1]/2,g+15);
  assert.equal(new Set(L.items.map(i=>i.finish)).size<=14,true);
});

test('additions stay clear of the storefronts.js signs (y -700..-632, vertical sign x 632-688)',()=>{
  const L=shopfrontLayout();
  for(const i of L.items){
    const y0=i.c[1]-i.s[1]/2,y1=i.c[1]+i.s[1]/2,z1=i.c[2]+i.s[2]/2;
    assert.ok(!(y1>-760&&y0<-600&&z1>1745),'band '+i.finish);
  }
});

t3('layer builds within the draw-call budget and disposes',()=>{
  const transform={altitude:0,gradeCm:-1065,planToWorld:(x,z)=>[x/100,z/100]};
  const layer=shopfrontLayer(),g=layer.build({THREE:T,transform});
  let calls=0;g.traverse(o=>{if(o.isMesh)calls++;});
  assert.ok(calls>0&&calls<=25,'draw calls '+calls);
  let disposed=0;g.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposed++));
  layer.dispose(g);assert.equal(disposed,calls);
});

// storefronts.js needs a canvas for its signs; a stub is enough to inspect geometry.
function withDocument(fn){
  const had='document' in globalThis,prev=globalThis.document;
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>{},set:()=>true})})};
  try{return fn();}finally{if(had)globalThis.document=prev;else delete globalThis.document;}
}
const instances=root=>{
  const out=[];
  root.traverse(o=>{
    if(!o.isInstancedMesh)return;
    const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m);m.decompose(p,q,s);
      const e=new T.Box3().setFromCenterAndSize(new T.Vector3(),s.clone()).applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(q)).getSize(new T.Vector3());
      out.push({mesh:o,y:p.y,h:e.y,color:o.material.color.getHexString(),mat:o.material});
    }
  });
  return out;
};

t3('no storefront piece is taller than the 1F storey (420 cm); backing panel is one glass height',()=>{
  return import('../storefronts.js').then(({buildStorefronts})=>withDocument(()=>{
    const root=buildStorefronts(T,new T.Group(),0,0),list=instances(root);
    assert.ok(list.length>50);
    for(const i of list)assert.ok(i.h<=420+1e-6,'height '+i.h+' '+i.color);
    const dark=list.filter(i=>i.color==='27302f');
    assert.ok(dark.length>=1);
    for(const i of dark)assert.ok(i.h<=240,'backing panel '+i.h);
  }));
});

t3('storefront materials follow the 外牆透明 mode (backing panel included)',()=>import('../storefronts.js').then(({buildStorefronts})=>withDocument(()=>{
  const root=buildStorefronts(T,new T.Group(),0,0),dark=instances(root).find(i=>i.color==='27302f').mat;
  root.userData.setTransparent(true);
  assert.ok(dark.transparent&&dark.opacity<1,'transparent mode keeps the panel translucent');
  root.userData.setTransparent(false);
  assert.equal(dark.opacity,1);
})));

t3('restored shop-sign lettering exists and canvases stay few (HOME3D-SHOP-SIGNS)',()=>import('../storefronts.js').then(({buildStorefronts})=>{
  let made=0;
  const had='document' in globalThis,prev=globalThis.document;
  globalThis.document={createElement:()=>{made++;return {width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>{},set:()=>true})};}};
  try{
    const root=buildStorefronts(T,new T.Group(),0,0);
    const texts=root.userData.signTexts;
    for(const w of ['中信房屋','內湖麗湖加盟店','2633-5858','京舞門','舞蹈工作室','麗康診所','LE KANG CLINIC','CHINATRUST REAL ESTATE','麗康','Fun','오늘뭐먹지','MAURA'])
      assert.ok(texts.includes(w),'missing sign text '+w);
    assert.equal(made,root.userData.signCanvases);
    assert.ok(made>=6&&made<=8,'one shared canvas per sign, got '+made);
  }finally{if(had)globalThis.document=prev;else delete globalThis.document;}
}));

t3('the green 358巷 street-name sign is restored (HOME3D-SHOP-SIGNS)',()=>import('../site.js').then(({buildSite})=>{
  const said=[],had='document' in globalThis,prev=globalThis.document;
  const ctx=new Proxy({},{get:(_,k)=>k==='fillText'?t=>said.push(t):()=>{},set:()=>true});
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
  try{const root=new T.Group();buildSite(T,root);assert.ok(said.includes('358巷'),'sign text drawn');}
  finally{if(had)globalThis.document=prev;else delete globalThis.document;}
}));
t3('fascia colours match the owner-photo model (brand red, teal, clinic blue)',()=>import('../storefronts.js').then(({buildStorefronts})=>withDocument(()=>{
  const colours=new Set(),root=buildStorefronts(T,new T.Group(),0,0);
  root.traverse(o=>{if(o.isInstancedMesh)colours.add(o.material.color.getHexString());});
  for(const c of ['cf352f','167f83','c93632','17669b','f6f4ef'])assert.ok(colours.has(c),'fascia colour '+c);
})));

t3('the lane parking plate shows both operating periods in one draw',async()=>{
  const front=await import('./layers/street_front.js');
  const said=[],had='document' in globalThis,prev=globalThis.document;
  const ctx=new Proxy({},{get:(_,k)=>k==='fillText'?t=>said.push(t):()=>{},set:()=>true});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try{
    const root=new T.Group();
    const transform={worldToPlan:(x,z)=>[100*x,100*z],gradeCm:0,altitude:0};
    front.addParkingPlate?.({THREE:T,transform,ground:()=>0},root);
    assert.deepEqual(said.slice(0,3),['停','07:00-09:00','17:00-19:00']);
    assert.equal(root.children.length,1);
    assert.ok(root.children[0].material.map.isCanvasTexture);
  }finally{if(had)globalThis.document=prev;else delete globalThis.document;}
});
