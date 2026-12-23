// Room floors stop at the wall faces. Where a wall between two rooms turns see-through, the gap under
// it showed the street far below. These strips close it (owner 12/23). Plan centimetres.
const STEP=4;

export function slitStrips(M,roomAt){
  const out=[];
  for(const w of [...M.walls,...M.openings.filter(o=>o.type!=='pier')]){
    const dx=w.x1-w.x0, dy=w.y1-w.y0, L=Math.hypot(dx,dy);
    if(!(L>1))continue;
    const ux=dx/L, uy=dy/L, nx=-uy, ny=ux, half=w.t/2+1, reach=w.t/2+6;
    const room=(s,side)=>roomAt(w.x0+ux*s+nx*reach*side, w.y0+uy*s+ny*reach*side);
    // Runs along the wall with a room on both sides; each half takes that side's floor.
    let start=-1, a=-1, b=-1;
    const flush=end=>{
      if(start<0)return;
      // The ends reach into the corner squares; there is a floor or a wall there.
      const s0=start-half, s1=end+half;
      for(const [side,index] of [[1,a],[-1,b]])out.push({room:index,points:[[s0,0],[s1,0],[s1,side*half],[s0,side*half]]
        .map(([s,d])=>[w.x0+ux*s+nx*d, w.y0+uy*s+ny*d])});
      start=-1;
    };
    const count=Math.ceil(L/STEP);
    for(let i=0;i<count;i++){
      const s=(i+.5)*L/count, p=room(s,1), q=room(s,-1);
      if(p<0||q<0){flush(i*L/count);a=b=-1;continue;}
      if(p!==a||q!==b)flush(i*L/count);
      if(start<0){start=i*L/count;a=p;b=q;}
    }
    flush(L);
  }
  return out;
}
