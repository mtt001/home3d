import test from 'node:test';
import assert from 'node:assert/strict';
import {examples,sayList} from './voice_examples.js';
import {read} from './activity_plan.js';
import {understand} from './companion.js';
import {sense} from './voice_sense.js';

const at=h=>Date.UTC(2026,11,24,h-8,30);
const readers={interpret:(t,d)=>understand(t,d),resolve:said=>({result:understand(said[0])})};
const runs=text=>!!(read(text,readers)?.steps?.every(s=>!s.unclear)??understand(text).steps);

test('eight that run, whatever the hour, the room or the walk',()=>{
  for(let hour=0;hour<24;hour++)for(const room of ['','廚房','客廳','後陽台','浴廁','和室','臥室','餐廳']){
    const list=examples({now:at(hour),room});
    assert.equal(list.length,8,hour+room);
    for(const text of list)assert.ok(runs(text),text);
    if(hour>=21||hour<6)assert.ok(!list.some(t=>/瑪吉|莎拉|狗|丟球|餵/.test(t)),hour+room+list);
  }
  for(const text of examples({walking:true}))assert.ok(read(text,readers)?.steps.length>1,text);
  assert.deepEqual(examples({now:at(9),room:'廚房'}).slice(0,2),['煮飯','泡咖啡']);
});

test('「喝水休息一下」 is two steps',()=>{
  assert.deepEqual(read('喝水休息一下',readers).steps.map(s=>s.kind),['drink','break']);
});

test('how things are is offered as buttons, never done',()=>{
  for(const [text,first] of [['油煙好重','開窗'],['牠們腳好髒','兩隻狗擦腳'],['瑪吉身上臭臭的','瑪吉洗澡'],['好熱','開窗'],['好無聊喔','看電視']]){
    const got=sense(text);
    assert.equal(got.choices[0],first,text);
    for(const choice of got.choices)assert.ok(understand(choice).steps,choice);
  }
  for(const text of ['昨天熱到中暑','這個燈多少錢','我不渴','熱水器壞了','魚很新鮮'])assert.equal(sense(text),null,text);
});

test('Escape closes the list and goes no further; opening it takes the focus',()=>{
  let press,focused=0,stopped=0;
  const node=()=>({children:[],setAttribute(){},append(...n){this.children.push(...n);},replaceChildren(){this.children=[];},
    querySelector(){return this.children.length?{focus:()=>focused++}:null;}});
  const old=[globalThis.document,globalThis.addEventListener];
  globalThis.document={createElement:node};globalThis.addEventListener=(t,f)=>{if(t==='keydown')press=f;};
  try{
    const host=node(),list=sayList(host,()=>({hour:10,room:'客廳'}),()=>{}),box=host.children[0];
    const key=()=>press({key:'Escape',preventDefault(){},stopImmediatePropagation:()=>stopped++});
    key();assert.equal(stopped,0,'closed: the key is not its own');
    list.toggle();assert.equal(box.hidden,false);assert.equal(focused,1);
    key();assert.equal(box.hidden,true);assert.equal(stopped,1);
  }finally{[globalThis.document,globalThis.addEventListener]=old;}
});
