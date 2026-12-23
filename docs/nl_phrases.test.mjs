// How an owner in Taiwan says it → the step it must give (12/23). 麻吉 and friends appear only as misheard data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {match} from './voice_match.js';
import {understand} from './companion.js';
import {suggest} from './nl_grammar.js';

// The panel's and the microphone's own order: as written first, then by sound (nl_command.js).
const hear=t=>{const r=understand(t);return r.steps?r:match([t],x=>understand(x)).result;};
const short=r=>r?.steps?.map(s=>s.kind+(s.view?'-'+s.view:'')+(['power','curtain','window'].includes(s.kind)?'-'+s.value:'')+(s.dog??'')).join(' ')??'';

export const table={
  tv:'看電視|主人看電視|爸爸去看電視|幫我看電視|我要看電視|我想看一下電視|可以看電視嗎|去看電視吧|爸爸看電視了|看個電視|看看電視|爸爸我想看新聞',
  workout:'開始健身|爸爸去運動|我要運動|我想做運動|做一下運動|主人開始運動吧|幫我開始健身|健身囉|爸爸去練身體|可以去健身了|我們來做體操|去超慢跑|做運動',
  rest:'停止運動|停止健身|爸爸停止運動|幫我停止健身|結束運動|結束健身了|不好意思幫我停止運動|先停止健身|運動結束了|停止做運動',
  stop:'停止|停|停一下|停下來|爸爸停下來|幫我停止|取消|停止看電視|好了停|暫停|先停一下|結束|停一停|停止生活',
  brew:'泡咖啡|爸爸去泡咖啡|幫我泡一杯咖啡|我要喝咖啡|沖咖啡|煮咖啡|手沖咖啡|來杯咖啡|我想喝杯咖啡|爸爸可以泡個咖啡嗎|去泡咖啡吧',
  wash:'洗碗|去洗碗|爸爸洗碗|幫我洗一下碗|我要洗盤子|洗碗盤|洗碗了|爸爸可不可以去洗碗|主人去刷碗',
  balcony:'澆花|去澆花|爸爸去澆花|幫我澆水|幫花澆水|給植物澆水|去陽台澆花|陽台澆花|澆一下花|我要澆花了',
  pad:'看iPad|看 iPad|爸爸滑平板|我要玩平板|玩一下iPad|去看平板|爸爸用平板電腦|幫我拿iPad|滑一下平板吧',
  read:'看書|爸爸去看書|我要看書|看一下書|讀書|看報紙|去讀報|看本書|我想看一本書|閱讀|爸爸看書吧',
  sleep:'睡覺|爸爸去睡覺|我要睡覺了|我想睡了|去睡吧|上床睡覺|該睡覺了|爸爸晚安去睡覺|主人睡覺囉|去休息|就寢|睡覺覺',
  desk:'用電腦|爸爸用電腦|我要打電腦|去工作|上班了|爸爸去上班|開電腦|我想用一下電腦|坐到電腦前|辦公',
  cook:'煮飯|爸爸煮飯|幫我做飯|去煮菜|我要下廚|炒菜|做晚餐|爸爸去煮晚餐|煮一下飯|可以幫我煮飯嗎',
  fridge:'開冰箱|打開冰箱|爸爸開一下冰箱|拿牛奶|幫我拿鮮奶|喝牛奶|我想喝牛奶|爸爸去喝一杯牛奶|倒牛奶|去拿牛奶吧',
  eat:'爸爸吃飯|主人去吃飯|我要吃飯了|爸爸去吃晚餐|吃晚餐|去用餐|爸爸吃飯了|我想吃晚飯|主人吃飯囉',
  brush:'刷牙|爸爸去刷牙|我要刷牙|刷一下牙|去刷牙吧|刷個牙|刷刷牙|幫我刷牙',
  stretch:'伸展|拉筋|爸爸去拉筋|我要伸展一下|做伸展|拉拉筋|伸個懶腰|做一下拉筋吧|主人伸展',
  crouch:'蹲下|爸爸蹲下|主人蹲下來|幫我蹲下|蹲一下|爸爸蹲下吧',
  stand:'站起來|爸爸站起來|主人站起|起立|爸爸起來|可以站起來嗎',
  'window-1':'開窗|打開窗戶|開窗看外面|爸爸去開窗|幫我開一下窗戶|我要看窗外',
  'window-0':'關窗|關窗戶|把窗戶關起來|爸爸去關窗|幫我關一下窗戶',
  life:'生活模式|開始生活模式|打開生活模式|爸爸自己過生活|開啟生活模式',
  on:'開燈|打開燈|幫我開燈|把燈打開|麻煩開一下燈|爸爸開燈|可以幫我開燈嗎|開一下電燈|燈打開|開個燈吧',
  off:'關燈|關掉燈|幫我關燈|把燈關掉|爸爸關一下燈|熄燈|燈關掉|關電燈|可以關燈嗎|燈關一關',
  'power-1':'開電視|打開電視|幫我開電視|把電視打開|爸爸開一下電視|電視打開|可以開電視嗎',
  'power-0':'關電視|關掉電視|幫我關電視|把電視關掉|爸爸關一下電視|電視關掉|電視關一關',
  'curtain-1':'打開窗簾|拉開窗簾|幫我把窗簾打開|爸爸開窗簾|窗簾拉開|可以拉開窗簾嗎',
  'curtain-0':'拉上窗簾|關窗簾|幫我把窗簾拉上|爸爸關一下窗簾|窗簾關起來|窗簾拉起來吧',
  'dim':'燈調暗|暗一點|把燈調暗一點|燈光調暗一點|幫我把燈調暗|燈暗一點',
  'bright':'燈調亮|亮一點|把燈調亮一點|燈光亮一點|幫我把燈調亮',
  walk:'散步|去散步|我們去散步吧|帶狗狗去散步|爸爸去遛狗|帶瑪吉和莎拉出去散步|遛狗了|出去走走|大家一起去散步|幫我遛狗|出門散布',
  idea:'今天做什麼運動|今天練什麼|爸爸今天做什麼運動|今天要做什麼運動|今天做什麼運動好呢',
  'camera-owner':'看主人|看爸爸|鏡頭看爸爸|我要看爸爸|跟著爸爸|幫我看一下主人|切到主人',
  'camera-maji':'看瑪吉|看一下瑪吉|鏡頭看瑪吉|我要看瑪吉|跟著瑪吉|看看瑪吉|看麻吉|切到瑪吉',
  'camera-sara':'看莎拉|看一下莎拉|鏡頭看莎拉|幫我看莎拉|跟著莎拉|看沙拉|換到莎拉',
  'camera-family':'看全家|看大家|鏡頭看全家|我要看全家福|看一下全家',
  'camera-living':'看客廳|看一下客廳|鏡頭切到客廳|我想看客廳|客廳鏡頭',
  'camera-kitchen':'看廚房|看一下廚房|鏡頭看廚房|廚房鏡頭|切到廚房',
  'camera-window':'看窗邊|看一下窗邊|鏡頭看窗戶邊|窗邊鏡頭',
  'camera-auto':'自動鏡頭|鏡頭自動|切回自動|換成自動鏡頭|自動視角',
  'camera-overview':'鳥瞰|看鳥瞰|看全景|看整個家|我要看整個家|切到鳥瞰|鳥瞰圖',
  call2:'過來|叫狗狗過來|兩隻過來|狗狗來這裡|幫我叫牠們過來|爸爸叫兩隻狗過來|快點過來啦|狗狗回來|來爸爸這裡|兩隻狗集合',
  call0:'瑪吉過來|瑪吉來|叫瑪吉過來|爸爸叫瑪吉過來一下|幫我叫瑪吉過來|瑪吉快過來|瑪吉你過來好不好|瑪吉回來|麻吉過來|媽吉過來|瑪吉來這邊',
  call1:'莎拉過來|叫莎拉過來|莎拉來|爸爸叫莎拉過來|沙拉過來|殺啦過來|莎拉快點過來|莎拉回來了|莎拉到我這裡',
  sit2:'坐下|狗狗坐下|兩隻坐下|爸爸叫狗狗坐下|乖坐好|坐下來',
  sit0:'瑪吉坐下|瑪吉坐好|叫瑪吉坐下|瑪吉你坐下來|幫我叫瑪吉坐下|麻吉坐下|瑪吉坐下吧|瑪吉快坐下|瑪吉可以坐下嗎',
  down1:'莎拉趴下|莎拉趴好|叫莎拉趴下|莎拉躺下|沙拉趴下來|爸爸叫莎拉趴下|莎拉趴下啦|莎拉你趴下',
  spin0:'瑪吉轉圈|瑪吉轉一圈|叫瑪吉轉圈圈|瑪吉轉個圈|瑪吉蹦蹦轉一圈|瑪吉轉一下圈|麻吉轉圈',
  pet0:'摸摸瑪吉|瑪吉摸摸|爸爸摸瑪吉的頭|摸一下瑪吉|幫我摸摸瑪吉|瑪吉摸摸頭|摸摸麻吉|爸爸去摸摸瑪吉',
  pet1:'摸摸莎拉|莎拉摸頭|爸爸摸一摸莎拉|幫我摸摸沙拉|摸莎拉的頭|拍拍莎拉的頭',
  bark0:'瑪吉叫|瑪吉叫一聲|叫瑪吉叫|瑪吉汪汪|瑪吉叫一下|瑪吉叫給我聽|麻吉叫',
  romp2:'去玩玩|狗狗去玩|兩隻去玩玩|自己去玩|去玩吧|狗狗去跑一跑|去玩耍',
  romp0:'瑪吉去玩|瑪吉去玩玩|叫瑪吉去玩|瑪吉自己去玩吧|麻吉去玩玩',
  search2:'找球球|去找球|找玩具|幫我找球|爸爸叫狗狗去找球|找找球|去找球球吧|找一下玩具',
  search1:'莎拉找球球|叫莎拉去找球|莎拉去找玩具|沙拉找球',
  fetch2:'丟球|爸爸丟球|玩球|我要丟球|丟球球|撿球|跟狗狗玩球|爸爸跟狗狗玩丟球|丟一下球',
  meal2:'開飯|餵狗|餵狗狗|爸爸餵飯|幫我餵一下狗|狗狗吃飯|放飯|開飯囉|餵食|給狗狗吃飯',
  sofa0:'瑪吉上沙發|瑪吉跳上沙發|叫瑪吉上沙發|瑪吉去沙發|瑪吉上去沙發|瑪吉到沙發上|麻吉上沙發',
  'room0':'瑪吉去廚房|帶瑪吉去廚房|叫瑪吉去廚房|瑪吉到廚房去|爸爸帶瑪吉到客廳|瑪吉回房間|瑪吉進浴室|幫我帶瑪吉去陽台',
  'room2':'狗狗們去客廳|兩隻去餐廳|帶狗狗們到和室|兩隻狗去走道',
  'call0 sit0':'瑪吉過來坐下|麻吉過來坐下|叫瑪吉過來坐下|瑪吉過來然後坐下',
  'call1 down1':'莎拉過來趴下|爸爸叫莎拉過來趴下'
};
export const chatter=`今天天氣很好|外面在下雨了|等一下可能會下雨|今天好熱喔|明天要降溫了|颱風好像要來了|太陽好大|
我等一下要去開會|老闆叫我改報告|這個案子下禮拜要交|會議改到三點了|我在回信|客戶還沒回覆|薪水還沒進來|最近工作很多|他今天請假沒上班|
晚餐想吃什麼|這家牛肉麵很好吃|冰箱裡沒有菜了|牛奶快過期了|咖啡豆買好了嗎|我昨天煮了咖哩|碗還沒洗|飯好像煮太軟|你吃飯了嗎|吃飽沒|要不要喝咖啡|
喂你好我是王先生|請問哪裡找|我現在不方便講話|我晚點打給你|好那就這樣掰掰|你聽得到嗎|訊號不太好|我在路上了|快到了再等我一下|
你怎麼可以這樣對我|我從來沒有愛過你|大人冤枉啊|歡迎收看晚間新聞|本節目由以下廠商贊助|總統今天出席開幕典禮|股市今天大跌三百點|
媽媽說要吃水果|爸爸在看電視|爸爸昨天很晚睡|哥哥在打電腦|妹妹在睡覺了嗎|他們去散步了嗎|鄰居的狗一直叫|瑪吉好可愛|莎拉今天很乖|瑪吉在哪裡|莎拉是不是生病了|瑪吉的飼料快沒了|帶瑪吉看醫生要多少錢|我想吃沙拉|
這本書很好看|電視很好看|燈泡壞了要換|窗簾該洗了|沙發好舒服|廚房有點亂|客廳太小了|電腦又當機了|平板沒電了|球鞋放哪裡|
好累喔|我不知道|真的假的|原來如此|沒問題|謝謝你|辛苦了|等一下|我想想看|這樣可以嗎|你覺得呢|看起來不錯|運動對身體很好|睡眠很重要|他很會煮飯|散步道在整修`.replace(/\n/g,'').split('|');
export const refused='不要看電視|別去睡覺|先不要開燈|不要關燈|不用泡咖啡了|不要運動|別健身了|我不想洗碗|不要澆花|瑪吉不要坐下|莎拉別趴下|叫瑪吉不要過來|不要過來|先別過來|瑪吉不要叫|不准上沙發|爸爸不要吃飯|不要丟球|別摸瑪吉|不要散步|不要打開電視|可以不要拉窗簾嗎|沒有要看書|不想煮飯|先不要餵狗|別轉圈|不要看瑪吉|不要開窗|不要站起來|瑪吉過去|下沙發|瑪吉下沙發|叫太多聲了'.split('|');

const rows=Object.entries(table).flatMap(([want,says])=>says.split('|').map(say=>[say,want]));
const expected=want=>({walk:'walk',idea:'idea',dim:'dim',bright:'bright',crouch:'crouch',stand:'stand',life:'life'})[want]??want;
test('at least 95 % of the ways he says it give the right step',t=>{
  const missed=rows.filter(([say,want])=>short(hear(say))!==expected(want)).map(([say,want])=>say+' → '+(short(hear(say))||'?')+' ≠ '+want);
  t.diagnostic('hit '+(rows.length-missed.length)+'/'+rows.length);
  if(process.env.NL_SHOW)console.log(missed.join('\n'));
  assert.ok(rows.length>=300);
  assert.ok(missed.length<=rows.length*.05,missed.join('\n'));
});
test('ordinary talk runs nothing',t=>{
  const ran=chatter.filter(s=>hear(s)?.steps).map(s=>s+' → '+short(hear(s)));
  t.diagnostic('false '+ran.length+'/'+chatter.length);
  assert.ok(chatter.length>=80);
  assert.deepEqual(ran,[]);
});
test('a refusal never starts what it refuses',t=>{
  const ran=refused.filter(s=>hear(s)?.steps).map(s=>s+' → '+short(hear(s)));
  t.diagnostic('false '+ran.length+'/'+refused.length);
  assert.deepEqual(ran,[]);
});
test('過來 still calls wherever it is said; 停止看電視 stops',()=>{
  for(const s of ['我跟你說過來一下','那個瑪吉你給我過來'])assert.match(short(hear(s)),/^call/,s);
  assert.equal(short(hear('停止看電視')),'stop');
  assert.equal(short(hear('停止運動')),'rest');
});
test('hints are the closest things he can say',()=>{
  for(const [said,want] of [['燈光好漂亮',/燈/],['窗簾的事',/窗簾/],['瑪吉的廚房',/廚房/],['咖啡呢',/咖啡/],['球在哪',/球/]]){
    const hints=suggest(said);
    assert.ok(hints.length>=2&&hints.length<=3&&want.test(hints[0]),said+' → '+hints.join());
    for(const h of hints)assert.ok(understand(h).steps||understand(h).ask,h);
  }
});
test('蹲下 presses the page button only when he is not already there',async()=>{
  const {pressButton}=await import('./nl_actions.js');
  let clicks=0;
  const button={textContent:'蹲下',click(){clicks++;button.textContent='站起';}};
  const ctx={fpv:{active:true},stage:{querySelector:()=>button}},ticket={done(){},fail:assert.fail};
  pressButton({kind:'crouch'},ctx,ticket);pressButton({kind:'crouch'},ctx,ticket);
  assert.equal(clicks,1);
});
test('held-out phrases, written before the round 2 rules',async t=>{
  const {heldA,talkA}=await import('./nl_heldout.mjs');
  const rows=heldA.split('\n').filter(l=>!l.startsWith('#')).map(l=>l.split('|'));
  // getdown is done by calling the dog; 「爸爸坐下來」 is the television seat.
  const hit=rows.filter(([say,want])=>want.replace(/getdown/g,'call').replace('tvsit','tv').split(',').includes(short(hear(say))));
  t.diagnostic('held-out '+hit.length+'/'+rows.length);
  assert.ok(hit.length>=rows.length*.88);
  assert.deepEqual(talkA.filter(s=>hear(s)?.steps),[]);
});
test('休息一下 does not send him to bed; 回家 says what to say; dogs come down and go to sleep',()=>{
  assert.equal(short(hear('爸爸休息一下')),'break');
  assert.equal(short(hear('爸爸去睡覺')),'sleep');
  assert.equal(short(hear('瑪吉去睡覺')),'sofa0');
  assert.equal(short(hear('莎拉下來')),'call1');
  assert.equal(short(hear('不要動')),'stop');
  assert.equal(short(hear('過來過去的車很多')),'');
  assert.deepEqual(understand('回家').options,['停止']);
});
test('休息一下 ends a running workout, otherwise he sits down',async()=>{
  const {dispatch}=await import('./nl_actions.js');
  const asked=[],ctx=on=>({allowed:()=>true,stage:{dataset:{fpvWorkout:on}},fpv:{active:true,runOwnerCommand:k=>asked.push(k)}});
  dispatch({kind:'break',label:'休息一下'},ctx('1'));dispatch({kind:'break',label:'休息一下'},ctx('0'));
  assert.deepEqual(asked,['rest','tv']);
});
