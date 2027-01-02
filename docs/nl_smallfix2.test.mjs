// 停止X, 開始／該…了, reports of tea, one booked and one refused, and the alarm there is none of.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,ACTS as GRAMMAR} from './nl_grammar.js';
import {understand} from './companion.js';
import {read} from './activity_split.js';
import {match} from './voice_match.js';
import {useStorage} from './day_edits.js';
import {runPlan} from './nl_actions.js';
import {installFeedback} from './command_feedback.js';

const at=t=>Date.parse('2027-01-05T'+t+':00+08:00');
const clock=(t,time)=>t.mock.timers.enable({apis:['Date'],now:at(time)});
const heard=text=>read(text,{interpret:understand,resolve:()=>({})})??understand(text);
const kinds=r=>r?.steps?.map(s=>s.kind);
const ACTS=['洗手','洗臉','洗碗','刷牙','泡茶','泡咖啡','打果汁','煮飯','看書','擦桌子','倒垃圾','晾衣服','睡覺','散步','喝水','打太極','健身'];

test('停止／取消／暫停 an act only stops: it never starts it again',t=>{
  clock(t,'14:00');
  for(const act of ACTS)for(const verb of ['停止','取消','暫停']){
    const text=verb+act,want=text==='停止健身'?['rest']:['stop'];
    for(const interpret of [parse,understand,heard])assert.deepEqual(kinds(interpret(text)),want,text);
    assert.deepEqual(kinds(match([text],understand).result),want,text);
  }
  for(const text of ['停止洗手了','幫我停止洗手','洗手停止'])assert.deepEqual(kinds(heard(text)),['stop'],text);
  assert.deepEqual(kinds(heard('停止洗手然後看電視')),['stop','tv']);
  assert.deepEqual(kinds(heard('停止洗手，洗臉')),['stop','facewash']);
});
test('a command and a time without a comma: both parts',t=>{
  clock(t,'14:00');
  assert.deepEqual(kinds(heard('停止健身三點泡茶')),['rest','timed']);
  assert.deepEqual(kinds(heard('關燈三點泡茶')),['off','timed']);
  assert.deepEqual(kinds(heard('健身停止三點泡茶')),['rest','timed']);
  assert.deepEqual(kinds(heard('健身暫停三點泡茶')),['stop','timed']);
  assert.deepEqual(kinds(heard('運動停止三點泡茶')),['rest','timed']);
  // After anything but a workout, 停止＋time＋act cancels the booking, as it did.
  for(const [head,kind] of [['關燈','off'],['開燈','on'],['放音樂','music'],['瑪吉坐下','sit'],['餵狗','meal'],['洗碗','wash'],['洗手','handwash']])
    for(const tail of ['停止三點泡茶','停止三點的泡茶']){
      const steps=heard(head+tail).steps;
      assert.deepEqual(steps.map(s=>[s.kind,/取消/.test(s.label)]),[[kind,false],['timed',true]],head+tail);
    }
  assert.deepEqual(kinds(heard('取消下午三點的泡茶')),['timed']);
});
test('開始洗手 and 該洗手了 wash the hands, as for the face',t=>{
  clock(t,'14:00');
  for(const text of ['開始洗手','該洗手了','洗把手','開始洗臉','該洗臉了'])
    for(const interpret of [parse,heard])assert.deepEqual(kinds(interpret(text)),[text.includes('臉')?'facewash':'handwash'],text);
});
test('tea reported starts nothing; thirsty, tea is made',t=>{
  clock(t,'14:00');
  for(const text of ['我們喝茶了','爸爸喝茶了']){
    for(const interpret of [parse,heard])assert.ok(!interpret(text)?.steps,text);
    assert.ok(!match([text],understand).result,text);
  }
  for(const text of ['渴了喝茶','渴了泡茶','爸爸該喝茶了'])assert.deepEqual(kinds(heard(text)),['tea'],text);
});
test('there is no alarm: said so, nothing booked or stopped',t=>{
  clock(t,'14:00');
  for(const text of ['取消三點的鬧鐘','取消鬧鐘']){
    const result=heard(text);
    assert.ok(!result.steps,text);assert.match(result.error,/沒有鬧鐘/,text);
  }
});
test('one booked, one refused: both told; the refusal goes by itself',t=>{
  const m=new Map();useStorage(()=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}));
  clock(t,'14:00');t.mock.timers.reset();t.mock.timers.enable({apis:['Date','setTimeout'],now:at('14:00')});
  const saved=globalThis.document,rows=[];
  const element=()=>({dataset:{},children:[{},{},{}],gone:false,append(){},prepend(){},remove(){this.gone=true;},set innerHTML(v){}});
  globalThis.document={createElement:()=>{const node=element();rows.push(node);return node;}};
  try{
    installFeedback(element());
    const ctx={clock:()=>at('14:00'),loading:()=>true,fpv:{}};
    for(const [text,want] of [['三點泡茶，三點散步','已安排 ・ 15:00 泡茶；這件事不能指定時間，沒有安排'],['三點散步','這件事不能指定時間，沒有安排']]){
      const {ticket}=runPlan(understand(text).steps,ctx);
      t.mock.timers.tick(600);
      const row=rows.at(-1);
      assert.equal(row.children[0].textContent,want);
      t.mock.timers.tick(6000);assert.equal(row.gone,false,'there to be read');
      t.mock.timers.tick(2000);assert.equal(row.gone,true,text);
    }
  }finally{globalThis.document=saved;}
});

// Every phrase a command pattern of the grammar accepts, made from the pattern itself.
function phrases(source){
  let i=0;
  const cap=list=>list.length>120?list.filter((_,k)=>k%Math.ceil(list.length/120)===0):list;
  const join=(a,b)=>cap(a.flatMap(x=>b.map(y=>x+y)));
  const any=()=>{let all=seq();while(source[i]==='|'){i++;all=all.concat(seq());}return all;};
  const seq=()=>{
    let out=[''];
    while(i<source.length&&source[i]!=='|'&&source[i]!==')'){
      let c=source[i++],atom;
      if(c==='^'||c==='$')continue;
      if(c==='('){if(source[i]==='?')i+=2;atom=any();i++;}
      else if(c==='['){const end=source.indexOf(']',i);atom=[...source.slice(i,end).replace('\\d','3')];i=end+1;}
      else if(c==='\\'){const e=source[i++];atom=[e==='d'?'3':e==='s'?' ':e];}
      else atom=[c];
      const q=source.slice(i).match(/^(?:[?*+]|\{(\d+),\d*\})/);
      if(q){i+=q[0].length;atom=q[0]==='?'||q[0]==='*'?[''].concat(atom):q[1]?Array.from({length:+q[1]},()=>atom).reduce(join,['']):atom;}
      out=join(out,atom);
    }
    return out;
  };
  return any();
}

test('停止／取消／暫停 any act of the grammar, dogs’ too, only stops',()=>{
  const wrong=[];let tried=0;
  for(const [kind,label,pattern] of GRAMMAR){
    if(/^(?:stop|rest|putdown)$/.test(kind))continue;   // they mean stopping themselves
    for(const said of new Set(phrases(pattern.source))){
      if(understand(said).steps?.[0]?.kind===undefined&&!understand('瑪吉'+said).steps)continue;
      for(const verb of ['停止','取消','暫停'])for(const who of ['','瑪吉','幫瑪吉']){
        const text=verb+who+said,r=understand(text);tried++;
        if(who&&!understand(who+said).steps)continue;
        // A room or a camera view of the same words is none of the acts.
        if(r.steps?.some(s=>!['stop','rest','putdown'].includes(s.kind)))wrong.push(text+' '+r.steps.map(s=>s.kind));
        else if(!r.steps&&understand(who+said).steps)wrong.push(text+' '+r.error);
      }
    }
  }
  assert.ok(tried>2000,String(tried));
  assert.deepEqual(wrong.slice(0,20),[],wrong.length+' of '+tried);
  for(const text of ['停止餵狗','停止餵瑪吉','停止幫瑪吉梳毛','停止幫狗洗澡','停止陪狗玩','停止摸瑪吉','停止丟球','停止做飯','取消散步','停止遛狗'])
    assert.deepEqual(kinds(heard(text)),['stop'],text);
  assert.deepEqual(kinds(heard('停止抱瑪吉')),['putdown']);
});

test('停下來, 停一停 and a verb with 一下 are no prefix of the act: both are done',t=>{
  clock(t,'14:00');
  for(const [text,act] of [['停下來喝茶','tea'],['停下來休息','break'],['停下來喝水','drink'],['停下來吃飯','eat'],['停下來看書','read'],['停一停喝茶','tea'],['暫停一下喝水','drink'],['停下喝茶','tea']])
    assert.deepEqual(kinds(heard(text)),['stop',act],text);
});

test('「渴了喝茶了」 reports; a refused act starts nothing',t=>{
  clock(t,'14:00');
  for(const text of ['渴了喝茶了','口渴了喝茶了','我渴了喝茶了','不洗手了','不要洗手','不洗臉了','不要泡茶','不餵狗了','別丟球','不要看書']){
    assert.ok(!heard(text)?.steps?.some(s=>s.kind!=='stop'),text);
    assert.ok(!match([text],understand).result?.steps?.some(s=>s.kind!=='stop'),text);
  }
});

test('said in one breath: a stop word and a name belong to what follows them',t=>{
  clock(t,'14:00');
  for(const [text,want] of [['睡覺停止看電視',['sleep','stop']],['喝茶停止看電視',['tea','stop']],['喝茶停止運動',['tea','rest']],['看書停止抱瑪吉',['read','putdown']],
    ['停止洗碗瑪吉過來',['stop','call']],['停止看電視喝茶',['stop','tea']],['停止洗手洗臉',['stop','facewash']],['運動停止去喝水',['rest','drink']],['健身停止休息',['rest','break']],['停止摸瑪吉喝水',['stop','drink']],['停止摸瑪吉幫瑪吉梳毛',['stop','groom']]])
    assert.deepEqual(kinds(heard(text)),want,text);
  assert.equal(heard('停止洗碗瑪吉過來').steps[1].dog,0);
  assert.equal(heard('停止泡茶莎拉握手').steps.at(-1).dog,1);
});
test('a dog’s name before the stop word: she is not called over, and nothing starts',t=>{
  clock(t,'14:00');
  for(const who of ['瑪吉','莎拉','狗狗','叫瑪吉','叫莎拉','讓狗狗'])for(const act of ['停止叫','停止吃飯','停止轉圈','停止睡覺','停止坐下','停止握手','停止去客廳','停止趴下','暫停轉圈']){
    const text=who+act;
    for(const r of [heard(text),match([text],understand).result])assert.ok(!r?.steps?.some(s=>s.kind!=='stop'),text+' '+kinds(r));
  }
  assert.deepEqual(kinds(heard('停止給瑪吉洗澡')),['stop']);
});
