export const tiers=[
  {name:'Low',shadow:384,dpr:.8,samples:0},
  {name:'iPad',shadow:512,dpr:1,samples:0},
  {name:'High',shadow:640,dpr:1.25,samples:7},
  {name:'Ultra',shadow:768,dpr:1.5,samples:11}
];

// Count elapsed frame time rather than frames so a struggling device can
// recover quickly. Require sustained headroom after each change.
export function governor(initial=1,max=3){
  let level=Math.min(initial,max),avg=0,slow=0,fast=0,cool=1500,falls=0,before=0,capped=false;
  return {
    get tier(){return tiers[level];},
    get ms(){return avg;},
    sample(ms){
      if(capped||!(ms>0&&ms<450))return;
      avg=avg?avg+(ms-avg)*(1-Math.exp(-ms/480)):ms;
      if(cool>0){cool-=ms;return;}
      slow=avg>24?slow+ms:0;
      fast=avg<18?fast+ms:0;
      // Low Power Mode holds the page at 30 pictures a second whatever is drawn. If
      // a lower tier changed nothing, give the picture back and leave it alone.
      if(before&&Math.abs(before-33.3)<1&&Math.abs(avg-33.3)<1){level++;capped=true;return;}
      before=0;
      // Each tier it could not hold doubles the proof needed to try again: switching
      // back and forth is itself a stutter (owner 12/22, iPad).
      if(slow>=1400&&level>0){before=avg;falls++;level--;}
      else if(fast>=9500*2**Math.min(6,falls)&&level<max)level++;
      else return;
      slow=fast=avg=0;cool=5000;
    }
  };
}
// User limits can only lower the adaptive tier, including on WebGL1.
export function limitTier(current,limit,smooth){
  const ceiling=Number.isInteger(limit)&&limit>=0&&limit<tiers.length?limit:3;
  return tiers[Math.min(tiers.indexOf(current),ceiling,smooth?1:3)];
}

export function createQuality(renderer,sun,initial){
  const touch=navigator.maxTouchPoints>1;
  const hdr=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
  // Touch devices stay at the iPad tier: answering the finger comes before effects.
  const control=governor(initial??(touch?1:2),hdr&&!touch?3:1);
  let output,current,post,failed=false,loading=false,elapsed=0;
  if(new URLSearchParams(location.search).get('debug')==='1'){
    output=document.createElement('output');
    output.style.cssText='position:fixed;bottom:54px;left:12px;background:#112338cb;color:white;padding:5px 9px;border-radius:8px;pointer-events:none;z-index:1400;font:12px monospace';
    document.body.append(output);
  }
  function update(inside,ms,panel,drawing=true){
    // Frames that draw nothing are free; sampling them would raise the tier.
    if(inside&&drawing&&!document.hidden)control.sample(ms);
    const next=inside?limitTier(control.tier,panel.indoorLimit,panel.enabled):null;
    if(current!==next){
      current=next;
      panel.setIndoorCap(next?.dpr??Infinity);
      const size=next?.shadow??768;
      if(size!==sun.shadow.mapSize.x){
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.shadow.mapSize.set(size,size);
        sun.shadow.normalBias=.55*768/size;
        sun.shadow.needsUpdate=true;
      }
      if(!next?.samples){post?.dispose();post=null;}
      else if(!failed&&!loading&&!post){
        loading=true;
        import('./indoor_post.js').then(async module=>{
          if(!current?.samples)return;
          const next=module.createPost(renderer);
          await next.warm(current.samples);
          if(current?.samples&&!failed)post=next;else next.dispose();
        }).catch(disable).finally(()=>{loading=false;});
      }
    }
    if(output){
      output.hidden=!inside;
      if(inside&&(elapsed+=ms)>500){
        output.value=next.name+' · '+control.ms.toFixed(1)+' ms';elapsed=0;
      }
    }
    return next!==tiers[0];
  }
  function disable(error){
    console.warn('Indoor effects unavailable',error);
    failed=true;post?.dispose();post=null;
  }
  function draw(scene,camera){
    if(post&&current?.samples&&!renderer.getRenderTarget()){
      try{return post.draw(scene,camera,current.samples);}
      catch(error){renderer.setRenderTarget(null);disable(error);}
    }
    renderer.render(scene,camera);
  }
  return {update,draw,get tier(){return current;},get effects(){return !!post;}};
}
