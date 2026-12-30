import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {read,createPlans} from './activity_plan.js';
import {match} from './voice_match.js';
import {guardedSpeech} from './voice_safety.js';
import {sense,elsewhere} from './voice_sense.js';
import {pressButton} from './nl_actions.js';
import {createLife} from './owner_life.js';
import {createWander,IDLE_START} from './owner_wander.js';

// Heard by the microphone: the chain first, then one command, as nl_command.js does.
const interpret=(t,d)=>understand(t,d);
function resolve(said){
  const guarded=guardedSpeech(said,match,interpret);
  const found=guarded??(()=>{
    const result=interpret(said[0]);
    if(result.steps)return {result};
    if(result.options)return {choices:result.options};
    const near=match(said,interpret);
    return near?.result?near:sense(said[0])||near||{};
  })();
  return !found.result&&elsewhere(said[0])?{}:found;
}
const hear=said=>{
  const many=read(said,{interpret,resolve}),result=many?.steps?many:many?null:resolve([said]).result;
  return result?.steps?result.steps.map(s=>s.kind+(s.dog!=null?'@'+s.dog:'')).join(' '):'-';
};
const each=(said,want)=>assert.deepEqual(said.split(' ').map(s=>s+'='+hear(s)),said.split(' ').map((s,i)=>s+'='+(want[i]??want[0])));

test('飯飯 is his own cooking unless a dog is named',()=>{
  each('煮飯飯 做飯飯 去煮飯飯啦',['cook']);
  each('幫瑪吉做飯飯 做狗狗的飯飯 幫瑪吉跟莎拉做飯飯',['meal@0','meal@2','meal@2']);
});

test('a dog’s name before his own act starts neither',()=>{
  each('瑪吉起床 瑪吉深蹲 瑪吉伏地挺身 莎拉深蹲 瑪吉打掃',['-']);
  each('瑪吉過來看電視 瑪吉起來',['call@0 tv','-']);
});

test('somebody taking the dogs out walks them; 起床 and 深蹲 still run by voice',()=>{
  each('帶瑪吉去尿尿 瑪吉要去尿尿 陪狗狗上廁所',['walk']);
  each('起床 快起床啦 起床了好不好',['stand']);
  each('深蹲然後伏地挺身',['move move']);
});

const REMARKS=`瑪吉尿尿了 瑪吉大便了 狗狗便便了 狗狗上廁所了 莎拉尿尿了 瑪吉尿尿過了 瑪吉去尿尿了 狗狗剛剛大便
瑪吉昨天上廁所 衣服曬好了 衣服晾好了 衣服曬了 衣服曬過了 昨天曬衣服 剛剛曬衣服 瑪吉的碗洗乾淨了
狗碗洗好了 碗洗好了 碗洗完了 地掃完了 地拖好了 地板拖乾淨了 掃過地了 剛剛掃地 昨天拖地
地掃過了 飯煮好了 剛剛煮麵 昨天煮麵 床鋪好了 衣服收好了 花澆完了 狗餵過了 我起床了
昨天深蹲 剛剛伏地挺身 深蹲做完了 伏地挺身做完了 起床了嗎 掃地了沒 衣服曬了嗎 要不要打掃 你倒垃圾了嗎
瑪吉起床了嗎 昨天看風景 剛剛滑手機 打掃好了`.split(/\s+/);

test('reports and questions start nothing by voice, nor typed',()=>{
  assert.ok(REMARKS.length>=40);
  each(REMARKS.join(' '),['-']);
  assert.deepEqual(REMARKS.filter(s=>understand(s).steps),[]);
});

test('伏地挺身 asked while 深蹲 waits is added to it',()=>{
  const plans=createPlans({fpv:{},stage:{dataset:{}}},{every:()=>0,stopEvery(){}});
  plans.go(understand('喝水').steps.concat(understand('深蹲').steps));
  plans.go(understand('伏地挺身').steps);
  assert.deepEqual(plans.items.filter(i=>i.step.kind==='move').map(i=>i.step.value).sort(),['pushup','squat']);
  plans.cancel();
});

test('起床 at night keeps him up until three quiet minutes',()=>{
  const original=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
  try{
    for(const hour of [23,5]){
      const at=Date.UTC(2026,11,31,hour-8),select=()=>[22,'sleep','熄燈'];
      const wander=createWander({select,clock:()=>at});
      const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){},clock:()=>at,select,wander,patience:()=>10});
      const run=seconds=>{for(let i=0;i<seconds*10;i++){life.tick(.1,true,false);wander.tick(.1,{doing:!!life.activity,ready:!life.active});}};
      life.open();run(2);assert.equal(life.scene,'sleep');
      let up=false;
      pressButton({kind:'stand'},{fpv:{active:true,ownerScene:life.scene,getUp:()=>{up=true;life.rouse();}},stage:{}},{done(){},fail:assert.fail});
      assert.ok(up);
      run(IDLE_START-2);assert.equal(life.scene,null,hour+' h');
      run(4);assert.equal(life.scene,'sleep');
      // 生活模式 pressed after 起床 forgets it: he goes on after the next request instead of standing.
      life.rouse();life.toggle();life.ask('drink');
      let stood=0;for(let i=0;i<120;i++){run(1);if(!life.scene)stood++;}
      assert.ok(stood<20,`stood ${stood} s at ${hour} h`);
    }
  }finally{[globalThis.window,globalThis.document]=original;}
});
