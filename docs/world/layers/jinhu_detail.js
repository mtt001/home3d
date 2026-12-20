// Near detail only. Plan cm and estimated finishes from tools/street-real-20261218.md,
// storefronts.js, GATE, EYE and the existing entry_verge trees. No new footprints.
import {makeKit,buildMeshes} from './detail_kit.js';
import {EYE} from './street_front_eye.js';
import {duskEmissive,WET} from './dusk.js';

export function jinhuLayout({transform:t,ground},fine){
  const kit=makeKit(),g=t.gradeCm;
  const slab=(x,y,z,w,h,d,c,finish='trim')=>
    kit.box(finish,x-w/2,x+w/2,y-h/2,y+h/2,z-d/2,z+d/2,c);
  const brass=0xc6ad85,stone=0x847d75,dark=0x383b40,silver=0xc6cac7;
  // Drip lips and narrow shadow reveals framing the sourced sign faces. Never cross the lettering.
  for(const [a,b] of [[14,654],[682,1285],[1305,1957],[1985,2250],[2257,2522]]){
    slab((a+b)/2,-629,1779,b-a,3,30,silver);
    slab((a+b)/2,-708,1778,b-a,4,28,dark);
    for(let x=a+30;x<b-15;x+=90)slab(x,-705,1790,3,3,2,brass);
  }
  for(const z of [400,625,850,1075,1300,1525,1714]){
    slab(-53,-916,z,4,5,48,stone);
    slab(-53,-1016,z,5,8,48,dark);
    if(fine)for(let h=-891;h<-770;h+=30)slab(-46,h,z,3,1.5,38,stone);
  }
  for(const z of [587,1247]){
    const d=z===587?380:940;
    slab(-57,-629,z,27,3,d,silver);
    slab(-57,-708,z,28,4,d,dark);
  }
  // Hinges, stone joints and frosted cap reveals, outside the clear gate span.
  for(const z of [-1320,-910]){
    for(const y of [22,64,106,148,190])slab(-104,g+y,z,3,2,19,stone);
    for(const y of [38,167]){
      slab(-106,g+y,z,5,18,8,dark);
      slab(-109,g+y,z,3,10,5,brass);
    }
    slab(-94,g+210,z,31,5,30,stone);
    slab(-94,g+217,z,21,2,21,brass);
    slab(-94,g+225,z,19,3,19,0xffdfac,'lens');
  }
  // Red edge paint and jointed grey stone returns along the existing tile slab.
  for(let x=250;x+60<=2536;x+=60){
    slab(x+30,g+19,2119,59,17,8,x%120===10?0x89857c:0x928e86);
    slab(x+30,g+27,2119,59,3,9,0xb83830);
    if(fine)slab(x+29,g+29,2107,56,1,3,0x8c837b);
  }
  // Tree crown penumbra, denser on the sunlit side of the two existing trunks.
  for(const [x,z] of [[279,-2360],[581,-2410]]){
    for(let i=0;i<(fine?10:5);i++){
      const a=i*2.4;
      kit.blob('trim',x+Math.cos(a)*194,g+550+i*31,z+Math.sin(a)*136,
        78,61,75,[0x304e35,0x577546,0x75874b][i%3]);
    }
  }
  for(const p of EYE.poles){
    const [x,z]=t.worldToPlan(p.x,p.z),y=g+100*(ground(p.x,p.z)-t.altitude);
    for(const h of [46,105,318,602])slab(x,y+h,z,15,5,15,dark);
    slab(x-6,y+81,z,4,31,9,stone);
    slab(x-9,y+85,z,2,9,8,0xeab74d);
    if(fine)for(const h of [71,95])slab(x-9,y+h,z,2,2,3,silver);
  }
  // Flush grate surrounds and iron slots at existing curb inlets.
  for(const [x,z] of EYE.inlets){
    const [u,v]=t.planToWorld(x,z),y=g+100*(ground(u,v)-t.altitude)+EYE.roadLift;
    for(const d of [-16,16])slab(x,y+3,z+d,62,2,3,stone);
    if(fine)for(let i=-25;i<=25;i+=5)slab(x+i,y+3,z,2,2,28,dark);
  }
  return kit;
}

export function addJinhuDetail(group,context){
  const {THREE:T,ground,transform:t}=context;
  if(!ground||!t.worldToPlan||!T.LOD)return;
  const touch=globalThis.navigator?.maxTouchPoints>1;
  const lod=new T.LOD(),near=new T.Group();
  lod.name='金湖路 ｜ 近景';
  lod.position.set(550,t.gradeCm+200,550);
  near.position.copy(lod.position).negate();
  const meshes=buildMeshes(T,near,jinhuLayout(context,!touch),{
    trim:{color:0xffffff},lens:{color:0xffffff,emissive:0xffc486}
  });
  for(const m of meshes){
    m.receiveShadow=true;
    if(m.name==='detail lens')duskEmissive(m,m.material,.04,1.4);
    else {
      const material=m.material;
      m.onBeforeRender=()=>material.color.setScalar(1-.22*WET.value);
    }
  }
  // The world root uses scene centimetres. Only fine trim drops out; retain the full silhouettes.
  lod.addLevel(near,0);
  lod.addLevel(new T.Group(),touch?4600:6500,.12);
  group.add(lod);
}
