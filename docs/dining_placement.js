// Plan cm. Preserve the survey and the original reference frame of shared links.
const placements = new Map([
  // Along the south wall (inside face y=683), between hutch and desk shelf.
  ['餐廳-2', ['painting',488,575,188,30,2,40,552,682,0]],
  ['餐廳-3', ['wallclock',488,575,166,30,4,19,587,681,0]],
  // Grip towards the gap between the shelf cart and chair. Include the grip
  // overhang and cross braces, which extend outside the nominal 52×88 box.
  ['餐廳-5', ['dogstroller',580,615,0,52,88,100,601,634,188*Math.PI/180]]
]);
export function placeDining(items,isLocked=()=>false){
  for(const item of items){
    const row=placements.get(item.id);
    if(!row || isLocked(item.id)) continue;
    const [category,x,y,elev,w,d,h,nx,ny,angle]=row;
    if(item.category!==category || item.x!==x || item.y!==y || (item.elev??0)!==elev ||
       item.w!==w || item.d!==d || item.h!==h || Math.abs((item.angle??0)-Math.PI/2)>.00001) continue;
    Object.assign(item,{x:nx,y:ny,angle});
  }
}
