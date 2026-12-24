// Shot durations use the scene clock. The existing activity controller owns commands.
export const DIRECTOR_LIMIT=8;
export const DIRECTOR_KEY='home3d.director.v1';
export function validateDirectorList(value,actions,shots){
  if(!Array.isArray(value)||value.length>DIRECTOR_LIMIT)return [];
  const byText=new Map(actions.map(a=>[a.text,a]));
  return value.filter(item=>item&&typeof item==='object'&&byText.has(item.text)&&shots.has(item.shot)&&
    [5,10,20,30,60].includes(item.dwell)).map(item=>({text:item.text,shot:item.shot,dwell:item.dwell,
    label:byText.get(item.text).zh+'・'+(shots.get?.(item.shot)||item.shot)}));
}
export function createDirectorState(onCue,{cues:initial=[]}={}){
  const cues=[];
  let index=0,elapsed=0,waiting=null,state='editing';
  function stop(){index=0;elapsed=0;waiting=null;state='editing';}
  function start(){
    let item,result;
    // 'skip': this shot was refused; the rest of the sequence goes on.
    while((item=cues[index])&&(result=onCue(item,index))==='skip')index++;
    if(!item||result===false){stop();return false;}
    waiting=result?.waitFor?result:null;elapsed=0;state='playing';
    return true;
  }
  for(const item of initial.slice(0,DIRECTOR_LIMIT))if(Number.isFinite(item?.dwell)&&item.dwell>0)cues.push(Object.freeze({...item}));
  return {
    get playing(){return state==='playing';},
    get state(){return state;},
    get index(){return index;},
    get cues(){return cues.slice();},
    add(item){
      if(state!=='editing'||cues.length>=DIRECTOR_LIMIT||!Number.isFinite(item.dwell)||item.dwell<=0)return false;
      cues.push(Object.freeze({...item}));return true;
    },
    remove(i){
      if(state!=='editing'||!Number.isInteger(i)||i<0||i>=cues.length)return false;
      cues.splice(i,1);return true;
    },
    play(){
      if(state==='paused'){state='playing';return true;}
      return state==='editing'&&start();
    },
    replay(){stop();return start();},
    pause(){if(state==='playing')state='paused';},
    stop,
    tick(dt,activity){
      if(state!=='playing'||!(dt>0))return;
      if(waiting){
        if(Array.isArray(waiting.waitFor)?waiting.waitFor.includes(activity?.id):activity?.id===waiting.waitFor){waiting=null;elapsed=0;return 'started';}
        // 停 or 取消 means stop, not 「try the next one」.
        if(waiting.ticket?.state==='cancel'){stop();return 'cancelled';}
        if(waiting.ticket?.state==='fail')return skip();
        elapsed+=dt;if(elapsed<45)return 'waiting';
        return skip();
      }
      function skip(){
        waiting=null;elapsed=0;
        if(++index===cues.length){stop();return 'timeout';}
        return start()?'timeout-next':'failed';
      }
      elapsed+=dt;
      if(elapsed<cues[index].dwell)return;
      elapsed=0;
      if(++index===cues.length){stop();return 'finished';}
      return start()?'next':'failed';
    }
  };
}
