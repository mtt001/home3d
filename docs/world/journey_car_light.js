import {DUSK,eased,duskEmissive} from './layers/dusk.js';

// Lift car ceiling lamp (the car body lives in building_core, so the lamp follows the owner's
// height while the party is at or in the car). Warm panel + a small point light: the emissive
// follows the shared DUSK fade, and the base level keeps the car bright in the morning too.
export const CAR_LIGHT={morning:5200,dusk:9000,distance:420};
export function createCarLight(T,root,cx,cy){
  const geometry=new T.BoxGeometry(1,1,1);
  const material=new T.MeshLambertMaterial({color:0xfff1d6,emissive:0xffd9a0,emissiveIntensity:1.6});
  const panel=new T.Mesh(geometry,material);
  panel.name='lift car lamp';panel.scale.set(70,1.2,40);panel.visible=false;root.add(panel);
  duskEmissive(panel,material,1.6,3.6);
  // Always present (intensity 0 when away) so the light count never changes and nothing recompiles.
  const light=new T.PointLight(0xffd9a0,0,CAR_LIGHT.distance,2);light.name='lift car light';root.add(light);
  return {panel,light,
    update([x,y,z]){
      // Car footprint (plus the doorway); the car ceiling sits 240 cm above its floor.
      const px=x+cx,pz=z+cy;
      const near=px>1100&&px<1330&&pz>288&&pz<396&&y>=-1020&&y<=0;
      panel.visible=near;
      if(!near){light.intensity=0;return;}
      panel.position.set(1247-cx,y+236,342-cy);
      light.position.set(1247-cx,y+205,342-cy);
      light.intensity=CAR_LIGHT.morning+(CAR_LIGHT.dusk-CAR_LIGHT.morning)*eased(DUSK.value);
    },
    dispose(){root.remove(panel,light);geometry.dispose();material.dispose();}};
}
