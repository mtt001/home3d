import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {LOOKS,rgb} from './outfit_variants.js';

globalThis.window={};globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
async function build(search){
  globalThis.location={search};
  const {load}=await import('../tools/motion_fixture.mjs?'+search);
  const {avatar}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  return {avatar,mesh,g:mesh.geometry};
}
const enabled=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
const rigTest=enabled?test:test.skip;
let B,real,sleeves,legs,arms;
before(async()=>{
  if(!enabled)return;
  B=await build('?figure=B');real=await build('');
  assert.equal(real.mesh.userData.figure,'real');
  assert.notEqual(B.mesh.userData.figure,'real');
  sleeves=real.mesh.userData.parts.filter(p=>p.name.includes('continuous-sleeve'));
  assert.equal(sleeves.length,2);
  legs=real.avatar.root.getObjectByName('real-trousers').geometry;
  arms=real.avatar.root.getObjectByName('real-forearms');
});
function wear({avatar},name){
  avatar.hide();avatar.setOutfit(name);
  avatar.update({visible:true,x:0,yaw:0,z:0,time:1,dt:1/30});
  assert.equal(avatar.outfit,name);
}

rigTest('long sleeves are lit from their own triangles, including the first night change',()=>{
  const g=real.g;
  for(const from of ['day','home','sport','apron'])for(const to of ['sleep','christmas','jacket']){
    wear(real,from);wear(real,to);
    const surface=g.clone();
    surface.computeVertexNormals();
    for(const part of sleeves){
      let worst=0,ring;
      for(let r=11;r<=25;r++)for(let j=0;j<18;j++){
        const i=3*(part.vertexStart+18*r+j);
        for(let k=i;k<i+3;k++){
          const diff=Math.abs(surface.attributes.normal.array[k]-g.attributes.normal.array[k]);
          if(diff>worst){worst=diff;ring=r;}
        }
      }
      assert.ok(worst<1e-5,`${from} -> ${to} ${part.name} ring ${ring} normal error ${worst}`);
    }
  }
});

const step=(a,b)=>Math.max(a/b,b/a)-1;
const light=(c,i)=>.2126*c.getX(i)+.7152*c.getY(i)+.0722*c.getZ(i);
rigTest('no new tone steps across or along either sleeve or the trunk',()=>{
  const torso=real.mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  for(const name of ['day',...Object.keys(LOOKS)]){
    wear(B,name);wear(real,name);
    const c=real.g.attributes.color,b=B.g.attributes.color;
    for(const part of [...sleeves,torso]){
      const trunk=part===torso,rows=trunk?21:32,cols=trunk?25:18;
      if(!trunk&&name==='sleep'){
        const start=3*part.vertexStart,end=start+3*part.vertexCount;
        assert.deepEqual(c.array.subarray(start,end),b.array.subarray(start,end));
      }
      const at=(r,j)=>part.vertexStart+(trunk?j*rows+r:r*cols+j);
      for(let r=0;r<rows;r++)for(let j=0;j<cols;j++){
        const i=at(r,j);
        for(const k of [at(r,(j+1)%cols),at(Math.min(r+1,rows-1),j)]){
          // The real roll has a cloth return where B already exposes skin.
          const roll=!trunk&&['day','apron'].includes(name);
          // The real cut ends at ring 20. No triangle joins it to the
          // unused bare arm underneath, which is a separate mesh.
          if(roll&&r===20&&k===at(21,j))continue;
          // The short sleeve ends here: cloth on one side, the forearm's skin on the other.
          if(!trunk&&['sport','home'].includes(name)&&(r===14&&k===at(15,j)||r===20&&k===at(21,j)))continue;
          const limit=roll&&r===19 ? .12 : Math.max(.12,step(light(b,i),light(b,k)));
          assert.ok(step(light(c,i),light(c,k))<=limit+1e-6,`${name} ${part.name} ${r}/${j}`);
        }
      }
    }
  }
});

// The simulation cage differs from B. Remove only the known dye (including
// the sport stripe and bare calf), then check every edge, even diagonals.
rigTest('trouser shading is continuous and the separate forearms use uniform skin',()=>{
  for(const name of ['day',...Object.keys(LOOKS)]){
    wear(real,name);
    assert.equal(arms.material.vertexColors,false);
    assert.equal(arms.material.color.getHex(),0xd9aa8b);
    const palette=[rgb(LOOKS[name]?.legs??0x63666b)];
    if(name==='sport')palette.push(rgb(LOOKS.sport.stripe));
    if(name==='home')palette.push(rgb(0xd9aa8b));
    const c=legs.attributes.color;
    const tones=Array.from({length:c.count},(_,i)=>{
      for(const [r,g,b] of palette){
        const t=c.getX(i)/r;
        if(Math.abs(c.getY(i)/g-t)+Math.abs(c.getZ(i)/b-t)<1e-5)return t;
      }
      assert.fail(name+' unexpected dye '+i);
    });
    let worst=0;
    for(let k=0;k<legs.index.count;k+=3)for(let j=0;j<3;j++){
      const a=legs.index.getX(k+j),b=legs.index.getX(k+(j+1)%3);
      worst=Math.max(worst,step(tones[a],tones[b]));
    }
    assert.ok(worst<=.12,name+' trouser tone step '+worst);
  }
});

rigTest('all ordered outfit pairs and the night sequence restore exact colours',()=>{
  const seen=new Map(),names=['day',...Object.keys(LOOKS)];
  function check(name){
    wear(real,name);
    const arrays=[real.g.attributes.color.array,legs.attributes.color.array,arms.material.color.toArray()];
    if(!seen.has(name))seen.set(name,arrays.map(a=>a.slice()));
    else arrays.forEach((a,i)=>assert.deepEqual(a,seen.get(name)[i],name+' layer '+i));
  }
  for(const name of ['day','sleep','day','christmas','jacket','home','sport','apron','day'])check(name);
  for(const a of names)for(const b of names){check(a);check(b);}
});

rigTest('the bare upper arm has the colour of the forearm it meets',()=>{
  const skin=arms.material.color.toArray();
  for(const name of ['sport','home']){
    wear(real,name);
    const c=real.g.attributes.color.array;
    for(const p of sleeves)for(let r=15;r<=20;r++)for(let j=0;j<18;j++){
      const i=p.vertexStart+r*18+j;
      for(let k=0;k<3;k++)assert.ok(Math.abs(c[3*i+k]-skin[k])<.01,name+' ring '+r+' '+c[3*i+k]+' vs '+skin[k]);
    }
  }
  wear(real,'day');
});
