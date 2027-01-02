import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {dispatch} from './nl_actions.js';

// Plain sentences said to him on the iPad (12/31): sentence=kind[:value][@dog], or the choices offered.
const TABLE=`準備狗餐=meal@2
做狗餐=meal@2
換水=dogwater
幫狗換水=dogwater
換狗狗的水=dogwater
曬衣服=laundry
洗臉=facewash
洗手=ask 刷牙/洗碗
起床=stand
拖地=vacuum
掃地=vacuum
打掃=vacuum
倒垃圾=ask 吸地板/整理客廳/洗碗
泡茶=tea
看手機=pad
滑手機=pad
換衣服=ask 換睡衣/換運動服/換回平常的衣服
開電視=power:1
關電視=power:0
擦桌子=wipe
煮麵=cook
遛狗=walk
出門散步=walk
回家=ask 停止
打電動=ask 看 iPad/用電腦/看電視
看風景=window:1
伏地挺身=move:pushup
深蹲=move:squat
洗狗碗=wash
抽菸=ask 開窗/喝水/休息一下
可以幫我曬衣服嗎=laundry
爸爸去掃一下地好不好=vacuum
幫我拖一下地=vacuum
掃掃地=vacuum
打掃一下家裡=vacuum
把衣服曬一曬=laundry
衣服拿去曬一下=laundry
可以幫忙打掃嗎=vacuum
爸比拖地板=vacuum
該起床了=stand
快起床啦=stand
起床了好不好=stand
幫狗狗準備晚餐=meal@2
可以幫我準備狗狗的飯嗎=meal@2
幫瑪吉跟莎拉做飯飯=meal@2
狗狗肚子餓了=meal@2
該餵狗了=meal@2
帶狗狗去尿尿=walk
帶瑪吉去大便=walk
下樓遛狗=walk
帶狗狗去公園走走=walk
遛遛狗好不好=walk
瑪吉來一下=call@0
莎拉快來=call@1
狗狗洗澡澡=bath@2
幫盆栽澆水=balcony
去煮個麵好不好=cook
煮麵來吃=cook
做十下深蹲=move:squat
做幾下伏地挺身=move:pushup
爸爸去做深蹲=move:squat
練一下深蹲=move:squat
看一下風景=window:1
去陽台看風景=window:1
看看外面的風景=window:1
滑一下手機=pad
爸爸看手機=pad
可以把電視關一下嗎=power:0
開一下電視好不好=power:1
把衣服晾一晾=laundry
去洗一下狗碗=wash
幫瑪吉洗碗=wash
瑪吉的碗洗一洗=wash
爸爸幫我倒一下垃圾=ask 吸地板/整理客廳/洗碗
垃圾拿去丟=ask 吸地板/整理客廳/洗碗
泡個茶=tea
可以幫我泡茶嗎=tea
去洗個臉=facewash
洗洗手=ask 刷牙/洗碗
擦一下桌子=wipe
去打電動=ask 看 iPad/用電腦/看電視
主人換衣服=ask 換睡衣/換運動服/換回平常的衣服
換一下衣服好不好=ask 換睡衣/換運動服/換回平常的衣服
瑪吉去散步=walk
帶瑪吉去散步=walk
幫狗狗換一下水=dogwater
水碗加水=dogwater
可以幫我吸一下地嗎=vacuum
收一下玩具=toys@2
幫我把燈打開=on:1
瑪吉坐下好不好=sit@0
莎拉過來一下=call@1
曬被子=ask 晾衣服/整理床鋪`;
const kind=r=>r.steps?r.steps.map(s=>s.kind+(s.value!=null?':'+s.value:'')+(s.dog!=null?'@'+s.dog:'')).join(' '):
  r.options?'ask '+r.options.join('/'):'✗ '+r.error;

test('everyday sentences reach the activity he has, or say what can be asked instead',()=>{
  const rows=TABLE.split('\n').map(row=>row.split('='));
  assert.deepEqual(rows.map(([said])=>said+'='+kind(understand(said))),rows.map(row=>row.join('=')));
});

test('what is offered instead runs, and nothing runs by itself',()=>{
  for(const said of ['洗手','倒垃圾','打電動','抽菸','曬被子','換衣服']){
    const result=understand(said);
    assert.equal(result.steps,undefined,said);
    for(const option of result.options)assert.ok(understand(option).steps,said+' → '+option);
  }
  const calls=[];
  dispatch(understand('泡茶').steps[0],{allowed:()=>true,fpv:{active:true,startScene:(...args)=>calls.push(args)}});
  assert.equal(calls[0][0],'tea');
  assert.match(understand('看電視然後倒垃圾').error,/倒垃圾還不會/);
});

test('talk that only contains the words runs nothing, and dog words keep their meaning',()=>{
  for(const said of ['他昨天洗臉','他昨天掃地','昨天忘了倒垃圾','不要掃地','先別起床','你起床了嗎','打掃好麻煩','掃地機器人壞了',
    '看手機看太久了','廚房要換水管','垃圾車來了','喝茶是一種習慣','瑪吉深蹲','瑪吉起床','來','肚子餓','過去'])
    assert.equal(understand(said).steps,undefined,said);
  assert.equal(kind(understand('一起看外面的風景')),'together@2');
  assert.equal(kind(understand('帶瑪吉去廁所')),'room@0');
});

test('深蹲 starts that movement of the workout',()=>{
  const asked=[];
  const fpv={active:true,chooseExercise:(...a)=>asked.push(a)};
  for(const said of ['深蹲','伏地挺身'])dispatch(understand(said).steps[0],{fpv,allowed:()=>true});
  assert.deepEqual(asked,[['squat',{replay:true}],['pushup',{replay:true}]]);
});
