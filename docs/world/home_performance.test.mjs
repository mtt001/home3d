import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomePerformance} from './home_performance.js';

const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
const skip=!T&&'needs HOME3D_THREE_MODULE';
const colors=['#aa3322','#22aa33','#2233aa','#999999','#e0c080'];

function box(x,y,z,color,parent){
  const m=new T.Mesh(new T.BoxGeometry(10,10,10),new T.MeshLambertMaterial({color}));
  m.position.set(x,y,z);m.updateMatrix();parent.add(m);return m;
}
function setup(){
  const scene=new T.Scene();
  const furniture=new T.Group(),open=new T.Group(),lower=new T.Group(),shell=new T.Group();
  scene.add(furniture,open,lower,shell);
  for(let i=0;i<40;i++)box(i*3,0,0,colors[i%5],furniture);       // 40 furniture pieces, 5 colours
  for(let i=0;i<30;i++)box(i*3,0,50,colors[i%5],shell);          // fixed shell pieces
  const site=new T.Group();site.name='Site · shared plan coordinates';open.add(site);
  for(let i=0;i<60;i++)box(i*3,0,100,colors[i%5],site);           // yard pieces
  const gate=new T.Group();gate.userData.setGateOpen=()=>{};site.add(gate);
  for(let i=0;i<10;i++)box(i,0,150,colors[i%5],gate);             // fixed frame
  const pivot=new T.Group(),leaf=new T.Group();pivot.add(leaf);gate.add(pivot);
  for(let i=0;i<6;i++)box(i,0,160,colors[i%5],leaf);              // swinging leaf
  const glass=new T.Mesh(new T.BoxGeometry(5,5,5),new T.MeshLambertMaterial({color:'#88ccff',transparent:true,opacity:.3}));
  open.add(glass);
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture,shell],openRoot:open,lowerFloors:lower,furnitureRoot:furniture});
  const drawn=()=>{let n=0;scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++;});return n;};
  return {scene,perf,drawn,furniture,site,leaf};
}

test('colours merge: 140 opaque pieces draw in a handful of calls',{skip},()=>{
  const {perf,drawn}=setup();
  const before=drawn();
  perf.setWorld(true);
  assert.equal(before,40+30+60+10+6+1);
  assert.ok(drawn()<=14,'budget: <=14 draws, got '+drawn());   // 3 batches + 6 leaf + glass + slack
});

test('vertex colours keep every piece colour',{skip},()=>{
  const {scene,perf}=setup();perf.setWorld(true);
  const seen=new Set();
  scene.traverse(o=>{
    if(!o.isMesh||!o.visible||!o.material.vertexColors)return;
    const c=o.geometry.attributes.color.array;
    for(let i=0;i<c.length;i+=3)seen.add([c[i],c[i+1],c[i+2]].map(v=>v.toFixed(3)).join());
  });
  assert.equal(seen.size,colors.length);
});

test('orbit keeps batches, a furniture hit restores furniture only, keyboard restores all',{skip},()=>{
  const {perf,drawn}=setup();perf.setWorld(true);
  const batched=drawn();
  perf.beginEdit({type:'pointerdown',target:{tagName:'CANVAS'}});
  assert.equal(drawn(),batched,'orbiting the canvas keeps everything batched');
  perf.beginEdit({type:'furniture'});
  assert.ok(drawn()>=batched+39&&drawn()<=batched+45,'furniture pieces back, shell still batched: '+drawn());
  perf.beginEdit({type:'furniture'});
  const furnitureBack=drawn();
  assert.equal(drawn(),furnitureBack);
  perf.beginEdit({type:'keydown',target:{tagName:'BODY'}});
  assert.equal(drawn(),40+30+60+10+6+1);
});

test('outdoor journey batches the yard but keeps the gate leaf apart',{skip},()=>{
  const {perf,drawn,leaf}=setup();perf.setWorld(true);perf.setJourney('outdoor');
  assert.ok(drawn()<=12,'budget: <=12 draws outdoors, got '+drawn());
  let leafDrawn=0;leaf.traverse(o=>{if(o.isMesh&&o.visible)leafDrawn++;});
  assert.equal(leafDrawn,6);
  perf.setJourney(null);
});

function nestedSetup(){
  const scene=new T.Scene();
  const furniture=new T.Group(),open=new T.Group(),lower=new T.Group();
  scene.add(furniture,open,lower);
  const frames=new T.Group();open.add(frames);                       // static nested group
  for(let i=0;i<20;i++)box(i*3,0,0,colors[i%5],frames);
  const door=new T.Group();door.userData.doorName='door';open.add(door);
  for(let i=0;i<8;i++)box(i*3,0,40,colors[i%5],door);              // door leaf
  const glass=new T.Group();open.add(glass);
  for(let i=0;i<12;i++){
    const m=new T.Mesh(new T.BoxGeometry(5,5,5),new T.MeshLambertMaterial({color:colors[i%5],transparent:true,opacity:i%2?.3:.5,depthWrite:false}));
    m.position.set(i*6,0,80);m.updateMatrix();glass.add(m);
  }
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture],openRoot:open,lowerFloors:lower,furnitureRoot:furniture});
  const drawn=()=>{let n=0;scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++;});return n;};
  return {perf,drawn,door};
}

test('overview merges nested groups, door leaves and translucent panes per opacity',{skip},()=>{
  const {perf,drawn}=nestedSetup();
  assert.equal(drawn(),40);
  perf.setWorld(true);
  assert.ok(drawn()<=3,'budget: <=3 draws (opaque + 2 opacities), got '+drawn());
});

test('a walk restores door leaves and nested groups as separate meshes',{skip},()=>{
  const {perf,drawn,door}=nestedSetup();
  perf.setWorld(true);perf.setJourney('indoor');
  let leaves=0;door.traverse(o=>{if(o.isMesh&&o.visible)leaves++;});
  assert.equal(leaves,8,'door leaf pieces stay movable during a walk');
  assert.ok(drawn()>=8);
  perf.setJourney(null);
  assert.ok(drawn()<=3);
});

function fakeTimers(){
  let now=0,seq=0;const q=new Map();
  return {set:(f,ms)=>{q.set(++seq,[now+ms,f]);return seq;},clear:id=>q.delete(id),
    advance(ms){now+=ms;for(const [id,[at,f]] of [...q])if(at<=now&&q.has(id)){q.delete(id);f();}}};
}
function idleSetup(idle){
  const scene=new T.Scene(),furniture=new T.Group(),open=new T.Group(),lower=new T.Group();
  scene.add(furniture,open,lower);
  for(let i=0;i<20;i++)box(i*3,0,0,colors[i%5],furniture);
  for(let i=0;i<20;i++)box(i*3,0,50,colors[i%5],open);
  const timers=fakeTimers(),state={idle:true};
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture],openRoot:open,lowerFloors:lower,furnitureRoot:furniture,
    isIdle:()=>state.idle,idleMs:1500,timers});
  const drawn=()=>{let n=0;scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++;});return n;};
  return {perf,timers,state,drawn,open};
}

test('after a UI event the batches return once the page has been idle',{skip},()=>{
  const {perf,timers,drawn}=idleSetup();perf.setWorld(true);
  const batched=drawn();
  perf.beginEdit({type:'pointerdown',target:{tagName:'BUTTON'}});
  assert.equal(drawn(),40,'editable meshes while editing');
  timers.advance(1000);
  perf.beginEdit({type:'keydown',target:{tagName:'BODY'}});   // another input restarts the wait
  timers.advance(1000);
  assert.equal(drawn(),40,'still waiting: input within the debounce window');
  timers.advance(600);
  assert.equal(drawn(),batched,'batches are back after 1.5 s of quiet');
});

test('with an edit panel or FPV open the batches stay away until it closes',{skip},()=>{
  const {perf,timers,state,drawn}=idleSetup();perf.setWorld(true);
  const batched=drawn();
  perf.beginEdit({type:'furniture'});
  state.idle=false;
  timers.advance(10000);
  assert.ok(drawn()>batched,'edit panel open: no re-batch');
  state.idle=true;
  timers.advance(1600);
  assert.equal(drawn(),batched,'panel closed: re-batched');
});

test('a walk cancels the pending re-batch',{skip},()=>{
  const {perf,timers,drawn}=idleSetup();perf.setWorld(true);
  perf.beginEdit({type:'pointerdown',target:{tagName:'BUTTON'}});
  perf.setJourney('indoor');
  const during=drawn();
  timers.advance(5000);
  assert.equal(drawn(),during,'journey keeps its own state');
  perf.setJourney(null);
  assert.ok(drawn()<=3,'bird view batches return when the walk ends');
});

function fpvSetup(){
  const scene=new T.Scene(),furniture=new T.Group(),open=new T.Group(),lower=new T.Group(),shell=new T.Group();
  scene.add(furniture,open,lower,shell);
  const items=[];
  for(let k=0;k<4;k++){                                             // 4 furniture items x 10 pieces
    const g=new T.Group();g.userData.id='item-'+k;furniture.add(g);items.push(g);
    for(let i=0;i<10;i++)box(i*3+k*100,0,0,colors[i%5],g);
  }
  for(let i=0;i<10;i++)box(i*3,0,50,colors[i%5],shell);             // walls stay real in FPV
  const door=new T.Group();door.userData.doorName='door';open.add(door);
  for(let i=0;i<6;i++)box(i*3,0,40,colors[i%5],door);               // FPV moves doors
  const frames=new T.Group();open.add(frames);
  for(let i=0;i<6;i++)box(i*3,0,60,colors[i%5],frames);             // window frames stay real
  const site=new T.Group();site.name='Site · shared plan coordinates';open.add(site);
  const garden=new T.Group();site.add(garden);
  for(let i=0;i<20;i++)box(i*3,0,100,colors[i%5],garden);           // yard merges
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture,shell],openRoot:open,lowerFloors:lower,furnitureRoot:furniture});
  const real=g=>{let n=0;g.traverse(o=>{if(o.isMesh&&o.visible)n++;});return n;};
  const drawn=()=>{let n=0;scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++;});return n;};
  const batches=()=>scene.children.find(c=>c.name==='Home render batches').children;
  return {scene,perf,items,door,frames,shell,garden,real,drawn,batches};
}

test('FPV merges furniture per item and the yard; doors, windows and walls stay real',{skip},()=>{
  const {perf,items,door,frames,shell,garden,real,drawn,batches}=fpvSetup();
  perf.setWorld(true);perf.setFpv(true);
  assert.equal(real(door),6,'door leaves stay individual meshes');
  assert.equal(real(frames),6);
  assert.equal(real(shell),10);
  assert.equal(real(garden),0,'yard merged');
  for(const g of items)assert.equal(real(g),0,'furniture merged');
  const tagged=batches().map(m=>m.userData.id).filter(id=>id!==undefined).sort();
  assert.deepEqual(tagged,['item-0','item-1','item-2','item-3'],'each furniture batch carries its item id');
  assert.ok(drawn()<=6+6+10+1+4+3,'FPV budget, got '+drawn());
});

test('input during FPV does not unbatch; leaving FPV returns the bird view batches',{skip},()=>{
  const {perf,items,real,drawn}=fpvSetup();
  perf.setWorld(true);perf.setFpv(true);
  const inFpv=drawn();
  perf.beginEdit({type:'keydown',target:{tagName:'BODY'}});
  assert.equal(drawn(),inFpv);
  perf.setFpv(false);
  assert.ok(items.every(g=>real(g)===0),'bird view batches furniture again');
});

test('FPV furniture hits resolve through the batch id',{skip},()=>{
  const {perf,scene,batches}=fpvSetup();
  perf.setWorld(true);perf.setFpv(true);
  scene.updateMatrixWorld(true);
  const ray=new T.Raycaster(new T.Vector3(105,50,0),new T.Vector3(0,-1,0));   // above item-1
  const hit=ray.intersectObjects(batches(),false)[0];
  assert.ok(hit,'raycast reaches the batch');
  assert.equal(hit.object.userData.id,'item-1');
});

// HOME3D-PERF-20261217: textured and Standard pieces, and the outdoor yard with a tagged gate.
function texturedSetup(){
  const scene=new T.Scene(),furniture=new T.Group(),open=new T.Group(),lower=new T.Group();
  scene.add(furniture,open,lower);
  const wood=new T.Texture(),tile=new T.Texture();
  const cabinet=new T.Group();open.add(cabinet);
  for(let i=0;i<30;i++){                                            // 30 wood boxes, 2 tints
    const m=new T.Mesh(new T.BoxGeometry(5,5,5),new T.MeshLambertMaterial({map:wood,color:i%2?'#ffffff':'#c08040'}));
    m.position.set(i*6,0,0);cabinet.add(m);
  }
  for(let i=0;i<10;i++){                                            // 10 tiled boxes
    const m=new T.Mesh(new T.BoxGeometry(5,5,5),new T.MeshLambertMaterial({map:tile}));
    m.position.set(i*6,0,20);cabinet.add(m);
  }
  const ac=new T.Group();open.add(ac);
  for(let i=0;i<12;i++){                                            // Standard, 2 roughness values
    const m=new T.Mesh(new T.BoxGeometry(5,5,5),new T.MeshStandardMaterial({color:colors[i%5],roughness:i%2?.7:.3}));
    m.position.set(i*6,0,40);ac.add(m);
  }
  const dog=new T.Group();dog.userData.isDog=true;furniture.add(dog);
  for(let i=0;i<5;i++){const m=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshStandardMaterial({color:'#aa7733'}));m.position.x=i*3;dog.add(m);}
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture],openRoot:open,lowerFloors:lower,furnitureRoot:furniture});
  const drawn=()=>{let n=0;scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++;});return n;};
  const batches=()=>scene.children.find(c=>c.name==='Home render batches').children;
  return {scene,perf,drawn,batches,dog,wood,tile};
}

test('textured pieces merge per texture and keep their uvs; Standard pieces merge per roughness',{skip},()=>{
  const {perf,drawn,batches,dog,wood,tile}=texturedSetup();
  assert.equal(drawn(),30+10+12+5);
  perf.setWorld(true);
  const real=g=>{let n=0;g.traverse(o=>{if(o.isMesh&&o.visible)n++;});return n;};
  assert.equal(real(dog),5,'dog rig parts never merge');
  assert.ok(drawn()<=5+4,'budget: wood + tile + 2 Standard + dog, got '+drawn());
  const maps=batches().map(m=>m.material.map).filter(Boolean);
  assert.deepEqual(new Set(maps),new Set([wood,tile]),'one batch per texture');
  for(const m of batches().filter(m=>m.material.map)){
    const uv=m.geometry.attributes.uv,pos=m.geometry.attributes.position;
    assert.ok(uv&&uv.count===pos.count,'uv carried for every vertex');
  }
  const tints=new Set();const wb=batches().find(m=>m.material.map===wood);
  for(let i=0;i<wb.geometry.attributes.color.count;i++)tints.add(wb.geometry.attributes.color.getX(i).toFixed(3));
  assert.equal(tints.size,2,'per-piece tint kept as vertex colour');
  assert.ok(batches().every(m=>m.material.color.getHex()===0xffffff&&m.material.vertexColors));
  assert.ok(batches().some(m=>m.material.isMeshStandardMaterial),'Standard stays Standard');
});

test('outdoor walk merges the nested yard and a tagged gate frame, keeps pivots and door leaves apart',{skip},()=>{
  const scene=new T.Scene(),furniture=new T.Group(),open=new T.Group(),lower=new T.Group();
  scene.add(furniture,open,lower);
  const site=new T.Group();site.name='Site · shared plan coordinates';site.userData.setOfficeGateOpen=()=>{};open.add(site);
  const office=new T.Group();office.userData.setGateOpen=()=>{};office.userData.gatePivotsTagged=true;site.add(office);
  const building=new T.Group();office.add(building);
  for(let i=0;i<40;i++)box(i*3,0,0,colors[i%5],building);           // nested office building
  const pivot=new T.Group();pivot.userData.gatePivot=true;office.add(pivot);
  for(let i=0;i<6;i++)box(i*3,0,30,colors[i%5],pivot);               // swinging leaf
  const door=new T.Group();door.userData.walkDoor=true;site.add(door);
  for(let i=0;i<4;i++)box(i*3,0,60,colors[i%5],door);
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture],openRoot:open,lowerFloors:lower,furnitureRoot:furniture});
  const real=g=>{let n=0;g.traverse(o=>{if(o.isMesh&&o.visible)n++;});return n;};
  perf.setWorld(true);perf.setJourney('outdoor');
  assert.equal(real(building),0,'office building merged outdoors');
  assert.equal(real(pivot),6,'gate leaf stays movable');
  assert.equal(real(door),4,'door leaf stays movable');
  perf.setJourney(null);
  assert.equal(real(pivot),0,'bird view merges everything again');
  // A seek from the 4F lobby: the walk switches to outdoor while its core cull still hides the yard.
  perf.setJourney('indoor');site.visible=false;perf.setJourney('outdoor');site.visible=true;
  assert.equal(real(building),0,'yard merged although it was hidden for the switching frame');
  assert.equal(real(pivot),6);
  perf.setJourney(null);
});

test('seasonal leaves remain visible and change colour after static yard batching',{skip},async()=>{
  const {createWeather,tintFoliage}=await import('../weather.js');
  const {site,perf,drawn}=setup();
  const leaves=box(10,35,90,'#348f37',site);
  const paving=box(10,0,90,'#808080',site);
  const original=leaves.material.color.getHex();
  const weather=createWeather(T,{garden:site});
  const before=drawn();
  perf.setWorld(true);
  assert.ok(drawn()<before);
  assert.equal(paving.visible,false);
  for(const season of ['autumn','winter','original']){
    weather.setSeason(season);
    assert.equal(leaves.visible,true);
    assert.equal(leaves.material.color.getHex(),tintFoliage(original,season));
  }
  weather.dispose?.();
});

test('tower batches keep the yard but drop indoor geometry, including after idle',{skip},()=>{
  const {perf,open,timers}=idleSetup();
  const yard=new T.Group();yard.name="Site · shared plan coordinates";open.add(yard);
  for(let i=0;i<60;i++)box(i*3,0,100,colors[i%5],yard);
  perf.setWorld(true);
  perf.setTower(true);
  const check=()=>{
    const members=perf.batches.children.flatMap(m=>m.userData.members);
    assert.ok(members.length>=60);
    for(const m of members){
      let p=m;
      while(p&&p.name!=='Site · shared plan coordinates')p=p.parent;
      assert.ok(p);
    }
  };
  check();
  perf.beginEdit({type:'keydown'});
  timers.advance(1600);
  check();
  perf.setTower(false);
  assert.ok(perf.batches.children.some(m=>m.userData.furniture));
});
