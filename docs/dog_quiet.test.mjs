import test from 'node:test';
import assert from 'node:assert/strict';
import {household} from './dog_life.js';
import {expression,chooseIdle,nesting} from './dog_naturals.js';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';

const room={hour:10,dogLife:true,life:true};
function pair(){
  const dogs=[0,1].map(index=>({index,item:{id:'狗-'+(index+1),x:index?95:0,y:0},
    state:'idle',clock:10,random:()=>.8,path:[],speed:0}));
  const life=household({},dogs,p=>p,(a,p)=>{a.path=[p];return true});
  return {dogs,life};
}
test('the quiet repertoire includes both sniffs and licks and each dog has her own order',()=>{
  const {dogs}=pair();
  const clips=dogs.map(a=>Array.from({length:10},()=>chooseIdle(a)));
  for(const list of clips)for(const kind of ['sniff','yawn','nest','lick','stretch'])assert.ok(list.includes(kind));
  assert.notDeepEqual(...clips);
  assert.ok(nesting(.1)<.02&&Math.abs(nesting(6)-4*Math.PI)<1e-8);
});
test('only an uninterrupted daytime rest leads to a stretch',()=>{
  for(const [phase,busy,hour] of [['active',false,10],['active',true,10],['meal',false,10],['nap',false,14],['sleep',false,23],['active',false,21]]){
    const {dogs:[a],life}=pair();
    a.life={kind:'nest',start:-5,heading:0};a.nextAction='life';a.until=10;
    life.tick({...room,hour},busy,phase);
    assert.equal(a.life?.kind,!busy&&hour===10&&phase==='active'?'stretch':undefined);
    life.tick(room,true,'active');
    assert.equal(a.life,null);
  }
});
test('at comparable distances 瑪吉 goes ahead and 莎拉 watches before joining',()=>{
  const {dogs:[a,b],life}=pair(),owner={id:'desk',itemId:'table',x:56,y:150,yaw:0};
  life.tick({...room,needs:true,owner,ownerActivity:owner},false,'active');
  assert.ok(a.life.walking&&!a.life.wait);
  assert.ok(b.life.wait>b.clock+.8&&b.life.consider&&b.speed===0);
  const step=expression(true);
  assert.ok(step(.2,{consider:true}).tilt<-.1);
  life.tick(room,true,'active');
  assert.ok(!a.life&&!b.life);
});
const three=process.env.HOME3D_THREE_MODULE;
test('a lick retracts and yields the mouth immediately to play or a command',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE:T}=await load();
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {readFile}=await import('node:fs/promises');
  for(const id of ['狗-1','狗-2']){
    const {root,update}=makeDogRig(T,{id});
    assert.equal(root.getObjectByName('lick-tip'),undefined);
    const data=await readFile(new URL(DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
    root.userData.mountSculpt(await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),''));
    const tip=root.getObjectByName('lick-tip');
    for(const [actionTime,expected,extra] of [[0,false],[.53,true],[.53,false,{playMood:'carry'}],[.53,false,{quietBlocked:true}],[1,false]]){
      update(1/60,{activity:'lick',actionTime,state:'stand',...extra});
      assert.equal(tip.visible,expected);
    }
  }
});

test('quiet clips yield to feeding without cutting a classic idle short',()=>{
  const {dogs:[a],life}=pair();
  a.nextAction='life';a.until=12;
  a.life={kind:'shake',start:10};
  life.tick({...room,dogLife:false},false,'active');
  assert.equal(a.life.kind,'shake');
  a.life={kind:'lick',start:10,quiet:true};
  life.tick({...room,ownerActivity:{id:'feed'}},false,'active');
  assert.equal(a.life,null);
});
