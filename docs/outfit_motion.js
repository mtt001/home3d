// A stationary turn, used only at rest beside a wardrobe. Never owns navigation.
export function outfitMotion(){
  let t=-1,target=null;
  return (dt,{safe,rest,wanted,worn,point,furniture})=>{
    if(!safe){t=-1;return {turn:0,ready:false};}
    if(!rest){t=-1;return {turn:0,ready:true};}
    if(t>=0&&target!==wanted){t=-1;}
    if(t<0&&wanted!==worn&&rest&&furniture.some(f=>f.category==='wardrobe'&&Math.hypot(f.x-point.x,f.y-point.y)<=300)){
      t=0;target=wanted;
    }
    if(t<0)return {turn:0,ready:true};
    t+=Math.max(0,dt);
    const turn=2.4*Math.sin(Math.PI*Math.min(1,t/.9));
    const ready=t>=.45;
    if(t>=.9)t=-1;
    return {turn,ready};
  };
}
