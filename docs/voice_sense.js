// Said as how things are, not as an order (「油煙好重」「牠們腳好髒」): a situation, and what one would
// do about it. Only ever offered as buttons, never done: nl_command.js asks here after every
// reader of real commands has found nothing to run.
const DOG=/瑪吉|莎拉|狗狗?|牠們?|毛小孩|寶貝/;
// Only what is so here and now. Not the past or other people; not facts, prices or plans; not praise
// of a thing or a remark about how things usually are; not a word that only contains the cue.
const TALK=RegExp([
  /昨|上次|以前|聽說|朋友|同事|老闆|媽媽|鄰居家|[他她]|路上|外面看到/,          // past, others, elsewhere
  /明天|下次|改天|以後|打算|計畫|週末/,                                        // plans
  /新聞|故事|電影|圖案|照片|歌|比賽|這個詞/,                                    // about a story or a picture
  /多少|幾點|哪|嗎|很貴|便宜|特價|漲|買|賣|排行|換.{0,2}點數/,                  // prices and questions
  /好吃|好喝|好用|好笑|好看|可愛|很好$|不好$|重要$|但是|可是|不過/,             // praise and opinions
  /本來|通常|向來|平常|每次|每天|夏天|冬天|太久會|容易/,                          // how things usually are
  /[你妳].{0,3}就|該.{0,2}了$|壞了/,                                             // advice, upkeep
  /熱(?:水器|門)|冷(?:氣|凍|笑)|臭豆腐|暗戀|累積|吵架|餓死抬頭|悶燒|無聊[男女]/,     // other words
  /有點貴|花時間|快.{0,2}完了|很舊|好麻煩|[繩梳].{0,3}斷|太久|的人好|你先|等下回|放在|叫我|忘記|剛剛|過了|再[說見]|是什麼|幾歲|皇帝|太飽|到一半/,   // remarks, the past
  /今天很|到睡著|就睡著|坐車|[上電]?.課|在學|我.{0,3}完.?了$/,                          // about somebody's day
  /整修|除垢|送洗|丟掉|忽冷忽熱|道在|流浪|開了.{0,3}(?:小時|天)|了[一兩三幾]天/,     // upkeep, what happened
  /冷戰|暗巷|吵贏|渴望|不知道跟/,                                                 // the word alone misleads
  /一點都不|不會|沒有?很|不(?:渴|餓|累|熱|冷)/                                  // denied
].map(r=>r.source).join('|'));
// [what is noticed, what to offer, about]: 'dog' rows need a dog in the sentence, and 「$」 is which.
// The first row that fits wins, so the particular stands before the general.
const SITUATIONS=[
  // smell
  [/(?:嘴|口|牙|舌).*(?:味|臭|苦|黏|怪|澀|不舒服)|滿嘴|口臭/,['刷牙','喝水']],
  [/臭|味道/,['$洗澡','$梳毛'],'dog'],
  [/油煙|腥|臭|霉|怪味|狗味|味.{0,6}(?:重|散|濃|衝|飄|整|滿|都是)|(?:都是|一股|整|滿).{0,6}味/,['開窗','出門散步']],
  // dirt
  [/髒|泥|土|沙子|都是沙|腳印|(?:腳|掌|爪).{0,3}黑/,['$擦腳','$洗澡'],'dog'],
  [/毛.{0,4}(?:亂|打結|糾|躁|膨)|抓(?:耳|癢)|甩耳/,['$梳毛','$洗澡'],'dog'],
  [/濕/,['$吹毛','$擦腳'],'dog'],
  [/(?:碗|盤|鍋|杯|水槽|流理臺|流理台|餐具).{0,6}(?:堆|滿|髒|油|沒洗|沒收)|(?:堆|滿).{0,3}(?:碗|盤|鍋|杯)/,['洗碗']],
  [/(?:花|葉|盆|植物|土).{0,6}(?:渴|乾|垂|枯|蔫|黃|裂|沒水|沒澆)/,['澆花']],
  [/(?:身|全身|身體|地上|地板).{0,3}黏/,['開窗','喝水']],
  // thirst and hunger
  [/渴|(?:嘴|口|喉嚨).{0,3}(?:乾|冒煙|燥)|想喝/,['喝水','開冰箱']],
  [/餓|飼料|飯碗|空碗/,['餵飯'],'dog'],
  [/餓|肚子.{0,4}(?:叫|空)|前胸貼後背/,['煮飯','主人吃飯']],
  // glare, before tiredness: eyes that will not open in it are not sleepy
  [/刺眼|太亮|光.{0,3}(?:強|刺)|燈.{0,3}刺|刺眼睛/,['燈調暗','拉上窗簾']],
  [/曬|太陽.{0,4}照|看得?到(?:我們|家裡)|偷看|照進來/,['拉上窗簾','燈調暗']],
  // tiredness
  [/睏|眼(?:皮|睛).{0,4}(?:重|掉|張不開|睜不開|瞇)|哈欠|昏昏|想睡/,['主人睡覺','泡咖啡']],
  [/(?:腰|背|肩|頸|脖|筋).{0,4}(?:痠|緊|僵|硬|痛|斷|卡)|僵硬|硬(?:梆|邦)/,['伸展','休息一下']],
  [/累|痠|不想動|沒(?:力|勁|精神)|軟趴趴|虛脫/,['休息一下','伸展']],
  // boredom
  [/無聊|精力|咬|拆|轉來轉去|[扒抓撞撓]門|門口|往外|待不住/,['丟球','出門散步'],'dog'],
  [/無聊|無趣|閒得|好閒|發慌|發呆|不知道.{0,3}(?:幹|做)(?:嘛|什麼)|沒.{0,3}聲音|聲音.{0,3}都沒|心(?:情|裡).{0,3}(?:煩|悶|差)|好煩|沒事(?:做|幹)|寂寞|太安靜|靜悄悄|安安靜靜/,['看電視','聽音樂']],
  // noise, light, heat, cold
  [/吵|噪音|施工|喇叭|轟|(?:聲音|車聲).{0,4}(?:大|不停)/,['關窗','聽音樂']],
  [/暗|黑漆|烏漆|天黑|看不(?:到|見|清)/,['開燈','燈調亮']],
  [/熱(?!水|門|茶)|悶|蒸籠|汗|天氣要人命|不流通|空氣.{0,3}(?:差|糟)|不能呼吸/,['開窗','喝水']],
  [/冷|涼颼颼|灌進來|發抖/,['關窗','拉上窗簾']]
];
const DENIED=/(?:不|沒有?|別)(?:太|很|怎麼|會|覺得|那麼|這麼|一點)*$/;

// A chore he has no motion for yet: say so, rather than offer whatever sounds closest (a dog trick).
const FOLD=/(?:摺|折|疊)(?:一下|一摺|好)?(?:衣服|衣物|棉被|被子)|(?:衣服|衣物|棉被|被子).{0,3}(?:摺|折|疊(?!滿))/;
export const cannot=text=>FOLD.test(text.normalize('NFKC').replace(/[\s,、。.!]+/g,''))
  ?{choices:['洗碗','整理客廳'],why:'他還不會摺衣服，可以請他：'}:null;

/** Talk about something else: no buttons for it, from here or from the readers before. */
export const elsewhere=text=>TALK.test(text);
/** text → {choices} of things to do about it, or null. */
export function sense(text){
  const s=text.normalize('NFKC').replace(/[\s,、。.!]+/g,'');
  if(s.length<2||s.length>16||TALK.test(s))return null;
  const named=[...new Set(s.match(/瑪吉|莎拉/g))],dog=DOG.test(s);
  const who=named.length===1?named[0]:'兩隻狗';
  for(const [seen,offers,about] of SITUATIONS){
    const m=seen.exec(s);
    if(!m||about==='dog'&&!dog||DENIED.test(s.slice(0,m.index)))continue;
    return {choices:offers.map(o=>o.replace('$',who)),why:'你是說…？'};
  }
  return null;
}
