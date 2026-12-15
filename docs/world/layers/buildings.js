import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';
import {createBuildingStreetIndex,buildDetailedBuildings} from './buildings_detail.js';

const indexes=new WeakMap();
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
      return streamedTile(context,tile,data=>{
        const items=data.buildings.filter(b=>!isHomeBuilding(b));
        if(!items.length)return null;
        const group=new T.Group();
        for(const mesh of buildDetailedBuildings(T,context.ground,items,index))group.add(mesh);
        return group;
      },group=>{
        group.traverse(mesh=>{
          if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}
        });
      });
    },
    dispose:disposeStreamedTile
  };
}
