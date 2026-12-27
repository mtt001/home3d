// Drape his clothes over the posed CC0 body: node body_fit.mjs body.json ../../docs/body_fit_data.js
// Every garment keeps its rings, triangles and joint weights; only the bind-pose positions move.
import {writeFileSync} from 'node:fs';
import {load} from '../motion_fixture.mjs';
import {bodyRays} from './body_fit_lib.mjs';
import {straightenTrousers,easeInnerKnee} from './straight_trousers.mjs';
import {bodyFit} from '../../docs/body_fit.js';
bodyFit.on=false;
const [bodyFile,out]=process.argv.slice(2);
const {avatar,THREE:T}=await load();for(let i=0;i<30;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30});
const mesh=avatar.root.getObjectByName('outfit-baked'),at=mesh.geometry.attributes.position,B=bodyRays(bodyFile);
const bind=i=>new T.Vector3().fromBufferAttribute(at,i).applyMatrix4(mesh.bindMatrix);
const part=n=>mesh.userData.parts.find(p=>p.name==='outfit-'+n),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);   // also falling, with a > b
  return t*t*(3-2*t);};
const at1=(keys,x)=>{let i=0;while(i<keys.length-2&&x>keys[i+1][0])i++;const [a,b]=[keys[i],keys[i+1]];return a[1]+(b[1]-a[1])*clamp((x-a[0])/(b[0]-a[0]),0,1);};
const moved=new Map();
const ringOf=(p,idx,r,n)=>[...Array(n).keys()].map(j=>p.vertexStart+idx(r,j));
const mean=vs=>vs.reduce((s,v)=>s.add(v),new T.Vector3()).multiplyScalar(1/vs.length);

// Blur a field of target points a little along and round the garment, so muscle reads through cloth, not as wrapping.
function relax(field,rounds,closed){
  for(let k=0;k<rounds;k++){
    const next=field.map(ring=>ring.map(v=>v.clone()));
    for(let r=0;r<field.length;r++)for(let j=0;j<field[r].length;j++){
      const n=field[r].length,a=field[r][closed?(j+n-1)%n:Math.max(0,j-1)],b=field[r][closed?(j+1)%n:Math.min(n-1,j+1)];
      const s=a.clone().add(b);let m=2;for(const q of [field[r-1],field[r+1]])if(q){s.add(q[j]);m++;}
      next[r][j].lerp(s.multiplyScalar(1/m),.35);
    }
    for(let r=0;r<field.length;r++)for(let j=0;j<field[r].length;j++)field[r][j].copy(next[r][j]);
  }
}
// Where a ray left through an opening (the armpit), the reach comes from the nearest hits on both sides.
function patch(reach){
  const n=reach.length;if(reach.every(h=>h===null))return null;
  return reach.map((h,j)=>{
    if(h!==null)return h;
    let a=1,b=1;while(reach[(j+n*4-a)%n]===null)a++;while(reach[(j+b)%n]===null)b++;
    return (reach[(j+n*4-a)%n]*b+reach[(j+b)%n]*a)/(a+b);
  });
}
/** A tube of rings: rays from the limb's own centre, cloth `ease` cm over the skin, blended in by `follow`. */
function tube(name,rings,sides,re,ease,follow,inner){
  const p=part(name),hit=B.limb(re),idx=(r,j)=>r*sides+j,was=[],goal=[];
  for(let r=0;r<rings;r++){
    const vs=ringOf(p,idx,r,sides).map(bind),c=mean(vs);was.push(vs);
    const dirs=vs.map(v=>v.clone().sub(c)),flat=dirs.map(d=>d.length()>1e-4?d.clone().normalize():new T.Vector3());
    // Centre of the limb inside this ring: halfway between opposite skin points, twice.
    const core=c.clone();
    for(let k=0;k<3;k++){
      const s=new T.Vector3();let n=0;
      for(let j=0;j<sides/2;j++){
        const a=hit(core.toArray(),flat[j].toArray()),b=hit(core.toArray(),flat[j].clone().negate().toArray());
        if(a!==null&&b!==null&&a+b<34){s.addScaledVector(flat[j],a-b);n++;}
      }
      if(n)core.addScaledVector(s,1/n);
    }
    const lens=dirs.map(d=>d.length());
    // A hit far beyond the cloth is another part of him seen through the opening, not this limb.
    const reach=patch(flat.map((d,j)=>{const h=hit(core.toArray(),d.toArray());return h===null||h>lens[j]*1.7+1?null:h;}));
    goal.push(vs.map((v,j)=>reach?core.clone().addScaledVector(flat[j],reach[j]+at1(ease,r)):v.clone()));
  }
  relax(goal,2,true);
  for(let r=0;r<rings;r++){
    const c=mean(was[r].map(v=>v.clone()));
    for(let j=0;j<sides;j++){
      const v=was[r][j],g=v.clone().lerp(goal[r][j],at1(follow,r));
      moved.set(p.vertexStart+idx(r,j),inner?inner(r,v,g,c):g);
    }
  }
}
// Never thicker than it was sewn: hands rest on the thighs and forearms on the floor at that size.
const within=(v,g,c,k)=>{const was=Math.hypot(v.x-c.x,v.z-c.z),now=Math.hypot(g.x-c.x,g.z-c.z);if(now>was&&k>0){const f=1+(was/now-1)*k;g.x=c.x+(g.x-c.x)*f;g.z=c.z+(g.z-c.z)*f;}return g;};
let carry;const SLIVER=.025*new T.Vector3().setFromMatrixScale(mesh.bindMatrix).x,CAP=1.15,ARM=1,SOFT=4,WAIST=.155,LUMBAR=2.9;
{
  const p=part('smooth-shirt-torso'),turns=25,rings=21,trunk=B.limb(/spine|thigh|head/,.5),whole=B.limb(/spine|head|upperarm/,.5),idx=(r,m)=>m*rings+r;
  const ease=[[74,2.8],[84,2.5],[92,1.8],[104,1.7],[116,1.2],[126,.9],[142,.7]],was=[],goal=[];
  for(let r=0;r<rings;r++){
    const vs=ringOf(p,idx,r,turns).map(bind),c=mean(vs.slice(0,24));was.push(vs);
    c.y=Math.min(c.y,121);
    const dirs=vs.map(v=>v.clone().sub(c).normalize()),cut=(ray)=>patch(dirs.slice(0,24).map(d=>ray(c.toArray(),d.toArray())));
    const inside=cut(trunk),over=cut(whole);
    if(!inside||vs[0].distanceTo(c)<2){goal.push(vs.map(v=>v.clone()));continue;}
    goal.push(vs.map((v,m)=>{
      // Up to the armpit the side seam lies on the ribs; above it the yoke runs out over the shoulder to where the sleeve starts.
      const u=smooth(125,132,v.y),k=m%24,h=inside[k]+(over?Math.max(0,over[k]-inside[k])*u:0);
      const g=c.clone().addScaledVector(dirs[k],h+at1(ease,v.y)),side=18.6;
      if(Math.abs(g.x)>side)g.lerp(c,1-(side-Math.abs(c.x))/Math.abs(g.x-c.x));
      return g;
    }));
  }
  // Cloth hangs from the chest and the shoulder blades: below them it may not fall in faster than it does in life.
  for(let m=0;m<turns;m++)for(let r=rings-2;r>=1;r--){
    const v=goal[r][m],up=goal[r+1][m];if(v.y>118||v.y<76)continue;
    const cz=-7.1,len=Math.hypot(v.x,v.z-cz),top=Math.hypot(up.x,up.z-cz),least=top-.42*Math.abs(up.y-v.y);
    if(len<least){v.x*=least/len;v.z=cz+(v.z-cz)*least/len;}
  }
  const round=goal.map(g=>g.slice(0,24));relax(round,2,true);
  // The hem and the waist stay level.
  for(let r=0;r<rings;r++)for(let m=0;m<24;m++)goal[r][m].y+=(was[r][m].y-goal[r][m].y)*smooth(137,132,was[r][m].y);
  // A shirt cut to him: drawn in at the waist and the small of the back (he faces -z).
  for(let r=0;r<rings;r++)for(let m=0;m<24;m++){
    const g=goal[r][m],y=was[r][m].y,k=smooth(88,102,y)*smooth(123,109,y);
    g.x*=1-WAIST*k;if(g.z>-7.1)g.z+=1.1*smooth(114,121,y)*smooth(133,127,y)*smooth(-7.1,-1,g.z);
    if(g.z>-7.1)g.z-=LUMBAR*k*smooth(-7.1,-1,g.z);
  }
  // Below the waist the cloth hangs no wider than it was made: it covers the seat and does not flare.
  for(let r=0;r<rings;r++)for(let m=0;m<24;m++){
    const g=goal[r][m],v=was[r][m],k=smooth(103,95,v.y);
    if(g.z>v.z+.3)g.z+=(v.z+.3-g.z)*k;if(g.z<v.z-.3)g.z+=(v.z-.3-g.z)*k;
    if(Math.abs(g.x)>Math.abs(v.x)+.3)g.x+=(Math.sign(v.x)*(Math.abs(v.x)+.3)-g.x)*k;
  }
  for(let r=0;r<rings;r++)goal[r][24].copy(goal[r][0]);
  for(let r=0;r<rings;r++)for(let m=0;m<turns;m++)moved.set(p.vertexStart+idx(r,m),was[r][m].clone().lerp(goal[r][m],(1-(1-ARM)*smooth(11,16,Math.abs(was[r][m].x))*smooth(112,120,was[r][m].y))*at1([[74,1],[133,1],[139,.35],[142,0]],was[r][m].y)*(was[r][m].distanceTo(mean(was[r]))<2?0:1)));
  // Buttons, placket, pockets and collar ride on the cloth under them.
  const base=[];for(let r=2;r<19;r++)for(let m=0;m<24;m++)base.push([was[r][m],moved.get(p.vertexStart+idx(r,m)).clone().sub(was[r][m])]);
  carry=(v,far)=>{let sw=0;const s=new T.Vector3();for(const [b,d] of base){const w=1/(b.distanceToSquared(v)+.6)**2;sw+=w;s.addScaledVector(d,w);}return s.multiplyScalar(far/sw);};
  for(const q of mesh.userData.parts){
    const n=q.name.slice(7);if(!/^(shirt-button|placket|breast-pocket|pocket-flap|collar)/.test(n))continue;
    for(let i=q.vertexStart;i<q.vertexStart+q.vertexCount*(q.doubleSided?2:1);i++){const v=bind(i);const u=v.clone().add(carry(v,/^collar/.test(n)?clamp((143-v.y)/9,0,1):1));
      if(/^collar-leaf/.test(n)){const o=new T.Vector3(v.x,0,v.z+7.1).normalize();u.addScaledVector(o,.04*clamp((143-v.y)/5,0,1));}
      moved.set(i,u);}
  }
}
for(const s of ['l','r']){
  const S=s.toUpperCase(),sign=s==='l'?-1:1;
  // 0..9 inside the shoulder of the shirt, 10..19 the sleeve with its rolled cuff, 20..31 the bare forearm.
  tube('continuous-sleeve-'+s,32,18,new RegExp('upperarm'+S+'|forearm'+S),
    [[0,CAP-.3],[10,CAP],[15,1.2],[18,1.9],[19,2.0],[20,.1],[31,.1]],[[0,1],[15,1],[18,0],[31,0]],
    // The top of the sleeve is sewn to the shirt and goes where the shirt goes; the arm shapes it from there down.
    (r,v,g,c)=>{const n=v.clone().sub(c),was=n.length(),d=g.clone().sub(c);if(was>.01&&d.length()>was)g.copy(c).addScaledVector(d,1+(was/d.length()-1)*smooth(12,15,r));
      return g.lerp(v.clone().add(carry(v,1)),smooth(14,9,r)+(1-smooth(14,9,r))*smooth(17,13,r)*smooth(.5,-2.5,(v.x-c.x)*sign));});
  // 0..7 the seat, 8..26 the leg, 27..29 the sock. The seat closes on the middle, never past where it was.
  tube('continuous-trouser-'+s,30,18,new RegExp('thigh'+S+'|shin'+S+(/$/.source)+'|spine'),
    [[0,.9],[8,1.1],[14,1.9],[17,1.4],[20,2.2],[29,2.2]],[[0,.8],[3,1],[15,1],[19,.45],[23,0],[29,0]],
    (r,v,g,c)=>{const k=smooth(12,8,r)*smooth(1,-3,(v.x-c.x)*sign);if(k>0)g.lerp(new T.Vector3(Math.min(g.x*sign,v.x*sign)*sign,v.y,g.z),k);
      // The waistband stays inside the shirt, also while a thigh swings.
      const top=smooth(15,12,r),room=0;
      for(const a of ['x','z']){const was=v[a]-c[a],now=g[a]-c[a];if(Math.abs(now)>Math.abs(was)+room)g[a]+=(c[a]+Math.sign(now)*(Math.abs(was)+room)-g[a])*top;}
      g.lerp(v,smooth(2,4,r)*smooth(14,12,r)*smooth(4,.5,v.z-c.z));   // his hands rest on the front of the thighs
      g.lerp(v,.25*smooth(5,7,r)*smooth(12,9,r));   // the fold of the seat needs its room when he sits
      return within(v,g,c,smooth(3,5,r)*smooth(4,.5,v.z-c.z));});
}
// Vertices sewn together (sleeve to shirt, leg to leg, the closing edge of a tube) move as one.
const seams=new Map(),shirt=part('smooth-shirt-torso');
for(const p of mesh.userData.parts)for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++)if(moved.has(i)){const key=bind(i).toArray().map(x=>Math.round(x*200)).join();(seams.get(key)??seams.set(key,[]).get(key)).push(i);}
for(const set of seams.values())if(set.length>1){
  const lead=set.filter(i=>i>=shirt.vertexStart&&i<shirt.vertexStart+shirt.vertexCount),from=lead.length?lead:set;
  const d=mean(from.map(i=>moved.get(i).clone().sub(bind(i))));for(const i of set)moved.set(i,bind(i).add(d));
}
// The seam holds the sleeve's first ring; the moves of the rings below it run smoothly out of that one.
for(const s of ['l','r']){
  const p=part('continuous-sleeve-'+s),id=(r,j)=>p.vertexStart+18*r+(j+18)%18;
  let d=[...Array(16).keys()].map(r=>[...Array(18).keys()].map(j=>moved.get(id(r,j)).clone().sub(bind(id(r,j)))));
  const HOLD=0;for(let r=1;r<=HOLD;r++)d[r]=d[0].map(v=>v.clone());
  for(let k=0;k<SOFT;k++)d=d.map((row,r)=>r<=HOLD||r>12?row:row.map((v,j)=>v.clone().multiplyScalar(2).add(d[r-1][j]).add(d[r+1][j]).add(row[(j+1)%18]).add(row[(j+17)%18]).multiplyScalar(1/6)));
  for(let r=1;r<13;r++)for(let j=0;j<18;j++)moved.set(id(r,j),bind(id(r,j)).add(d[r][j]));
  // The short threads folded away under the arm keep the length they were sewn with; the rings below follow.
  for(let j=0;j<18;j++)for(let r=0;r<9;r++){
    const was=.95*bind(id(r,j)).distanceTo(bind(id(r+1,j))),d=moved.get(id(r+1,j)).clone().sub(moved.get(id(r,j))),n=d.length();
    if(was<SLIVER&&n>was){d.multiplyScalar(was/n-1);for(let q=r+1;q<13;q++)moved.get(id(q,j)).addScaledVector(d,smooth(13,r+2,q));}
  }
}
// The collar leaf stands off the shirt exactly as far as it was made to.
  const ix=mesh.geometry.index,tris=f=>{const o=[];for(let k=shirt.indexStart;k<shirt.indexStart+shirt.indexCount;k+=3){const t=new T.Triangle(...[0,1,2].map(e=>f(ix.getX(k+e)).clone()));if(t.getArea()>1e-3)o.push(t);}return o;};
  const old=tris(bind),now=tris(i=>moved.get(i)),near=(set,v)=>{let b=1e9;const q=new T.Vector3(),at=new T.Vector3();for(const t of set){t.closestPointToPoint(v,q);const d=q.distanceTo(v);if(d<b){b=d;at.copy(q);}}return{d:b,at};};
  for(const q of mesh.userData.parts)if(/collar-leaf$/.test(q.name))for(let i=q.vertexStart;i<q.vertexStart+q.vertexCount*(q.doubleSided?2:1);i++){
    const v=bind(i);if(v.y>142)continue;const gap=near(old,v).d;if(gap>1.2)continue;
    for(let k=0;k<4;k++){const u=moved.get(i),n=near(now,u);if(n.d>.02)u.addScaledVector(u.clone().sub(n.at).multiplyScalar(1/n.d),gap-n.d);}
  }
  // Each button, the placket and the pockets keep their distance too; a button moves as one piece.
  for(const q of mesh.userData.parts)if(/(shirt-button|placket|breast-pocket|pocket-flap)/.test(q.name)){
    const ids=[...Array(q.vertexCount*(q.doubleSided?2:1)).keys()].map(i=>q.vertexStart+i),whole=/button/.test(q.name);
    const sets=whole?[ids]:ids.map(i=>[i]);
    for(const set of sets){
      const c0=mean(set.map(bind)),gap=near(old,c0);if(gap.d>1.5)continue;
      // He faces -z: cloth lies behind these pieces, so they are set off it along the front.
      const side=Math.sign(c0.z-gap.at.z)||-1;
      for(let k=0;k<3;k++){
        const c=mean(set.map(i=>moved.get(i).clone())),n=near(now,c),signed=(Math.sign(c.z-n.at.z)||-1)*n.d;
        for(const i of set)moved.get(i).z+=side*gap.d-signed;
      }
    }
  }
// The straps of the walking pack keep their height over the shirt; buckle and clip ride on the straps.
const pack=avatar.root.getObjectByName('hike-pack'),straps=[];
if(pack){
  const q=pack.geometry.attributes.position,back=mesh.bindMatrix.clone().invert(),went=new Map(),spot=i=>new T.Vector3().fromBufferAttribute(q,i).applyMatrix4(mesh.bindMatrix);
  for(const {start,steps} of pack.geometry.userData.straps){
    for(let r=0;r<=steps;r++)for(const [under,top] of [[0,3],[1,2]]){
      const i=start+4*r+under,v=spot(i),from=near(old,v),d=carry(v,1);
      if(from.d<2)for(let n=0;n<6;n++){const u=v.clone().add(d),to=near(now,u),o=u.clone().sub(to.at);if(o.length()<.02)break;d.addScaledVector(o.normalize(),Math.max(from.d,.12)-to.d);}
      went.set(i,d);went.set(start+4*r+top,d);
    }
  }
  const loose=[...Array(q.count).keys()].filter(i=>!went.has(i)&&spot(i).z<-13);
  for(const box of [loose.filter(i=>Math.abs(spot(i).x)<5),loose.filter(i=>Math.abs(spot(i).x)>=5)])if(box.length){
    const c=mean(box.map(spot)),d=[...went].sort((a,b)=>spot(a[0]).distanceTo(c)-spot(b[0]).distanceTo(c))[0][1];for(const i of box)went.set(i,d);
  }
  for(const [i,d] of went)straps.push([i,...spot(i).add(d).applyMatrix4(back).toArray()]);
  console.log('pack: moved',went.size,'of',q.count,'loose',loose.length);
}
const STEP=.0012,data={},seen={};let most=0,big=0;const unbind=mesh.bindMatrix.clone().invert();
const pack3=(count,delta)=>{const b=new Int8Array(count*3);for(let i=0;i<count;i++){const d=delta(i);if(d)for(let k=0;k<3;k++){const q=Math.round(d[k]/STEP);big=Math.max(big,Math.abs(q));b[3*i+k]=q;}}return Buffer.from(b.buffer).toString('base64');};
for(const p of mesh.userData.parts){
  const nth=seen[p.name]=(seen[p.name]??-1)+1,count=p.vertexCount*(p.doubleSided?2:1);
  if(!moved.has(p.vertexStart))continue;
  data[p.name+':'+nth]=pack3(count,i=>{const k=p.vertexStart+i,v=moved.get(k);if(!v)return null;most=Math.max(most,v.distanceTo(bind(k)));return v.clone().applyMatrix4(unbind).sub(new T.Vector3().fromBufferAttribute(at,k)).toArray();});
}
if(pack){const q=pack.geometry.attributes.position,by=new Map(straps.map(([i,...v])=>[i,v]));data['hike-pack']=pack3(q.count,i=>by.has(i)?by.get(i).map((x,k)=>x-q.getComponent(i,k)):null);}
straightenTrousers(data,mesh,T,STEP);
easeInnerKnee(data,STEP);
if(big>127)throw Error('a move does not fit in a byte: '+big);
writeFileSync(out,`// Made by tools/blender/body_fit.mjs: moves of ${Object.keys(data).length} parts, signed bytes of STEP. Shape: Blender Studio human base meshes (CC0).\nexport const STEP=${STEP};\nexport const PARTS=${JSON.stringify(data,null,0)};\n`);
{ // the figures the shape tests look at, in shirt units
  const inv=unbind,P=[];for(let i=shirt.vertexStart;i<shirt.vertexStart+shirt.vertexCount;i++)P.push([bind(i).applyMatrix4(inv),moved.get(i).clone().applyMatrix4(inv)]);
  const at=y=>P.filter(([a])=>Math.abs(a.y-y)<.03),wide=(y,k)=>Math.max(...at(y).map(q=>Math.abs(q[k].x))),deep=(y,k)=>{const rows=new Map();for(const q of P){const Y=Math.round(q[k].y*100)/100;rows.set(Y,Math.min(rows.get(Y)??9,q[k].z));}const h=[...rows.keys()].sort((a,b)=>a-b),n=h.findIndex(v=>v>=y),t=(y-h[n-1])/(h[n]-h[n-1]);return rows.get(h[n-1])*(1-t)+rows.get(h[n])*t;};
  for(const k of [0,1])console.log(k?'now':'was','chest/waist',(wide(.6,k)/wide(-.1,k)).toFixed(3),'lumbar',(deep(-.1,k)-deep(.44,k)).toFixed(3),'hip',(deep(-.1,k)-deep(-.55,k)).toFixed(3));
  console.log('cm of -.10:',new T.Vector3(0,-.1,0).applyMatrix4(mesh.bindMatrix).y.toFixed(1),'.44:',new T.Vector3(0,.44,0).applyMatrix4(mesh.bindMatrix).y.toFixed(1),'.60:',new T.Vector3(0,.6,0).applyMatrix4(mesh.bindMatrix).y.toFixed(1));
}
console.log('parts',Object.keys(data).length,'most',most.toFixed(1),'cm, largest byte',big);
