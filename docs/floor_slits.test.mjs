import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {slitStrips} from './floor_slits.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const inside=(pts,x,y)=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const[xi,yi]=pts[i],[xj,yj]=pts[j];
  if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;};
const roomAt=(x,y)=>M.rooms.findIndex(r=>inside(r.points,x,y));
const strips=slitStrips(M,roomAt);
const covered=(x,y)=>roomAt(x,y)>=0||strips.some(s=>inside(s.points,x,y));

test('no gap is left between two rooms, across any inner wall or opening',()=>{
  const open=[];
  for(const w of [...M.walls,...M.openings.filter(o=>o.type!=='pier')]){
    const dx=w.x1-w.x0,dy=w.y1-w.y0,L=Math.hypot(dx,dy),nx=-dy/L,ny=dx/L,reach=w.t/2+6;
    for(let s=3;s<L-3;s+=3){
      const x=w.x0+dx*s/L,y=w.y0+dy*s/L;
      if(roomAt(x+nx*reach,y+ny*reach)<0||roomAt(x-nx*reach,y-ny*reach)<0)continue;
      for(let d=-reach;d<=reach;d+=1.3)if(!covered(x+nx*d,y+ny*d))open.push([Math.round(x+nx*d),Math.round(y+ny*d)]);
    }
  }
  assert.deepEqual(open.slice(0,8),[]);
});

test('a strip never reaches outside the home',()=>{
  for(const s of strips){
    const [x,y]=s.points.reduce((a,p)=>[a[0]+p[0]/4,a[1]+p[1]/4],[0,0]);
    assert.ok(x>-90&&x<962&&y>-20&&y<692,`${x},${y}`);
  }
});
