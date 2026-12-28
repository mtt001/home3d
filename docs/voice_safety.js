// Preserve meaning before stripping filler or trying lower-ranked transcripts.
export const SORRY=/^(?!.*過來).*(?:抱歉|抱怨)/;
export function speechGuard(raw){
  const s=raw?.normalize('NFKC').replace(/[\s。.!、,，；;]+/g,'')||'';
  if(SORRY.test(s))return 'other';
  // These words sound like 抱. Do not turn wrapping or fullness into lifting.
  if(/^(?:請|幫我)?[包飽](?:起來|起(?:瑪吉|莎拉)|(?:瑪吉|莎拉)起)/.test(s))return 'other';
  // Talk to a person: 「你先去吃飯」 never feeds the dogs, and 「叫他…」 is not for us.
  if(!/瑪吉|莎拉|狗|餵|飼料|牠/.test(s)){
    if(/^(?:欸)?(?:你|妳|您)們?.{0,4}吃(?:飯|晚餐|午餐|早餐)/.test(s))return 'eat';
    if(/叫[他她](?!們)/.test(s))return 'other';
  }
  // Said about somebody or something, not asked of the house.
  if(/^[他她].*(?:每天|平常|通常)|^[那這](?:個|裡|邊|家|間)[^可]{1,8}可以(?!.*[嗎幫請])|^[你妳].{0,3}了就|刷卡|[看讀念聽](?:一下)?[這那][封張份件段則]/.test(s))return 'other';
  if(/^(?:該|要|來)?吃飯了[吧啦囉]?$/.test(s))return 'meal';
  if(/調暗|暗一?點|暗一些|放柔|調低|燈光?柔和一點|降低亮度|亮度(?:往)?下調|亮度降低|dim.*light/i.test(s))return 'dim';
  if(/^(?:爸爸|主人|他|我)(?:要|去|該|想)*吃飯了$/.test(s))return 'eat';
}

export function guardedSpeech(said,matcher,interpret){
  const first=said[0],guard=speechGuard(first);
  if(!guard)return;
  if(guard==='other')return {};
  if(guard==='meal')return {choices:['主人吃飯','兩隻狗吃飯']};
  const safe=steps=>steps?.some(step=>step.kind===guard)&&
    !steps.some(step=>guard==='dim'?step.kind==='on'||step.kind==='bright':step.kind==='meal');
  const guess=matcher?.([first],interpret);
  if(safe(guess?.result?.steps))return guess;
  const result=interpret(first);
  if(safe(result.steps))return {text:first,result};
  return {choices:[guard==='dim'?'燈調暗':'主人吃飯']};
}
