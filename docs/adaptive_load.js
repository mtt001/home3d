// Spend only what the moment needs (owner 12/22: the iPad lagged; "an adaptive way to
// reduce CPU/GPU loading"). Two parts, both driven by measured frame times:
//   strain  0 easy, 1 tight, 2 behind. Modules shed detail nobody misses first
//           (head mesh, TV picture rate); the resolution tier drops only after that.
//   pacing  While a finger, mouse or key is active every frame runs. When he only
//           watches, a steady 30 pictures a second keep the device cool. A tight
//           device rests soon, one with room to spare only after a while.
//           A window left behind other work slows further: the Mac app once kept a
//           whole core busy for 22 hours that way (12/24).
//   slow    the pacer itself holds the pictures back: frame times say nothing about the device.
export const load={strain:0,slow:false};
const EVENTS=['pointerdown','pointermove','pointerup','pointercancel','wheel','keydown','touchstart','touchmove'];

const AWAY=15000,FORGOTTEN=300000;

export function createPacer({touch=false,target=null,clock=()=>performance.now(),
  focused=()=>globalThis.document?.hasFocus?.()!==false}={}){
  let input=clock(),last=0,paced=false,settle=false,avg=0,over=0,under=0,cool=2500,falls=0,left=null;
  const down=new Set();
  load.strain=0;load.slow=false;
  function note(event){
    // A mouse merely passing over the page is not a request; a drag is.
    if(event?.type==='pointermove'&&event.pointerType==='mouse'&&!event.buttons)return;
    if(event?.type==='pointerdown')down.add(event.pointerId);
    if(event?.type==='pointerup'||event?.type==='pointercancel')down.delete(event.pointerId);
    input=clock();
  }
  for(const type of EVENTS)target?.addEventListener(type,note,{capture:true,passive:true});
  return {
    note,
    get paced(){return paced;},
    /** True: leave the last picture up and do no work this time. */
    skip(now,allowed=true){
      const quiet=down.size?0:clock()-input;
      if(focused()||down.size)left=null;else left??=clock();
      const away=left===null?0:Math.min(quiet,clock()-left);
      const rest=allowed&&(quiet>(load.strain?1500:touch?20000:60000)||away>AWAY);
      const gap=away>FORGOTTEN?93:away>AWAY?65:29;   // 10, 15 or 30 pictures a second
      load.slow=rest&&gap>29;
      if(rest!==paced){paced=rest;settle=true;}
      if(paced&&now-last<gap)return true;
      last=now;
      return false;
    },
    /** Feed drawn frames. False: this one says nothing about the device. */
    sample(ms){
      if(paced)return false;
      if(settle){settle=false;return false;}
      if(!(ms>0&&ms<450))return false;
      // One shader stall can otherwise keep the average over budget for
      // the whole 700 ms window. Once paced we get no recovery samples.
      // Count at most one 30 Hz interval per observation of sustained load.
      const interval=Math.min(ms,1000/30);
      avg=avg?avg+(interval-avg)*(1-Math.exp(-interval/480)):interval;
      if(cool>0){cool-=ms;return true;}
      over=avg>(load.strain?24:20)?over+interval:0;
      under=avg<17.5?under+ms:0;
      if(over>700&&load.strain<2){load.strain++;falls++;}
      // Each fall doubles the proof needed before trying full detail again.
      else if(under>8000*2**Math.min(5,falls)&&load.strain>0)load.strain--;
      else return true;
      over=under=0;cool=1500;
      return true;
    },
    dispose(){for(const type of EVENTS)target?.removeEventListener(type,note,{capture:true});}
  };
}
