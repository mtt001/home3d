// Closed vocabulary. Never dispatch a recognised substring of an unknown clause.
import {timed,joinTime,mixed} from './nl_timed.js';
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
export const scenes=['towel','drink','phone','music','pad','read','sleep','desk','cook','breakfast','noodles','fruit','eat','vacuum','wipe','trash','tidy','laundry','takein','bed','brush','facewash','handwash','stretch','baduanjin','taichi','yoga','fridge'];
// Each pattern is the bare command; polite and filler words around it are taken off by variants().
// ─── New words go here (PLAY, HOUSE): [kind,'label',/^(?:…)$/] rows, tried after the ones below.
// An activity of his own (no dog can be asked to do it) also lists its kind in OWN_MORE.
const MORE=[
  ...[['深蹲','squat'],['伏地挺身','pushup']].map(([zh,id])=>['move',zh,
    RegExp('^(?:主人)?(?:開始|去)?(?:(?:做|練習?)(?:[\\d一二兩三四五六七八九十幾]+[下次])?)?'+zh+'$'),id])
];
const OWN_MORE=['juice','move','tea'];
// ───
const actions=[
  ['tv','主人看電視',/^(?:主人|owner)?\s*(?:去)?(?:(?:看|看看)(?:個)?(?:電視(?:節目)?|tv|新聞|卡通)|watch (?:the )?(?:tv|television))$/],
  ['workout','主人開始健身',/^(?:主人|owner)?\s*(?:(?:開始|去)?(?:做(?:個)?)?(?:健身|運動|體操)|(?:去)?(?:練身體|鍛[鍊練](?:身體)?|超慢跑)|(?:start )?(?:a )?(?:work ?out|exercis(?:e|ing)))$/],
  ['rest','主人停止健身',/^(?:主人)?(?:(?:停止|停下|結束)(?:做)?(?:健身|運動)|(?:健身|運動)(?:結束|停止|到(?:這裡|此))|stop (?:work ?out|exercising))$/],
  // 「停止」 alone ends whatever is going on (12/23).
  ['stop','停止',/^(?:(?:主人)?(?:(?:不要|別)(?:再)?亂?動了?|不做了(?:停(?:止|一下)?)?|夠了(?:停下來?)?)|(?:主人)?(?:停|停止|停下來?|停一停|暫停|結束)(?:看電視|玩|動作|生活(?:模式)?)?|取消|stop( it)?|cancel|pause)$/],
  ['juice','打果汁',/^(?:主人)?(?:去)?(?:(?:打|做|喝)(?:一?杯)?果汁|打香蕉牛奶)$/],
  ['tea','泡茶',/^(?:主人)?(?:去)?(?:[泡來](?:一?杯)?熱?茶|我想喝茶|想喝茶|喝(?:一?杯)?(?:熱)?茶|熱茶|make (?:some )?tea)$/],
  ['brew','泡咖啡',/^(?:主人)?(?:去)?(?:(?:(?:手沖|泡|沖|煮|喝)(?:個|一?杯)?|(?:來)?一?杯)咖啡|手沖|make (?:some )?coffee|brew (?:some )?coffee)$/],
  ['wash','洗碗',/^(?:主人)?(?:去)?(?:(?:洗|刷)(?:碗盤?|盤子|餐具)|wash (?:the )?dishes)$/],
  ['balcony','澆花',/^(?:主人)?(?:去)?(?:(?:到)?陽台)?(?:(?:澆|幫花澆|給花澆)(?:花|水|植物)|(?:給|幫)?(?:植物|花)澆水|water (?:the )?plants)$/],
  ['pad','看 iPad',/^(?:主人)?(?:去)?(?:(?:看|滑|玩|用|拿)\s?(?:ipad|平板(?:電腦)?)|(?:use|read) (?:the )?(?:ipad|tablet))$/],
  ['read','看書',/^(?:主人)?(?:去)?(?:(?:看|讀)(?:一?本)?(?:書|報紙?)|閱讀|read(?: a book)?)$/],
  ['towel','擦汗',/^(?:主人)?(?:去)?(?:(?:拿毛巾)?擦(?:一?下|個|一擦)?汗|把汗擦(?:一擦|掉|乾))$/],
  ['drink','喝水',/^(?:主人)?(?:去)?(?:喝(?:個|口|一?杯)?(?:溫|開|冰|熱)?水|倒(?:個|一?杯)?水(?:來?喝)?|(?:我)?(?:好|有點)?(?:口)?渴|drink (?:some )?water)$/],
  ['phone','接電話',/^(?:主人)?(?:去)?(?:(?:接|講|打)(?:個|一下|一通)?電話|(?:answer|take) (?:the )?(?:phone|call))$/],
  ['vacuum','吸地板',/^(?:主人)?(?:去)?(?:(?:幫忙)?吸(?:一下)?地(?:板)?|用吸塵器|vacuum(?: the floor)?)$/],
  ['trash','倒垃圾',/^(?:主人)?(?:去|拿去)?(?:[倒丟]掉?垃圾|把垃圾拿(?:去|出去)|把?垃圾(?:拿去)?[倒丟]掉?|take (?:out (?:the )?(?:trash|rubbish)|the (?:trash|rubbish) out))$/i],
  ['wipe','擦桌子',/^(?:主人)?去?(?:[擦抹](?:一下)?(?:客廳桌|桌子)|把?(?:客廳桌|桌子)擦(?:乾淨|好|一下|一擦)|wipe (the )?table( down)?)$/],
  ['tidy','整理客廳',/^(?:主人)?(?:去)?(?:整理|收拾|收)(?:一下)?客廳$|^tidy(?: up)?(?: the living room)?$/],
  ['laundry','晾衣服',/^(?:主人)?(?:去)?(?:洗衣服|晾衣服?|(?:把)?衣服晾(?:一下|起來|好)|把衣服晾|hang (?:up |out )?the (?:wash|laundry))$/],
  ['takein','收衣服',/^(?:主人)?(?:去)?(?:收衣服?|[摺折疊]衣服|(?:幫我)?把衣服[摺折疊](?:一[摺折疊]|一下|好|起來)?|把衣服收|(?:把)?衣服收(?:一下|進來|起來|好)|(?:take in|fold) the (?:wash|laundry|clothes))$/],
  ['bed','整理床鋪',/^(?:主人)?(?:去)?(?:(?:整理|收拾|鋪|摺|折|疊)(?:一下)?(?:床鋪?|被子|棉被|寢具)|把(?:被子|棉被)(?:[摺折疊]|鋪)(?:好|一下|起來)?|make the bed)$/],
  ['music','聽音樂',/^(?:主人)?(?:去)?(?:(?:聽|放)(?:一下|點|些)?(?:音樂|歌)|listen to (?:some )?music)$/],
  // His other daily scenes (12/23). 「吃飯」 is his own meal; with a dog named it is feeding (below).
  ['break','休息一下',/^(?:主人)?(?:先)?休息(?:一?下下?|一會兒?)?$/],
  ['sleep','睡覺',/^(?:主人)?(?:(?:晚安)?(?:該)?(?:(?:去|上床)(?:睡覺覺?|睡午覺|睡|休息|就寢)|(?:躺下來?)?(?:睡覺覺?|睡午覺|睡)|洗睡|就寢)|(?:go to )?(?:bed|sleep))$/],
  ['desk','用電腦',/^(?:主人)?(?:去)?(?:(?:用|打|開|玩)電腦|(?:坐)?(?:到)?電腦前面?|工作|上班|辦公|打字|work at (?:the )?(?:desk|computer))$/],
  ['cook','煮飯',/^(?:主人)?(?:去)?(?:(?:煮|做|炒)(?:飯|菜|晚餐|晚飯|午餐|早餐)|下廚|cook(?:ing)?)$/],
  ['fridge','拿鮮奶',/^(?:主人)?(?:去)?(?:(?:打)?開冰箱|(?:拿|喝|倒)(?:一?杯)?(?:牛奶|鮮奶)|(?:open (?:the )?fridge|get (?:some )?milk))$/],
  ['breakfast','主人吃早餐',/^(?:主人)?(?:去)?吃早餐$/],
  ['noodles','主人吃麵',/^(?:主人)?(?:去)?吃(?:一?碗)?(?:陽春)?麵(?:條)?$/],
  ['fruit','主人吃水果',/^(?:主人)?(?:去)?吃(?:點|一?盤)?水果$/],
  ['eat','主人吃飯',/^(?:主人(?:去)?(?:吃飯|吃晚餐|吃晚飯|吃午餐|用餐)|(?:去)?(?:吃飯飯?|吃晚餐|吃晚飯|吃午餐|用餐)|have dinner)$/],
  ['facewash','洗臉',/^(?:主人)?(?:去)?(?:洗(?:個|一下|一洗|洗)?臉|把臉洗(?:一下|一洗)?)$/],
  ['handwash','洗手',/^(?:主人)?(?:去)?(?:洗(?:個|一下|一洗|洗)?手|把手洗(?:一下|一洗)?)$/],
  ['brush','刷牙',/^(?:主人)?(?:去)?(?:刷(?:個|刷)?牙|brush (?:your |his )?teeth)$/],
  ['baduanjin','八段錦',/^(?:主人)?(?:(?:開始|去)?(?:(?:做|打|練)(?:一?套)?)?)八段錦$/],
  ['taichi','太極',/^(?:主人)?(?:(?:開始|去)?(?:(?:做|打|練)(?:一?套)?)?)太極(?:拳)?$/],
  ['yoga','瑜伽',/^(?:主人)?(?:(?:開始|去)?(?:(?:做|打|練)(?:一?套)?)?)(?:瑜伽|瑜珈|yoga)$/i],
  ['stretch','伸展',/^(?:主人)?(?:去)?(?:(?:做)?(?:伸展|拉拉?筋)|伸(?:個)?懶腰|stretch(?:ing)?)$/],
  ['coach','慢動作',/^(?:主人)?(?:慢一點|慢點|慢一些|慢動作|放慢(?:一點)?|示範慢一點)$/,'slow'],
  ['coach','正常速度',/^(?:主人)?(?:正常速度|恢復(?:正常)?速度|原速)$/,'normal'],
  ['coach','再看一次',/^(?:主人)?(?:再做一次|再看一次|再示範一次|重做(?:一次)?|本式重來)$/,'repeat'],
  ['area','練腿部',/^(?:主人)?(?:(?:開始|去)?(?:練|訓練)(?:一?下)?(?:大?腿部?|下半身)(?:訓練|運動)?|腿部訓練)$/,'legs'],
  ['area','練核心',/^(?:主人)?(?:(?:開始|去)?(?:練|訓練)(?:一?下)?(?:核心|腹肌|肚子)(?:訓練|運動)?|核心訓練)$/,'core'],
  ['area','練上半身',/^(?:主人)?(?:(?:開始|去)?(?:練|訓練)(?:一?下)?(?:上半身|手臂|胸)(?:訓練|運動)?|上半身訓練)$/,'upper'],
  ['area','練肩頸',/^(?:主人)?(?:(?:開始|去)?(?:練|訓練|放鬆)(?:一?下)?肩頸(?:訓練|運動)?|肩頸(?:訓練|放鬆))$/,'neck'],
  ['crouch','蹲下',/^(?:主人)?(?:蹲下?(?:來)?|crouch)$/],
  ['stand','站起來',/^(?:主人)?(?:站起(?:來)?|起立|起來|stand up)$/],
  ['window','開窗看外面',/^(?:主人)?(?:去)?(?:(?:打)?開窗戶?(?:看(?:看)?外面)?|把?窗戶打開|看(?:看)?窗外|open (?:the )?window)$/,1],
  ['window','關窗',/^(?:主人)?(?:去)?(?:(?:關上?|關閉|關掉)窗戶?|把?窗戶(?:關起來|關上|關掉)|close (?:the )?window)$/,0],
  // His clothes (outfit_choice.js); the last field is the choice.
  ['outfit','換居家服',/^(?:主人)?(?:換(?:上)?|穿(?:上)?)居家服$/,'home'],
  ['outfit','穿外套',/^(?:主人)?(?:換(?:上)?|穿(?:上)?)外套$/,'jacket'],
  ['outfit','穿圍裙',/^(?:主人)?(?:換(?:上)?|穿(?:上)?)圍裙$/,'apron'],
  ['outfit','穿聖誕毛衣',/^(?:主人)?(?:換(?:上)?|穿(?:上)?)聖誕毛衣$/,'christmas'],
  ['outfit','脫外套或圍裙',/^(?:主人)?脫(?:下)?(?:外套|圍裙)$/,'auto'],
  ['outfit','換睡衣',/^(?:主人)?(?:換(?:上)?|穿(?:上)?)睡衣$/,'sleep'],
  ['outfit','換運動服',/^(?:主人)?(?:換(?:上)?|穿(?:上)?)運動(?:服|衣|裝)$/,'sport'],
  ['outfit','換回日常服',/^(?:主人)?(?:換回(?:平常|日常|原來)的?(?:衣服|服裝)?|換(?:回)?(?:日常服|便服))$/,'day'],
  ['outfit','自動換衣服',/^(?:主人)?(?:自動換衣服?|衣服(?:改)?自動)$/,'auto'],
  ['life','生活模式',/^(?:主人)?(?:(?:開始|打開|開啟|進入)?生活模式|自己過生活|life mode)$/],
  ['off','關閉室內燈',/^(?:(?:關(?:掉|閉|上)?|熄)(?:室內|電)?燈|(?:電)?燈(?:關掉|關上|關一關)|lights? off|(?:turn|switch) (?:off (?:the )?lights?|(?:the )?lights? off))$/],
  ['on','開啟室內燈',/^(?:(?:開(?:啟)?|打開)(?:個)?(?:室內|電)?燈|(?:電)?燈打開|lights? on|(?:turn|switch) (?:on (?:the )?lights?|(?:the )?lights? on))$/],
  ['search','找球球',/^(?:去)?(?:找|尋找)(?:一?找|找)?(?:球球?|玩具)$|^(?:go )?find (?:the |a |your )?(?:ball|toy)$/],
  ['romp','去玩玩',/^(?:去|出去|一起|自己|陪|跟)*(?:玩玩?|玩一玩|玩耍|跑跑|跑一跑|跑起來)$|^(?:go )?play$/],
  ['fetch','丟球',/^(?:去)?(?:(?:陪|跟)(?:狗狗?|牠們)?)?(?:玩)?(?:丟球|丟球給|扔球|玩球|撿球|拋球)球?$|^(?:play )?fetch$|^throw (?:a |the )?ball$/],
  ['getdown','下來',/^(?:從沙發上?下來|下來)$/],
  ['meal','開飯',/^(?:(?:吃|準備)早餐|開飯|吃飼料|放飯|餵食|餵飯|餵|給(?:狗狗?)?吃飯|準備的?(?:食|飯)|feed|dinner)$/],
  ['call','叫過來',/^(?:過來|叫過來|過來這[裡邊]|來(?:我)?這[裡邊]|來主人這[裡邊]?|到(?:我|主人)這[裡邊]|回來|集合|come(?: here)?|call)$/],
  ['pet','摸摸頭',/^(?:(?:主人)?(?:去)?(?:摸|摸摸|摸一摸|拍拍)(?:牠|她)?(?:的)?頭?|pet)$/],
  ['groom','梳毛',/^(?:梳(?:梳)?(?:毛毛?)?|梳理毛髮|刷毛|brush)$/],
  ['shake','握手',/^(?:握(?:個|握)?手(?:手)?|手手|shake(?: hands)?|paw)$/],
  ['wait','等一下',/^(?:等(?:一下下?|等)?|等待|wait|stay)$/],
  ['hide','藏零食',/^(?:藏(?:個)?(?:零食|點心)|(?:玩)?(?:找零食|尋寶)|hide (?:a |the )?treats?)$/],
  ['photo','合照',/^(?:(?:跟|和|與)(?:狗狗?)?)?(?:(?:拍(?:一?張)?)?(?:合照|合影)|拍(?:一?張)?照片?|(?:take a )?(?:photo|picture))$/],
  ['toys','收玩具',/^(?:收(?:拾|一收)?玩具|把?玩具收(?:好|起來|一收)|tidy (?:up )?(?:the )?toys)$/],
  ['hold','抱起',/^(?:把)?(?:抱(?:抱|一抱|一下|起來|起)?|hug|pick (?:her |him )?up)$/],
  // 「不要抱」 while he is still lifting her means the same as 放下.
  ['putdown','放下',/^(?:把)?(?:(?:牠|她)?放(?:下|下來|開)|放(?:牠|她)(?:下來?|開)|(?:(?:停止|停下|先?不要|別|不用)(?:再)?抱(?:抱|著|起來?)?|不抱)(?:牠|她)?了?|put (?:her |him )?down)$/],
  ['lap','抱著坐沙發',/^抱著?(?:去)?坐(?:沙發|下來?)$/],
  ['together','一起看窗外',/^(?:一起|(?:陪|跟|和)(?:狗狗?|牠們))(?:去)?看(?:看)?(?:窗外(?:面)?|外面)(?:的?風景)?$/],
  ['fireworks','放煙火',/^(?:(?:來)?(?:放(?:一?下)?|看)?煙火|放煙火|跨年(?:倒數|煙火)?|倒數跨年|fireworks)$/],
  ['dogwater','換水',/^換水$/],
  ['wipe','擦腳',/^(?:擦(?:擦)?(?:腳腳?|腳掌|爪子?)|wipe (?:the )?paws?)$/],
  ['bath','洗澡',/^(?:(?:去)?洗(?:個|一下|一洗)?澡|洗香香|洗白白|(?:take )?(?:a )?bath|wash)$/],
  ['dry','吹毛',/^(?:吹(?:一?吹)?(?:毛毛?|乾|身體)|吹乾(?:毛毛?|身體)|(?:把)?毛(?:毛)?吹乾|blow ?dry|dry)$/],
  ['bark','叫一聲',/^(?:叫|叫一?[聲下]|叫[兩二三]聲|叫叫|叫給(?:我|主人)聽|汪+|吠|bark|speak)$/],
  ['sit','坐下',/^(?:坐下(?:來)?|坐好|坐|sit(?: down)?)$/],
  ['down','趴下',/^(?:趴下(?:來)?|趴好|趴|躺下(?:來)?|lie down|down)$/],
  ['spin','轉一圈',/^(?:蹦蹦|蹦)?(?:轉一?圈|轉圈圈?|轉個圈|轉一轉)$|^(?:spin|turn)(?: around)?$/],
  ['sofa','上沙發',/^(?:(?:跳?上(?:去|來)?|跳上去|去|坐|到)沙發(?:上)?(?:坐|休息|睡覺?)?|(?:jump |get |hop )?on(?:to)? (?:the )?(?:sofa|couch))$/]
];
actions.push(...MORE);
// For the tests: every act there is.
export const ACTS=[...actions];
// Where to look (owner 12/23). Whole phrases only, checked before a dog's name is taken out.
// 「看X」, 「鏡頭看X」, 「切到X」, 「跟著X」 or 「X鏡頭」.
const see=(who,english)=>RegExp('^(?:(?:鏡頭)?(?:看看?|切到?|切換到|換到|轉到|跟著?)(?:鏡頭)?(?:'+who+')(?:鏡頭|視角)?|(?:'+who+')(?:鏡頭|視角))$'+(english?'|^(?:look at|watch|show) '+english+'$':''));
const cameras=[
  ['owner','看主人',see('主人','(?:the )?owner')],
  ['maji','看瑪吉',see('[瑪馬媽嗎麻]吉|magg?ie','magg?ie')],
  ['sara','看莎拉',see('[莎沙紗]拉|sarah?','sarah?')],
  ['family','看全家',see('全家(?:福|人)?|大家','(?:the )?family')],
  ['living','看客廳',see('客廳|客厅','(?:the )?living room')],
  ['kitchen','看廚房',see('廚房|厨房','(?:the )?kitchen')],
  ['window','看窗邊',see('窗(?:邊|边|戶邊)','(?:the )?window')],
  ['auto','自動鏡頭',/^(?:(?:鏡頭|視角)自動|(?:(?:鏡頭)?(?:切回|換成|切換成|改成|回到|調回))?自動(?:鏡頭|視角)?|auto camera)$/],
  ['overview','鳥瞰',/^(?:(?:鏡頭)?(?:看|切到)?(?:鳥瞰|全景|整個家)(?:圖|視角)?|overview)$/]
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
// What people say around a command: taken off one at a time, so the bare command stays a whole phrase
// of the closed grammar. Nothing is taken off a refusal.
const POLITE=/好不好|可不可以|能不能|行不行|行嗎|好嗎|可以嗎/g;
const FILLER=/不好意思|拜託|麻煩你?|幫我|幫忙|給我(?![看聽])|一下下?|趕快|趕緊|快點|馬上|現在/g;
const HEAD=['主人','喂','嘿','欸','那個','那就','那','好了','好','請','幫','我想要','我想','我要','我們','我來','想要','想','要','你們','你','妳','大家','一起','先','再','快','去','來','叫','讓','乖','就','該','自己','安靜','下廚','客人','早上','跟狗狗','跟狗'];
const SELF=['主人','我想要','我想','我要','我來','我們'];
export const negated=text=>/不|別|沒|勿|甭|don.?t|\bnot\b/i.test(text.replace(POLITE,'').replace(/不好意思/g,''));
// 「吃飯了嗎」 asks; 「可以幫我開燈嗎」 requests.
export const isQuestion=text=>/[嗎呢][?？。!！\s]*$/.test(text)&&!/可以|能不能|好不好|好嗎|行嗎|幫|麻煩|請|拜託/.test(text);
// Ways one sentence wraps a command: what comes before it, what sits inside it, what trails it.
const PLACE=/^(?:去|到|在)?(?:廚房|陽台|客廳|房間|臥室|和室|浴室|書桌|電腦前|冰箱)(?:的|裡)?(?=.)/;
const REWRITES=[
  s=>s.replace(/^(?:我|主人)?(?:好|有點)?口?渴了(?=[喝泡倒打拿來])/,''),                          // 「渴了喝茶」: the tea
  s=>s.replace(/^(?:坐著|坐下來?|躺著|坐在沙發上?|坐沙發)(?=看|滑|吃|玩|用|讀)/,''),                        // posture first
  s=>s.replace(/^(?:(?:起床|下班|飯後|睡前)了?|[吃洗煮做忙][完飽][飯碗]?了?|運動(?:做)?完了?|起來)(?=.)/,''),  // after something
  s=>s.replace(/[一兩]?[個杯瓶顆份口]|一下+|一會兒?|熱(?=咖啡)|(?<=[煮喝泡做吃拿])點/g,''),                      // verb 個 object
  s=>s.replace(/([洗澆拍拉摸看關走伸梳擦煮乖])一?\1/g,'$1'),                                                  // 澆澆水, 洗一洗
  s=>s.replace(/一些|一點兒/g,'一點'),
  s=>s.replace(/都|全部|通通|全(?=[開關拉])|可以|今天的/g,''),
  s=>s.replace(/^(?:燈光?)?太[亮暗]了?(?=.)/,''),
  s=>s.replace(/^把?(碗盤?|盤子|花|植物|燈光?|電燈|電視|窗簾|窗戶|冰箱|咖啡)(?:拿去)?((?:打開|關掉|關|開|拉開|拉上|洗|澆|泡|煮|沖)(?:起來)?)一?$/,'$2$1'), // object first
  s=>s.replace(/(?<=.)主人的/,'').replace(/^(.{2,4})\1$/,'$1').replace(/(?<=球|玩具)玩$/,''),
  s=>s.replace(/(?:(?:給|讓)(?:我|主人|客人)?(?:看|聽|喝|撿)?|來(?:聽聽|看看?|喝)|看看|表演|透透氣|再說|就好|在(?:幹嘛|做什麼)|一下+|啊)$/,'')
];
// 「先餵狗再自己吃飯」: 自己 eating is him, unless a dog is named right before it.
export const himself=s=>s.replace(/(?<!瑪吉|莎拉|狗狗?|牠|牠們|它|它們)(?:我|你)?自己(?=(?:再|要|去|該|也|才)*(?:吃|用餐))/g,'主人');
// Other everyday words for what he can already do: [whole phrase, the words above that run it].
const DOG='(?:瑪吉|莎拉|兩隻狗?|狗狗?|牠們)(?:[和跟、]?(?:瑪吉|莎拉))?';
const ALSO=[
  [`(?:幫|給)?(?:${DOG}的?)?(?:換(?:一下)?(?:${DOG}的?)?水|水碗(?:加|換)水)|給${DOG}喝水|加水給${DOG}`,'換水'],
  ['曬+衣服?|晾一?晾衣服|(?:把)?衣服(?:拿去)?[曬晾](?:一?[曬晾]|起來|好)?','晾衣服'],
  // 飯飯 is his own cooking; only beside a dog's name (last field) is it the dogs' meal.
  ['(?:做|煮|準備|弄)飯飯','煮飯','餵飯'],
  ['收收衣服','收衣服'],
  ['(?:拖+|掃+)地板?|打掃(?:家裡?|房子|房間|屋子|客廳|地板?)?','吸地板'],
  ['起床','站起來'],
  ['看看?(?:外面)?的?風景','看窗外'],
  ['煮麵條?(?:來?吃)?','煮飯'],
  ['[看滑玩]+手機','看 ipad'],
  ['洗澡澡','洗澡'],
  ['盆栽澆水|澆盆栽','澆花'],
  [`(?:做|準備|弄|煮)(?:狗餐|狗飯|${DOG}的?(?:飯飯?|餐|晚餐|早餐|食物))|${DOG}的?(?:做|準備|弄)(?:飯飯?|餐|晚餐|早餐)|(?:兩隻狗?|狗狗|牠們)肚子餓`,'餵飯'],
  // A dog's name and what she does is a remark: somebody has to be taking her, or she wants to go.
  [`下樓[遛蹓]+(?:狗狗?)?|[遛蹓]{2,}狗狗?|(?:(?:帶著?|陪|跟)${DOG}(?:去|出去|出門|下樓)?|${DOG}(?:想要|要去|去|出去|出門|下樓))(?:(?:公園)?(?:走一?走|走走|散步)|尿尿|大便|便便|上廁所)`,'散步']
].map(([words,...say])=>[RegExp('^(?:'+words+')$'),...say]);
const WENT=/(?:尿尿|大便|便便|上廁所|散步|走走|走一走)過?了[啦喔啊]?$/;
// Work reported as done asks for nothing: 「衣服曬好了」「地掃完了」「瑪吉的碗洗乾淨了」.
// 「換水了」「水換好了」 alone report it done.
const WATER_DONE=/^(?:(?:瑪吉|莎拉|狗狗?)的?)?(?:換(?:好|完)?水[了囉啦]|水換(?:好|完)?了)[啦喔啊囉]?[。!！]*$/;
const FACE_DONE=/(?:洗(?:完|好|過)?臉(?:好|完|過)?|臉洗(?:好|完|乾淨)?)[了囉啦][喔啊啦囉。!！\s]*$/;
const HAND_DONE=/(?:洗(?:完|好|過)?手(?:好|完|過)?|手洗(?:好|完|過|乾淨)?)[了囉啦][喔啊啦囉。!！\s]*$/;
const WIPE_DONE=/^(?:(?:客廳的?桌子?|桌子)(?:都|已經|已)?擦(?:乾淨|好|完)|擦桌子)了[啦喔啊囉吧耶]?[。!！]*$/;
// Said before or after something else, it is left out and the rest is done: 「桌子擦乾淨了，然後去看電視」.
export const dropWipeDone=text=>{const rest=text.replace(/(^|[，,、；;\s]|然後|接著|再)(?:(?:先|幫我|請)\s*)*(?:(?:客廳的?桌子?|桌子)(?:都|已經|已)?擦(?:乾淨|好|完)|擦桌子)了[啦喔啊囉吧耶]?(?:[，,、；;。\s]*(?:然後|接著|就|再(?!來|一次|見|做一次|看一次|示範)|(?:and )?then\b)|[，,、；;。\s]+|(?=去)|[。!！]*$)/g,'$1');return rest!==text&&rest.replace(/^[，,、；;。\s]+|(?:[，,、；;。\s]|然後|接著|再)+$/g,'')||text;};
const TRASH_DONE=/^(?:垃圾(?:已經|已|都)?(?:拿去)?[倒丟](?:好|完|掉)?|(?:倒|丟)(?:完|好)垃圾|(?:倒|丟)垃圾)了[啦喔啊囉]?[。!！]*$/;
export const dropTrashDone=text=>{
  const rest=text.replace(/(^|[，,、；;\s]|然後|接著|再)(?:垃圾(?:已經|已|都)?(?:拿去)?[倒丟](?:好|完|掉)?|(?:倒|丟)(?:完|好)垃圾|(?:倒|丟)垃圾|(?:[泡來]|(?:我們?|主人|爸爸)?喝)(?:一?杯)?熱?茶|茶泡好)了[啦喔啊囉]?(?:[，,、；;。\s]*(?:然後|接著|就|再(?!來|一次|見|做一次|看一次|示範))|[，,、；;。\s]+|[。!！]*$)/g,'$1');
  return rest!==text&&rest.replace(/^[，,、；;。\s]+|(?:[，,、；;。\s]|然後|接著|再)+$/g,'')||text;
};
export const finished=text=>TRASH_DONE.test(text)||/^(?:(?:我|主人)?(?:好|有點)?口?渴了)?(?:(?:[泡來]|(?:我們?|主人|爸爸)?喝)(?:一?杯)?熱?茶|茶泡好|泡好茶)了[啦喔啊囉]?[。!！\s]*$/.test(text)||WIPE_DONE.test(text)||WATER_DONE.test(text)||FACE_DONE.test(text)||HAND_DONE.test(text)||!/^(?:把|幫|請|快|去)/.test(text)&&
  /(?:[曬晾掃拖洗煮做泡澆吸收摺折鋪理拾備餵遛]|衣服)(?:好|完|乾淨)了[啦喔啊]?$|[掃拖曬晾煮洗澆餵遛](?:過(?:地|衣服|碗)?|(?:地|衣服|碗)?過)了[啦喔啊]?$|^(?:衣服|地板?|碗)(?:[曬晾掃拖洗])了[啦喔啊]?$|^我(?:起床|掃地|拖地|打掃|曬衣服|煮麵)了|(?:尿尿|大便|便便|上廁所)過?了[啦喔啊]?$/.test(text.replace(/[\s。.!！~～]+$/,''));
// No such thing to do here: say so, with the nearest things he can say. Nothing runs.
const NOT_YET=[
  ['打電動|玩(?:電動|遊戲)','家裡沒有電動',['看 iPad','用電腦','看電視']],
  ['抽[菸煙]','家裡不抽菸',['開窗','喝水','休息一下']],
  ['曬被子','曬被子還不會',['晾衣服','整理床鋪']],
  ['(?:取消|刪掉|刪除|停止|停掉|關掉).{0,10}鬧[鐘鈴]了?|.{0,10}鬧[鐘鈴](?:取消|刪掉|關掉)了?','這裡沒有鬧鐘，要取消安排請說例如「取消三點的泡茶」',['今天的安排']],
  ['換衣服','要換哪一套？',['換睡衣','換運動服','換回平常的衣服']]
].map(([words,why,options])=>[RegExp('^(?:主人)?(?:'+words+')$'),why,options]);
function notYet(clause){
  for(const s of variants(clause)){
    const found=NOT_YET.find(([r])=>r.test(s));
    if(found)return {error:found[1]+(found[1].endsWith('？')?'':'，可以試試下面這些'),options:[...found[2]]};
  }
}
export function variants(text,places=true){
  if(negated(text)||isQuestion(text)||finished(text))return [text];
  const bare=himself(text).replace(/爸爸|爸比|把拔|爹地|阿爸/g,'主人').replace(POLITE,'').replace(FILLER,'')
    .replace(/(?:[了吧啊喔哦啦囉呀耶欸嗎呢唷喲。!！?？]|(?<!幹)嘛)+$/,'').replace(/^[\s，,、]+|[\s，,、]+$/g,'').replace(/主人\s+/g,'主人');
  const found=new Set([text]),queue=[[bare,false]],seen=new Set([bare]);
  for(let i=0;i<queue.length&&i<80;i++){
    const [s,owner]=queue[i];
    if(owner&&!s.startsWith('主人'))found.add('主人'+s);
    if(s)found.add(s);
    const add=(next,self)=>{
      next=next.replace(/(?:[了吧啊啦])+$/,'').replace(/^[\s，,、]+/,'');
      if(next&&!seen.has(next)){seen.add(next);queue.push([next,self]);}
    };
    for(const head of HEAD)if(s.startsWith(head)&&s.length>head.length)add(s.slice(head.length),owner||SELF.includes(head));
    for(const rewrite of REWRITES)add(rewrite(s),owner);
    if(places)add(s.replace(PLACE,''),owner);
  }
  // Tried last: a phrase that already means something keeps that meaning.
  for(const s of [...found]){
    const also=ALSO.find(([r])=>r.test(s));
    if(also&&!(also[1]==='散步'&&WENT.test(text)))found.add(!places&&also[2]||also[1]);
    // 「瑪吉來」: `places` is off for what is left beside a dog's name.
    else if(!places&&s==='來')found.add('過來');
  }
  return [...found];
}
// A dog's bowl is washed with the other dishes: it is his job, not hers.
const BOWL=/幫(?:瑪吉|莎拉|狗狗?)[洗刷](?:一下)?飯?碗|[洗刷]+(?:一下)?(?:瑪吉|莎拉|狗狗?)的?飯?碗|(?:瑪吉|莎拉|狗狗?)的?飯?碗(?:拿去)?[洗刷](?:一?[洗刷]|乾淨|一下)?/;
const clean=s=>himself(s.normalize('NFKC').toLowerCase().trim()).replace(BOWL,(m,at,all)=>finished(all)?m:'洗碗').replace(/(瑪吉|莎拉|過來|下來|幫我|那個)\1+/g,'$1').replace(/[。!.,，、]+$/,'').replace(/\s+/g,' ').replace(/^(?:請|幫我|please )/,'').trim();
// 「停止洗手」「取消餵狗」「健身取消」: that only ends what runs, and never starts the act again.
// 「停下來喝茶」「停一停喝茶」「暫停一下喝水」 are two things: stop, and then the act.
const HALT=/^(?:(?:請|麻煩你?|拜託|幫我|先|快|主人|爸爸|(?:叫|讓|要)?(?:瑪吉|莎拉|兩隻狗|狗狗?|牠們?))\s*)*(?:(?:停止|暫停|取消|結束|停(?![下一]))(?!一下)(.+?)|(.+?)(?:停止|停下來?|暫停|取消))[了吧啊啦喔]*$/;
// The acts a phrase means, a dog's name left out of it.
const meant=text=>variants(text).flatMap(v=>{
  const who=[2,0,1,3].map(j=>actors[j]).find(r=>r.test(v));
  const left=who&&v.replace(who,'').replace(/\s+/g,' ').trim();
  return (who?[v,...variants(left,false),left.replace(/^給(?=.)/,'')]:[v]).flatMap(s=>{
    const place=s.replace(/^(?:走到|走去|前往|回到|進去|去|到|回|進)/,'');
    return /^(?:散步|遛狗|走走)$/.test(s)||rooms.some(r=>r.includes(place))?['walk']:actions.filter(a=>a[2].test(s)).map(a=>a[0]);
  });
});
function halts(clause){
  const m=clause.match(HALT);
  // 「停止健身」「停止抱瑪吉」「停止看電視」 already mean something of their own.
  if(!m||meant(clause).some(k=>/^(?:stop|rest|putdown)$/.test(k)))return false;
  const rest=m[1]||m[2];
  return meant(rest).length>0||meant(rest.replace(/^(?:做|在)/,'')).length>0;
}
// One step as said: the first variant that is a whole command.
function read(clause){
  // 「坐好不要動」: hold still is part of the command before it.
  const head=clause.replace(/(?:不要|別)亂?動了?$/,'');
  if(head&&head!==clause&&!negated(head)){const found=read(head);if(found)return found;}
  if(halts(clause))return {action:['stop','停止']};
  for(const s of variants(clause)){
    const time=clock(s);
    if(time)return {time};
    const camera=cameras.find(([, ,r])=>r.test(s));
    if(camera)return {camera};
    const matches=[2,0,1,3].map(j=>[actors[j],j]).find(([r])=>r.test(s));
    const rest=matches?s.replace(matches[0],'').replace(/\bthe\s*$/,'').replace(/\s+/g,' ').replace(/的(?=頭)/,'').trim():s;
    for(const v of matches?variants(rest,false):[rest]){
      const place=v.replace(/^(?:帶著?|讓|請)?(?:走到|走去|前往|回到|進去|去|到|回|進)|^(?:(?:walk|take|bring|go|head) )?(?:the )?to (?:the )?/,'').replace(/(?<=.)去$/,'').trim();
      const room=rooms.find(row=>row.includes(place));
      let action=actions.find(([, ,r])=>r.test(v));
      if(matches&&action?.[0]==='eat')action=actions.find(a=>a[0]==='meal');
      // Coming down is for a dog; without one only 「從沙發下來」 says who is meant.
      if(action?.[0]==='getdown'&&!matches&&!v.startsWith('從沙發'))action=undefined;
      // 「等一下」 said to a person runs nothing: waiting for a treat needs a dog named.
      if(action?.[0]==='wait'&&!matches)action=undefined;
      if(room||action)return {room,action,matches};
    }
  }
}
// 「抱瑪吉睡覺」: he picks her up and takes her to the sofa, on his lap. There is no pose that lays her there asleep.
export const HUG_SLEEP=/^(?!(?:瑪吉|莎拉)抱著坐)(?:把)?(?:抱著?(瑪吉|莎拉)|(瑪吉|莎拉)抱(?:抱|著|起來?)?)(?:去|到|上)?(?:(?:沙發上?)?睡(?:覺覺?|午覺)?|坐(?:在)?沙發上?)$/;
export function parse(text,choice){
  text=text.replace(/^(?:該洗([臉手])了|開始洗([臉手])|洗把([臉手]))$/,(m,a,b,c)=>'洗'+(a||b||c));
  if(text.length>200)return {error:'指令過長，請分次輸入'};
  // Voice has no punctuation: 「瑪吉過來坐下」 is two steps, split after 過來 and at commas.
  const whole=joinTime(clean(text))
    .replace(/^((?:不要|別|不用|停止|停下)(?:再)?抱(?:瑪吉|莎拉|狗狗?))過來$/,'$1')
    .replace(HUG_SLEEP,(m,a,b)=>(a||b)+'抱起然後'+(a||b)+'抱著坐沙發');
  const parts=dropWipeDone(dropTrashDone(whole)).replace(/^(?:先|再(?!來|一次|見|做一次|看一次|示範)|first )/,'').split(/然後|接著|(?<!別|不要|不用|(?:停止|停下)(?=再抱))再(?!說|做一次|看一次|示範一次)|[，,、；;]|(?<=過來|來這裡)(?!(?:一下下?|好不好|[啦啊喔吧嘛呀囉])*$)(?=[^\s，,、；;])|\b(?:and )?then\b/);
  if(parts.length>6)return {error:'一次最多六步'};
  let previous=choice;
  const steps=[];
  for(const [i,raw] of parts.entries()){
    if(TRASH_DONE.test(clean(raw))||WIPE_DONE.test(clean(raw)))continue;
    const said=clean(raw.replace(/^[,，、 ]+/,'')),at=timed(said,{parse,variants,negated,isQuestion});
    if(at){steps.push(at);continue;}
    const found=read(said);
    if(!found){
      const why=notYet(clean(raw));
      if(why&&parts.length===1)return why;
      return {error:'第 '+(i+1)+' 步'+(why?'：'+why.error:'還沒看懂，試試下方例句')};
    }
    const {time,camera,room,action,matches}=found;
    let dog=matches?.[1];
    if(time){steps.push(time);continue;}
    if(camera){steps.push({kind:'camera',view:camera[0],label:camera[1]});continue;}
    let [kind,verb]=room?['room','去'+room[0].replace('1','')]:action;
    if(matches&&kind==='sleep'){kind='sofa';verb='上沙發睡覺';if(dog===3)dog=2;}   // a dog sleeps on the sofa
    if(kind==='getdown'){kind='call';verb='下來';dog??=2;}        // calling her is what brings her down
    if(!matches&&kind==='sit'&&/^(?:爸爸|主人)/.test(clean(raw))){kind='tv';verb='主人坐下看電視';}
    if(kind==='stop'){steps.push({kind,label:verb});continue;}
    if(['tv','workout','rest','stop','off','on','brew','wash','balcony','crouch','stand','window','outfit','life','break','coach','area','fireworks','dogwater',...scenes,...OWN_MORE].includes(kind)&&!(kind==='wipe'&&verb==='擦腳')){
      if(matches&&kind!=='dogwater')return {error:'這個動作不適用於狗狗'};
      steps.push(['window','outfit','coach','area','move'].includes(kind)?{kind,label:verb,value:action[3]}:{kind,label:verb});continue;
    }
    if(dog===3&&!['room','sofa'].includes(kind))dog=2;   // 「餵狗」 means both
    dog=dog===3?choice:dog??previous??(['room','sofa','pet'].includes(kind)?undefined:2);
    if(dog==null)return {error:'哪一隻狗？ Which dog?',ask:true};
    previous=dog;
    steps.push({kind,dog,room:room?.[0],label:names[dog]+' → '+verb});
  }
  return mixed(steps)??(steps.length?{steps}:{error:'這句話描述已完成的動作'});
}
const examples=['瑪吉握手','莎拉等一下','藏零食','合照','收玩具','瑪吉過來','幫莎拉梳毛','幫瑪吉擦腳','瑪吉過來坐下','瑪吉叫','瑪吉去玩玩','莎拉找球球','瑪吉蹦蹦轉一圈','莎拉趴下','摸摸瑪吉','帶瑪吉去廚房','莎拉上沙發','丟球','餵飯',
  '看電視','開始健身','停止運動','停止','泡咖啡','煮飯','主人吃飯','吃早餐','吃麵','吃水果','用電腦','睡覺','洗碗','澆花','看 iPad','看書','喝水','接電話','聽音樂','開冰箱','刷牙','洗臉','拉筋','八段錦','打太極','蹲下','站起來','生活模式','換睡衣','換運動服','換回平常的衣服',
  '開燈','關燈','燈調暗','燈調亮','打開電視','關掉電視','打開窗簾','拉上窗簾','開窗','關窗','看瑪吉','看客廳','看廚房','看全家','鳥瞰','自動鏡頭','散步','今天做什麼運動','晚上八點','先去廚房再上沙發',
  'walk the dogs to the bedroom','Sara on the sofa','watch TV','lights off','play fetch','feed the dogs','lights on then start workout',
  ...names.flatMap(n=>rooms.map(([r])=>n+'去'+r.replace('1',''))),
  ...['Maggie','Sarah'].flatMap(n=>rooms.map(r=>n+' to the '+r.find(v=>/[a-z]/.test(v))))];
// The closest things he can say: what contains his words first, then what shares the most characters.
const COMMON=/[的了是在很好我你他她去要一下個有這那麼嗎呢吧啊\s]/g;
// What a word is usually about, when the sentence itself is no command.
const TOPICS=[[/水|渴/,'喝水'],[/牛奶/,'開冰箱'],[/休息|累/,'休息一下'],[/回家|回來了|停/,'停止'],[/下來/,'瑪吉過來'],[/睡/,'睡覺'],[/出門|出去|走走|遛/,'散步'],
  [/球/,'丟球','找球球'],[/玩/,'瑪吉去玩玩','丟球'],[/太亮|刺眼/,'燈調暗'],[/太暗|看不/,'燈調亮'],[/燈/,'開燈','關燈'],[/飯|餐|餓/,'餵飯','煮飯','主人吃飯'],
  [/信|電腦|工作/,'用電腦'],[/操|動一動|健身|運動/,'開始健身','停止運動'],[/坐/,'看電視','瑪吉坐下'],[/鏡頭|看/,'看全家','自動鏡頭'],[/叫|過/,'瑪吉過來','瑪吉叫']];
export function suggest(text){
  const s=clean(text).split(/再|然後|\bthen\b/).pop().trim();
  if(negated(s))return ['停止'];
  const topics=TOPICS.filter(([r])=>r.test(s)).flatMap(t=>t.slice(1));
  const chars=new Set(s.replace(COMMON,''));
  const score=v=>{
    const c=clean(v);
    if(s&&c.includes(s))return 100-c.length/100;
    let n=0;
    for(const ch of new Set(c.replace(COMMON,'')))if(chars.has(ch))n+=/[a-z]/.test(ch)?.05:1;
    for(let i=0;i<c.length-1;i++)if(s.includes(c.slice(i,i+2)))n+=1;
    return n&&n-c.length/100;
  };
  const hits=examples.map(v=>[score(v),v]).filter(h=>h[0]>0).sort((a,b)=>b[0]-a[0]).map(h=>h[1]);
  return [...new Set([...topics.slice(0,2),...hits,...topics.slice(2),'瑪吉過來','看電視','開燈'])].slice(0,3);
}
