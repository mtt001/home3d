// Consume centimetres from FPV's waypoint queue without skipping corners.
export function consumeRoute(point, route, distance) {
  let remaining=Math.max(0,distance);
  while(remaining>0&&route.length){
    const next=route[0],dx=next.x-point.x,dy=next.y-point.y,d=Math.hypot(dx,dy);
    if(d<=remaining+.01){point=route.shift();remaining-=d;}
    else{point={x:point.x+dx/d*remaining,y:point.y+dy/d*remaining};remaining=0;}
  }
  return point;
}
