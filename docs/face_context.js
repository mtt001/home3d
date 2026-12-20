// Clocked in simulation seconds; the daylight control is shared by FPV and Life.
function nightPreset(){
  const label=globalThis.document?.getElementById?.('daylightToggle')?.textContent;
  if(label && !label.includes('原始'))return label.includes('夜晚');
  const hour=new Date().getHours();
  return hour>=22 || hour<6;
}

export function expressionClock(){
  let elapsed=0,rest=0,check=0,night=false;
  const state={smile:0,focus:0,yawn:0,effort:0,look:0,nod:0,turn:0};
  return (dt,activity,distance=Infinity,exercise=0,pose,idle=1,play=false,override)=>{
    if(!(dt>0))return state;
    const d=Math.min(dt,.1);
    elapsed+=d;
    if(elapsed>=check){night=nightPreset();check=elapsed+.5;}
    const desk=activity?.id==='desk' ? activity.weight : 0;
    const asleep=activity?.id==='sleep';
    const near=Math.max(0,Math.min(1,(155-distance)/90));
    const quiet=!play && !exercise && idle>.85 && !desk && !near;
    rest=quiet && (override??(asleep||night)) ? rest+d : 0;
    const phase=rest%39;
    // One slow intake, a shorter release, then a long refractory period.
    const pulse=phase>3 && phase<6 ? Math.sin(Math.PI*(phase-3)/3)**2 : 0;
    const blend=(key,target,rate)=>{state[key]+=(target-state[key])*(1-Math.exp(-d*rate));};
    blend('yawn',pulse,7);
    blend('focus',desk,6);
    blend('smile',near*(1-desk)*(1-exercise),4);
    // FPV passes the pose, not the program. Load follows trunk flexion in
    // squats and the alternating weight shift of the slow jog.
    const load=Math.min(1,Math.abs(pose?.trunk||0)*1.35+.18*Math.abs(pose?.shift||0));
    blend('effort',exercise*(.52+.48*load),5);
    const beat=Math.floor(elapsed/(desk ? .85 : 1.73));
    blend('look',Math.sin(beat*4.31+.27)*(desk ? .008 : .004)*(1-state.yawn),21);
    blend('turn',state.look*2.4*idle*(1-exercise),4);
    blend('nod',-.105*state.yawn+.006*Math.sin(2.13*elapsed)*idle*(1-exercise),5);
    return state;
  };
}
