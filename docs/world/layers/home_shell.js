import {buildLowerFloors} from '../../lower_floors.js';
import {buildTower} from '../../tower.js';

// Geometry is authored in plan centimetres. Mount it in the metre world.
export function homeShellLayer({isTowerMode=()=>false}={}){
  return {
    id:'home-shell',
    region:({transform:t})=>{
      const a=t.planToWorld(-100,-1350),b=t.planToWorld(2550,1750);
      return [{key:'home',bounds:[a[0],a[1],b[0],b[1]]}];
    },minDist:0,maxDist:650,
    build({THREE:T,transform:t}){
      const group=new T.Group(),[x,z]=t.planToWorld(0,0);
      group.position.set(x,t.altitude-t.gradeCm/100,z);
      group.scale.setScalar(.01);
      const tower=buildTower(T,group,0,0);tower.visible=true;
      const far=new T.Group();group.add(far);
      group.userData.setDetail=(near)=>{
        tower.visible=!isTowerMode();
        far.visible=!near&&!isTowerMode();
        if(far.visible&&!far.userData.built){
          const lower=buildLowerFloors(T,far,0,0);
          lower.userData.setExterior(true);
          far.userData.built=true;
        }
      };
      group.userData.setDetail(true);
      return group;
    },
    dispose(group){
      const geometries=new Set(),materials=new Set();
      group.traverse(o=>{
        if(!o.isMesh)return;
        geometries.add(o.geometry);
        for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
      });
      geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    }
  };
}
