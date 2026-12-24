// All three routes, and the early way home, played at 60 frames a second through the guard's dog step, among the
// real street props and with the walk's own avoidance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,appendFileSync} from 'node:fs';
import {createKerb,SLIGHT} from './journey_kerb.js';
import {drawnSpans} from './journey_pavement.js';
import {createJourney} from './journey.js';
import {prepareJourneyRoutes,withSidewalkPath} from './journey_route.js';
import {routeCrossings} from './journey_crossings.js';
import {pullAhead} from './journey_moments.js';
import {singleFileSpot,planWalkData,createJourneyAvoid,obstaclesNearPath} from './journey_avoid.js';
import {createTransform,homeFootprint} from './world.js';

const json=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const world=json('../walk3d/world.json'),base=json('../walk3d/stream250/base.json');
const tr=createTransform(homeFootprint(base),base.grid,json('../model.json').buildingCore.lobby.grade);
const toScene=(x,y,z)=>{const p=tr.worldToPlan(x,z);return [p[0],y*100,p[1]];};
const toWorld=(x,y,z)=>{const p=tr.planToWorld(x,z);return [p[0],y/100,p[1]];};
const attractions=[...(world.details?.points??[]).filter(p=>p.class==='natural=tree'),
  ...(world.details?.derived??[]).filter(p=>p.class==='street_lamp')].map(p=>toScene(p.p[0],0,p.p[1]));
const DOG_TROT=220,BODY=25;            // a dog's body is about 23 cm wide
const {props}=await planWalkData({source:world,data:world,anchor:tr.anchor});

// The pavement as drawn (walk3d/pedestrian.js): s=-1 the road edge, -1..-.83 the kerb stone, +1 the far edge.
const spans=drawnSpans(world),mapKerb=createKerb(world),PAW=.09;
function spot(x,z,span){
  const a=span.a.p,b=span.b.p,dx=b[0]-a[0],dz=b[1]-a[1],t=((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1);
  if(t<-.02||t>1.02)return null;
  const vx=span.a.v[0]+(span.b.v[0]-span.a.v[0])*t,vz=span.a.v[1]+(span.b.v[1]-span.a.v[1])*t,unit=Math.hypot(vx,vz)||1;
  return {s:((x-a[0]-dx*t)*vx+(z-a[1]-dz*t)*vz)/(unit*unit),unit,vx:vx/unit,vz:vz/unit,dx,dz};
}
const near=new Map();
const spansAt=(x,z)=>{
  const k=Math.floor(x/8)+','+Math.floor(z/8);let list=near.get(k);
  if(!list)near.set(k,list=spans.filter(v=>Math.min(v.a.p[0],v.b.p[0])-4<(Math.floor(x/8)+1)*8&&Math.max(v.a.p[0],v.b.p[0])+4>Math.floor(x/8)*8
    &&Math.min(v.a.p[1],v.b.p[1])-4<(Math.floor(z/8)+1)*8&&Math.max(v.a.p[1],v.b.p[1])+4>Math.floor(z/8)*8));
  return list;
};
// the pavement he walks along at this place of the path, if any
const beside=(p,q)=>{
  for(const span of spansAt(p[0],p[1])){
    const v=spot(p[0],p[1],span);if(!v||Math.abs(v.s)>1.05)continue;
    const cos=((q[0]-p[0])*v.dx+(q[1]-p[1])*v.dz)/(Math.hypot(q[0]-p[0],q[1]-p[1])*Math.hypot(v.dx,v.dz)||1);
    if(Math.abs(cos)>.85)return v;
  }
  return null;
};
// a paw at (x,z): 'bad' on a kerb stone or in the road, 'close' less than 25 cm inside a kerb stone
function paw(x,z){
  let stone=false,close=false;
  for(const span of spansAt(x,z)){
    const v=spot(x,z,span);if(!v||v.s>1||v.s<-1)continue;
    if(v.s>-.83+.25/v.unit)return '';
    if(v.s>-.83)close=true;else stone=true;
  }
  return close?'close':stone||mapKerb.depth(x,z)>0?'bad':'';
}

function play(id,prepared,back,DT=1/60){
  const route=withSidewalkPath(prepared,id,{sidewalkPath:()=>prepared.p.map(([x,z])=>[x,0,z])});
  const journey=createJourney({route,toScene,toWorld,attractions,ground:()=>0,crossings:routeCrossings(route,world)});
  const kerb=createKerb(world),guards=new Map();
  const out=journey.segments.find(s=>s.type==='outdoor-route');
  if(back){journey.play();journey.seek(out.start+out.duration*.3);journey.returnHome();}
  const legs=journey.segments.filter(s=>s.type==='outdoor-route'),leg=legs[back?1:0];
  const avoid=createJourneyAvoid(obstaclesNearPath(props,route.p,10));
  const clear=q=>{const [x,,z]=toWorld(q[0],0,q[2]),at=[x,z];avoid.keepClear(at);const p=toScene(at[0],0,at[1]);q[0]=p[0];q[2]=p[2];};
  const flat=p=>{const [x,,z]=toWorld(p[0],0,p[1]);return [x,z];};
  const prev=[null,null],squeeze=[0,0];let close=0,closest=Infinity,crowded=0,squeezed=0;const through=[0,0];
  let worst=0,longest=0;const streak=[0,0];
  let heel=0,move=0,leash=0,excess=0,out8=0,frames=0;
  let off=0,offBad=0,side=0,sideBad=0,sideClose=0;
  for(let t=leg.start+.02;t<leg.start+leg.duration-.1;t+=DT){
    journey.seek(t);const s=journey.sample();if(s.type!=='outdoor-route')continue;
    const seg=journey.segments[s.segment];let guard=guards.get(seg);
    if(!guard)guards.set(seg,guard=kerb.along(seg.points.map(p=>{const q=toWorld(...p);return [q[0],q[2]];}),seg.lengths.map(d=>d/100)));
    const at=s.legDistance/100,hold=!!s.crossing?.waiting&&!s.crossing.green,[x,,z]=s.position;
    heel+=((s.crossing?1:0)-heel)*(1-Math.exp(-DT*3));
    const wish=[];
    for(let i=0;i<2;i++){
      // the dog's wish, as the player builds it (side, single file, sniff, pull-ahead)
      const sniffing=s.sniff?.dog===i;let [dx,,dz]=journey.trail(sniffing?100:85);
      const back1=journey.trail(105),a=Math.atan2(dz-back1[2],dx-back1[0]);
      const side=(i?1:-1)*(sniffing?110:Math.hypot(x+94,z+1115)<4000?20:75-heel*31);
      dx-=Math.sin(a)*side;dz+=Math.cos(a)*side;
      const [wx,,wz]=toWorld(x,0,z),[tx,,tz]=toWorld(dx,0,dz);
      const narrow=(wx>-9&&wx<-6&&wz<-6&&wz>-24)||(wx<-14&&wx>-38&&wz<-28&&wz>-31);
      const beside=guard.keep(tx,tz,at,hold,true),target=!sniffing&&(narrow||beside[0]!==tx||beside[1]!==tz)?1:0;
      squeeze[i]+=(target-squeeze[i])*(1-Math.exp(-DT*4));
      if(squeeze[i]>.001){
        const b=journey.trail(i?126:65),l=Math.hypot(s.direction[0],s.direction[2])||1;
        const f=singleFileSpot(i,[b[0],b[2]],[s.direction[0]/l,s.direction[2]/l],[b[0],b[2]],{ahead:0,lateral:24});
        dx+=(f[0]-dx)*squeeze[i];dz+=(f[1]-dz)*squeeze[i];
      }
      const ap=s.sniffApproach;
      if(ap?.dog===i){
        const vx=ap.point[0]-x,vz=ap.point[2]-z,len=Math.hypot(vx,vz)||1,r=Math.min(150,Math.max(50,len-25));
        dx+=(x+vx/len*r-dx)*ap.weight;dz+=(z+vz/len*r-dz)*ap.weight;
        const lead=pullAhead(ap,s.legDistance);dx+=Math.cos(a)*lead;dz+=Math.sin(a)*lead;
      }
      wish[i]=[dx,dz];
    }
    // the prop avoidance moves him and the wishes, as in the player
    const out=avoid.step({dt:DT,owner:flat([x,z]),ground:()=>0,dogs:wish.map(flat),
      dir:(a=>[a[0]-flat([x,z])[0],a[1]-flat([x,z])[1]])(flat([x+s.direction[0]*50,z+s.direction[2]*50]))});
    const [ox,,oz]=toScene(out.owner[0],0,out.owner[1]);
    for(let i=0;i<2;i++){
      const [dx,,dz]=toScene(out.dogs[i][0],0,out.dogs[i][1]);
      const next=guard.step({prev:prev[i],target:[dx,0,dz],at,hold,seconds:DT,rate:DOG_TROT,toWorld,toScene,adjust:clear,
        mate:i?prev[0]:prev[1]});
      if(prev[i]){const m=Math.hypot(next[0]-prev[i][0],next[2]-prev[i][2]);move=Math.max(move,m);if(m>8)out8++;}
      leash=Math.max(leash,Math.hypot(next[0]-ox,next[2]-oz));
      // how far into the road beyond what the guard allows at that place
      const [nx,,nz]=toWorld(next[0],0,next[2]),legal=guard.keep(nx,nz,at,hold,true);
      const over=Math.hypot(legal[0]-nx,legal[1]-nz);worst=Math.max(worst,over);
      streak[i]=over>SLIGHT?streak[i]+DT:0;longest=Math.max(longest,streak[i]);
      frames++;if(over>SLIGHT)excess++;
      prev[i]=next;
      if(!s.crossing){
        const here=guard.pointAt(at),along=beside(here,guard.pointAt(at+.5));
        const [px,,pz]=toWorld(next[0],0,next[2]);
        // the paw on the road side of him (both sides where no pavement runs beside)
        const paws=(along?[-1]:[-1,1]).map(k=>paw(px+(along?along.vx:1)*PAW*k,pz+(along?along.vz:0)*PAW*k));
        off++;if(paws.includes('bad'))offBad++;
        if(along){side++;if(paws.includes('bad'))sideBad++;else if(paws.includes('close'))sideClose++;}
      }
      through[i]=guard.squeezing(next)?through[i]+DT:0;squeezed=Math.max(squeezed,through[i]);
    }
    const apart=Math.hypot(prev[0][0]-prev[1][0],prev[0][2]-prev[1][2]);
    closest=Math.min(closest,apart);close=apart<BODY?close+DT:0;crowded=Math.max(crowded,close);
  }
  return {off,offBad,side,sideBad,sideClose,squeezed,crowded,closest,move,leash,out8,worst,longest,share:excess/frames,frames};
}

for(const [id,prepared] of prepareJourneyRoutes(world).entries())
  for(const [back,fps] of [[false,60],[true,60],[false,30]])
    test(`route ${id} ${back?'home early':'out'} at ${fps} fps: no dog jumps, the lead stays short, the road stays clear`,()=>{
      const r=play(id,prepared,back,1/fps);
      if(process.env.KERB_TABLE)appendFileSync(process.env.KERB_TABLE,`route ${id} ${back?'early':'out'} ${fps}fps: ${r.frames} dog frames, step ${r.move.toFixed(1)} cm, jumps ${r.out8}, leash ${r.leash.toFixed(0)} cm, outside ${(r.share*100).toFixed(2)}%, worst ${(r.worst*100).toFixed(0)} cm, longest ${r.longest.toFixed(1)} s, dogs closest ${r.closest.toFixed(0)} cm, under a body width ${r.crowded.toFixed(1)} s, props ignored ${r.squeezed.toFixed(2)} s, paw on kerb stone or road: ${(r.offBad/r.off*100).toFixed(2)}% off crossings, ${(r.sideBad/r.side*100).toFixed(2)}% beside a pavement (${(r.side/r.off*100).toFixed(0)}% of the walk), within 25 cm of the stone ${(r.sideClose/r.side*100).toFixed(2)}%\n`);
      assert.ok(r.frames>1000);
      assert.ok(r.sideBad/r.side<.01,`a paw on the kerb stone beside a pavement in ${(r.sideBad/r.side*100).toFixed(2)}% of frames`);
      assert.equal(r.out8,0,`largest step ${r.move.toFixed(1)} cm`);
      assert.ok(r.leash<285,`lead reached ${r.leash.toFixed(0)} cm`);
      assert.ok(r.worst<.95,`${(r.worst*100).toFixed(0)} cm from where he may stand`);
      assert.ok(r.squeezed<=1.05,`props ignored for ${r.squeezed.toFixed(2)} s`);
      assert.ok(r.crowded<.5,`dogs in one another for ${r.crowded.toFixed(1)} s`);
      assert.ok(r.longest<1,`outside for ${r.longest.toFixed(1)} s`);
      assert.ok(r.share<.02,`${(r.share*100).toFixed(2)}% of frames outside the rule`);
    });
