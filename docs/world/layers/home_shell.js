import {buildLowerFloors} from '../../lower_floors.js';
import {buildTower} from '../../tower.js';
import {buildFacade,filterTower} from './home_facade.js';

// Geometry is authored in plan centimetres. Mount it in the metre world.
export function homeShellLayer({isTowerMode=()=>false}={}){
  return {
    id:'home-shell',
    region:({transform:t})=>{
      const a=t.planToWorld(-100,-1350),b=t.planToWorld(2550,1750);
      return [{key:'home',bounds:[a[0],a[1],b[0],b[1]]}];
    },minDist:0,maxDist:Infinity,
    build(context){
      const {THREE:T,transform:t}=context;
      const group=new T.Group(),[x,z]=t.planToWorld(0,0);
      group.position.set(x,t.altitude-t.gradeCm/100,z);
      group.scale.setScalar(.01);
      const tower=buildTower(T,group,0,0);
      const towerPatch=filterTower(T,tower);
      towerPatch.set(true);
      const facade=buildFacade(T);group.add(facade);
      const far=new T.Group();group.add(far);
      let scene=null,hook=null,previous=null,external=null,patch=null,stone=[],farTinted=false;
      function restore(){
        if(patch){patch.dispose();patch=null;external=null;}
        for(const s of stone){
          s.mat.color.copy(s.color);s.mat.onBeforeCompile=s.compile;s.mat.needsUpdate=true;
        }
        stone=[];
      }
      // The existing 大樓 button owns a separate tower outside the world root.
      // Patch only while the world is visible, before Three traverses the scene.
      function sync(){
        let visible=true;
        for(let p=group;p;p=p.parent)if(!p.visible)visible=false;
        const active=visible&&isTowerMode();
        const original=active&&scene.children.find(o=>o.name===tower.name);
        if(patch&&external!==original)restore();
        if(original&&!patch){
          const gable=original.children.find(o=>o.isMesh&&!o.isInstancedMesh&&o.position.y===2540);
          if(gable){
            external=original;
            patch=filterTower(T,original,1142-gable.position.x,-115-gable.position.z);
            patch.set(true);
          }
        }
        // Decide from the scene copy in the same render, including the frame
        // where an outdoor journey hides it independently of camera distance.
        const base=scene.children.find(o=>o.name==='4C lower floors');
        far.visible=visible&&!context.journeyInterior&&!!base?.userData.useWorldBase;
        if(far.visible&&!far.userData.built){
          const lower=buildLowerFloors(T,far,0,0);
          lower.userData.setExterior(true);
          far.updateMatrixWorld(true);
          far.userData.built=true;
        }
        if(visible&&(!stone.length||(far.userData.built&&!farTinted))){
          const seen=new Set(stone.map(s=>s.mat));
          const tint=o=>{
            const m=o.material;
            if(!m||seen.has(m)||m.color?.getHex()!==0xb9a9a8)return;
            seen.add(m);stone.push({mat:m,color:m.color.clone(),compile:m.onBeforeCompile});
            const compile=m.onBeforeCompile;
            m.color.setHex(0xa69a90);
            m.onBeforeCompile=shader=>{
              compile.call(m,shader);
              shader.fragmentShader=shader.fragmentShader.replace('vec2(10.0, 5.0)','vec2(85.0, 42.0)');
            };
            m.needsUpdate=true;
          };
          base?.traverse(tint);far.traverse(tint);farTinted=!!far.userData.built;
        }
        if(!visible&&stone.length){
          for(const s of stone){
            s.mat.color.copy(s.color);s.mat.onBeforeCompile=s.compile;s.mat.needsUpdate=true;
          }
          stone=[];farTinted=false;
        }
        // The apartment and core supply the interior geometry during a
        // fourth-floor walk. Exterior skins otherwise cross the camera.
        // The camera policy is computed once, by the scene base, before rendering.
        const upperShown=isTowerMode()||!!context.journeyActive||!!base?.userData.solidExterior;
        tower.visible=upperShown&&!isTowerMode()&&!context.journeyInterior&&!context.homeOverview;
        facade.visible=visible&&!context.journeyInterior&&!context.homeOverview&&(!isTowerMode()||!!original?.visible);
        facade.userData.setSectionMode(!upperShown);
        facade.userData.setTowerMode(upperShown&&!context.journeyInterior);
      }
      function attach(){
        if(scene)return;
        let p=group;while(p.parent)p=p.parent;
        if(!p.isScene)return;
        scene=p;previous=scene.onBeforeRender;
        hook=function(...args){sync();previous?.apply(this,args);};
        scene.onBeforeRender=hook;
      }
      // Attach on insertion, not on the next 200 ms streaming tick.
      group.addEventListener('added',attach);
      group.userData.setDetail=()=>{
        attach();
        if(scene)sync();
      };
      group.userData.release=()=>{
        group.removeEventListener('added',attach);
        restore();towerPatch.dispose();
        if(scene?.onBeforeRender===hook)scene.onBeforeRender=previous;
      };
      group.userData.setDetail();
      return group;
    },
    dispose(group){
      group.userData.release?.();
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
