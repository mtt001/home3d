// Keep the most recent ten completed journeys on this device.
const KEY='home3d.journey.history.v1';
const valid=r=>r&&typeof r.date==='string'&&Number.isFinite(Date.parse(r.date))&&
  typeof r.route==='string'&&['lift','stairs'].includes(r.access)&&
  Number.isFinite(r.metres)&&r.metres>=0&&Number.isFinite(r.seconds)&&r.seconds>=0;
export function createJourneyHistory(getStorage=()=>globalThis.localStorage){
  let records=[];
  try{
    const parsed=JSON.parse(getStorage().getItem(KEY)??'[]');
    if(Array.isArray(parsed))records=parsed.filter(valid).slice(0,10);
  }catch{}
  function save(){try{getStorage().setItem(KEY,JSON.stringify(records));}catch{}}
  return {
    list:()=>records.map(r=>({...r})),
    add(record){
      if(!valid(record))return false;
      records.unshift({...record});records=records.slice(0,10);save();return true;
    },
    clear(){records=[];save();}
  };
}
export function formatJourneyDuration(seconds){
  const n=Math.max(0,Math.round(seconds));
  return Math.floor(n/3600)+' 小時 '+Math.floor(n%3600/60)+' 分 '+n%60+' 秒';
}
