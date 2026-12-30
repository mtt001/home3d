// 四季生活: today's weather nudges what he and the dogs choose next. Loaded after the first picture; the
// hooks in the household modules fall back to their own behaviour until then. Only choices and odds: what
// is under way is never cut off, what was asked for is never changed, and with no weather nothing differs.
export const HOT=30,COLD=16;
export function weather(doc=globalThis.document){
  const text=doc?.getElementById?.('homeWeather')?.dataset.temp,temp=text?.trim()?Number(text):NaN;
  const cloud=Number(doc?.getElementById?.('weatherRain')?.dataset?.cloud??NaN);
  const wet=!!globalThis.__homeRain?.();
  return {wet,temp,sunny:!wet&&Number.isFinite(temp)&&cloud<=.4};
}
// The page was opened on one scene by name: that one is shown.
const preview=new URLSearchParams(globalThis.location?.search).has('lifeScene');
// A second ticket in the draw. The copy is kept, so the shuffle bag knows it again.
const copies=new Map();
const twice=c=>copies.get(c.id)??(copies.set(c.id,{...c}),copies.get(c.id));
const BALCONY={id:'balcony',label:'後陽台澆花 Water the plants',time:60};

export function createSeasonLife(read=weather){
  let at='',indoors=false,hot=false,cold=false,scene,held=false;
  // A margin, so a reading that wavers does not flip the choice: cold until above 17, hot until below 29.
  const today=()=>{
    const w=read();
    cold=cold?w.temp<=17:w.temp<COLD;
    hot=w.temp>=(hot?29:HOT);
    return {...w,hot,cold};
  };
  return {
    /** The clothes (outfit_choice.js): cold is decided between scenes, so nothing changes during one. */
    dress(moment={}){
      const now=today().cold;   // read at every call, so the margin follows the reading
      if(!moment.scene||moment.scene!==scene){scene=moment.scene;held=now;}
      moment.cold=held;
      return moment;
    },
    /** Free time (owner_wander.js): the same list with more of what suits the day. */
    free(list,hour){
      const w=today(),more=[];
      if(w.wet)more.push('read','music');   // listening to the rain
      if(w.cold)more.push('coffee');
      if(w.hot)more.push('drink');
      const out=[...list,...list.filter(c=>more.includes(c.id)).map(twice)];
      if(list.length&&w.sunny&&!w.cold&&hour>=7&&hour<11)out.push(BALCONY);
      return out;
    },
    /** The timetable (owner_life.js): no watering in the rain. Decided once, when the row first comes up. */
    row(row,ms,doing){
      if(preview||row.asked||row[1]!=='balcony'||!(row[0]>0))return row;
      const key=Math.floor((ms+8*3600000)/86400000)+'@'+row[0];
      if(key!==at){at=key;indoors=doing!=='balcony'&&read().wet;}   // already watering: let him
      return indoors?[row[0],'read','聽雨看書 Reading while it rains']:row;
    },
    /** Odds that one dog goes and lies down against the other (dog_life.js). */
    get beside(){const w=today();return w.cold?.85:w.hot?.1:.45;},
    /** How readily they get up on the sofa by day (dog_brain.js): the floor is cooler; rain is watched from up there. */
    get sofa(){const w=today();return w.hot?.3:w.wet?1.8:1;},
    hot:()=>today().hot,
  };
}
globalThis.__season=createSeasonLife();
