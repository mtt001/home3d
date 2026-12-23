// Shot durations use the scene clock. The existing activity controller owns commands.
export function createDirectorState(onCue){
  const cues=[];
  let index=0,elapsed=0,state='editing';
  function stop(){index=0;elapsed=0;state='editing';}
  function start(){
    const item=cues[index];
    if(!item||onCue(item,index)===false){stop();return false;}
    state='playing';
    return true;
  }
  return {
    get playing(){return state==='playing';},
    get state(){return state;},
    get index(){return index;},
    get cues(){return cues.slice();},
    add(item){
      if(state!=='editing'||!Number.isFinite(item.dwell)||item.dwell<=0)return false;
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
    tick(dt){
      if(state!=='playing'||!(dt>0))return;
      elapsed+=dt;
      if(elapsed<cues[index].dwell)return;
      elapsed=0;
      if(++index===cues.length){stop();return 'finished';}
      return start()?'next':'failed';
    }
  };
}
