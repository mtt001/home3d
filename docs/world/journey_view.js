// Coordinates are plan centimetres.
export function inJourneyCabin([x,y,z],type){
  return (type==='indoor-walk'||type?.startsWith('lift'))&&
    x>1157&&x<1320&&z>243&&z<351&&y>=-1020&&y<=0;
}
export function journeyCamera(position,heading,mode,type,trailPosition){
  const [x,y,z]=position,dx=Math.cos(heading),dz=Math.sin(heading);
  const target=[x,y+75,z];
  if(mode==='first')return {camera:[x+dx*8,y+160,z+dz*8],target:[x+dx*100,y+160,z+dz*100]};
  if(mode==='wide')return {camera:[x-dx*3000,y+4000,z-dz*3000],target};
  if(inJourneyCabin(position,type))
    return {camera:[1304,y+145,340],target:[1177,y+108,291]};
  if(type==='stairs'&&trailPosition){
    const [tx,ty,tz]=trailPosition;
    return {camera:[tx,ty+180,tz],target:[x,y+95,z]};
  }
  if(type==='outdoor-route')return {camera:[x-dx*330,y+175,z-dz*330],target};
  let cx=x-dx*360,cz=z-dz*360;
  if(y===0&&x>=660&&z<380){
    cx=Math.max(675,Math.min(920,cx));cz=Math.max(25,Math.min(350,cz));
    if(Math.hypot(cx-x,cz-z)<260){cx=Math.max(675,x-100);cz=Math.max(25,z-285);}
  }
  return {camera:[cx,y+250,cz],target};
}
