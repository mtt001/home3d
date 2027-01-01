// What he means, however he words it (12/23). An intent is its action and object, in any order.
// Everything else he said must be small words; one word we cannot place and nothing runs, it is only
// offered as a button. That keeps ordinary talk about the same things from starting anything.
const D='dog', O='owner';
// [command to run, words that must all be there, words that may go with it, whose]
const INTENTS=[
  ['看電視',[/看|追/,/電視劇?|tv|新聞台?|卡通|節目|影集|劇/],/坐著?|躺著?|沙發|休息|窩|轉開?|打開/g,O],
  ['打開電視',[/開/,/電視機?|tv/],/看|聲音/g,O],
  ['關電視',[/關/,/電視機?|tv/],/看完|聲音/g,O],
  ['看平板',[/看|滑|玩|用|拿/,/平板電?腦?|ipad/i],/坐著?|躺著?|沙發|看|滑|玩|影片|照片|借|開|出|查|新聞|快訊|了解/g,O],
  ['看書',[/看|讀|翻/,/書|報紙|雜誌|小說|漫畫|報/],/坐著?|躺著?|沙發|拿|頁|看|讀|翻/g,O],
  ['用電腦',[/用|打|開|玩|坐|去|到/,/電腦/],/書桌|工作|回信|回|信件?|郵件|上班|辦公|前面?|桌前?|處理|做|事情?|坐/g,O],
  ['用電腦',[/工作|上班|辦公|打字/],/書桌|桌前?|坐|開始/g,O],
  ['泡咖啡',[/拿鐵|卡布奇諾|美式(?:咖啡)?/],/泡|沖|煮|喝|弄|做|熱|冰|壺/g,O],
  ['喝水',[/喝|倒|補充/,/開水|水分|(?<![口墨薪汽淚藥酒香])水(?![果槽管費])/],/開|溫|冰|熱|白|杯|喝|倒|渴|口|解/g,O],
  ['接電話',[/打|接|講|撥|拿起?|回/,/電話|手機/],/通|起|講|接|阿嬤|阿公|媽媽?/g,O],
  ['聽音樂',[/聽|放|播|戴/,/音樂|歌曲?/],/輕|首|耳機|戴|放|聽|播/g,O],
  ['換睡衣',[/換|穿/,/睡衣/],/套|衣服|準備|睡覺?|休息/g,O],
  ['換運動服',[/換|穿/,/運動[服衣褲裝]|球[衣褲]/],/套|衣服|運動[服衣褲裝]|球[衣褲]|和/g,O],
  ['換回平常的衣服',[/換|穿/,/家居服|便服|日常服|(?:原本|原來|平常|日常)的?(?:衣服)?/],/套|衣服|回|的/g,O],
  ['自動換衣服',[/衣服/,/自[己動]換?/],/讓|它|自己|自動|換|改成?/g,O],
  ['今天做什麼運動',[/推薦|建議/,/運動/],/個|項|什麼|今天/g,O],
  ['泡咖啡',[/咖啡|手沖/],/手沖|泡|沖|煮|磨|豆子?|喝|弄|做|熱|客人|提神|提提神|準備/g,O],
  ['煮飯',[/煮|做|弄|炒|準備|張羅|料理/,/飯|菜|晚餐|午餐|早餐|早飯|午飯|晚飯|宵夜|三餐|料理/],/吃|下廚|開伙|料理/g,O],
  ['煮飯',[/下廚|開伙/],/煮|做|弄|菜|飯|吃|東西/g,O],
  ['洗碗',[/清洗|洗|刷/,/碗盤?|盤子?|餐具|杯子|水槽/],/乾淨|拿|槽裡|堆|盤子?|碗|筷子?|收|吃完/g,O],
  ['拿牛奶',[/牛奶|鮮奶/],/牛奶|鮮奶|拿|喝|倒|冰箱|冰|開|裡|看|取/g,O],
  ['開冰箱',[/開|拿|找|看/,/冰箱/],/打開|東西|裡面?|看|喝的?/g,O],
  ['刷牙',[/刷/,/牙齒?/],/乾淨|漱洗|漱口|洗臉/g,O],
  ['主人睡覺',[/睡/],/睡|覺|午覺|床上?|上床|躺|休息|該|晚安/g,O],
  ['主人睡覺',[/去床上|上床|就寢|躺床|床上躺|瞇一?會/],/休息|該|晚安|躺/g,O],
  ['太極',[/太[極集級]/],/做|打|練|開始|一套|套|拳/g,O],
  ['瑜伽',[/瑜[伽珈加]|yoga/i],/做|練|開始|一套|套/g,O],
  ['八段錦',[/八段[錦緊景]/],/做|打|練|開始|一套|套|氣功/g,O],
  ['伸展',[/伸展|拉筋|拉拉筋|懶腰/],/做|伸|身體|筋骨|活動|開始|操/g,O],
  ['伸展',[/拉/,/筋/],/做|骨/g,O],
  ['伸展',[/活動|拉/,/筋骨|手臂?|雙手/],/做|身體|舉|高/g,O],
  ['停止運動',[/收操|停止訓練/],/運動|健身|結束/g,O],
  ['停止運動',[/停|結束|到這|到此|夠/,/運動|健身|體操/],/止|裡|邊|就|下來?|做|練|為/g,O],
  ['做運動',[/運動|健身|體操|早操|慢跑|鍛鍊|鍛煉|練身體|流汗|深蹲|動起來|動一?動/],/做|超|開始|身體|起來|來|訓練|練|流|運動|動|下/g,O],
  ['休息一下',[/休息|歇|喘口氣/],/坐著?|坐下|歇|累|好累|會兒?|喘口氣|忙/g,O],
  ['澆花',[/澆/],/花|水|植物|盆栽|草|乾巴巴|乾燥|清水|用|外面/g,O],
  ['澆花',[/植物|花草|盆栽|花盆/,/照顧|補水|喝水|給水/],/花|草/g,O],
  ['蹲下',[/蹲/],/下|低|身體?|放/g,O],
  ['站起來',[/站|起立|起身/],/起來?|好|直|離開|椅子?|屁股/g,O],
  ['開窗',[/開|推/,/窗[戶子]?(?!簾)/],/打開|推|開|進來|看|外面|透氣|通風|風|吹|透/g,O],
  ['關窗',[/關|拉上|合上/,/窗[戶子]?(?!簾)/],/起來?|好|上/g,O],
  ['打開窗簾',[/開|掀/,/窗簾|簾子/],/打開|拉|兩邊|曬|太陽|陽光|進來|透/g,O],
  ['拉上窗簾',[/關|拉上|拉起|拉好|合|遮住/,/窗簾|簾子/],/窗簾|簾子|關|起來?|上|好|拉|遮|住|太陽/g,O],
  ['燈調暗',[/暗|柔和|放柔|降低?|調低/],/亮度|燈光?|調|太|刺眼|亮|光線|弄|放|最/g,O],
  ['燈調亮',[/亮(?!度)|加亮|調高|提高/],/亮度|燈光?|調|太|暗|光線|加|最/g,O],
  ['開燈',[/開|點(?=亮?燈)/,/燈/],/打開|切|亮|暗|太|燈光|電|點/g,O],
  ['關燈',[/關|熄/,/燈/],/掉|全|燈光|電|睡/g,O],
  ['出門散步',[/散步|遛狗|蹓狗|遛|走走|逛|晃/],/牽繩|圈|出去|出門|狗|外面?|走|公園|透氣|透透氣|牽|帶/g,'walk'],
  ['出門散步',[/帶|牽|陪|跟/,/出去|出門|外面/],/狗|走|玩|公園|散步|透氣|透透氣/g,'walk'],
  ['生活模式',[/生活模式|過日子|隨意做|自己(?:忙|過|活動|生活|找事)|自由活動/],/接下來|開始|打開|開啟|進入|切換?|自由|生活|做|事/g,O],
  ['停止',[/停|暫停|取消|結束/],/止|下來?|手|動作|全部|暫|統統|通通|事/g,'any'],
  ['主人吃飯',[/開動|用餐|趁熱吃/],/趁熱|趕快|吃|午餐|晚餐|早餐|午飯|晚飯|飯/g,'fed'],
  ['主人吃飯',[/吃/,/飯|晚餐|午餐|早餐|東西/],/坐下?|晚|用餐|餓/g,'fed'],
  // Dogs
  ['過來',[/過來|來(?:這|我|爸|主人)|回來|到我|靠過來|集合/],/這[裡邊兒]?|身邊|邊|旁邊?|打招呼|靠近?|客人|面前|回|找/g,D],
  ['坐下',[/坐/],/下|好|著|乖|等|客人|屁股/g,D],
  ['趴下',[/趴|躺/],/下|好|著|乖|平|休息|睡|安靜|地上/g,D],
  ['轉圈',[/轉|繞/],/圈|原地|跳舞|表演|看|蹦|蹦蹦|客人/g,D],
  ['叫一聲',[/叫|出聲|出個聲/],/聲|音|汪|聽|叫|客人|大聲/g,D],
  ['叫一聲',[/汪/],/汪|叫/g,D],
  ['梳毛',[/梳|刷/,/毛/],/梳|刷|理|毛/g,D],
  ['擦腳',[/擦|抹/,/腳|爪/],/擦|抹|腳|爪子?|掌|乾淨/g,D],
  ['抱起',[/抱/],/抱|起來?|一/g,D],
  ['摸摸頭',[/摸|拍拍|撫|揉|抓抓/],/揉|抓|拍|頭|耳朵?|背|毛|摸|讓/g,D],
  ['吃飯',[/餵|放飯|開飯|飼料/],/吃|飯|食|東西|飼料|晚餐|早餐|準備|倒|該|時間|到/g,D],
  ['吃飯',[/吃|準備|給/,/飯|晚餐|早餐|飼料/],/準備|弄|該|吃|肚子餓/g,D],
  ['丟球',[/丟|扔|拋|玩|撿|踢/,/球/],/接|撿|球|丟|玩/g,D],
  ['找球球',[/找|搜尋|翻出|尋找/,/球|玩具/],/看|出來|球|回來/g,D],
  ['去玩玩',[/玩|瘋|跑跑|跑一?跑/],/放|跑|自己|耍|出去/g,D],
  ['上沙發',[/上|跳|去|到|坐|睡|躺/,/沙發/],/上|跳|坐|睡|睏|窩|躺|覺|休息|趴/g,D],
  ['去睡覺',[/睡/],/覺|睡|休息|該|晚安|躺|窩/g,D],
  ['下來',[/下來|下去|下沙發|離開沙發/],/沙發|跳|離開|從/g,D],
];
const SHOTS=[['主人','主人'],['瑪吉','瑪吉'],['莎拉','莎拉'],['全家','全家(?:人|福)?|大家|所有人|全部人|三個都入鏡'],['客廳','客廳'],['廚房','廚房'],['窗邊','窗戶?旁?[邊前]?']];
const ROOMS={廚房:'廚房',臥室:'臥室|房間|主臥',客廳:'客廳',餐廳:'餐廳',和室:'和室',走道:'走道|走廊',浴室:'浴室|廁所',陽台:'後?陽台'};
// Words that carry no meaning of their own here.
const LIGHT=/主人|我們|咱們|我|你們|你|妳|您|牠們|牠|她們|她|大家|一起|順手|早點|早些|不好意思|麻煩|拜託|謝謝|可以|好了|好不好|好嗎|好|立刻|立即|幫忙|幫|請|叫|讓|給|把|將|跟|和|陪|帶著?|要|想|該|得|先|再|就|然後|接著|現在|馬上|趕快|趕緊|快點|快|早上|中午|下午|晚上|今天|今晚|等等|早安|晚安|時間|到|有點|一點點?|一些|一下下?|一會兒?|一遍|一次|兩下|全部|都|也|還是|還|順便|隨便|旁邊|來|去|回|在|從|往|上|下|起來|出來|裡面?|那邊|這邊|這裡|那裡|那個|這個|那|這|的|地|得|著|了|吧|啊|喔|哦|啦|囉|嘛|呀|耶|欸|誒|喂|嘿|哈囉|唷|喲|掉|完|一|兩|二|三|幾|顆|個|杯|瓶|本|份|頓|隻|聲|口|點|些|狗狗們|狗狗|狗|小朋友|寶貝們?|乖乖?|廚房|後?陽台|客廳|房間|臥室|和室|浴室|書桌|開始|準備|用|拿/g;
const REPORT=/(?:喝|看|吃|洗|煮|泡|刷|睡|做)完了?$|時候|說(?!完)|聽到|忘|之後|本來|昨|前天|剛剛|剛才|已經|以前|每次|如果|因為|所以|可是|但是|聽說|記得|覺得|好像|為什麼|怎麼|哪|誰|幾[點個]|多少|什麼|明天|後天|下次|下週|改天|等一下|待會|應該|正在|還在|他|都在|很|太(?!亮|暗|刺)|過(?!來|去|生活)|在(?:看|睡|吃|喝|煮|洗|做|玩|叫|運動|休息|工作|跑|趴)/;
// 「吃完飯去…」 「刷完牙…」 「好了…」: what came first is not a command.
const AFTER=/^(?:出門前|睡前|飯前|.{1,4}(?:之前|以前|之後|以後))(?=.)|^(?:好了|夠了|不做了|不玩了|累了|餓了|晚了)(?=.)|^.{0,3}?(?:吃|喝|刷|洗|煮|看|做|運動|忙|起床|玩|走|睡)(?:完|飽|好|醒)?(?:飯|牙|碗|澡|菜|電視|咖啡)?了?(?=(?:先|再|就|來|去|要|該))/;
const WHY=/肚子(?:好)?餓了?|(?:^|(?<=了))(?:.{0,2}?(?:裡|面|邊))?(?:太|好|很|有點)(?:累|晚|吵|熱|冷|悶|餓|渴|無聊|暗|亮|刺眼|髒|乾)了?(?=.{2})|(?<=.{2})(?:太|好|很|已經)(?:累|晚|吵|熱|冷|悶|餓|髒)了?$|外面(?=好|太|很)|讓?太陽(?:光)?(?:照)?進來|遮一?下|再說$/g;
// A reason can precede the request without a pause. Consume a complete
// condition only, never an arbitrary clause containing a name or negation.
const REASON=/^(?:(?:外頭|外面)?天氣(?:好|不錯)|(?:冷風|風|雨)(?:一直)?(?:吹|灌|飄)進來|(?:西曬|屋裡|室內|房間|肩膀|外面)?(?:太|好|很|有點)(?:熱|冷|緊|悶|暗|亮|累)|坐太久|看不清楚|(?:眼睛|眼皮)都?瞇了?)(?:了|啦)?(?=請|幫|趕快|快|把|來|去|出|帶|窗戶|窗簾|燈)/;
const fold=s=>s.replace(/^(?:起床|睡覺?|吃飯|出門)前(?:記得)?(?=.)/,'')
  .replace(REASON,'')
  // In 暗一點 the last character measures degree, not the verb 點燈.
  .replace(/(暗|亮|調低|調高|降低|柔和)一?點(?:點|兒)?/g,'$1')
  .replace(/^他(?=(?:要|去|該)*吃飯)/,'主人')
  .replace(/([燈光])再(?=加亮|調亮|調暗|調高|調低)/g,'$1')
  .replace(/亮度(?:往)?上調/g,'調亮').replace(/亮度(?:往)?下調/g,'調暗')
  .replace(/(開伙|快來|好了|收操|運動|坐下|趴下)\1/g,'$1')
  .replace(/拍一拍/g,'拍拍')
  .replace(/(瑪吉|莎拉|兩隻狗?)快來$/,'$1過來')
  .replace(/([\u4e00-\u9fff])一\1/g,'$1').replace(/([動摸澆洗刷拉看滑走玩跑找坐躺睡讀翻])\1(?!圈)/g,'$1').replace(/打開/g,'開').replace(/爸爸|爸比|把拔|老爸/g,'主人');
const rest=(s,...res)=>{for(const r of res)s=s.replace(r,' ');return s.replace(LIGHT,' ').replace(/\s+/g,'');};

function one(s){
  const both=/瑪吉(?:和|跟|還有)?莎拉|莎拉(?:和|跟|還有)?瑪吉/.test(s)||
    !/瑪吉|莎拉/.test(s)&&/兩隻|兩個|牠們|你們|寶貝們|狗狗們/.test(s);
  if(!both&&s.includes('瑪吉')&&s.includes('莎拉'))return [];
  const dog=both?'兩隻狗':/瑪吉/.test(s)?'瑪吉':/莎拉/.test(s)?'莎拉':/狗|寶貝/.test(s)?'兩隻狗':'';
  const body=s.replace(/瑪吉|莎拉|兩隻狗?/g,' '), found=[];
  const add=(say,size,left)=>found.push({say,size,left:left.length});
  if(/鏡頭|視角|畫面|俯瞰|鳥瞰|全屋|特寫|入鏡|從上面|^(?:先|從天花板往下)?(?:拍(?!拍)|換到?|切到?|(?:主人)?(?:我|讓我|想|要)*(?:看|切))/.test(s)){
    const frame=/鏡頭|視角|畫面|特寫|入鏡|交|抓|張|天花板|流理台|轉到?|切換?|跟著?|拍|照|對著|對準|移|拉|換|看看?|回|恢復|改|成|做什麼|幹嘛|在做|在/g;
    if(/自動|自己跟/.test(s))add('自動鏡頭',3,rest(body,/自動|自己跟/g,frame));
    if(/(?:拍|對準|到|看)我(?:身上)?$/.test(s))add('看主人',2,rest(body,/身上/g,frame));
    if(/全景|鳥瞰|俯瞰|整個家|整個房子|整棟|全屋|整間|全部|拉遠|上面看/.test(s))add('鳥瞰',3,rest(body,/全景|鳥瞰|俯瞰|整個家|整個房子|整棟|全屋|整間|屋子|房子|全部|拉遠|上面|遠/g,frame));
    for(const [name,words] of SHOTS)if(RegExp(words).test(s)){
      const others=s.replace(RegExp(words,'g'),' ');
      if(!/瑪吉|莎拉/.test(others))add('看'+name,1.5,rest(others,frame));
    }
  }
  if(dog)for(const [room,words] of Object.entries(ROOMS))if(RegExp('(?:去|到|回|進)(?:'+words+')').test(s))
    add(dog+'去'+room,2.2,rest(body,RegExp(words,'g'),/進|帶/g));
  const owner=/主人/.test(s.replace(/(?:給|來|到|跟|陪|叫給|過來|找)主人/g,''));
  for(const [say,cores,extra,who] of INTENTS){
    if(who===O&&dog||who==='walk'&&owner&&!dog&&!/散步|遛|走/.test(s)||who==='fed'&&(dog||!owner&&!/坐|我|你|您|趁熱|開動|用餐/.test(s)))continue;
    if(who===D&&owner&&!dog&&!/球|餵|摸/.test(s))continue;
    if(say==='上沙發'&&/下來|下去|下沙發|離開/.test(s))continue;   // that is coming down
    let left=body,size=0,ok=true;
    for(const core of cores){const m=left.match(core);if(!m){ok=false;break;}size+=m[0].length;left=left.replace(core,' ');}
    if(!ok)continue;
    // Without a name only words that can mean nothing else are for the dogs.
    if(who===D&&!dog&&!/球|玩具|餵|放飯|飼料|開飯|過來|集合|趴|轉|摸|汪|梳毛|擦腳/.test(s))continue;
    add(who===D?(dog||'兩隻狗')+say:say,size+(cores.length-1)*.5,rest(left,extra));
  }
  // Fewest words unexplained, then the most said for it.
  return found.sort((a,b)=>a.left-b.left||b.size-a.size);
}
const sure=list=>list.length&&!list[0].left&&(!list[1]||list[1].left||list[0].size>list[1].size)?list[0]:null;

/** text without spaces, names already spelled 瑪吉/莎拉 → {say:'莎拉過來再莎拉坐下'} to run, or {near:[…]} to offer. */
export function intent(text){
  // Keep the second clause of 刷牙然後洗臉. A report must not lose its final 了.
  if(/^(?:主人)?(?:去)?洗(?:個|一下|洗)?臉$/.test(text))return {say:'洗臉'};
  const s=fold(text).replace(WHY,'');
  // 「停止抱」 is not 停止 everything, nor 「抱她睡覺」 two loose commands: the grammar reads both.
  if(s.length>20||/(?:停止|停下|不要|別|不用)(?:再)?抱|抱.*睡|抱.*坐/.test(s))return {near:[]};
  const report=REPORT.test(s.replace(/小說/g,'').replace(/太(?=亮|暗|刺|[極集級])|在(?=做什麼|幹嘛)|做什麼|幹嘛/g,''));
  const list=one(s), near=()=>[...new Set(list.filter(f=>f.left<4).map(f=>f.say))].slice(0,3);
  if(report)return {near:[]};
  // Describing the current brightness is not a request to change it.
  if(/(?:太|很|好)(?:亮|暗)了?$/.test(s)||/燈光柔和$/.test(s))return {near:near()};
  if(/^(?:停止|取消|結束|不要再)/.test(s)&&!/運動|健身|體操/.test(s))return s.length<9?{say:'停止'}:{near:['停止']};
  let hit=sure(list);
  if(hit)return {say:hit.say};
  const tail=s.replace(AFTER,'');
  if(tail!==s&&tail){hit=sure(one(tail));if(hit)return {say:hit.say};}
  // The reason first, then what he wants: 「天亮了窗簾打開」 「下雨了快關窗」 「冷風灌進來把窗戶關上」.
  // 「過來」 is left to calls(), which also hears a misheard name before it.
  if(!s.includes('過來')&&!(s.includes('瑪吉')&&s.includes('莎拉')))for(let i=2;i<=s.length-2;i++){
    if(!/(?:了|啦|囉|快|趕緊|就|把|幫我|，)$/.test(s.slice(0,i)))continue;
    const name=/瑪吉|莎拉/.exec(s.slice(0,i))?.[0]||'';
    if(one(s.slice(0,i)).some(f=>!f.left))break;      // that part is a command too: see below
    hit=sure(one(name+s.slice(i)));
    if(hit&&hit.size>=2)return {say:hit.say};
  }
  // Two things in one breath: both halves must be clear on their own.
  let best=null;
  for(let i=2;i<=s.length-2;i++){
    const a=sure(one(s.slice(0,i)));if(!a||a.say==='停止')continue;
    const name=/瑪吉|莎拉|兩隻狗/.exec(a.say)?.[0], right=s.slice(i);
    const b=name&&!/瑪吉|莎拉|兩隻狗/.test(right)&&sure(one(name+right))||sure(one(right));
    if(!b||b.say===a.say)continue;
    const size=a.size+b.size;
    if(!best||size>best.size)best={size,say:a.say+'再'+b.say};
  }
  if(best)return {say:best.say};
  return {near:near()};
}
