// After a finished set (plan P3 運動): he wipes his forehead, drinks water, then pets a dog that comes.
// Each step can be skipped; any command or tap on the scene ends it. Not started when the owner ends the set.
export const AFTER={towel:{label:'擦汗',limit:14},drink:{label:'喝水',limit:45},pet:{label:'摸狗狗',limit:45}};
/** No games with the dogs while the neighbours sleep. */
export const afterSteps=hour=>hour>=21||hour<6?['towel','drink']:['towel','drink','pet'];
const taipeiHour=ms=>new Date(ms+8*3600000).getUTCHours();

// `run`: start(step) → false when it cannot be done; busy(step); stop(step).
export function createAfterSet({run,host,clock=Date.now,doc=globalThis.document}){
  let step=null,queue=[],t=0,box=null,text=null;
  if(doc?.createElement&&host?.append){
    box=doc.createElement('div');box.className='after-set';
    box.style.cssText='position:absolute;right:max(16px,env(safe-area-inset-right));bottom:200px;z-index:76;gap:10px;align-items:center;background:#211d19d9;color:#fff6e5;border-radius:28px;padding:6px 8px 6px 20px;font:600 18px system-ui;pointer-events:none';
    text=doc.createElement('span');text.setAttribute('role','status');
    const skip=doc.createElement('button');skip.type='button';skip.textContent='略過';
    skip.style.cssText='pointer-events:auto;min-height:48px;min-width:84px;border:0;border-radius:24px;background:#ffd8b0;color:#3d2516;font:inherit';
    skip.onclick=()=>api.skip();
    box.style.display='none';box.append(text,skip);host.append(box);
  }
  const show=()=>{
    if(!box)return;
    box.style.display=step?'flex':'none';
    if(step)text.textContent='運動後・'+AFTER[step].label;
  };
  function next(){
    do step=queue.shift()??null;while(step&&!run.start(step));
    t=0;show();
  }
  const api={
    get step(){return step;},
    begin(){queue=afterSteps(taipeiHour(clock()));next();},
    skip(){if(!step)return;run.stop(step);next();},
    cancel(){if(!step&&!queue.length)return;step=null;queue=[];show();},
    tick(dt){
      if(!step)return;
      t+=dt;
      if(t>AFTER[step].limit){run.stop(step);next();}
      else if(t>1&&!run.busy(step))next();
    }
  };
  return api;
}
