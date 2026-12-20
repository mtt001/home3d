// Run inside the local preview harness with Three r160 and a fixed 4C camera.
// Warm the actual material variants before timing. Force GPU completion so
// queued WebGL commands cannot make frame costs appear artificially low.
export async function checkTier({renderer,quality,sun,loop,expected,toonMode,slider}){
  const gl=renderer.getContext();
  const check=()=>{
    const bad=renderer.info.programs.filter(p=>p.diagnostics?.runnable===false);
    const error=gl.getError();
    if(bad.length||error)throw Error('Shader or GL failure '+bad.length+' / '+error);
  };
  let time=200;
  const frame=()=>{loop(time+=16);gl.finish();check();};
  frame();
  if(quality.tier?.name!==expected)throw Error('Unexpected tier '+quality.tier?.name);
  if(quality.tier.samples&&!quality.effects)throw Error('Missing SAO');
  if(sun.shadow.mapSize.x!==quality.tier.shadow)throw Error('Shadow size');
  const ms=[];
  for(let i=0;i<5;i++){
    const start=performance.now();frame();ms.push(performance.now()-start);
  }
  const result={expected,post:quality.effects,shadow:sun.shadow.mapSize.x,
    width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,ms,median:[...ms].sort((a,b)=>a-b)[2]};
  toonMode.setEnabled(true);slider.oninput();frame();
  if(quality.tier||quality.effects||!toonMode.enabled)throw Error('Toon bypass');
  toonMode.setEnabled(false);frame();
  if(quality.tier?.name!==expected||toonMode.enabled)throw Error('Toon restore');
  return result;
}
