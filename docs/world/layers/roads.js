import {buildRoadGeometry,emitBeam} from '../../walk3d/road-geometry.js';
import {disposeGeometry} from '../world.js';
import {pavementLayer} from './pavement.js';

// Partition contiguous road segments into spatial batches before generating meshes.
function roadTiles(roads){
  const tiles=new Map(), size=250;
  for(const road of roads){
    let part=null,previous='';
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],key=Math.floor((a[0]+b[0])/2/size)+','+Math.floor((a[1]+b[1])/2/size);
      if(key!==previous){
        if(!tiles.has(key))tiles.set(key,{key,roads:[],bounds:[Infinity,Infinity,-Infinity,-Infinity]});
        part={...road,p:[a]};tiles.get(key).roads.push(part);previous=key;
      }
      part.p.push(b);
      const bounds=tiles.get(key).bounds,pad=road.w/2+1;
      for(const [x,z] of [a,b]){
        bounds[0]=Math.min(bounds[0],x-pad);bounds[1]=Math.min(bounds[1],z-pad);
        bounds[2]=Math.max(bounds[2],x+pad);bounds[3]=Math.max(bounds[3],z+pad);
      }
    }
  }
  return [...tiles.values()];
}

export function roadsLayer(){
  let tiles=null;
  const pavement=pavementLayer();
  function regions(context){
    if(tiles)return tiles;
    const map=new Map(roadTiles(context.data.roads).map(t=>[t.key,t]));
    for(const walk of pavement.region(context)){
      let tile=map.get(walk.key);
      if(!tile){tile={key:walk.key,roads:[],bounds:[...walk.bounds]};map.set(walk.key,tile);}
      else for(let i=0;i<4;i++)tile.bounds[i]=i<2?Math.min(tile.bounds[i],walk.bounds[i]):Math.max(tile.bounds[i],walk.bounds[i]);
      tile.pavement=walk;
    }
    return tiles=[...map.values()];
  }
  return {
    id:'roads',region:regions,minDist:0,maxDist:520,
    build(context,tile){
      const {THREE:T,ground,roadMaterial}=context;
      const positions=[],colors=[],palette=new Map();
      function vertex(p,c){
        if(!palette.has(c))palette.set(c,new T.Color(c));
        const color=palette.get(c);
        positions.push(...p);colors.push(color.r,color.g,color.b);
      }
      const batch={
        tri(a,b,c,col){for(const p of [a,b,c])vertex(p,col);},
        quad(a,b,c,d,col){for(const p of [a,b,c,a,c,d])vertex(p,col);}
      };
      buildRoadGeometry({roads:tile.roads},{streets:batch,paths:batch,surfaces:[],ground,
        beam:(a,b,w,h,c)=>emitBeam(batch,a,b,w,h,c)});
      const walk=tile.pavement?pavement.build(context,tile.pavement):null;
      if(!positions.length)return walk;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.computeVertexNormals();
      const road=new T.Mesh(geo,roadMaterial);
      if(walk)road.add(walk);
      return road;
    },
    dispose:disposeGeometry
  };
}
