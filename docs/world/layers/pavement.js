import {clipStaticBatch} from './clip_static.js';
import {buildPavement} from '../../walk3d/pedestrian.js';
import {disposeGeometry} from '../world.js';

// Split sidewalk spans into nearby batches while retaining their road indices.
export function pavementLayer(){
  let tiles,excluded;
  function regions({data,streetscapeCrossings}){
    if(tiles&&excluded===streetscapeCrossings)return tiles;
    excluded=streetscapeCrossings;
    const map=new Map(),size=250;
    function tile(points,pad=3){
      const x=points.reduce((n,p)=>n+p[0],0)/points.length,z=points.reduce((n,p)=>n+p[1],0)/points.length;
      const key=Math.floor(x/size)+','+Math.floor(z/size);
      if(!map.has(key))map.set(key,{key,sidewalks:[],crosswalks:[],bounds:[Infinity,Infinity,-Infinity,-Infinity]});
      const t=map.get(key);
      for(const [a,b] of points){
        t.bounds[0]=Math.min(t.bounds[0],a-pad);t.bounds[1]=Math.min(t.bounds[1],b-pad);
        t.bounds[2]=Math.max(t.bounds[2],a+pad);t.bounds[3]=Math.max(t.bounds[3],b+pad);
      }
      return t;
    }
    for(const sw of data.sidewalks){
      const parts=new Map();
      for(let span of sw.spans){
        // Derived offsets overshoot the crossing at the divided boulevard.
        // Stop both ramp ends at the corner instead of paving across traffic.
        if(sw.id==='sidewalk:23759366:1'&&span[0]===2)span=[2,.81,1];
        if(sw.id==='sidewalk:1323084279:1'&&span[0]===27)continue;
        const i=span[0],t=tile([sw.p[i],sw.p[i+1]]);
        if(!parts.has(t.key)){const part={...sw,spans:[]};parts.set(t.key,part);t.sidewalks.push(part);}
        parts.get(t.key).spans.push(span);
      }
    }
    for(const c of data.crosswalks){
      const t=tile(c.p);
      // Keep the original tile's crossing inputs for sidewalk ramps even when
      // streetscape owns the zebra geometry.
      if(excluded?.has(c.id)){
        (t.rampCrosswalks??=[...t.crosswalks]).push(c);
      }else{
        t.crosswalks.push(c);
        if(t.rampCrosswalks)t.rampCrosswalks.push(c);
      }
    }
    return tiles=[...map.values()];
  }
  const nearest=(x,z,a,b)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return [Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz),t];
  };
  return {id:'pavement',region:regions,minDist:0,maxDist:350,
    build({THREE:T,data,ground,roadMaterial},tile,roadPositions){
      const pos=[],colors=[],palette=new Map();
      const batch={finish:()=>[],quad(a,b,c,d,color){
        if(!palette.has(color))palette.set(color,new T.Color(color));
        const col=palette.get(color);
        for(const p of [a,b,c,a,c,d]){pos.push(...p);colors.push(col.r,col.g,col.b);}
      }};
      if(tile.rampCrosswalks){
        // Build sidewalks with the original ramp inputs, suppressing only
        // zebra quads. Emit the remaining road-owned crossings separately.
        const sidewalks={finish:batch.finish,quad(a,b,c,d,color){
          if(color!==0xfffdf1)batch.quad(a,b,c,d,color);
        }};
        buildPavement({roads:data.roads,sidewalks:tile.sidewalks,crosswalks:tile.rampCrosswalks},sidewalks,ground,nearest);
        buildPavement({roads:data.roads,sidewalks:[],crosswalks:tile.crosswalks,roadPositions},batch,ground,nearest);
      }else{
        buildPavement({roads:data.roads,sidewalks:tile.sidewalks,crosswalks:tile.crosswalks,roadPositions},batch,ground,nearest);
      }
      if(!pos.length)return null;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
      const mesh=new T.Mesh(g,roadMaterial);
      return clipStaticBatch?.(T,mesh)??mesh;
    },dispose:disposeGeometry};
}
