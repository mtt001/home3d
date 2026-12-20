// Geometric sun, NOAA solar calculator equations. UTC Julian centuries avoid
// locale-dependent midnight and double-counting Taipei's eight-hour offset.
export function solarPosition(date,latitude=25.08,longitude=121.60){
  const r=Math.PI/180,t=(+date/86400000+2440587.5-2451545)/36525;
  const L=(280.46646+t*(36000.76983+.0003032*t))%360*r;
  const m=(357.52911+t*(35999.05029-.0001537*t))*r;
  const e=.016708634-t*(.000042037+.0000001267*t);
  const c=Math.sin(m)*(1.914602-t*(.004817+.000014*t))+Math.sin(2*m)*(.019993-.000101*t)+.000289*Math.sin(3*m);
  const omega=(125.04-1934.136*t)*r;
  const lambda=L+(c-.00569-.00478*Math.sin(omega))*r;
  const tilt=(23+(26+(21.448-t*(46.815+t*(.00059-.001813*t)))/60)/60+.00256*Math.cos(omega))*r;
  const decl=Math.asin(Math.sin(tilt)*Math.sin(lambda)),y=Math.tan(tilt/2)**2;
  const eq=4/r*(y*Math.sin(2*L)-2*e*Math.sin(m)+4*e*y*Math.sin(m)*Math.cos(2*L)-.5*y*y*Math.sin(4*L)-1.25*e*e*Math.sin(2*m));
  const h=((+date%86400000/60000+eq)/4+longitude-180)*r,lat=latitude*r;
  const elevation=Math.asin(Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(h))/r;
  const azimuth=(180+Math.atan2(Math.sin(h),Math.cos(h)*Math.sin(lat)-Math.tan(decl)*Math.cos(lat))/r)%360;
  return {azimuth,elevation};
}
export function taipei(date){
  const iso=new Date(+date+8*3600000).toISOString();
  return {day:iso.slice(0,10),minute:Number(iso.slice(11,13))*60+Number(iso.slice(14,16))};
}
export function lighting(date,weather,skyView=.65,north=0,origin){
  const {azimuth,elevation}=solarPosition(date,origin?.lat,origin?.lon);
  const a=(azimuth+north)*Math.PI/180,h=elevation*Math.PI/180;
  const height=Math.max(0,Math.sin(h)),day=Math.min(1,Math.max(0,(elevation+6)/16));
  const [dni,dhi]=({sunny:[860,108],cloudy:[400,205],overcast:[45,160],rain:[5,82]})[weather]??[weather?.dni??570,weather?.dhi??145];
  return {azimuth,elevation,vector:[Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h)],
    direct:height>0?Math.min(2.4,dni/470)*Math.min(1,height*7):0,
    ambient:.19+day*(.32+Math.min(1.7,dhi/134)*skyView),day};
}

// Axis-aligned exterior apertures. Use the adjacent room polygon to disambiguate
// the return windows on the bay (both lie west of the apartment centre).
function contains(points,x,z){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside;
  }
  return inside;
}
export function apertures(model){
  return model.openings.filter(o=>o.sill>0&&o.top>o.sill).map(o=>{
    const x=(o.x0+o.x1)/2,z=(o.y0+o.y1)/2,vertical=o.x0===o.x1;
    const dx=vertical?1:0,dz=1-dx;
    const rooms=model.rooms.filter(r=>contains(r.points,x+dx*12,z+dz*12));
    const sign=rooms.length?-1:1;
    return {...o,x,z,nx:dx*sign,nz:dz*sign,width:Math.hypot(o.x1-o.x0,o.y1-o.y0)};
  });
}
