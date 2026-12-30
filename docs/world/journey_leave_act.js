// What his hands, the leads, the keys and the lens do in each act of journey_leave.js. Everything is a function of
// the walk's own time, so 暫停, scrubbing, 略過 and running it backwards all show the right state.
import {HOOKS,KEY_AT,doorHandle,leaveDoor,shoeAct,shoesOn} from './journey_leave.js';
import {slipperPair} from '../life_socks.js';

const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
// 0 → 1 over a..b, held, back to 0 over c..d.
export const hold=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
export const LEVER_UP_TO=.4;
const SLIPPERS=[918,515];
const RAIL_X=HOOKS[0]-4,RAIL_Y=112,SIDE=[-16,16];   // the two loops on dog_care.js's rail (瑪吉's, 莎拉's)

export function createLeaveActs({T,scene,party,cx,cy}){
  const v=new T.Vector3(),rest=new T.Vector3(),a=new T.Vector3();
  const keyGoal=new T.Vector3(),keyAt=new T.Vector3(KEY_AT[0]-cx,KEY_AT[1]+1,KEY_AT[2]-cy);
  const keyReach={side:'R',target:keyGoal,weight:0,style:'cup'};
  const keyPlay={bend:0,reaches:[keyReach]};
  let bundle=null,keys=null,dish=null,slippers=null;
  const at=(x,h,z)=>new T.Vector3(x-cx,h,z-cy);
  function build(){
    if(!keys){
      const metal=new T.MeshStandardMaterial({color:0xc9b26a,roughness:.35,metalness:.6});
      const tag=new T.MeshStandardMaterial({color:0x2f6f9f,roughness:.7});
      keys=new T.Group();keys.name='leave-keys';
      const add=(geo,m,x,y,z)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.raycast=()=>{};keys.add(o);return o;};
      add(new T.TorusGeometry(2.2,.3,6,16),metal,0,0,0).rotation.x=Math.PI/2;
      add(new T.BoxGeometry(5.5,.5,1.1),metal,4,0,-.8).rotation.y=.25;
      add(new T.BoxGeometry(5,.5,1.1),metal,3.6,0,1.4).rotation.y=-.35;
      add(new T.BoxGeometry(2.4,.7,4),tag,-3.8,0,0);
      dish=new T.Mesh(new T.CylinderGeometry(7,6,1.6,18),new T.MeshStandardMaterial({color:0x7a5236,roughness:.8}));
      dish.name='leave-key-dish';dish.position.copy(at(KEY_AT[0],105.8,KEY_AT[2]));dish.raycast=()=>{};
      party.add(keys,dish);
      // His slippers, left under the rail with the toes to the wall.
      slippers=slipperPair(T,party);slippers.position.copy(at(SLIPPERS[0],0,SLIPPERS[1]));slippers.rotation.y=-Math.PI/2;
    }
    if(bundle)return;
    // A copy of what hangs on the rail: dog_care.js empties its own while a walk is on. The walker may be built
    // before the rail is up, so look again until it is there (its root is a child of the scene: a cheap look).
    const root=scene.children.find(o=>o.name==='dog-care-props');
    const rail=root?.children.find(o=>Math.abs(o.position.z-(HOOKS[1]-cy))<1&&o.children.some(c=>c.isGroup));
    const hung=rail?.children.find(c=>c.isGroup);
    if(!hung)return;
    // The rail batches by material, including both leads in each batch.
    // Separate its triangles once so each hand carries only its own lead.
    bundle=[];
    for(const mesh of hung.children){
      const pos=mesh.geometry.attributes.position;
      for(let side=0;side<2;side++){
        const indices=[];
        for(let i=0;i<pos.count;i+=3){
          const z=pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2);
          if((z<0?0:1)===side)indices.push(i,i+1,i+2);
        }
        if(!indices.length)continue;
        const copy=mesh.clone();copy.geometry=mesh.geometry.clone();copy.geometry.setIndex(indices);
        // Bounds must describe this lead alone, including for contact probes.
        const geo=copy.geometry;
        for(const name of Object.keys(geo.attributes)){
          const attr=geo.attributes[name],data=new Float32Array(indices.length*attr.itemSize);
          for(let j=0;j<indices.length;j++)for(let k=0;k<attr.itemSize;k++)
            data[j*attr.itemSize+k]=attr.array[indices[j]*attr.itemSize+k];
          geo.setAttribute(name,new T.BufferAttribute(data,attr.itemSize));
        }
        geo.setIndex(null);geo.computeBoundingBox();geo.computeBoundingSphere();
        copy.name='leave-lead-'+side;copy.frustumCulled=false;party.add(copy);
        bundle.push({mesh:copy,side});
      }
    }
    hung.visible=false;
  }
  // Where on the rail a loop is held, in the scene.
  const loop=(out,side)=>out.set(RAIL_X-cx,RAIL_Y,HOOKS[1]+SIDE[side]-cy);

  return {
    prepare:()=>build(),
    /** Before the body is posed: hands for this moment. `owner` = scene x,z and yaw; null when not an act. */
    pose(segments,sample,{x,z,yaw}){
      const seg=segments[sample.segment],act=seg?.act,t=sample.t;
      const approachingStow=!act&&segments[sample.segment+1]?.act==='stow';
      const nextAct=segments[sample.segment+1]?.act;
      const approachingKeys=!act&&(nextAct==='keys'||nextAct==='keysBack');
      if((!act&&!approachingStow&&!approachingKeys)||act==='clip'||act==='release')return null;
      const fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw);
      const own=(forward,right,h)=>new T.Vector3(x+fx*forward+rx*right,h,z+fz*forward+rz*right);
      const reach=(side,target,weight,style='cup')=>({side,target,weight,style});
      let reaches=[],bend=0;
      if(act==='call'){
        const w=hold(t,0,.3,.75,1),pat=Math.sin(t*Math.PI*5);
        reaches=[reach('R',own(34+6*pat,16,78+4*pat),w)];
      }else if(act==='take'){
        const w=hold(t,.05,.42,.6,.95);
        reaches=[0,1].map(i=>reach(i?'R':'L',loop(new T.Vector3(),i),w,'grip'));
      }else if(act==='stow'||approachingStow){
        // The hands stay at the rail until the loops are on it; they come away afterwards, at their own pace.
        const w=approachingStow?smooth(t/.65):1;
        reaches=[0,1].map(i=>reach(i?'R':'L',loop(new T.Vector3(),i),w,'grip'));
      }else if(act==='keysBack'||act==='keys'||approachingKeys){
        const kind=approachingKeys?segments[sample.segment+1].act:act;
        let toDish,weight;
        if(approachingKeys){
          toDish=kind==='keysBack'?0:1;weight=smooth(t);
        }else if(kind==='keysBack'){
          toDish=smooth((t-.08)/.60);weight=1-smooth((t-.76)/.24);
        }else{
          toDish=1-smooth((t-.52)/.20);
          weight=Math.max(hold(t,.05,.4,.52,.68),hold(t,.52,.72,.8,1));
        }
        const goal=keyGoal.set(x+fx*2+rx*19,88,z+fz*2+rz*19).lerp(keyAt,toDish);
        keyReach.weight=weight;
        return weight>.001?keyPlay:null;
      }else if(act==='open'||act==='shut'||act==='enter'||act==='close'){
        const amount=leaveDoor(segments,sample),outer=act==='shut'||act==='enter';
        const [hx,hy,hz]=doorHandle(amount,outer?1:-1),h=at(hx,hy,hz);
        // He holds the lever only while the leaf is near shut: that is where this arm reaches it from where he
        // stands. Further open, the door swings on by itself.
        const near=smooth((LEVER_UP_TO-amount)/.12);
        const span=act==='open'?smooth(t/.22):act==='enter'?smooth(t/.22):1-smooth((t-.86)/.14);
        // The hand is laid over the lever from above. No bow: from a stride not yet settled, a bent trunk drops him.
        reaches=[reach('R',h,near*span,'clip')];
      }else if(act==='wait'){
        // 「等一下」: a palm held low towards them; it drops as he says go.
        // Only once he has turned away from the rail: reaching out before that puts his arm through it.
        reaches=[reach('L',own(36,-14,92),hold(t,.16,.4,.66,.85))];
      }
      reaches=reaches.filter(r=>r.weight>.001);
      return reaches.length||bend?{bend,reaches}:null;
    },
    /** After the body is posed: the leads and the keys ride in his palms. `palms` = [left,right] in the scene. */
    props(segments,sample,palms){
      build();
      const index=name=>segments.findIndex(s=>s.act===name);
      const i=sample.segment,t=sample.t,take=index('take'),clip=index('clip'),release=index('release'),stow=index('stow');
      for(const {mesh,side} of bundle??[]){
        let k=-1;                                   // -1 gone, 0 on the rail, 1 in his hand
        if(i<take)k=0;
        else if(i===take)k=smooth((t-.40)/.20);
        else if(i<clip||i===clip&&t<.3)k=1;
        else if(release>=0&&(i>release||i===release&&t>.75)){
          // The leads return to the rail before he reaches for the gear.
          k=stow<0||i<stow?1:i===stow?1-smooth((t-.30)/.55):0;
        }
        mesh.visible=k>=0;
        if(k<0)continue;
        loop(rest,side);
        v.copy(palms[side]).sub(rest).multiplyScalar(k);
        mesh.position.set(HOOKS[0]-cx+v.x,v.y,HOOKS[1]-cy+v.z);
      }
      const out=index('keys'),home=index('keysBack');
      let k=-1;
      if(out>=0){
        if(i<out)k=0;
        else if(i===out){k=t<.42?0:smooth((t-.42)/.1);if(t>.74)k=-1;}
        // Laid on the dish over a few frames: the palm holds them a little off where they lie.
        else if(i===home){k=t<.08?-1:1-smooth((t-.64)/.12);}
        else if(i>home)k=0;
      }
      keys.visible=k>=0;dish.visible=out>=0;
      slippers.visible=shoeAct(segments)>=0&&shoesOn(segments,sample);
      if(k>=0){
        rest.copy(at(KEY_AT[0],KEY_AT[1],KEY_AT[2]));
        keys.position.copy(rest).lerp(v.copy(palms[1]),k);
      }
    },
    hide(){for(const {mesh} of bundle??[])mesh.visible=false;if(keys){keys.visible=false;dish.visible=false;slippers.visible=false;}}
  };
}

// One steady shot from the dining side of the door, for everything done in the 玄關.
export const GEAR_VIEW={camera:[810,190,392],target:[909,140,503]};
export const LEAVE_VIEW={camera:[838,222,392],target:[915,70,562]};
// Pulling the door shut from outside: from the landing's south-east corner, as the walk films the landing.
export const LANDING_VIEW={camera:[1110,235,700],target:[975,75,575]};
// The change of footwear: cut in close over the keys (or, in the short version, the lever), feet out of the picture.
export const KEYS_VIEW={camera:[846,178,512],target:[905,116,578],cut:true};
export const LEVER_VIEW={camera:[872,188,628],target:[935,108,560],cut:true};
export function leaveView(segments,sample){
  const i=sample.segment;
  const at=name=>segments.findIndex(s=>s.act===name);
  const from=at('take'),out=segments.findIndex(s=>s.leaveEnd),back=at('enter')-1,home=segments.findIndex(s=>s.leaveHome);
  if(from<0||back<-1)return null;
  if(segments[i]?.gear||segments[i]?.gearView||segments[i]?.fixedLabel==='轉向鞋櫃')return GEAR_VIEW;
  if(segments[i]?.act==='shut')return LANDING_VIEW;
  if(from>=0&&(i===shoeAct(segments)||i===shoeAct(segments,true)))return /^keys/.test(segments[i].act)?KEYS_VIEW:LEVER_VIEW;
  // Only while he is indoors: out on the landing this shot would have the door wall over him.
  if(sample.position[0]>948)return null;
  if(i>=from-1&&i<=out||back>=0&&i>=back&&i<home)return LEAVE_VIEW;
  return null;
}
/** Laid over whatever the walk's own camera wants: eases into the 玄關 shot and out of it; snaps when scrubbing. */
export function createLeaveLens({seconds=.7}={}){
  let weight=0,last=null;
  return {
    reset(){weight=0;last=null;},
    step(eased,shot,{dt=0,snap=false}={}){
      // A close shot is a cut in and a cut out, never a move across his feet.
      if(shot?.cut||shot&&last?.cut)snap=true;
      if(shot)last=shot;
      const goal=shot?1:0,most=Math.max(0,dt)/seconds;
      weight=snap?goal:weight+Math.max(-most,Math.min(most,goal-weight));
      if(!last||weight<=0)return eased;
      const k=smooth(weight),to=(a,b)=>a.map((v,i)=>v+(b[i]-v)*k);
      return {...eased,camera:to(eased.camera,last.camera),target:to(eased.target,last.target)};
    }
  };
}
