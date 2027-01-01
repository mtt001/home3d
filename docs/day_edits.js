// The owner's changes to today's routine (今天的安排): a moved, skipped, removed or added episode.
// Kept on this device for that Taipei day only. owner_life.js reads the day through `edited`, so
// there is one schedule, not two.
export const KEY='home3d.dayplan';
export const dayOf=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
export const keyOf=row=>row[1]+'@'+row[0];

const device=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
let store=device,memory=null,version=0,cache={},routine=[];
/** Tests give their own storage; without any, the edit lasts as long as the page. */
export function useStorage(get){store=get;memory=null;cache={};version++;}

const blank=day=>({day,changes:{},added:[]});
// What is kept may be old or half written: an entry that cannot be a row is left out, never thrown on.
const usable=a=>!!a&&typeof a.key==='string'&&Number.isFinite(a.hour)&&typeof a.id==='string';
export function read(ms=Date.now()){
  const day=dayOf(ms);
  let saved=memory;
  try{saved=JSON.parse(store()?.getItem(KEY))??memory;}catch{}
  return saved?.day===day&&saved.changes&&Array.isArray(saved.added)?
    saved.added.every(usable)?saved:{...saved,added:saved.added.filter(usable)}:blank(day);
}
function write(data){
  memory=data;version++;
  try{store()?.setItem(KEY,JSON.stringify(data));}catch{}
}

/** Every episode of the day in order, the skipped ones too: what the list shows. */
export function episodes(base,ms=Date.now()){
  routine=base;
  const {changes,added}=read(ms);
  const all=[...base.map(row=>({key:keyOf(row),row})),...added.map(a=>({key:a.key,row:[a.hour,a.id,a.label],added:true}))]
    .map(e=>{
      const c=changes[e.key]??{};
      return {...e,row:c.hour==null?e.row:[c.hour,...e.row.slice(1)],skip:!!c.skip,gone:!!c.gone,set:e.added||c.hour!=null||!!c.keep};
    })
    .filter(e=>!e.gone);
  // Once he has turned in for the evening (the earliest 熄燈) no routine row gets him up again. The
  // brushing keeps its quarter hour just before bed, early or late; other routine rows after bed are
  // left out. What the owner timed or added himself stays.
  const beds=all.filter(e=>e.row[1]==='sleep'&&e.row[0]>=18&&!e.skip).map(e=>e.row[0]);
  if(beds.length){
    const bed=Math.min(...beds);
    for(const e of all){
      if(e.set||e.row[1]==='sleep'||e.row[0]<18)continue;
      if(e.row[1]==='brush')e.row=[bed-.25,...e.row.slice(1)];
      else if(e.row[1]==='facewash')e.row=[bed-.25-4/60,...e.row.slice(1)];
      else if(e.row[0]>=bed&&!e.skip)e.skip=e.late=true;
    }
  }
  return all.sort((a,b)=>a.row[0]-b.row[0]);
}

/** The rows the life day follows. The same array until something changes: it is asked often. */
export function edited(base,ms=Date.now()){
  const day=Math.floor((ms+8*3600000)/86400000);
  if(cache.day===day&&cache.version===version&&cache.base===base)return cache.rows;
  const {changes,added}=read(ms);
  let rows=base;
  if(added.length||Object.keys(changes).length){
    // `asked`: he put it there or timed it himself, so it runs at any hour.
    rows=episodes(base,ms).filter(e=>!e.skip).map(e=>e.set?Object.assign([...e.row],{asked:true}):e.row);
    if(!rows.length)rows=base;
  }
  cache={day,version,base,rows};
  return rows;
}

function change(key,patch,ms){
  const data=read(ms);
  const next={...data.changes[key],...patch};
  if(next.skip===false)delete next.skip;   // 恢復 leaves no edit behind
  if(Object.keys(next).length)data.changes[key]=next;else delete data.changes[key];
  write(data);
}
export function skip(key,on=true,ms=Date.now()){
  change(key,{skip:on},ms);
  // 恢復 on a row the bedtime leaves out: he wants it all the same, so it stays.
  if(!on&&episodes(routine,ms).find(e=>e.key===key)?.late)change(key,{keep:true},ms);
}
export const remove=(key,ms=Date.now())=>change(key,{gone:true},ms);
export const move=(key,hour,ms=Date.now())=>change(key,{hour:Math.max(0,Math.min(23.5,hour))},ms);
export function add(id,label,hour,ms=Date.now()){
  const data=read(ms);
  data.added.push({key:'+'+data.added.length+'-'+id,id,label,hour});
  write(data);
}
export const reset=(ms=Date.now())=>write(blank(dayOf(ms)));
