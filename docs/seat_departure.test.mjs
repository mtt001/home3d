// Getting up: both shoes stay on their spots until he stands, and only then does he step away.
import { applyKitchenPhoto } from './kitchen_photo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadFigure } from '../tools/figure_fixture.mjs';
import { createLife, station, storyAt, storyDay } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
applyKitchenPhoto(M.furniture);
const nav = createNav(M, () => M.furniture);
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) && 'no Three.js';
function runtime(begin) {
  const win = globalThis.window, doc = globalThis.document;
  try {
    globalThis.window = { addEventListener() {} };
    globalThis.document = { createElement: () => ({ style: {} }) };
    return createLife({ host: { append() {}, dataset: {} }, begin, stop() {}, select: storyAt });
  } finally { globalThis.window = win; globalThis.document = doc; }
}
for(const figure of ['B','real'])test(figure+' seat entry, release and step away with live footprints',{skip},async t=>{
  const {avatar,bone,THREE:T}=await loadFigure(figure);
  const joints=['l','r'].flatMap(side=>['upperleg','lowerleg'].map(n=>bone(n+side)));
  const sample=()=>joints.map(b=>b.getWorldPosition(new T.Vector3()));
  const failures=[];
  for(const fps of [60,30])for(const id of ['tv','pad','read','desk','eat','sleep','wake']){
    const dt=1/fps,row=storyDay.find(r=>r[1]===id),a=station(id,M.furniture,nav,nav.spawn());
    const yaw=a.yaw??a.seat.yaw,end=a.end??a.seat;
    for(const mode of id==='tv'?['stand','walk','return','reverse']:['stand']){
      avatar.hide();
      const life=runtime(i=>i===id?{...a,path:[]}:{id:i,path:[{x:0,y:0}]});
      const sit=()=>life.replay((row[0]-8)*3600000+1000);
      let prev,travel=0,down=0,up=0,walk=0,peakAt=0;
      function frame(f,leaving){
        const walking=mode==='walk'&&leaving&&f>=fps;
        life.tick(dt,true,walking);
        const seat=life.sitting?.seat,s=life.stance;
        if(walking)travel+=dt*Math.min(108,(f*dt-1)*320);
        const p=seat||{x:end.x+(s?.dx??0)+travel*Math.sin(yaw),y:end.y+(s?.dy??0)-travel*Math.cos(yaw)};
        avatar.update({visible:true,dt,x:p.x,z:p.y,yaw,seated:!!seat,seatOffset:seat?.seatOffset,
          life:life.pose,footing:s?.feet&&{...s.feet,z:s.feet.y},walking,walkDistance:travel});
        const now=sample();
        if(prev){
          const d=Math.max(...now.map((v,i)=>v.distanceTo(prev[i])));
          // Repeating TV starts a new backward approach after the rise.
          // Its footprints move again before the next descent begins.
          const backing=mode==='return'&&!seat&&s?.feet&&!life.leaving;
          if(walking||backing){if(d>walk)peakAt=f;walk=Math.max(walk,d);}
          else if(leaving){if(d>up)peakAt=f;up=Math.max(up,d);}
          else if(seat&&id!=='wake')down=Math.max(down,d);
        }
        prev=now;
        return !!seat;
      }
      sit();
      let on=0;
      for(let i=0;i<14*fps&&on<(id==='wake'?9:id==='sleep'?.92:mode==='reverse'?.45:2)*fps;i++)if(frame(i,false))on++;
      assert.ok(life.sitting,id);
      life.replay(null);
      for(let i=0;i<(mode==='return'?6:3.2)*fps;i++){
        if(mode==='return'&&i===fps)assert.ok(life.ask(id));
        frame(i,true);
      }
      if(mode==='return')assert.ok(life.sitting,'resumed TV on the same seat');
      const line=[figure,fps,id,mode,...[down,up,walk].map(v=>v.toFixed(3)),peakAt].join(' ');
      t.diagnostic(line);
      // df74ed6f with the same acceleration and footprints, peak walking
      // displacement to a thousandth of a centimetre. The stationary bound scales with dt.
      const limit=mode==='return'?(fps===60?8.184:13.934):(fps===60?9.605:8.752);
      if(Math.max(down,up)>90/fps||walk>limit)failures.push(line);
    }
  }
  assert.deepEqual(failures,[]);
});
