// The dogs look and move like dogs: a whole-body shake, a hind paw that reaches the ear, a braced tug,
// a tail that sleeps when they do, plume tails and 瑪吉's tan markings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const DOGS=[['狗-1','maji',24],['狗-2','sara',23]];

async function load(id,file){
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig}=await import('./dog_rig.js'), looks=await import('./dog_looks.js');
  const {GLTFLoader}=await import(pathToFileURL(path.join(path.dirname(path.dirname(modulePath)),'examples/jsm/loaders/GLTFLoader.js')).href);
  const bytes=readFileSync(new URL(`./assets/dogs/${file}-sculpt-v4.glb`,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const source=Object.fromEntries(['tail','head'].map(name=>{
    let mesh;gltf.scene.getObjectByName(name).traverse(o=>{if(!mesh&&o.isMesh)mesh=o;});
    return [name,mesh.geometry];
  }));
  const rig=makeDogRig(T,{id});rig.root.userData.mountSculpt(gltf,looks);
  const part=name=>rig.root.getObjectByName(name);
  return {T,...rig,part,source};
}
const drive=(rig,seconds,pose,each)=>{
  for(let i=0;i<=seconds*60;i++){const t=i/60;rig.update(1/60,{state:'stand',x:0,y:0,heading:0,...pose(t)});rig.root.updateMatrixWorld(true);each?.(t);}
};

test('a shake runs from the head back through the body to the tail',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),head=rig.part('head'),body=rig.part('body'),tail=rig.part('tail');
    let headRoll=0,bodyRoll=0,low=Infinity,high=-Infinity;
    drive(rig,2.6,t=>t<1?{}:{activity:'shake',actionTime:t-1},t=>{
      if(t<1.2||t>2)return;
      headRoll=Math.max(headRoll,Math.abs(head.rotation.x));bodyRoll=Math.max(bodyRoll,Math.abs(body.rotation.x));
      low=Math.min(low,tail.rotation.y);high=Math.max(high,tail.rotation.y);
      for(const side of ['near','far'])for(const end of ['front','rear'])
        assert.ok(rig.root.userData.lowest(rig.part(`${end}-${side}-hip`))>-.8,`${id} paw under the floor at ${t}`);
    });
    assert.ok(headRoll>.46,`${id} head ${headRoll}`);
    assert.ok(bodyRoll>.19,`${id} body ${bodyRoll}`);
    assert.ok(high-low>.7,`${id} tail ${high-low}`);
  }
});

test('scratching, the hind paw reaches the ear and digs quickly',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),head=rig.part('sculpt-head');
    const mesh=rig.part('sculpt-rear-far-hip').children[0],a=mesh.geometry.attributes.position,toes=[];
    for(let i=0;i<a.count;i++)if(a.getY(i)<-14.5)toes.push(i);
    const paw=new rig.T.Vector3(),v=new rig.T.Vector3();
    let near=Infinity,far=0,turns=0,last,way=0;
    drive(rig,3.3,t=>t<1?{}:{state:'sit',activity:'scratch',actionTime:t-1},t=>{
      if(t<1.9)return;
      paw.set(0,0,0);for(const i of toes)paw.add(v.fromBufferAttribute(a,i));
      paw.multiplyScalar(1/toes.length).applyMatrix4(mesh.matrixWorld);
      const d=paw.distanceTo(head.localToWorld(v.set(2,2,8)));near=Math.min(near,d);far=Math.max(far,d);
      if(last!==undefined){const s=Math.sign(paw.y-last);if(s&&way&&s!==way)turns++;if(s)way=s;}
      last=paw.y;
    });
    assert.ok(near<3&&far<9,`${id} paw ${near}..${far} cm from the ear`);
    assert.ok(turns/2/1.4>4,`${id} ${turns} turns`);
  }
});

test('scratching, the head stays above the shoulders: no hump stands on the neck',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),v=new rig.T.Vector3();
    const top=name=>{const m=rig.part(name).children[0],a=m.geometry.attributes.position;let y=-Infinity;
      for(let i=0;i<a.count;i++)y=Math.max(y,v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).y);return y;};
    let over=-Infinity;
    drive(rig,3,t=>t<1?{}:{state:'sit',activity:'scratch',actionTime:t-1},t=>{
      if(t>1.9&&Math.round(t*60)%6===0)over=Math.max(over,top('sculpt-body')-top('sculpt-head'));
    });
    assert.ok(over<-1.5,`${id} shoulders ${over.toFixed(1)} cm over the head`);
  }
});

test('standing and waiting, a dog shifts, breathes and looks about on planted paws, each in its own time',{skip},async()=>{
  const turns=[];
  for(const [id,file,w] of DOGS){
    const rig=await load(id,file),body=rig.part('body'),head=rig.part('head'),yaw=[],x=[],z=[],ribs=[];
    const paws=()=>['front-near','front-far','rear-near','rear-far'].map(n=>new rig.T.Vector3(w*(n.startsWith('front')?.045:-.023),-42*.401,0).applyMatrix4(rig.part(n+'-hip').matrixWorld));
    let start,slide=0;
    drive(rig,40,t=>({activity:'desk',actionTime:t}),t=>{
      if(t<3)return;
      const now=paws();start??=now;
      now.forEach((p,k)=>slide=Math.max(slide,p.distanceTo(start[k])));
      const c=body.localToWorld(new rig.T.Vector3(0,25,0));
      x.push(c.x);z.push(c.z);ribs.push(body.localToWorld(new rig.T.Vector3(8,25,10)).z-c.z);yaw.push(head.rotation.y);
    });
    const range=a=>Math.max(...a)-Math.min(...a);
    assert.ok(range(x)>1&&range(z)>1,`${id} trunk moves ${range(x)} by ${range(z)} cm`);
    assert.ok(range(ribs)>.35,`${id} ribs ${range(ribs)} cm`);
    assert.ok(range(yaw)>.4,`${id} head ${range(yaw)}`);
    assert.ok(slide<1,`${id} paw slide ${slide} cm`);
    turns.push(yaw);
  }
  const [a,b]=turns.map(v=>{const m=v.reduce((s,n)=>s+n,0)/v.length,d=v.map(n=>n-m),len=Math.hypot(...d);return d.map(n=>n/len);});
  assert.ok(Math.abs(a.reduce((s,n,i)=>s+n*b[i],0))<.6,'the two dogs move in step');
});

test('turning round while waiting by him, the paws step round instead of being dragged',{skip},async()=>{
  for(const [id,file,w] of DOGS){
    const rig=await load(id,file),lock=[];let slide=0;
    drive(rig,4,t=>({activity:'desk',actionTime:t,heading:t<1?0:Math.min(2.5,(t-1)*1.8)}),t=>{
      if(t<.8)return;
      ['front-near','front-far','rear-near','rear-far'].forEach((n,k)=>{
        const hip=rig.part(n+'-hip');
        if(rig.root.userData.lowest(hip)>=1){lock[k]=null;return;}
        const at=new rig.T.Vector3(w*(k<2?.045:-.023),-42*.401,0).applyMatrix4(hip.matrixWorld);
        lock[k]??=at;slide=Math.max(slide,Math.hypot(at.x-lock[k].x,at.z-lock[k].z));
      });
    });
    assert.ok(slide<3,`${id} paw dragged ${slide.toFixed(1)} cm`);
  }
});

test('lying down the fore paws walk out, sitting the hind paws step: far less sliding',{skip},async()=>{
  const names=['front-near','front-far','rear-near','rear-far'];
  for(const [id,file] of DOGS){
    // [pose, pair of legs, limit in cm]; the aim is 1 cm, not yet met
    for(const [to,pair,limit] of [['down',[0,1],9],['sit',[2,3],6]]){        // before: 18 and 8 cm
      const rig=await load(id,file);let soles,lock=[],slide=0;
      for(let i=0;i<=5*60;i++){
        rig.update(1/60,{state:i<120?'stand':to,x:0,y:0,heading:0,speed:0,actionTime:i/60});rig.root.updateMatrixWorld(true);
        if(i<108)continue;
        // The point of each leg that stands on the floor while the dog stands.
        soles??=names.map(n=>{let best,y=1e9;const v=new rig.T.Vector3();rig.part(n+'-hip').traverse(m=>{if(!m.isMesh||!m.layers.mask)return;
          const a=m.geometry.attributes.position;for(let j=0;j<a.count;j++){v.fromBufferAttribute(a,j).applyMatrix4(m.matrixWorld);if(v.y<y-.001){y=v.y;best=[m,j];}}});return best;});
        for(const k of pair){
          const [m,j]=soles[k],q=new rig.T.Vector3().fromBufferAttribute(m.geometry.attributes.position,j).applyMatrix4(m.matrixWorld);
          if(q.y<1.2){lock[k]??=q;slide=Math.max(slide,Math.hypot(q.x-lock[k].x,q.z-lock[k].z));}else lock[k]=null;
        }
      }
      assert.ok(slide<limit,`${id} ${to} paw slides ${slide.toFixed(1)} cm`);
    }
  }
});

test('scratching, the hind leg is bent at the hock, not a straight tube',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),mesh=rig.part('sculpt-rear-far-hip').children[0];
    drive(rig,1,()=>({state:'stand'}));
    const straight=mesh.geometry.attributes.position.array.slice();
    drive(rig,2,t=>({state:'sit',activity:'scratch',actionTime:t}));
    const now=mesh.geometry.attributes.position.array;let bent=0;
    for(let i=0;i<now.length;i+=3)bent=Math.max(bent,Math.hypot(now[i]-straight[i],now[i+1]-straight[i+1]));
    assert.ok(bent>4,`${id} the leg bends ${bent.toFixed(1)}`);
  }
});

test('a tug is braced: forepaws set out in front, chest down, paws on the floor',{skip},async()=>{
  for(const [id,file,w] of DOGS){
    const rig=await load(id,file),body=rig.part('body');
    const paw=end=>new rig.T.Vector3(w*(end==='front'?.045:-.023),-42*.401,0).applyMatrix4(rig.part(end+'-near-hip').matrixWorld);
    const chest=()=>body.localToWorld(new rig.T.Vector3(12,21,0)).y;
    let before,high;
    drive(rig,3,t=>t<1?{}:{tug:1,playMood:'carry'},t=>{
      if(Math.abs(t-.9)<1e-3){before=paw('front').x;high=chest();}
    });
    assert.ok(paw('front').x-before>3,`${id} forepaw ${paw('front').x-before}`);
    assert.ok(high-chest()>2,`${id} chest ${high-chest()}`);
    for(const end of ['front','rear'])for(const side of ['near','far'])
      assert.ok(Math.abs(rig.root.userData.lowest(rig.part(`${end}-${side}-hip`)))<.8,`${id} ${end}-${side} on the floor`);
  }
});

test('dozing on the chest the tail lies back instead of standing up',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file);
    drive(rig,5,()=>({state:'down',sofa:'sleep',nap:2}));
    const tail=rig.part('tail');
    assert.ok(tail.rotation.z>1.3&&Math.abs(tail.rotation.y)>.8,`${id} ${tail.rotation.z} ${tail.rotation.y}`);
  }
});

test('the sculpt tails are plumes with the same triangles',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),mesh=rig.part('sculpt-tail').children[0],g=mesh.geometry,from=rig.source.tail;
    assert.equal(g.index.count,from.index.count);
    const a=g.attributes.position,b=from.attributes.position;
    let moved=0,most=0;const seen=new Map();
    for(let i=0;i<a.count;i++){
      const d=Math.hypot(a.getX(i)-b.getX(i),a.getY(i)-b.getY(i),a.getZ(i)-b.getZ(i));
      assert.ok(Number.isFinite(d));moved+=d;most=Math.max(most,d);
      // Vertices that were one point are still one point: no crack along a seam.
      const key=[b.getX(i),b.getY(i),b.getZ(i)].map(n=>n.toFixed(2)).join(),now=[a.getX(i),a.getY(i),a.getZ(i)];
      const first=seen.get(key);
      if(first)assert.ok(Math.hypot(...now.map((n,k)=>n-first[k]))<.02,`${id} seam opened`);else seen.set(key,now);
    }
    assert.ok(moved/a.count>.6&&most<3.2,`${id} mean ${moved/a.count} most ${most}`);
  }
});

test('瑪吉 has clear tan markings; white, eyes and 莎拉 are as sculpted',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),now=rig.part('sculpt-head').children[0].geometry.attributes.color,was=rig.source.head.attributes.color;
    let changed=0;
    for(let i=0;i<now.count;i++){
      const white=was.getZ(i)>was.getX(i)*.89,dark=was.getX(i)<.2;
      const differs=Math.abs(now.getY(i)-was.getY(i))+Math.abs(now.getZ(i)-was.getZ(i))>.005;
      if(white||dark)assert.ok(!differs,`${id} vertex ${i}`);
      if(differs){changed++;assert.ok(now.getZ(i)/now.getX(i)<was.getZ(i)/was.getX(i));}
    }
    if(file==='maji')assert.ok(changed>200,'maji tan '+changed);else assert.equal(changed,0);
  }
});

test('lying down and getting up, also interrupted, no foreleg jumps from one frame to the next',{skip},async()=>{
  // [postures with the seconds each is held, limit in cm per frame]; before the carry-over: up to 7.9
  const plans=[[['stand',2],['down',2.2]],[['sit',2],['down',2.2]],[['down',2],['stand',2]],[['stand',2],['down',.3],['stand',1.5]],
    [['stand',2],['down',.8],['stand',1.5]],[['down',2],['stand',.2],['down',2.2]],[['stand',2],['down',.5],['sit',1.5]],
    [['down',2],['sit',.03],['down',1.5]],[['down',2],['sit',.05],['down',1.5]],[['down',2],['sit',.1],['down',1.5]]];
  for(const [id,file] of DOGS)for(const plan of plans){
    const rig=await load(id,file),v=new rig.T.Vector3();let last=null,most=0;
    for(const [k,[state,seconds]] of plan.entries())for(let i=0;i<Math.round(seconds*60);i++){
      rig.update(1/60,{state,x:0,y:0,heading:0,speed:0,actionTime:i/60});rig.root.updateMatrixWorld(true);
      const now=[];
      for(const side of ['near','far'])rig.part(`front-${side}-hip`).traverse(m=>{if(!m.isMesh||!m.layers.mask)return;
        const a=m.geometry.attributes.position;for(let j=0;j<a.count;j+=7){v.fromBufferAttribute(a,j).applyMatrix4(m.matrixWorld);now.push(v.x,v.y,v.z);}});
      if(k&&last)for(let j=0;j<now.length;j+=3)most=Math.max(most,Math.hypot(now[j]-last[j],now[j+1]-last[j+1],now[j+2]-last[j+2]));
      last=now;
    }
    const scale=rig.part('front-near-hip').scale.y;for(let i=0;i<60;i++)rig.update(0,{state:'down',x:0,y:0,heading:0,speed:0,actionTime:1});
    assert.ok(Math.abs(rig.part('front-near-hip').scale.y-scale)<.6,`${id} the leg keeps its length while the clock stands still`);
    assert.ok(most<2.8,`${id} ${plan.map(p=>p.join(' ')).join(' > ')}: ${most.toFixed(1)} cm in a frame`);
  }
});

test('between walking and a seat no leg jumps and no paw goes through the floor',{skip},async()=>{
  // before: up to 15 cm in a frame and 3 cm under the floor; most cases now stay under 4.3
  const plans=[[['walk',1.3],['sit',1.5]],[['walk',1.3],['down',1.5]],[['down',2],['walk',1.8]],[['sit',2],['walk',1.8]],[['sit',2.5],['walk',1.8]],[['stand',2],['down',.4],['walk',1.8]]];
  for(const [id,file] of DOGS)for(const plan of plans){
    const rig=await load(id,file),v=new rig.T.Vector3();let last=null,most=0,low=9,x=0;
    drive(rig,1,()=>({}));
    for(const [k,[state,seconds]] of plan.entries())for(let i=0;i<Math.round(seconds*60);i++){
      const speed=state==='walk'?30:0;x+=speed/60;
      rig.update(1/60,{state,x,y:0,heading:0,speed,actionTime:i/60});rig.root.updateMatrixWorld(true);
      const now=[];
      for(const end of ['front','rear'])for(const side of ['near','far'])rig.part(`${end}-${side}-hip`).traverse(m=>{if(!m.isMesh||!m.layers.mask)return;
        const a=m.geometry.attributes.position;for(let j=0;j<a.count;j+=7){v.fromBufferAttribute(a,j).applyMatrix4(m.matrixWorld);now.push(v.x-x,v.y,v.z);if(k)low=Math.min(low,v.y);}});
      if(k&&last)for(let j=0;j<now.length;j+=3)most=Math.max(most,Math.hypot(now[j]-last[j],now[j+1]-last[j+1],now[j+2]-last[j+2]));
      last=now;
    }
    const name=`${id} ${plan.map(p=>p.join(' ')).join(' > ')}`;
    assert.ok(most<6.8,`${name}: ${most.toFixed(1)} cm in a frame`);
    assert.ok(low>-.8,`${name}: ${low.toFixed(1)} cm`);
  }
});
