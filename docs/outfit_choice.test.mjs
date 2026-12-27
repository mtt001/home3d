import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { autoOutfit, createOutfitChoice, createDresser } from './outfit_choice.js';
import { parse } from './nl_grammar.js';

const taipei = (h, m = 0) => Date.UTC(2027, 0, 24, h - 8, m);

test('pyjamas from 21:30 to 06:00, sport for exercise, everyday clothes otherwise', () => {
  assert.equal(autoOutfit({ ms: taipei(21, 29) }), 'day');
  assert.equal(autoOutfit({ ms: taipei(21, 30) }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(3) }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(5, 31) }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(6, 0) }), 'day');
  assert.equal(autoOutfit({ ms: taipei(14), scene: 'sleep' }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(16), scene: 'stretch' }), 'sport');
  assert.equal(autoOutfit({ ms: taipei(23), exercising: true }), 'sport');
});

test('his own choice wins over the clock and is remembered on the device', () => {
  const kept = new Map(), storage = () => ({ getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) });
  const choice = createOutfitChoice(storage);
  assert.equal(choice.id, 'auto');
  assert.ok(choice.pick('sleep'));
  assert.equal(choice.pick('tuxedo'), false);
  assert.equal(createOutfitChoice(storage).wanted({ ms: taipei(12) }), 'sleep');
  assert.equal(createOutfitChoice(() => { throw new Error('blocked'); }).id, 'auto');
});

test('changes only at a safe boundary',()=>{
  const log=[],w={worn:'day',wear(k){this.worn=k;log.push(k);}};
  const dress=createDresser(w,swap=>swap());
  dress('sleep',false,'bed',false);assert.deepEqual(log,[]);
  dress('sleep',true,'bed',false);assert.deepEqual(log,['sleep']);
  dress('sport',false,'exercise',false);dress('day',false,'exercise',false);
  dress('day',true,'rest',false);assert.deepEqual(log,['sleep','day']);
});

test('voice: the three phrases name an outfit', () => {
  for (const [said, value] of [['換睡衣', 'sleep'], ['換運動服', 'sport'], ['換回平常的衣服', 'day'], ['主人穿睡衣', 'sleep'], ['自動換衣服', 'auto']]) {
    const [step] = parse(said).steps ?? [];
    assert.equal(step?.kind, 'outfit', said);
    assert.equal(step.value, value, said);
  }
});

const three = process.env.HOME3D_THREE_MODULE;
test('wardrobe: same mesh and triangles, clothes really change, day comes back exactly', { skip: !three }, async () => {
  const { attachAvatarOutfit } = await import('./avatar_outfit.js');
  const { makeWardrobe } = await import('./outfit_variants.js');
  const moduleUrl = pathToFileURL(three), THREE = await import(moduleUrl.href);
  const { GLTFLoader } = await import(new URL('../examples/jsm/loaders/GLTFLoader.js', moduleUrl).href);
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(new URL('./assets/avatar.glb', import.meta.url));
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', resolve, reject));
  const normalized = new THREE.Group(), bones = {};
  normalized.add(gltf.scene);
  gltf.scene.traverse(node => { if (node.isBone) bones[node.name.toLowerCase()] = node; });
  const perform = attachAvatarOutfit({ THREE, normalized, bones, home: true });
  const mesh = normalized.getObjectByName('outfit-baked'), { attributes, index } = mesh.geometry;
  const snapshot = () => ['position', 'normal', 'color'].map(n => attributes[n].array.slice());
  const day = snapshot(), count = index.count, meshes = () => { let n = 0; normalized.traverse(o => { if (o.isMesh) n++; }); return n; };
  const before = meshes(), wardrobe = makeWardrobe(normalized);
  const part = name => mesh.userData.parts.find(p => p.name === 'outfit-' + name);
  const colourAt = (name, ring) => [...attributes.color.array.slice(3 * (part(name).vertexStart + ring * 18), 3 * (part(name).vertexStart + ring * 18) + 3)];
  const bare = colourAt('continuous-sleeve-l', 23), wrist = colourAt('continuous-sleeve-l', 28);

  assert.ok(wardrobe.wear('sport'));
  assert.deepEqual(colourAt('continuous-sleeve-l', 16), bare, 'upper arm is skin under a short sleeve');
  assert.notDeepEqual(colourAt('continuous-sleeve-l', 5), [...day[1].slice(0, 3)]);
  assert.ok(wardrobe.wear('sleep'));
  assert.notDeepEqual(colourAt('continuous-sleeve-l', 22), bare, 'long sleeve covers the forearm');
  assert.deepEqual(colourAt('continuous-sleeve-l', 28), wrist, 'the wrist still meets the hand');
  for (const a of ['position', 'normal', 'color']) assert.ok(attributes[a].array.every(Number.isFinite), a);
  assert.equal(index.count, count);
  assert.equal(meshes(), before);

  assert.ok(wardrobe.wear('day'));
  snapshot().forEach((array, i) => assert.ok(array.every((v, j) => v === day[i][j]), 'restored'));

  // The face uploads its own range every frame and must leave the changed clothes queued too.
  attributes.position.clearUpdateRanges();
  wardrobe.wear('day'); wardrobe.wear('sport');
  const queued = attributes.position.updateRanges.length;
  perform(.016); perform(.016);
  const button = part('shirt-button-0');
  assert.equal(attributes.position.updateRanges.length, queued + 1, 'our range stays, the face has exactly one');
  assert.ok(attributes.position.updateRanges.some(r => r.start === 3 * button.vertexStart), 'the hidden button still uploads');
});

test('coming in from a walk late at night he is still in day clothes; his own choice wins',()=>{
  const choice=createOutfitChoice(()=>({getItem:()=>null,setItem(){}}));
  const late={ms:Date.UTC(2026,11,23,15,0)};   // 23:00 Taipei
  assert.equal(choice.wanted(late),'sleep');
  choice.cameIn(true);assert.equal(choice.wanted(late),'day');
  choice.pick('sport');assert.equal(choice.wanted(late),'sport');
  choice.pick('auto');choice.cameIn(false);assert.equal(choice.wanted(late),'sleep');
});

test('activity, weather and season choose clothes without overriding a pick',()=>{
  const ms=taipei(12);
  for(const scene of ['cook','wash','feed','brew'])assert.equal(autoOutfit({ms,scene}),'apron');
  assert.equal(autoOutfit({ms,scene:'balcony',temp:15}),'jacket');
  assert.equal(autoOutfit({ms,scene:'balcony',temp:16}),'day');
  assert.equal(autoOutfit({ms,outdoors:true}),'jacket');
  assert.equal(autoOutfit({ms:Date.UTC(2026,11,25,4)}),'christmas');
  assert.equal(autoOutfit({ms:Date.UTC(2026,11,10,4)}),'day');
  assert.equal(autoOutfit({ms:Date.UTC(2026,11,27,4)}),'day');
  const c=createOutfitChoice(()=>({getItem:()=>null,setItem(){}}));
  for(const id of ['home','jacket','apron','christmas','sleep','sport']){
    c.pick(id);assert.equal(c.wanted({ms,scene:'cook'}),id);
  }
  for(const [phrase,id] of [['換居家服','home'],['穿外套','jacket'],['穿圍裙','apron'],['穿聖誕毛衣','christmas'],['脫外套','auto'],['脫圍裙','auto']])
    assert.equal(parse(phrase).steps[0]?.value,id);
});
test('activity approach, interruption, manual picks and return use safe boundaries',async()=>{
  const {outfitMotion}=await import('./outfit_motion.js');
  const motion=outfitMotion(),w={worn:'day',wear(k){this.worn=k;}};
  const dress=createDresser(w,swap=>swap());
  const kept=new Map(),storage=()=>({getItem:k=>kept.get(k),setItem:(k,v)=>kept.set(k,v)});
  const choice=createOutfitChoice(storage);
  const ms=taipei(12),point={x:0,y:0},furniture=[{category:'wardrobe',x:100,y:0}];
  const frame=(scene,safe,extra={})=>{
    const wanted=choice.wanted({ms,scene,...extra});
    const turn=motion(.1,{safe,rest:false,wanted,worn:w.worn,point,furniture});
    dress(wanted,safe&&turn.ready,scene+JSON.stringify(extra),false);
  };
  frame('stretch',true,{exercising:true});assert.equal(w.worn,'sport');
  frame('brew',false);assert.equal(w.worn,'sport');
  frame('brew',true);assert.equal(w.worn,'apron');
  frame('bowls',true);assert.equal(w.worn,'apron');
  choice.pick('jacket');frame('bowls',false);assert.equal(w.worn,'apron');
  frame(null,true);assert.equal(w.worn,'jacket');
  assert.equal(createOutfitChoice(storage).id,'jacket');
  choice.pick('auto');frame('walk',true,{outdoors:true});assert.equal(w.worn,'jacket');
  frame(null,true);assert.equal(w.worn,'day');
  const near=outfitMotion(),args={safe:true,rest:true,wanted:'home',worn:'day',point,furniture};
  const turns=Array.from({length:10},()=>near(.1,args));
  assert.ok(turns.some(x=>x.turn>2&&!x.ready));
  assert.ok(turns.some(x=>x.ready&&x.turn>0));
  assert.equal(near(.1,{...args,safe:false}).turn,0);
});

test('deferred tiles update selection and dispatch the matching key',async()=>{
  const {outfitTiles}=await import('./outfit_tiles.js');
  const {OUTFITS}=await import('./outfit_choice.js');
  const buttons=[],picks=[];
  const row=(name,fn)=>{
    const b={name,fn,style:{setProperty(k,v){this[k]=v;}},setAttribute(k,v){this[k]=v;}};
    buttons.push(b);return b;
  };
  outfitTiles({},OUTFITS,row,(...args)=>picks.push(args),'apron');
  assert.equal(buttons.length,8);
  assert.equal(buttons.filter(b=>b['aria-pressed']==='true').length,1);
  assert.ok(buttons.every(b=>b.style['--swatch']));
  buttons.find(b=>b.name==='外套').fn();
  assert.deepEqual(picks,[['jacket','外套']]);
});

test('hidden changes bypass the fade and visible changes keep the fade interval',()=>{
  const w={worn:'day',wear(k){this.worn=k;}},cuts=[];
  const dress=createDresser(w,fn=>{cuts.push(1);fn();});
  dress('sleep',true,'rest',false);assert.equal(w.worn,'sleep');assert.equal(cuts.length,0);
  dress('home',true,'rest',true);assert.equal(w.worn,'home');assert.equal(cuts.length,1);
  dress('jacket',true,'rest',true);assert.equal(w.worn,'home');
  dress('jacket',false,'rest',true);assert.equal(w.worn,'home');
  dress('jacket',true,'rest',false);assert.equal(w.worn,'jacket');
});
