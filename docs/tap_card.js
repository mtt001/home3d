// The small card beside a tapped person, dog or thing (P1-03): at most five large buttons,
// placed by the finger but never over his face. Pure choices and placing; home_menu draws it.
export const MAX_CARD=5;

/** [label, kind, arg] for the thing that was tapped. `furniture` lists the activity keys of a piece. */
export function cardActions(item,{furniture=[],labels={},tvOn=false,windowOpen=false,holding=false}={}){
  if(item.owner)return [['看電視','life','tv'],['喝咖啡','life','coffee'],['看書','life','read'],['運動','panel','exercise'],['更多活動','panel','life']];
  if(item.category==='dog')return [holding?['放下','care','putdown']:['抱起','care','hold'],['摸摸頭','dog','pet'],['叫過來','dog','call'],['丟球','dog','fetch'],['更多','panel','dogs']];
  if(item.category==='tv')return [['看電視','life','tv'],[tvOn?'關電視':'開電視','tvPower']];
  if(item.category==='window')return [[windowOpen?'關窗':'開窗看外面','window']];
  const keys=furniture.includes('fridge')||furniture.includes('coffee')&&!furniture.includes('read')?[...furniture,'drink']:furniture;
  const list=keys.slice(0,MAX_CARD-1).map(key=>[labels[key]||key,'life',key]);
  return [...list,['查看家具','inspect']];
}

const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
export const boxAt=(left,top,{width,height})=>({left,top,right:left+width,bottom:top+height});

/** Where the card goes: beside the finger, inside `area`, clear of `face` (all in the same pixels). */
export function placeCard(point,size,area,face=null,gap=28){
  const fit=(left,top)=>boxAt(Math.max(area.left,Math.min(area.right-size.width,left)),
    Math.max(area.top,Math.min(area.bottom-size.height,top)),size);
  const middle=point.y-size.height/2,centre=point.x-size.width/2;
  const spots=[fit(point.x+gap,middle),fit(point.x-gap-size.width,middle),fit(centre,point.y+gap),fit(centre,point.y-gap-size.height)];
  if(face)spots.push(fit(face.right+gap,middle),fit(face.left-gap-size.width,middle),fit(centre,face.bottom+8),
    fit(area.left,middle),fit(area.right-size.width,middle));
  if(!face)return spots[0];
  return spots.find(b=>!overlap(b,face))||spots.sort((a,b)=>overlap(a,face)-overlap(b,face))[0];
}
export const covers=(a,b)=>!!a&&!!b&&overlap(a,b)>0;
