// He carries the two full dishes to the feeding place, squats and sets them down (owner 12/27).
// `pose.carry`: still walking there. The dishes ride on his hands, level, until they are on the floor.
import { CARRY, HAND, servedDish, trayHands } from './kitchen_dogmeal.js';
import { serveLow, servePlaced, SERVE_STOW } from './life_brew_schedule.js';
import { setDishFill } from './kitchen_static.js';

// Where they stand on the floor, his frame: the places the dogs' bowls were served (right, forward).
export const PLACES=[[-13,38],[14,38]];

export function createServe(T,{base,left,right,root}){
  const dishes=[0,1].map(()=>servedDish(T));
  base.add(...dishes.map(d=>d.group));
  let pose=null,tray=null,close=.12;
  const frame={hands:[new T.Quaternion(),new T.Quaternion()],weight:1,close,grasp(){},restore(){}};
  const turn=new T.Quaternion(),to=new T.Vector3(),floor=new T.Vector3();
  function prepare(t,points,arms,weight,life){
    pose=life;
    tray??=trayHands(T,root,arms);
    const low=serveLow(life),placed=servePlaced(life);
    for(const i of [0,1]){
      const [x,f]=PLACES[i];
      const down=[x,f-HAND.back,HAND.under+.4];
      // Forward first, then down, so the dishes clear his knees.
      const k=low,out=Math.min(1,low*1.6);
      const held=[CARRY[i][0]+(down[0]-CARRY[i][0])*out,CARRY[i][1]+(down[1]-CARRY[i][1])*out,CARRY[i][2]+(down[2]-CARRY[i][2])*k];
      // Once they stand, the hands draw back and hang at his sides.
      const free=[i?24:-24,4,82];
      const away=life.carry&&life.stow==null?0:life.stow!=null?Math.max(0,Math.min(1,(life.stow/SERVE_STOW-.55)/.45)):
        Math.max(0,Math.min(1,(t-10.9)/1.3));
      const e=away*away*(3-2*away);
      points[i]=held.map((v,n)=>v+(free[n]-v)*e);
      points[i][1]-=7*placed*(1-e);points[i][0]+=(i?4:-4)*placed*(1-e);
    }
  }
  const grip=i=>()=>{
    if(!pose||!tray||servePlaced(pose)>=1)return undefined;
    root.getWorldQuaternion(turn);
    frame.hands[i].copy(turn).multiply(tray[i]);
    frame.weight=1-servePlaced(pose);
    return frame;
  };
  function update(){
    if(!pose)return;
    setDishFill('bowlA',false,false);setDishFill('bowlB',false,false);
    const placed=servePlaced(pose),meal=pose.dining;
    // Leaving the scene they go: never shrinking or sinking.
    const seen=Math.max(0,Math.min(1,pose.weight??1));
    dishes.forEach((dish,i)=>{
      const wrist=(i?right:left).position;
      to.copy(wrist).sub(base.position);to.z-=HAND.back;to.y+=HAND.under;
      const [x,f]=PLACES[i];
      dish.group.position.copy(to).lerp(floor.set(x,-root.position.y,-f),placed);
      dish.fill((meal?.remaining?.[i]??1)*(1-(meal?.eaten[i]??0)));
      dish.fade(placed>=1?seen:1);
    });
  }
  update.prepare=prepare;
  update.panGrip=grip(0);update.spatulaGrip=grip(1);
  return update;
}
