// Build sidewalk tops, kerbs, dropped kerbs and zebra markings.
// A local triangle index lets paws and route markings follow the rendered surface.
export function buildPavement(world,batch,ground,nearest,finished=()=>{}){
  const tiles=new Map(),roads=new Map(world.roads.map(r=>[r.id,r]));
  const key=(i,j)=>i*10000+j;
  const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  function register(a,b,c){
    const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2];
    const det=dx*ez-dz*ex;
    if(Math.abs(det)<1e-8)return;
    const tri={a,dx,dz,ex,ez,det,dy:b[1]-a[1],ey:c[1]-a[1]};
    const x=[a[0],b[0],c[0]],z=[a[2],b[2],c[2]];
    for(let i=Math.floor(Math.min(...x)/8);i<=Math.floor(Math.max(...x)/8);i++)
      for(let j=Math.floor(Math.min(...z)/8);j<=Math.floor(Math.max(...z)/8);j++){
        const k=key(i,j);
        if(!tiles.has(k))tiles.set(k,[]);
        tiles.get(k).push(tri);
      }
  }
  function top(a,b,c,d,color){
    batch.quad(a,b,c,d,color);
    register(a,b,c);register(a,c,d);
  }
  function height(x,z){
    const candidates=tiles.get(key(Math.floor(x/8),Math.floor(z/8)));
    if(!candidates)return -Infinity;
    let y=-Infinity;
    for(const t of candidates){
      const dx=x-t.a[0],dz=z-t.a[2];
      const u=(dx*t.ez-dz*t.ex)/t.det,v=(dz*t.dx-dx*t.dz)/t.det;
      if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)y=Math.max(y,t.a[1]+t.dy*u+t.ey*v);
    }
    return y;
  }
  const ramps=world.crosswalks.filter(c=>Math.hypot(c.p[1][0]-c.p[0][0],c.p[1][1]-c.p[0][1])>12);
  for(const sw of world.sidewalks){
    const road=roads.get(sw.road_id);
    const at=(i,t,s)=>{
      const p=mix(sw.p[i],sw.p[i+1],t),q=mix(road.p[i],road.p[i+1],t);
      const f=s/(road.w/2+1);
      return [p[0]+(p[0]-q[0])*f,p[1]+(p[1]-q[1])*f];
    };
    const offset=(p,y)=>[p[0],p[1]-y,p[2]];
    for(const [index,[i,start,end]] of sw.spans.entries()){
      const prev=sw.spans[index-1],next=sw.spans[index+1];
      const cutA=start>0||!prev||prev[0]!==i-1||prev[2]!==1;
      const cutB=end<1||!next||next[0]!==i+1||next[1]!==0;
      const a=sw.p[i],b=sw.p[i+1];
      const len=Math.hypot(a[0]-b[0],a[1]-b[1])*(end-start);
      const n=Math.max(1,Math.ceil(len/.85));
      function row(k){
        const t=start+(end-start)*k/n;
        const [x,z]=at(i,t,0);
        const ramp=Math.min(1,cutA?k*len/n:1,cutB?(n-k)*len/n:1,
          ...ramps.map(c=>Math.max(0,nearest(x,z,...c.p)[0]-1.45)));
        return [-1,-.83,0,1].map(s=>{
          const [X,Z]=at(i,t,s);
          const base=road.br?ground(...road.p[i])*(1-t)+ground(...road.p[i+1])*t+.14:ground(X,Z)+.11;
          return [X,base+sw.rise*ramp,Z];
        });
      }
      let A=row(0),laid=0;
      // The kerb's two side faces: two rows share one piece where their top edges are in line (to 1.5 cm).
      const held={0:null,3:null};
      const face=(a,b)=>batch.quad(a,b,offset(b,.26),offset(a,.26),0xaaa294);
      const inLine=(a,m,b)=>{
        const d=b.map((v,n)=>v-a[n]),t=m.reduce((s,v,n)=>s+(v-a[n])*d[n],0)/(d.reduce((s,v)=>s+v*v,0)||1);
        return Math.hypot(...m.map((v,n)=>v-a[n]-d[n]*t))<.015;
      };
      for(let k=1;k<=n;k++){
        const B=row(k);
        for(let j=0;j<3;j++)
          top(A[j],B[j],B[j+1],A[j+1],j===0?0xf4efe0:(k%2?0xd5cbb8:0xded5c4));
        // A concrete gutter along the foot of the kerb, just proud of the carriageway (ground + .11).
        // One piece for every two slab rows: it is narrow and nearly straight.
        if(!road.br&&(k-laid===2||k===n)){
          const edge=(k0,s)=>{const t=start+(end-start)*k0/n,[X,Z]=at(i,t,s);return [X,ground(X,Z)+.125,Z];};
          batch.quad(edge(laid,-1.3),edge(k,-1.3),edge(k,-1),edge(laid,-1),0x8f8a80);
          laid=k;
        }
        for(const j of [0,3]){
          const h=held[j];
          if(h&&inLine(h[0],h[1],B[j])){face(h[0],B[j]);held[j]=null;}
          else{if(h)face(...h);held[j]=[A[j],B[j]];}
        }
        A=B;
      }
      for(const j of [0,3])if(held[j])face(...held[j]);
    }
  }
  // Wide asphalt triangles interpolate across DEM creases. Drape paint
  // onto the rendered road and kerb, ignoring elevated bridge decks.
  const road=world.roadPositions;
  if(world.crosswalks.length&&road){
    for(let i=0;i<road.length;i+=9)register(road.slice(i,i+3),road.slice(i+3,i+6),road.slice(i+6,i+9));
  }
  const paint=road?batch.quad.bind(batch):top;
  for(const {p:[a,b],w} of world.crosswalks){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const point=(t,s)=>{
      const x=a[0]+dx*t-dz*s/len,z=a[1]+dz*t+dx*s/len;
      const y=ground(x,z),surface=road?height(x,z):-Infinity;
      return [x,surface<y+.45?Math.max(y+.165,surface+.018):y+.165,z];
    };
    const n=Math.ceil(len/.84);
    for(let i=0;i<n;i++)for(let j=0;j<4;j++){
      const u=(i+.2)/n,v=(i+.8)/n,l=w*(j/4-.5),h=l+w/4;
      paint(point(u,l),point(v,l),point(v,h),point(u,h),0xfffdf1);
    }
  }
  finished(batch.finish({polygonOffset:true,polygonOffsetFactor:-1.2,polygonOffsetUnits:-5}));
  return height;
}
