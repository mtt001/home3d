// Which clothes go with this moment, the owner's own choice, and when the change may be seen.
export const OUTFITS=[['auto','自動'],['day','日常'],['sport','運動'],['sleep','睡衣'],['home','居家服'],['jacket','外套'],['apron','圍裙'],['christmas','聖誕毛衣']];
const KEY='home3d.outfit';
const known=id=>OUTFITS.some(o=>o[0]===id);
export const PYJAMAS_FROM=21.5,PYJAMAS_UNTIL=6;
const EXERCISE_SCENES=['stretch','baduanjin','taichi','yoga'];
export function autoOutfit({ms=Date.now(),exercising=false,scene=null,outdoors=false,temp=null,cold=null}={}){
  if(exercising||EXERCISE_SCENES.includes(scene))return 'sport';
  const date=new Date(ms+8*3600000),hour=date.getUTCHours()+date.getUTCMinutes()/60;
  if(['cook','wash','feed','bowls','brew','juice'].includes(scene))return 'apron';
  // fpv.js turns an empty reading into 0: that is no reading.
  cold??=Number.isFinite(temp)&&temp<16&&!(temp===0&&globalThis.document?.getElementById?.('homeWeather')?.dataset.temp==='');
  if(outdoors||scene==='walk'||scene==='balcony'&&cold)return 'jacket';
  if(hour>=PYJAMAS_FROM||hour<PYJAMAS_UNTIL||scene==='sleep')return 'sleep';
  // Three days only: the rest of December he keeps the shirt the owner chose for him.
  if(date.getUTCMonth()===11&&date.getUTCDate()>=24&&date.getUTCDate()<=26)return 'christmas';
  if(cold)return 'jacket';   // a cold day indoors
  return scene==='home'?'home':'day';
}

export function createOutfitChoice(storage=()=>globalThis.localStorage){
  let id='auto',out=false;
  try{const saved=storage().getItem(KEY);if(known(saved))id=saved;}catch{}
  return {
    get id(){return id;},
    pick(next){
      if(!known(next))return false;
      id=next;
      try{storage().setItem(KEY,id);}catch{}
      return true;
    },
    /** Just in from a walk (dog_care.js): day clothes until the dogs are seen to, whatever the hour. */
    cameIn(on){out=on;},
    wanted(moment){
      moment=globalThis.__season?.dress(moment)??moment;   // cold, with a margin, held for the scene
      return id!=='auto'?id:out&&!moment?.exercising&&!moment?.outdoors&&!moment?.scene?moment?.cold?'jacket':'day':autoOutfit(moment);
    }
  };
}
export const outfitChoice=createOutfitChoice();

// Sport clothes go on as the workout starts, not after it; other clothes wait for its end.
export const workoutHolds=(wanted,phase,rising)=>wanted!=='sport'&&(phase!=='off'||rising);

// A manual request waits for a moving action, with a bounded grace period.
export function createClothingGate(notice=()=>{}){
  let pending=null,since=0;
  return ({manual,wanted,worn,moving,pose,now})=>{
    if(manual&&wanted!==worn&&pending!==wanted){
      pending=wanted;since=now;
      if(moving)notice('等他做完這個動作就換');
    }else if(!manual||wanted===worn)pending=null;
    if(manual)return !moving||now-since>=5000;
    if(moving&&worn==='apron'&&wanted!=='apron')return true;
  return !moving&&(!pose||pose.weight<.05||pose.t<.6||['tv','sleep'].includes(pose.id));
  };
}

// The walk has its own avatar, including the indoor departure and return.
// This also follows the playhead when the owner scrubs or reverses the walk.
export function journeyAtHome(segments,sample){
  return !!(segments[sample.segment]?.leaveHome&&sample.t>=.95 ||
    sample.reversed&&sample.time<.1);
}
export function journeyOutfit(segments,sample,choice=outfitChoice){
  return choice.wanted({outdoors:!journeyAtHome(segments,sample)});
}

export const FADE_MS=400;
/** The picture dips to dark and back; the clothes change while it is darkest. */
export function softCut(swap,canvas=globalThis.document?.getElementById('view3d')){
  if(!canvas?.animate||globalThis.document?.hidden){swap();return 0;}
  canvas.animate([{filter:'brightness(1)',offset:0,easing:'ease-in'},
    {filter:'brightness(0.06)',offset:.375,easing:'ease-out'},
    {filter:'brightness(1)',offset:1}],{duration:FADE_MS});
  setTimeout(swap,150);
  return FADE_MS;
}

/** Wears what is wanted: at once while nobody sees him, behind a soft cut otherwise. */
export function createDresser(wardrobe,cut=softCut){
  let want='day',boundary='',armed=true,until=0,revision=0;
  return (next,safe=true,activity='',visible=true)=>{
    if(activity!==boundary){boundary=activity;armed=true;}
    if(next!==want){want=next;armed=true;revision++;}
    if(!armed||!safe||visible&&performance.now()<until)return;
    if(wardrobe.worn!==want){
      if(visible){
        const target=want,version=revision;
        cut(()=>{if(version===revision)wardrobe.wear(target);});
        until=performance.now()+FADE_MS;
      }else {wardrobe.wear(want);until=0;}
    }
    armed=false;
  };
}
