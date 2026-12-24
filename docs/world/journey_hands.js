// Where his palms are this frame, without a new vector: the bones are looked up once.
const PALM=/^palm[._]?([lr])$/i,DOWN=.18,APART=22;

export function createPalms(T,root){
  const bones=[null,null],order=[];                       // [left,right]; order: as the skeleton lists them
  const held=[new T.Vector3(),new T.Vector3()],hands=[held[0],held[1]],frame={hands,held};
  const find=o=>{
    if(!o.isBone)return;
    const palm=PALM.exec(o.name);if(!palm)return;
    const side=palm[1]==='r'||palm[1]==='R'?1:0;
    if(!bones[side]){bones[side]=o;order.push(side);}
  };
  // held is [left,right]; hands keeps the skeleton's order (the umbrella takes the second).
  return function read(px,pz,floor,heading){
    if(order.length<2)root.traverse(find);
    if(order.length===2){
      for(let i=0;i<2;i++)bones[i].localToWorld(held[i].set(0,DOWN,0));
    }else{
      // Before the avatar is in: a hand's width either side of the path.
      const rx=-Math.sin(heading)*APART,rz=Math.cos(heading)*APART;
      held[0].set(px-rx,floor+100,pz-rz);held[1].set(px+rx,floor+100,pz+rz);
    }
    hands[0]=held[order[0]??0];hands[1]=held[order[1]??1];
    return frame;
  };
}
