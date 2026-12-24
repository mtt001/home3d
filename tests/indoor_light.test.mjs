import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import * as indoor from '../docs/indoor_light.js';

const THREE=process.env.HOME3D_THREE_MODULE;
test('depth batch includes large grounded furniture only',()=>{
  const f={category:'daybed',w:98,d:190,visible:true};
  assert.ok(indoor.casts?.(f));
  for(const patch of [{visible:false},{elev:15},{category:'painting'},{w:3}])
    assert.equal(indoor.casts?.({...f,...patch}),false);
});
test('indoor textures including shadow colour/depth and PMREM scratch fit 8 MiB',()=>{
  const source=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
  const [,w,h]=source.match(/sun.shadow.mapSize.set\((\d+),(\d+)\)/);
  assert.ok(Math.max(w,h)<=1024);
  assert.ok(w*h*8+512*384*4+128*64*4+64*64*4+2*336*128*12<=8*1024**2);
});
test('indoor render isolates depth, rebakes after edits and restores the outdoor environment',{skip:!THREE},async t=>{
  const T=await import(pathToFileURL(THREE));
  const ctx=new Proxy({},{get:()=>()=>{}});
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  const scene=new T.Scene(),sun=new T.DirectionalLight(),env=scene.environment=new T.Texture();
  const calls=[],renderer={toneMapping:0,toneMappingExposure:.95,shadowMap:{enabled:true,render:(...args)=>calls.push(args)}};
  const hemisphere=new T.HemisphereLight(),ground=hemisphere.groundColor.clone();
  const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const light=indoor.createIndoorLight?.({T,scene,sun,hemisphere,renderer,M,cx:450,cy:340});
  const floor=new T.MeshStandardMaterial(),shader={...T.ShaderLib.standard,uniforms:{}};
  const pane=new T.MeshLambertMaterial(),glass={...T.ShaderLib.lambert,uniforms:{}};
  light.pane?.(pane);pane.onBeforeCompile(glass);
  assert.match(glass.fragmentShader,/paneLight\*paneShare/);light.floor?.(floor);floor.onBeforeCompile(shader);
  for(const [room,x] of [['客廳（含原臨街陽台）',659.2],['臥室1',82],['和室',440],['餐廳',0]]){
    const m=floor.clone(),s={...T.ShaderLib.standard,uniforms:{}};
    light.floor?.(m,room);m.onBeforeCompile(s);
    assert.equal(s.uniforms.aperture.value.x,x);
  }
  const map=shader.uniforms.planAO.value;
  assert.match(shader.fragmentShader,/texture2D\(planAO/);
  const g=new T.Group(),f={id:'sofa',category:'daybed',w:92,d:190,h:50,x:4,y:6};
  const dog=new T.Group();dog.position.y=43;
  const frame={inside:true,furniture:true,day:1,items:[f,{category:'dog',id:'dog'}],groups:new Map([['sofa',g],['dog',dog]])};
  light.update?.(frame);
  const version=map.version;
  light.update?.(frame);assert.equal(map.version,version);
  f.x++;light.update?.(frame);assert.equal(map.version,version+1);
  assert.equal(renderer.toneMapping,T.CustomToneMapping);
  assert.match(T.ShaderChunk.tonemapping_pars_fragment,/float shoulder=/);
  assert.equal(scene.environment.mapping,T.EquirectangularReflectionMapping);
  renderer.shadowMap.render([sun,{}],scene,{});
  assert.deepEqual(calls[0][0],[sun]);
  assert.notEqual(calls[0][1],scene);
  assert.equal(calls[0][1].children[0].count,3);
  const blob=scene.getObjectByName('Indoor foot contacts');
  assert.equal(blob.count,1);
  assert.ok(Math.abs(blob.instanceMatrix.array[13]-43.65)<.01);
  assert.ok(glass.uniforms.paneLight.value.x>0);
  dog.userData.airborne=true;light.update?.(frame);
  assert.equal(blob.count,0);
  light.update?.({...frame,inside:false});
  assert.equal(glass.uniforms.paneLight.value.x,0);
  assert.equal(blob.visible,false);
  assert.equal(scene.environment,env);
  assert.ok(ground.equals(hemisphere.groundColor));
  assert.equal(renderer.toneMapping,0);
  assert.equal(renderer.toneMappingExposure,.95);
  renderer.shadowMap.render([sun],scene,{});
  assert.equal(calls[1][1],scene);
});
test('indoor exposure is one brightness across tiers, day brighter than night',()=>{
  const at=(day,name)=>indoor.exposure(day,{name});
  assert.equal(at(1,'iPad'),at(1,'High'));
  assert.ok(at(1,'iPad')>at(0,'iPad')&&at(0,'iPad')>=1.2);
  assert.ok(at(1,'Low')<at(1,'iPad')&&at(1,'Low')>at(1,'iPad')*.7);
  assert.equal(at(1.8,'iPad'),at(1,'iPad'));
});

test('white walls carry no noise map and there is no screen-space occlusion (streaks, owner 12/23)',async()=>{
  const {readFile}=await import('node:fs/promises');
  const read=name=>readFile(new URL('../docs/'+name,import.meta.url),'utf8');
  const [light,post]=await Promise.all([read('indoor_light.js'),read('indoor_post.js')]);
  assert.doesNotMatch(light,/bumpMap|roughnessMap/);
  assert.doesNotMatch(post,/SAOShader|DepthTexture/);
});

test('only a rainy daytime is lifted; clear, evening and night keep their exposure',()=>{
  // `day` arrives after the weather dimmed the sun by 82 % of the cloud cover.
  const shaded=(sun,cloud)=>indoor.rainyDay(sun*(1-.82*cloud),cloud);
  assert.ok(shaded(1.21,.94)>.99);
  assert.equal(shaded(1.21,0),0);
  assert.equal(shaded(1.21,.5),0);
  assert.equal(shaded(.65,.94),0);
  assert.equal(shaded(.035,.94),0);
  assert.ok(indoor.exposure(.28,{name:'High'},1)>indoor.exposure(.28,{name:'High'}));
  assert.ok(indoor.exposure(.28,{name:'High'},1)<indoor.exposure(1,{name:'High'},0)*1.06);
});
