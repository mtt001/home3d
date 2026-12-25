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
  function read(){
    const rows=new Map();
    try{
      const {s,g}=open();
      if(!hidden)for(const k of keys(s)){
        if(!k.startsWith(prefix(g)))continue;
        try{
          const r=clean(JSON.parse(s.getItem(k)));
          if(r&&k===prefix(g)+encodeURIComponent(r.id))rows.set(r.id,r);
        }catch{}
      }
      for(const [id,r] of memory)rows.set(id,r);
      persistent=memory.size===0&&!hidden;
    }catch{
      persistent=false;
      for(const [id,r] of memory)rows.set(id,r);
    }
    return [...rows.values()];
  }
  function saveWorkout(input){
    const r=clean(input);
    if(!r)return false;
    const now=clock();
    const cutoff=dayNumber(keyDay(now))-89*DAY;
    // Keep future dates during clock rollback. Prune by recorded dates.
    r.days=Object.fromEntries(Object.entries(r.days).filter(([d])=>dayNumber(d)>=cutoff));
    if(!Object.keys(r.days).length)return false;
    r.seconds=Object.values(r.days).reduce((a,b)=>a+b,0);
    if(hidden){memory.set(r.id,r);persistent=false;return false;}
    try{
      const {s,g}=open();
      s.setItem(prefix(g)+encodeURIComponent(r.id),JSON.stringify(r));
      memory.delete(r.id);persistent=true;
      // Pruning is best effort and only touches this generation.
      for(const k of keys(s)){
        if(!k.startsWith(prefix(g)))continue;
        try{
          const old=clean(JSON.parse(s.getItem(k)));
          if(old&&Object.keys(old.days).every(d=>dayNumber(d)<cutoff))s.removeItem(k);
        }catch{}
      }
      return true;
    }catch{
      memory.set(r.id,r);persistent=false;return false;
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
    return {days,seconds:days.reduce((n,d)=>n+d.seconds,0),streak,last:records[0]??null,records,persistent};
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
