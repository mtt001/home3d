// The patch he exercises on is measured with what every move really reaches, and he can be seen on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exerciseSpots, viewBarriers,reachSpace} from './fpv_workout.js';
import * as X from './avatar_exercise.js';
import {envelope} from './fpv_workout_view.js';
import {createNav} from './fpv_nav.js';
import {findMapPath} from './fpv_map_path.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(M,()=>M.furniture);
const moves=['FITNESS','WARMUP','STRETCH','MOBILITY','BADUANJIN','DYNAMIC','TAICHI','YOGA'].flatMap(k=>X[k]);
// Things too low to stop his walk, which a hand or a knee must still not go into.
const low=M.furniture.filter(f=>['futon','petbed','shoes'].includes(f.category));
const onLow=(x,y)=>low.some(f=>{const c=Math.cos(f.angle||0),s=Math.sin(f.angle||0),dx=x-f.x,dy=y-f.y;
  return Math.abs(dx*c+dy*s)<f.w/2&&Math.abs(-dx*s+dy*c)<f.d/2;});
const crosses=(a,b,w)=>{const side=(p,q,r)=>Math.sign((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x));
  const c={x:w.x0,y:w.y0},d={x:w.x1,y:w.y1};return side(a,b,c)!==side(a,b,d)&&side(c,d,a)!==side(c,d,b);};

const STARTS={kitchen:[240,600],bedroom:[150,150],tatami:[540,300],balcony:[20,600],living:[760,300]};
for(const [name,[x,y]] of Object.entries(STARTS))test(`from the ${name}: every move of every set has its room, and he is seen there`,()=>{
  const spots=exerciseSpots(M,nav.free,M.furniture,x,y,0);
  assert.ok(spots.length,'a spot');
  const spot=spots.find(s=>s.distance<1||Math.hypot(findMapPath(nav,{x,y},s,M).at(-1)?.x-s.x,findMapPath(nav,{x,y},s,M).at(-1)?.y-s.y)<1);
  assert.ok(spot,'he can walk there');
  const f={x:Math.sin(spot.yaw),y:-Math.cos(spot.yaw)},r={x:Math.cos(spot.yaw),y:Math.sin(spot.yaw)};
  const at=(a,b)=>({x:spot.x+f.x*a+r.x*b,y:spot.y+f.y*a+r.y*b});
  for(const move of moves)for(const p of envelope(move.id).points){
    const q=at(p.f,-p.s);   // s is to his left
    assert.ok(nav.free(q.x,q.y)&&!onLow(q.x,q.y),`${move.id} reaches f${p.f|0} s${p.s|0} at ${q.x|0},${q.y|0}`);
  }
  const barriers=viewBarriers(M);
  assert.ok([1,-1].some(side=>[100,135,155].every(deg=>{
    const a=deg*Math.PI/180,focus=at(40,0),eye=at(40-170*Math.cos(a),side*170*Math.sin(a));
    return barriers.every(w=>!crosses(eye,focus,w)&&!crosses(eye,at(0,0),w));
  })),'one whole side is open to the camera');
});

test('the sliding doors of the tatami room count as in the way of the camera',()=>{
  assert.ok(viewBarriers(M).some(w=>w.name==='和室障子拉門'));
});

// Sampled finely: twelve looks at a set of twelve jumping jacks all land with the arms overhead.
function reached(move){
  const length=X.moveLength(move),span=Number.isFinite(length)?length:2,out={ahead:0,behind:0,half:0};
  for(let i=0;i<=600;i++){
    const p=X.movePose(X.makePose(),move,span*i/600);
    for(const q of [{f:p.pf,s:0},...p.hands,...p.feet]){
      out.ahead=Math.max(out.ahead,q.f);out.behind=Math.max(out.behind,-q.f);out.half=Math.max(out.half,Math.abs(q.s));
    }
  }
  return out;
}
test('the dogs keep clear of everything his arms and legs reach in the set he is doing',()=>{
  for(const list of [X.FITNESS,X.BADUANJIN,X.DYNAMIC,X.TAICHI,X.YOGA]){
    const space=reachSpace(list);
    for(const move of list){
      const got=reached(move);
      for(const key of ['ahead','behind','half'])assert.ok(space[key]>=got[key],`${move.id} ${key} ${got[key]|0} > ${space[key]|0}`);
    }
  }
  assert.ok(reachSpace(X.FITNESS).half>=X.DIMS.shoulderS+X.DIMS.arm,'jumping jacks, arms straight out');
  assert.match(readFileSync(new URL('./fpv.js',import.meta.url),'utf8'),/space:reachSpace\(exercise\.routine\)/);
});
