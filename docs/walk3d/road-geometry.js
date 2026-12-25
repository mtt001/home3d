// Emit a beam into the current untextured detail batch.
const up=([x,y,z],dy)=>[x,y+dy,z];
export function emitBeam(details,a,b,width,height,color){
  const dx=b[0]-a[0],dz=b[2]-a[2],s=width/(2*Math.hypot(dx,dz)||1);
  const edge=(p,k)=>[p[0]-dz*s*k,p[1],p[2]+dx*s*k];
  const q=[edge(a,1),edge(b,1),edge(b,-1),edge(a,-1)];
  details.quad(...q,color);
  q.forEach((p,i)=>{
    const n=q[(i+1)%4];
    details.quad(p,n,up(n,-height),up(p,-height),color);
  });
}

export function buildRoadGeometry(world,{streets,paths,surfaces,ground,beam}){
  for(const rd of world.roads){
    const steps=rd.k==='steps', arch=rd.n==='錦帶橋',bridge=rd.br||arch||rd.n==='九曲橋';
    const width=arch?3:rd.w;
    const paving=rd.w<4?paths:streets;
    const color=rd.w>=9?0x63686c:rd.w>=4?0x858989:0xc1ab86;
    for(let i=1;i<rd.p.length;i++){
      const a=rd.p[i-1],b=rd.p[i],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
      if(!L)continue;
      const at=(t,s=0)=>[a[0]+dx*t-dz*s/L,a[1]+dz*t+dx*s/L];
      const n=Math.ceil(L/(steps ? .38 : bridge ? .85 : 1.25));
      const deck=t=>ground(...a)*(1-t)+ground(...b)*t+.14+
        (arch?5.2*Math.sin(Math.PI*t):bridge&&rd.w<4?1.05:0);
      const stair=k=>Math.max(ground(...at(k/n)),ground(...at((k+1)/n)))+.14;
      if(bridge||steps)surfaces.push({a,b,width,y:bridge?deck:t=>stair(Math.min(n-1,Math.floor(t*n)))});
      const point=(t,s,y)=>{
        const [x,z]=at(t,s);
        return [x,y??ground(x,z)+(rd.w<4 ? .065:.11),z];
      };
      // Cover the wedge between adjacent ribbon segments at a street corner.
      if(!bridge&&!steps && (i>1||rd.joint)){
        const center=point(0,0);
        for(let j=0;j<12;j++){
          const rim=f=>{
            const x=a[0]+width*.5*Math.cos(f*Math.PI/6),z=a[1]+width*.5*Math.sin(f*Math.PI/6);
            return [x,ground(x,z)+(rd.w<4 ? .06:.105),z];
          };
          paving.tri(center,rim(j),rim(j+1),color);
        }
      }
      const lanes=Math.ceil(width/1.4);
      for(let k=0;k<n;k++){
        const t=k/n,u=(k+1)/n;
        if(bridge||steps){
          const y=bridge?deck(t):stair(k),Y=bridge?deck(u):y;
          const A=point(t,0,y),B=point(u,0,Y);
          beam(A,B,width,arch ? .52:bridge ? .28:.42,steps?(k%2?0xb09b81:0xc8b89e):arch?0xcb412c:0xa77651);
          // Walking down, the risers face away from the lens: a dark front edge is what separates one tread from the next.
          // Level stretches of a stepped path get no edge: a line without a drop reads as a stripe.
          if(steps&&Math.abs(ground(...at(u))-ground(...at(t)))>.02){
            const low=stair(Math.min(n-1,k+1))<=stair(Math.max(0,k-1))?u:t, back=low===u?Math.max(t,u-.07/L):Math.min(u,t+.07/L);
            beam(point(back,0,y+.008),point(low,0,y+.008),width,.02,0x6f604d);
          }
          if(bridge)for(const side of [-1,1]){
            const s=side*(width/2-.08),p=point(t,s,y),q=point(u,s,Y);
            const red=arch?0xb7261e:0x784931;
            for(const rise of [.48,1.04])beam(up(p,rise),up(q,rise),.105,.105,red);
            if(k%2===0||k===n-1){
              beam(up(p,1.12),up(point(t+.14/L,s,y),1.12),.15,arch?1.5:2.8,red);
            }
            if(arch){
              const low=f=>15.25+4.55*Math.sqrt(Math.max(0,1-(2*f-1)**2));
              beam(point(t,s,low(t)),point(u,s,low(u)),.32,.44,red);
              if(k%2===0)beam(p,point(t+.14/L,s,y),.2,Math.max(.2,y-low(t)),red);
            }
          }
        }else{
          for(let j=0;j<lanes;j++){
            const s=width*(j/lanes-.5),v=s+width/lanes;
            // Refine just the cells where a DEM crease would pierce the asphalt.
            const A=point(t,s),B=point(u,s),C=point(u,v),D=point(t,v);
            const mid=(t+u)/2,across=(s+v)/2,M=point(mid,across);
            if(M[1]>(A[1]+C[1])/2+.07){
              const E=point(mid,s),F=point(u,across),H=point(t,across),I=point(mid,v);
              paving.quad(A,E,M,H,color);paving.quad(E,B,F,M,color);
              paving.quad(M,F,C,I,color);paving.quad(H,M,I,D,color);
            }else paving.quad(A,B,C,D,color);
          }
          if(rd.w>=9&&k%6<3){
            const line=(f,s)=>up(point(f,s),.035);
            paving.quad(line(t,-.07),line(u,-.07),line(u,.07),line(t,.07),0xffdb80);
          }
        }
      }
    }
  }
}
