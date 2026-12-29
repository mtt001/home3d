import {pathToFileURL,fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE).href);
const {makeDogRig,dogStride,DOG_SCULPT}=await import(process.env.DOG_RIG_MODULE||'../../docs/dog_rig.js');
const sculpts={};
if(process.env.DOG_STEP_SCULPT){
  const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)));
  for(const key of ['maji','sara']){
    const bytes=await readFile(new URL('../../docs/'+DOG_SCULPT[key].url,import.meta.url));
    sculpts[key]=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  }
}
const names=['front-near','front-far','rear-near','rear-far'];
export function measure(id,mode){
  const {root,update}=makeDogRig(T,{id});
  if(process.env.DOG_STEP_SCULPT)root.userData.mountSculpt(sculpts[id==='狗-1'?'maji':'sara']);
  const hips=names.map(n=>root.getObjectByName(n+'-hip')),w=id==='狗-1'?24:23;
  const soles=hips.map((hip,i)=>{
    const mesh=hip.getObjectByName('sculpt-'+names[i]+'-hip')?.children[0];
    if(!mesh?.geometry)return null;
    const pos=mesh.geometry.attributes.position;
    let low=Infinity;
    for(let j=0;j<pos.count;j++)low=Math.min(low,pos.getY(j));
    const ids=[];
    for(let j=0;j<pos.count;j++)if(pos.getY(j)<low+1.2)ids.push(j);
    return {mesh,ids};
  });
  const p=new T.Vector3(),last=names.map(()=>null),start=names.map(()=>null);
  let x=0,y=0,heading=0,phase=0,prevBody=null,slide=0,under=0,above=0,jump=0,contacts=0,still=0,maxStill=0,gait='',changes=[],order=[],lastOn=names.map(()=>false),touch=names.map(()=>[]),strides=names.map(()=>[]),travel=0,hover=0,ease=0;
  const high=names.map(()=>0),lift=[0,0,0,0];
  for(let f=0;f<180;f++){
    const t=f/30;
    let speed=mode==='slow'?25:mode==='trot'?75:mode==='run'?150:mode==='curve'?42:mode==='pivot'?0:mode==='start'?Math.min(45,t*25):mode==='stop'?Math.max(0,45-t*18):mode==='step'?(t>1&&t<1.6?25:0):mode==='back'?25:0;
    heading+= (mode==='curve'?.9:mode==='pivot'?1.8:0)/30;
    const sign=mode==='back'?-1:1;
    x+=sign*speed/30*Math.cos(heading);y+=sign*speed/30*Math.sin(heading);
    phase+=sign*speed/30*2*Math.PI/35;
    update(1/30,{state:mode==='pivot'?'stand':mode==='run'?'chase':'walk',speed,x,y,heading,phase});
    root.updateMatrixWorld(true);
    const body=root.getObjectByName('body').getWorldPosition(new T.Vector3());
    const bodyMove=prevBody?body.distanceTo(prevBody):0;
    jump=Math.max(jump,bodyMove);prevBody=body;
    const g=root.userData.gait;
    if(g!==gait){changes.push(t);gait=g;}
    const moved=speed/30;
    still=f>0&&moved>0&&bodyMove<moved*.25?still+1/30:0;
    maxStill=Math.max(maxStill,still);travel+=moved;
    for(let i=0;i<4;i++){
      const on=!!root.userData.pawContacts[i];
      const sole=soles[i];
      if(sole){
        const pos=sole.mesh.geometry.attributes.position;
        p.set(0,0,0);
        for(const j of sole.ids){p.x+=pos.getX(j);p.y+=pos.getY(j);p.z+=pos.getZ(j);}
        p.divideScalar(sole.ids.length).applyMatrix4(sole.mesh.matrixWorld);
      }else p.set(w*(i<2?.045:-.023),-42*.401,0).applyMatrix4(hips[i].matrixWorld);
      const low=root.userData.lowest(hips[i]),now=root.userData.soleLift?.[i]||0;
      high[i]=on&&low>.5?high[i]+1/30:0;hover=Math.max(hover,high[i]);
      ease=Math.max(ease,Math.abs(now-lift[i]));lift[i]=now;
      if(on){
        contacts++;under=Math.max(under,-low);above=Math.max(above,low);
        if(!lastOn[i]){start[i]=p.clone();touch[i].push(t);strides[i].push(travel);if(t>2)order.push(i);}
        slide=Math.max(slide,Math.hypot(p.x-start[i].x,p.z-start[i].z));
      }
      lastOn[i]=on;
    }
  }
  let rate=0;for(const t of changes)rate=Math.max(rate,changes.filter(s=>s>=t&&s<t+1).length-1);
  const intervals=touch.map(a=>a.length>1?(a.at(-1)-a[0])/(a.length-1):0);
  const measuredStride=strides.map(a=>a.length>1?(a.at(-1)-a[0])/(a.length-1):0);
  return {id,mode,slide:+slide.toFixed(3),under:+under.toFixed(3),above:+above.toFixed(3),hover:+hover.toFixed(3),ease:+ease.toFixed(3),bodyJump:+jump.toFixed(3),contacts,rate,maxStill:+maxStill.toFixed(3),order:order.slice(0,12),intervals:intervals.map(v=>+v.toFixed(3)),measuredStride:measuredStride.map(v=>+v.toFixed(2)),travel:+travel.toFixed(1),expectedStride:({slow:dogStride(25,id==='狗-2'),trot:dogStride(75,id==='狗-2'),run:dogStride(150,id==='狗-2'),curve:dogStride(42,id==='狗-2'),back:dogStride(25,id==='狗-2')})[mode]??null};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  for(const id of ['狗-1','狗-2'])for(const mode of ['slow','trot','run','curve','pivot','start','stop','step','back'])console.log(JSON.stringify(measure(id,mode)));
}
