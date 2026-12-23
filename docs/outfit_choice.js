// Which clothes go with this moment, the owner's own choice, and when the change may be seen.
export const OUTFITS=[['auto','自動'],['day','日常'],['sport','運動'],['sleep','睡衣']];
const KEY='home3d.outfit';
const known=id=>OUTFITS.some(o=>o[0]===id);
// Pyjamas from brushing teeth at 21:45 until he washes up at 05:32, Taipei time (life_story.js).
export const PYJAMAS_FROM=21.75,PYJAMAS_UNTIL=5+32/60;
const EXERCISE_SCENES=['stretch','baduanjin','taichi','yoga'];

export function autoOutfit({ms=Date.now(),exercising=false,scene=null}={}){
  if(exercising||EXERCISE_SCENES.includes(scene))return 'sport';
  const date=new Date(ms+8*3600000),hour=date.getUTCHours()+date.getUTCMinutes()/60;
  return scene==='sleep'||hour>=PYJAMAS_FROM||hour<PYJAMAS_UNTIL?'sleep':'day';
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
    wanted(moment){return id!=='auto'?id:out&&!moment?.exercising?'day':autoOutfit(moment);}
  };
}
export const outfitChoice=createOutfitChoice();

export const FADE_MS=560;
/** The picture dips to dark and back; the clothes change while it is darkest. */
export function softCut(swap,canvas=globalThis.document?.getElementById('view3d')){
  if(!canvas?.animate||globalThis.document?.hidden){swap();return 0;}
  canvas.animate([{filter:'brightness(1)'},{filter:'brightness(0.06)',offset:.45},{filter:'brightness(0.06)',offset:.55},{filter:'brightness(1)'}],
    {duration:FADE_MS,easing:'ease-in-out'});
  setTimeout(swap,FADE_MS/2);
  return FADE_MS;
}

/** Wears what is wanted: at once while nobody sees him, behind a soft cut otherwise. */
export function createDresser(wardrobe,cut=softCut){
  let want='day',pending=false;
  return (next,onScreen)=>{
    want=next;
    if(pending||wardrobe.worn===want)return;
    if(!onScreen){wardrobe.wear(want);return;}
    pending=true;
    cut(()=>{pending=false;wardrobe.wear(want);});
  };
}
