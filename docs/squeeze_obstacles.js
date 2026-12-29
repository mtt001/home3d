export function segmentBox(o,d,b,max=1){
  let lo=0,hi=max;
  for(const k of ['x','y','z']){
    if(Math.abs(d[k])<1e-9){if(o[k]<b.min[k]||o[k]>b.max[k])return Infinity;continue;}
    const a=(b.min[k]-o[k])/d[k],c=(b.max[k]-o[k])/d[k];
    lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));
    if(lo>hi)return Infinity;
  }
  return lo;
}
export function nearCover(eye,aim,boxes,tan,aspect){
