import {createFacade,createBuildingBuilder} from '../../walk3d/building-geometry.js';
import {streamRegions,streamedTile,disposeStreamedTile} from './stream.js';

const facades=new WeakMap();

function acquireFacade(context) {
  let entry=facades.get(context);
  if(!entry){
    entry={texture:createFacade(context.THREE),refs:0};
    facades.set(context,entry);
  }
  entry.refs++;
  return entry.texture;
}

function releaseFacade(context) {
  const entry=facades.get(context);
  if(!--entry.refs){entry.texture.dispose();facades.delete(context);}
}

export function isHomeBuilding(b) {
  return b.osm_id==='480862188'||b.id==='building:480862188'||
    (b.p?.[0]?.[0]===-4.8&&b.p[0][1]===5.8);
}

export function buildingsLayer() {
  // Materials and facade are shared within a tile and released on eviction.
  return {
    id:'buildings',region:streamRegions,minDist:0,maxDist:650,
    build(context,tile) {
      const T=context.THREE;
      return streamedTile(context,tile,data=>{
        const items=data.buildings.filter(b=>!isHomeBuilding(b));
        if(!items.length)return null;
        const facade=acquireFacade(context),group=new T.Group();
        try{
          const build=createBuildingBuilder(T,context.ground,facade);
          for(const mesh of build(items))group.add(mesh);
        }catch(error){releaseFacade(context);throw error;}
        return group;
      },group=>{
        const materials=new Set();
        group.traverse(mesh=>{
          if(!mesh.isMesh)return;
          mesh.geometry.dispose();
          materials.add(mesh.material);
        });
        for(const material of materials)material.dispose();
        releaseFacade(context);
      });
    },
    dispose:disposeStreamedTile
  };
}
