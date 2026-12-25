// Device-local workout records. Each replay has its own key so independent tabs
// never overwrite a shared list. A new generation makes a clear visible to all tabs.
const PREFIX='home3d.workout.v1.';
const GEN=PREFIX+'generation', ROW=PREFIX+'record.';
const DAY=86400000, OFFSET=8*3600000;
const keyDay=ms=>new Date(ms+OFFSET).toISOString().slice(0,10);
const dayNumber=s=>Date.parse(s+'T00:00:00Z');
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
  Number.isFinite(dayNumber(s))&&new Date(dayNumber(s)).toISOString().slice(0,10)===s;
const stamp=n=>Number.isFinite(n)&&n>=0&&n<253402272000000;
const positive=n=>Number.isFinite(n)&&n>0&&n<=90*DAY/1000;
const safeString=s=>typeof s==='string'&&s.length>0&&s.length<=200;
function clean(r){
  if(!r||!safeString(r.id)||!safeString(r.label)||!stamp(r.start)||!stamp(r.end)||
    !positive(r.seconds)||!Array.isArray(r.moves)||!r.moves.every(safeString)||
    !r.days||typeof r.days!=='object'||Array.isArray(r.days))return null;
  const entries=Object.entries(r.days);
  if(!entries.length||entries.length>90||entries.some(([d,n])=>!validDay(d)||!positive(n)))return null;
  const total=entries.reduce((n,[,s])=>n+s,0);
  if(Math.abs(total-r.seconds)>0.001)return null;
  // Wall time may move backwards while a session is active.
  return {id:r.id,label:r.label,start:r.start,end:r.end,seconds:r.seconds,
    moves:[...r.moves],days:Object.fromEntries(entries)};
}
function device(){try{return globalThis.localStorage??null;}catch{return null;}}
export function createWorkoutLog(getStorage=device,clock=()=>Date.now()){
  let memory=new Map(), generation=null, persistent=true, hidden=false;
  const token=()=>globalThis.crypto?.randomUUID?.()??(Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2));
  const prefix=g=>ROW+encodeURIComponent(g)+'.';
  function open(){
    const s=getStorage();
    if(!s)throw Error('Storage unavailable');
    const g=s.getItem(GEN)||'initial';
    if(g!==generation){if(generation!==null){memory.clear();hidden=false;}generation=g;}
    return {s,g};
  }
  function keys(s){
    const out=[];
    for(let i=0;i<s.length;i++){const k=s.key(i);if(k?.startsWith(ROW))out.push(k);}
    return out;
  }
  // Programme IDs identify the replay target. The timestamps identify a completed
  // session, including retries of the same payload in another tab.
  const identity=r=>encodeURIComponent(JSON.stringify([r.id,r.start,r.end]));
  function retained(r,cutoff){
    if(!r)return null;
    const days=Object.fromEntries(Object.entries(r.days).filter(([d])=>dayNumber(d)>=cutoff));
    if(!Object.keys(days).length)return null;
    return {...r,days,seconds:Object.values(days).reduce((a,b)=>a+b,0)};
  }
  const cutoffAt=now=>dayNumber(keyDay(now))-89*DAY;
  function pruneMemory(cutoff){
    for(const [id,r] of memory){
      const kept=retained(r,cutoff);
      if(kept)memory.set(id,kept);else memory.delete(id);
    }
  }
  function scan(s,g,cutoff,prune=false){
    const rows=new Map();
    for(const k of keys(s)){
      if(!k.startsWith(prefix(g)))continue;
      try{
        const original=clean(JSON.parse(s.getItem(k)));
        if(!original)continue;
        const id=identity(original);
        // Accept old programme-keyed records as well as session-keyed records.
        if(k!==prefix(g)+id&&k!==prefix(g)+encodeURIComponent(original.id))continue;
        const r=retained(original,cutoff);
        if(r)rows.set(id,r);
        if(prune&&(!r||r.seconds!==original.seconds)){
          try{if(r)s.setItem(k,JSON.stringify(r));else s.removeItem(k);}catch{}
        }
      }catch{}
    }
    return rows;
  }
  function read(){
    const cutoff=cutoffAt(clock()), rows=new Map();
    try{
      const {s,g}=open();
      if(!hidden)for(const [id,r] of scan(s,g,cutoff,true))rows.set(id,r);
      pruneMemory(cutoff);
      for(const [id,r] of memory)rows.set(id,r);
      persistent=memory.size===0&&!hidden;
    }catch{
      pruneMemory(cutoff);
      persistent=false;
      for(const [id,r] of memory)rows.set(id,r);
    }
    return [...rows.values()];
  }
  function saveWorkout(input){
    const cutoff=cutoffAt(clock());
    pruneMemory(cutoff);
    const r=retained(clean(input),cutoff);
    if(!r)return false;
    const id=identity(r);
    try{
      const {s,g}=open();
      if(hidden){memory.set(id,r);persistent=false;return false;}
      // Free expired space before attempting the write, including on quota failure.
      scan(s,g,cutoff,true);
      s.setItem(prefix(g)+id,JSON.stringify(r));
      memory.delete(id);persistent=memory.size===0;
      // Remove the legacy copy only when it represents this same session.
      const legacy=prefix(g)+encodeURIComponent(r.id);
      try{
        const old=clean(JSON.parse(s.getItem(legacy)));
        if(old&&identity(old)===id)s.removeItem(legacy);
      }catch{}
      return true;
    }catch{
      memory.set(id,r);persistent=false;return false;
    }
  }
  function workoutSummary(now=clock()){
    const today=dayNumber(keyDay(now)), first=today-6*DAY;
    const rows=read();
    const days=Array.from({length:7},(_,i)=>({date:new Date(first+i*DAY).toISOString().slice(0,10),seconds:0}));
    for(const d of days)for(const r of rows)d.seconds+=r.days[d.date]||0;
    const active=new Set(rows.flatMap(r=>Object.keys(r.days)));
    let cursor=active.has(keyDay(now))?today:today-DAY,streak=0;
    while(active.has(new Date(cursor).toISOString().slice(0,10))&&streak<90){streak++;cursor-=DAY;}
    const records=rows.filter(r=>Object.keys(r.days).some(d=>dayNumber(d)>=first&&dayNumber(d)<=today))
      .sort((a,b)=>b.end-a.end||b.start-a.start||a.id.localeCompare(b.id));
    const last=rows.filter(r=>Object.keys(r.days).some(d=>dayNumber(d)<=today))
      .sort((a,b)=>b.end-a.end||b.start-a.start||a.id.localeCompare(b.id))[0]??null;
    return {days,seconds:days.reduce((n,d)=>n+d.seconds,0),streak,last,records,persistent};
  }
  function clearWorkouts(){
    try{
      const {s,g:old}=open(), g=token();
      try{s.setItem(GEN,g);}catch{
        // A full store may need space before it can hold the clear marker.
        for(const k of keys(s))if(k.startsWith(prefix(old)))s.removeItem(k);
        s.setItem(GEN,g);
      }
      generation=g;memory.clear();hidden=false;persistent=true;
      // Never remove keys belonging to a generation created by another clear.
      try{for(const k of keys(s))if(k.startsWith(prefix(old)))s.removeItem(k);}catch{}
      return true;
    }catch{
      memory.clear();hidden=true;persistent=false;return false;
    }
  }
  return {saveWorkout,workoutSummary,clearWorkouts};
}
const log=createWorkoutLog();
export const saveWorkout=log.saveWorkout;
export const workoutSummary=log.workoutSummary;
export const clearWorkouts=log.clearWorkouts;
