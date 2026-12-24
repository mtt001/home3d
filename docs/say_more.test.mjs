import test from 'node:test';
import assert from 'node:assert/strict';
import {walkWord,onWalk,followWord,follow,alternatives} from './say_more.js';
import {understand} from './companion.js';
import {createPlans} from './activity_plan.js';

const bar=()=>{
  const el=extra=>({clicked:0,hidden:false,click(){this.clicked++;},dispatchEvent(){},...extra});
  const parts={'.journey-transport button:nth-child(2)':el({textContent:'暫停'}),'.journey-transport .journey-back':el(),
    'select[aria-label="速度"]':el({value:'5'}),'select[aria-label="鏡頭"]':el({value:'follow'}),
    '.journey-stage':el({textContent:'社區步道'}),'.journey-readout':el({textContent:'已走 320 公尺／共 4.22 公里・散步時間 2:10'})};
  return {parts,querySelector:s=>parts[s]??null};
};

test('walk words',()=>{
  for(const [text,word] of [['走慢一點','slower'],['走太快了啦','slower'],['快一點','faster'],['停一下','pause'],
    ['繼續走','resume'],['回家','home'],['我們回家吧','home'],['換一條路','route'],['看風景','view'],['看主人','follow'],
    ['這裡是哪裡','where'],['到哪裡了','where'],['還有多遠','far'],['快到了嗎','far']])assert.equal(walkWord(text),word,text);
  for(const text of ['瑪吉過來','停','回家以後餵狗','看電視','走快一點的人很多','瑪吉在哪裡'])assert.equal(walkWord(text),null,text);
});

test('walk words use the walk controls',()=>{
  const d=bar(),p=d.parts;
  onWalk('slower',d);assert.equal(p['select[aria-label="速度"]'].value,'1');
  assert.equal(onWalk('slower',d),'已經是最慢了');
  onWalk('faster',d);assert.equal(p['select[aria-label="速度"]'].value,'5');
  onWalk('pause',d);assert.equal(p['.journey-transport button:nth-child(2)'].clicked,1);
  assert.equal(onWalk('resume',d),'正在走');
  onWalk('home',d);assert.equal(p['.journey-transport .journey-back'].clicked,1);
  onWalk('view',d);assert.equal(p['select[aria-label="鏡頭"]'].value,'first');
  assert.equal(onWalk('where',d),'現在：社區步道');
  assert.equal(onWalk('far',d),'還有 3.90 公里（共 4.22 公里）');
});

test('follow-up words and alternatives',()=>{
  assert.equal(followWord('換一個'),'swap');
  assert.equal(followWord('不要了啦'),'drop');
  assert.equal(followWord('等一下再做'),'later');
  assert.equal(followWord('換瑪吉'),null);
  const step=understand('泡咖啡').steps[0];
  assert.deepEqual(alternatives(step,t=>understand(t)),['開冰箱','喝水']);
  const sit=understand('莎拉坐下').steps[0];
  assert.deepEqual(alternatives(sit,t=>understand(t)),['莎拉趴下','莎拉轉圈']);
});

test('不要了 stops what is going on, or says it is done',()=>{
  let stopped=0,cancelled=0;
  const ctx={fpv:{ownerScene:'coffee',stopOwner(){stopped++;}},stage:{dataset:{}}};
  const last=understand('泡咖啡').steps;
  ctx.fpv.ownerScene=last[0].kind;
  const cancel=Object.assign(()=>cancelled++,{ticket:{state:'running'}});
  assert.match(follow('drop',{last,ctx,cancel,plans:{}}).line,/不做了/);
  assert.deepEqual([stopped,cancelled],[1,1]);
  ctx.fpv.ownerScene=null;
  assert.match(follow('drop',{last,ctx,cancel:null,plans:{}}).line,/做完了/);
  assert.equal(follow('drop',{last:understand('開燈').steps,ctx,plans:{}}).run,'關燈');
});

test('等一下再做 puts it in the list and waits',()=>{
  const ctx={fpv:{holdLife(){}},stage:{dataset:{}}};let shown;
  const plans=createPlans(ctx,{every:()=>1,stopEvery(){},card:p=>shown=p});
  plans.later(understand('泡咖啡').steps);
  assert.equal(plans.paused,true);
  assert.deepEqual(plans.items.map(i=>i.state),['wait']);
  assert.equal(shown?.paused,true,'the list is on screen');
  plans.cancel();
});
