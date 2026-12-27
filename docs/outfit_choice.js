// Which clothes go with this moment, the owner's own choice, and when the change may be seen.
export const OUTFITS=[['auto','自動'],['day','日常'],['sport','運動'],['sleep','睡衣'],['home','居家服'],['jacket','外套'],['apron','圍裙'],['christmas','聖誕毛衣']];
const KEY='home3d.outfit';
const known=id=>OUTFITS.some(o=>o[0]===id);
export const PYJAMAS_FROM=21.5,PYJAMAS_UNTIL=6;
const EXERCISE_SCENES=['stretch','baduanjin','taichi','yoga'];
export function autoOutfit({ms=Date.now(),exercising=false,scene=null,outdoors=false,temp=null}={}){
  if(exercising||EXERCISE_SCENES.includes(scene))return 'sport';
  const date=new Date(ms+8*3600000),hour=date.getUTCHours()+date.getUTCMinutes()/60;
  if(hour>=PYJAMAS_FROM||hour<PYJAMAS_UNTIL||scene==='sleep')return 'sleep';
  if(['cook','wash','feed','bowls','brew','juice'].includes(scene))return 'apron';
  if(outdoors||scene==='walk'||scene==='balcony'&&Number.isFinite(temp)&&temp<16)return 'jacket';
  // Three days only: the rest of December he keeps the shirt the owner chose for him.
  if(date.getUTCMonth()===11&&date.getUTCDate()>=24&&date.getUTCDate()<=26)return 'christmas';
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
    wanted(moment){return id!=='auto'?id:out&&!moment?.exercising?'day':autoOutfit(moment);}
  };
}
export const outfitChoice=createOutfitChoice();

export const FADE_MS=400;
/** The picture dips to dark and back; the clothes change while it is darkest. */
export function softCut(swap,canvas=globalThis.document?.getElementById('view3d')){
  if(!canvas?.animate||globalThis.document?.hidden){swap();return 0;}
  swap();
  canvas.animate([{filter:'brightness(0.06)'},{filter:'brightness(1)'}],
    {duration:FADE_MS,easing:'ease-in-out'});

  return FADE_MS;
}

/** Wears what is wanted: at once while nobody sees him, behind a soft cut otherwise. */
export function createDresser(wardrobe,cut=softCut){
  let want='day',boundary='',armed=true,until=0;
  return (next,safe=true,activity='',visible=true)=>{
    if(activity!==boundary){boundary=activity;armed=true;}
    if(next!==want){want=next;armed=true;}
    if(!armed||!safe||visible&&performance.now()<until)return;
    if(wardrobe.worn!==want){if(visible){cut(()=>wardrobe.wear(want));until=performance.now()+FADE_MS;}else wardrobe.wear(want);}
    armed=false;
  };
}
