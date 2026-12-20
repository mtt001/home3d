// Opt-in, display-only device measurement. Record render intervals, not GPU time.
export function frameMeter(label,document){
  const output=document.createElement('output');
  output.style.cssText='position:fixed;top:54px;left:8px;z-index:9999;padding:6px;background:#14313dea;color:white;font:14px monospace;pointer-events:none';
  document.body.append(output);
  const frames=[];
  let last=0,warm=60;
  return now=>{
    const dt=now-last;last=now;
    if(document.hidden||dt>1000||dt<=0){frames.length=0;warm=60;}
    if(warm>0){warm--;output.textContent='DOGFUR '+label+' 暖機';return;}
    frames.push(dt);
    if(frames.length<240)return;
    frames.sort((a,b)=>a-b);
    output.textContent='DOGFUR '+label+' · 240 frames · p50 '+frames[119].toFixed(2)+' / p95 '+frames[227].toFixed(2)+' ms';
    frames.length=0;
  };
}
