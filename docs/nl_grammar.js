// Closed vocabulary. Never dispatch a recognised substring of an unknown clause.
const names=['瑪吉','莎拉','兩隻狗'];
const actors=[
  /[瑪馬媽嗎]吉|magg?ie|maggey|maggy/,
  /[莎沙紗]拉|sarah?|sarra/,
  // Speech often joins two names: 「瑪吉莎拉過來」「瑪吉/莎拉」 mean both dogs.
  /[瑪馬媽嗎]吉\s*(?:和|跟|與|、|\/|還有)?\s*[莎沙紗]拉|[莎沙紗]拉\s*(?:和|跟|與|、|\/|還有)?\s*[瑪馬媽嗎]吉|兩隻狗狗?|兩隻|狗狗們|both(?: the)? dogs|both|dogs/,
  /一隻狗|狗狗?|dog/
];
const rooms=[
  ['廚房','厨房','廚坊','kitchen','kichen','kitcen'],
  ['臥室1','臥室','房間','主臥','bedroom','bed room','bedrom'],
  ['客廳','living room','lounge'],['餐廳','dining room'],
  ['和室','tatami room'],['走道','hallway','hall'],
  ['浴廁','浴室','廁所','bathroom'],['後陽台','陽台','balcony']
];
export const scenes=['pad','read','sleep','desk','cook','eat','brush','stretch','fridge'];
const actions=[
  ['tv','主人看電視',/^(?:主人|owner)?\s*(?:去)?(?:看電視|看tv|watch (?:the )?(?:tv|television))$/],
  ['workout','主人開始健身',/^(?:主人|owner)?\s*(?:(?:開始|去)?做?(?:健身|運動)|(?:start )?(?:a )?(?:work ?out|exercis(?:e|ing)))$/],
  ['rest','主人停止健身',/^(?:主人)?(?:停止(?:健身|運動)|stop (?:work ?out|exercising))$/],
  // 「停止」 alone ends whatever is going on (12/23).
  ['stop','停止',/^(?:(?:主人|先)?(?:停|停止|停下來?)(?:看電視|玩|動作)?|取消|stop(?: it)?|cancel)$/],
  ['brew','泡咖啡',/^(?:主人)?(?:去)?(?:(?:手沖|泡|沖|煮)(?:一?杯)?咖啡|make (?:some )?coffee|brew (?:some )?coffee)$/],
  ['wash','洗碗',/^(?:主人)?(?:去)?(?:洗(?:碗|盤子|餐具)|wash (?:the )?dishes)$/],
  ['balcony','澆花',/^(?:主人)?(?:去)?(?:澆花|澆水|給植物澆水|water (?:the )?plants)$/],
  ['pad','看 iPad',/^(?:主人)?(?:去)?(?:(?:看|滑|玩|用)\s?(?:ipad|平板(?:電腦)?)|(?:use|read) (?:the )?(?:ipad|tablet))$/],
  ['read','看書',/^(?:主人)?(?:去)?(?:看書|讀書|看報紙?|讀報|read(?: a book)?)$/],
  // His other daily scenes (12/23). 「吃飯」 alone still feeds the dogs; 「主人吃飯」 is his own dinner.
  ['sleep','睡覺',/^(?:主人)?(?:去|上床)?(?:睡覺|睡|休息|(?:go to )?(?:bed|sleep))$/],
  ['desk','用電腦',/^(?:主人)?(?:去)?(?:用電腦|打電腦|工作|上班|打字|work at (?:the )?(?:desk|computer))$/],
  ['cook','煮飯',/^(?:主人)?(?:去)?(?:煮飯|做飯|做菜|炒菜|煮菜|下廚|cook(?:ing)?)$/],
  ['fridge','拿鮮奶',/^(?:主人)?(?:去)?(?:開冰箱|拿(?:牛奶|鮮奶)|喝(?:牛奶|鮮奶)|(?:open (?:the )?fridge|get (?:some )?milk))$/],
  ['eat','主人吃飯',/^(?:主人(?:去)?(?:吃飯|吃晚餐|用餐)|(?:去)?(?:吃晚餐|吃晚飯|用餐)|have dinner)$/],
  ['brush','刷牙',/^(?:主人)?(?:去)?(?:刷牙|brush (?:your |his )?teeth)$/],
  ['stretch','伸展',/^(?:主人)?(?:去)?(?:伸展|拉筋|stretch(?:ing)?)$/],
  ['off','關閉室內燈',/^(?:關(?:掉|閉)?(?:室內)?燈|lights? off|(?:turn|switch) (?:off (?:the )?lights?|(?:the )?lights? off))$/],
  ['on','開啟室內燈',/^(?:開(?:啟)?(?:室內)?燈|打開燈|lights? on|(?:turn|switch) (?:on (?:the )?lights?|(?:the )?lights? on))$/],
  ['search','找球球',/^(?:去)?(?:找|尋找)(?:一?找)?(?:球|球球|玩具)$|^(?:go )?find (?:the |a |your )?(?:ball|toy)$/],
  ['romp','去玩玩',/^(?:去|出去|一起)?(?:玩玩?|玩一玩|玩耍|跑跑|跑一跑)$|^(?:go )?play$/],
  ['fetch','丟球',/^(?:去)?(?:丟球|扔球|玩球|撿球)球?$|^(?:play )?fetch$|^throw (?:a |the )?ball$/],
  ['meal','開飯',/^(?:開飯|吃飯|餵食|餵飯|餵|準備(?:食|飯)|feed|dinner)$/],
  ['call','叫過來',/^(?:過來|叫過來|來這裡|come(?: here)?|call)$/],
  ['pet','摸摸頭',/^(?:摸摸頭?|pet)$/],
  ['bark','叫一聲',/^(?:叫|叫一?[聲下]|叫[兩二三]聲|叫叫|汪+|吠|bark|speak)$/],
  ['sit','坐下',/^(?:坐下|坐好|坐|sit(?: down)?)$/],
  ['down','趴下',/^(?:趴下|趴好|趴|躺下|lie down|down)$/],
  ['spin','轉一圈',/^(?:蹦蹦|蹦)?(?:轉一?圈|轉圈圈?|轉個圈|轉一轉)$|^(?:spin|turn)(?: around)?$/],
  ['sofa','上沙發',/^(?:跳?上沙發|去沙發|(?:jump |get |hop )?on(?:to)? (?:the )?(?:sofa|couch))$/]
];
// Where to look (owner 12/23). Whole phrases only, checked before a dog's name is taken out.
const cameras=[
  ['owner','看主人',/^看主人$|^(?:look at|watch) (?:the )?owner$/],
  ['maji','看瑪吉',/^看(?:[瑪馬媽嗎]吉|magg?ie)$|^(?:look at|watch) magg?ie$/],
  ['sara','看莎拉',/^看(?:[莎沙紗]拉|sarah?)$|^(?:look at|watch) sarah?$/],
  ['family','看全家',/^看全家$|^(?:look at|watch) (?:the )?family$/],
  ['living','看客廳',/^看(?:客廳|客厅)$|^(?:look at|show) (?:the )?living room$/],
  ['kitchen','看廚房',/^看(?:廚房|厨房)$|^(?:look at|show) (?:the )?kitchen$/],
  ['window','看窗邊',/^看窗(?:邊|边|戶邊)$|^(?:look at|show) (?:the )?window$/],
  ['auto','自動鏡頭',/^自動(?:鏡頭|視角)$|^auto camera$/]
];
function clock(s){
  const m=s.match(/^(?:時間|set (?:the )?time to )?(凌晨|早上|上午|下午|晚上|中午)?(\d{1,2}|[一二兩三四五六七八九十]{1,3})(?:(?:點|時)(半|\d{1,2}分?)?|:(\d\d))?\s*(am|pm)?$/);
  if(!m||(!m[1]&&!m[3]&&!m[4]&&!m[5]&&!/[點時]/.test(s))||m[1]&&m[5])return;
  const number=m[2].replace('兩','二');
  let h=Number(number);
  if(Number.isNaN(h)){
    if(!/^(?:[一二]?十)?[一二三四五六七八九]?$/.test(number))return;
    const [a,b]=number.split('十'),digit=x=>'一二三四五六七八九'.indexOf(x)+1;
    h=b===undefined?digit(a):(digit(a)||1)*10+(b?digit(b):0);
  }
  const min=m[3]==='半'?30:parseInt(m[3]||m[4]||0,10);
  if(h>23||min>59)return;
  if(m[1]||m[5]){
    if(h<1||h>12)return;
    h=h%12+(/下午|晚上|中午|pm/.test(m[1]||m[5])?12:0);
  }
  return {kind:'time',minute:h*60+min,label:'台北時間 '+[h,min].map(n=>String(n).padStart(2,'0')).join(':')};
}
const clean=s=>s.normalize('NFKC').toLowerCase().trim().replace(/[。!.,，、]+$/,'').replace(/\s+/g,' ').replace(/^(?:請|幫我|please )/,'').trim();
export function parse(text,choice){
  if(text.length>200)return {error:'指令過長，請分次輸入'};
  // Voice has no punctuation: 「瑪吉過來坐下」 is two steps, split after 過來 and at commas.
  const parts=clean(text).replace(/^(?:先|first )/,'').split(/然後|接著|再|[，,、；;]|(?<=過來|來這裡)(?=[^\s，,、；;])|\b(?:and )?then\b/);
  if(parts.length>6)return {error:'一次最多六步'};
  let previous=choice;
  const steps=[];
  for(const [i,raw] of parts.entries()){
    let s=clean(raw.replace(/^[,，、 ]+/,''));
    const time=clock(s);
    if(time){steps.push(time);continue;}
    const camera=cameras.find(([, ,r])=>r.test(s));
    if(camera){steps.push({kind:'camera',view:camera[0],label:camera[1]});continue;}
    const matches=[2,0,1,3].map(j=>[actors[j],j]).find(([r])=>r.test(s));
    let dog=matches?.[1];
    if(matches)s=s.replace(matches[0],'').replace(/\bthe\s*$/,'').replace(/\s+/g,' ').trim();
    const room=rooms.find(row=>row.includes(s.replace(/^(?:帶著?|讓|請)?(?:走到|前往|去|到)|^(?:(?:walk|take|bring|go|head) )?(?:the )?to (?:the )?/,'').trim()));
    const action=actions.find(([, ,r])=>r.test(s));
    if(!room&&!action)
      return {error:'第 '+(i+1)+' 步還沒看懂，試試下方例句'};
    const [kind,verb]=room?['room','去'+room[0].replace('1','')]:action;
    if(['tv','workout','rest','stop','off','on','brew','wash','balcony',...scenes].includes(kind)){
      if(matches)return {error:'這個動作不適用於狗狗'};
      steps.push({kind,label:verb});continue;
    }
    if(dog===3&&kind==='meal')dog=2;   // 「餵狗」 means both
    dog=dog===3?choice:dog??previous??(['room','sofa','pet'].includes(kind)?undefined:2);
    if(dog==null)return {error:'哪一隻狗？ Which dog?',ask:true};
    previous=dog;
    steps.push({kind,dog,room:room?.[0],label:names[dog]+' → '+verb});
  }
  return {steps};
}
const examples=['瑪吉叫','瑪吉去玩玩','莎拉找球球','瑪吉過來坐下','瑪吉蹦蹦轉一圈','莎拉趴下','帶瑪吉去廚房','莎拉上沙發','主人去看電視','開始健身','泡咖啡','煮飯','主人吃飯','用電腦','睡覺','洗碗','澆花','丟球','晚上八點','先去廚房再上沙發','關燈',
  'walk the dogs to the bedroom','Sara on the sofa','watch TV','lights off','play fetch','feed the dogs','lights on then start workout',
  ...names.flatMap(n=>rooms.map(([r])=>n+'去'+r.replace('1',''))),
  ...['Maggie','Sarah'].flatMap(n=>rooms.map(r=>n+' to the '+r.find(v=>/[a-z]/.test(v))))];
export function suggest(text){
  const s=clean(text).split(/再|然後|\bthen\b/).pop().trim();
  const hits=examples.filter(v=>clean(v).includes(s));
  return (hits.length?hits:examples).slice(0,4);
}
