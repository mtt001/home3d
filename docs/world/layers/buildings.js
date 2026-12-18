import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';
import * as shelterLib from '../shelter.js';
import {createBuildingStreetIndex,buildDetailedBuildings} from './buildings_detail.js';
import {inPolygon,segmentDistance} from './vegetation.js';
import {withInfill} from './neighbour_facades.js';

const indexes=new WeakMap(),trailIndexes=new WeakMap();
// Hiking trails: named 步道 ways plus unnamed forest paths and tracks.
export function isHikingTrail(r){
  return /步道/.test(r.n??'')||r.k==='path'||r.k==='track';
}
// OSM sometimes maps a stray footprint right on a forest trail (a 1.6 m
// "tower" on the 白鷺鷥山 climb). A building whose outline reaches the
// trail's own walking surface is bad data: drop it.
export function trailCorridor(roads,margin=0){
  const segs=[];
  for(const r of roads??[])if(isHikingTrail(r))for(let i=1;i<r.p.length;i++){
    const a=r.p[i-1],b=r.p[i],half=(r.w??2)/2+margin;
    segs.push({a,b,half,l:Math.min(a[0],b[0])-half,r:Math.max(a[0],b[0])+half,
      t:Math.min(a[1],b[1])-half,d:Math.max(a[1],b[1])+half});
  }
  return segs;
}
export function onTrail(b,segs){
  const xs=b.p.map(q=>q[0]),zs=b.p.map(q=>q[1]);
  const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...zs),d=Math.max(...zs);
  for(const s of segs){
    if(s.r<l||s.l>r||s.d<t||s.t>d)continue;
    if(inPolygon(s.a,b.p)||inPolygon(s.b,b.p))return true;
    for(let i=0;i<b.p.length;i++){
      const p=b.p[i],q=b.p[(i+1)%b.p.length];
      if(segmentDistance(p,s.a,s.b)<s.half||segmentDistance(s.a,p,q)<s.half||
        segmentDistance(s.b,p,q)<s.half||crosses(p,q,s.a,s.b))return true;
    }
  }
  return false;
}
function crosses(p,q,a,b){
  const o=(u,v,w)=>Math.sign((v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0]));
  return o(p,q,a)*o(p,q,b)<0&&o(a,b,p)*o(a,b,q)<0;
}
export function visibleBuildings(buildings,segs){
  return buildings.filter(b=>!isHomeBuilding(b)&&!onTrail(b,segs));
}
export function isHomeBuilding(b) {
  return b.osm_id==='480862188'||b.id==='building:480862188'||
    (b.p?.[0]?.[0]===-4.8&&b.p[0][1]===5.8);
}
export function buildingsLayer() {
  return {
    id:'buildings',region:streamRegions,minDist:0,maxDist:650,
    build(context,tile) {
      const T=context.THREE;
      let index=indexes.get(context);
      if(!index){index=createBuildingStreetIndex(context.data);indexes.set(context,index);}
      let trail=trailIndexes.get(context);
      if(!trail){trail=trailCorridor(context.data.roads);trailIndexes.set(context,trail);}
      return streamedTile(context,tile,data=>{
        const items=visibleBuildings(withInfill(data.buildings),trail);
        if(!items.length)return null;
        const group=new T.Group();
        const shelters=[];
        for(const mesh of buildDetailedBuildings(T,context.ground,items,index,shelters))group.add(mesh);
        if(shelters.length)group.userData.unregisterShelters=shelterLib.registerShelters?.(context,shelters);
        return group;
      },group=>{
        group.userData.unregisterShelters?.();
        group.traverse(mesh=>{
          if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}
        });
      });
    },
    dispose:disposeStreamedTile
  };
}
