import {CORE} from '../../building_core.js';
import {duskDrive} from './dusk.js';

// Exterior details in plan centimetres. Unmeasured dimensions and repeated
// upper-floor arrangements are estimates (推估).
// Coordinates transcribed from model.json openings for 4C.
const openings4C=[
  ['客廳臨街窗',659.2,-7.3,907.4,-7.3,90,220],
  ['臥室1凸窗',82,-73.5,244,-73.5,78,220],
  ['和室窗（推估）',440,-7.5,560,-7.5,90,210],
  ['浴廁窗',59.5,369,59.5,453,168,242],
  ['凸窗西側窗',74.5,-66,74.5,0,78,220],
  ['凸窗東側窗',251.5,-66,251.5,0,78,220]
];
// Exterior limits from the 4A/4B outlines in floor4_units.json.
const units4={westBay:[-75,861,1071],southBay:[82,244,1432],
  southB:1366,southA:1322,northA:[1339,1715,400,480]};
// 4F finished floor is y = 0 and its ceiling 300 in plan cm.
export const UPPER_Y=299;
export function facadeLayout(model) {
  const boxes=[], windows=[];
  let windowMode=false,outerSkin=false,onlyTower=false;
  function box(finish,x0,x1,y0,y1,z0,z1,estimated=true) {
    if(x1>x0&&y1>y0&&z1>z0)
      boxes.push({finish,lo:[x0,y0,z0],hi:[x1,y1,z1],estimated,mode:onlyTower||(windowMode&&(finish==='glass'||finish==='frame'))?'tower':'all'});
  }
  // Local u follows the wall, v points outward. Wall pieces stop at openings.
  function elevation(axis,plane,sign,a,b,y,h,openings,finish='tile') {
    const part=(mat,u0,u1,v0,v1,y0,y1,est=true)=>{
      const p=plane+sign*v0,q=plane+sign*v1;
      if(axis==='x')box(mat,Math.min(p,q),Math.max(p,q),y0,y1,u0,u1,est);
      else box(mat,u0,u1,y0,y1,Math.min(p,q),Math.max(p,q),est);
    };
    const sorted=openings.filter(o=>o.a>=a&&o.b<=b).sort((l,r)=>l.a-r.a);
    let cursor=a;
    for(const o of sorted) {
      if(o.a<cursor)continue;
      part(finish,cursor,o.a,outerSkin?-6:-8,outerSkin?10:8,y,y+h);
      if(o.void){cursor=o.b;continue;}
      part(finish,o.a,o.b,outerSkin?-6:-8,outerSkin?10:8,y,y+o.sill);
      part(finish,o.a,o.b,outerSkin?-6:-8,outerSkin?10:8,y+o.top,y+h);
      const l=o.a,r=o.b,bot=y+o.sill,top=y+o.top;
      // Glazing and frames sit in the opening, clear of the interior wall.
      part('glass',l+3,r-3,1,2,bot+3,top-3,o.estimated);
      for(const u of [l,r-4])part('frame',u,u+4,2,9,bot,top,o.estimated);
      for(const v of [bot,top-4])part('frame',l+4,r-4,2,9,v,v+4,o.estimated);
      const n=Math.max(2,Math.round((r-l)/80));
      for(let i=1;i<n;i++){
        const u=l+(r-l)*i/n;
        part('frame',u-2,u+2,2,8,bot+4,top-4,o.estimated);
      }
      part('frame',l+4,r-4,2,8,top-(top-bot)/3-2,top-(top-bot)/3+2,o.estimated);
      // Slim iron guards on alternate non-balcony bays above the 4C ceiling.
      if(y>=UPPER_Y && o.awning && !o.balcony && (Math.round(y/300)+Math.round(l/100))%2===0){
        for(let u=l+14;u<r-6;u+=19)part('rail',u,u+2,12,15,bot,top);
        for(const v of [bot+24,top-24])part('rail',l,r,12,15,v,v+3);
      }
      part('band',l-5,r+5,-2,17,bot-5,bot,o.estimated);
      if(o.awning) {
        part('band',l-10,r+10,6,65,top+7,top+13);
        for(const u of [l+5,r-9])part('frame',u,u+4,8,40,top-3,top+7);
      }
      if(o.balcony) {
        // Deck at finished floor height, with 105 cm guards on three sides.
        part('band',l-12,r+12,6,105,y-12,y);
        part('rail',l-9,r+9,96,100,y+101,y+105);
        if(y>=UPPER_Y){
          part('frame',l-11,r+11,94,102,y+105,y+109);
          part('rail',l-9,r+9,96,100,y+83,y+86);
        }
        part('rail',l-9,r+9,96,100,y+12,y+16);
        for(let u=l-9;u<=r+6;u+=17)part('rail',u,u+3,96,100,y,y+101);
        for(const u of [l-9,r+6]) {
          part('rail',u,u+3,8,96,y+101,y+105);
          part('rail',u,u+3,8,96,y+12,y+16);
          for(let v=14;v<96;v+=20)part('rail',u,u+3,v,v+3,y,y+101);
        }
      }
      windows.push({axis,plane,a:l,b:r,sill:o.sill,top:o.top,estimated:o.estimated});
      cursor=r;
    }
    part(finish,cursor,b,outerSkin?-6:-8,outerSkin?10:8,y,y+h);
  }
  const guess=(a,b,balcony=false)=>({a,b,sill:90,top:220,awning:true,balcony,estimated:true});
  const win=(a,b,sill,top)=>({a,b,sill,top,estimated:false});
  const measured=model ? (model.openings||[]).filter(o=>o.type==='window') :
    openings4C.map(([name,x0,y0,x1,y1,sill,top])=>({name,x0,y0,x1,y1,sill,top}));
  // The 4C street windows follow model.json. The bathroom is recessed
  // behind the rear balcony; the three bay faces retain their own planes.
  const named=name=>{
    const o=measured.find(w=>w.name===name);
    if(!o)throw Error('Missing window '+name);
    return o;
  };
  const living=named('客廳臨街窗'),washitsu=named('和室窗（推估）');
  const bay=named('臥室1凸窗'),west=named('凸窗西側窗'),east=named('凸窗東側窗');
  const bath=named('浴廁窗');
  for(let f=0;f<6;f++){
    const y=CORE.floorHeights[3]+f*300;
    const estimated=o=>({...o,estimated:f!==0||o.estimated});
    const north=[{a:74.5,b:251.5,void:true},
      estimated({...win(washitsu.x0,washitsu.x1,washitsu.sill,washitsu.top),estimated:true,awning:true}),
      estimated({...win(living.x0,living.x1,living.sill,living.top),awning:true})];
    windowMode=f===0;outerSkin=f===0;
    elevation('z',-7.5,-1,0,630,y,300,north.slice(0,2));
    elevation('z',living.y0,-1,630,945,y,300,north.slice(2));
    elevation('z',bay.y0,-1,bay.x0,bay.x1,y,300,[estimated(win(bay.x0,bay.x1,bay.sill,bay.top))]);
    for(const [o,s] of [[west,-1],[east,1]])
      elevation('x',o.x0,s,Math.min(o.y0,o.y1),Math.max(o.y0,o.y1),y,300,[estimated(win(Math.min(o.y0,o.y1),Math.max(o.y0,o.y1),o.sill,o.top))]);
    // The bathroom and kitchen open onto the recessed rear balcony.
    // The kitchen doorway has a clear 75 x 205 cm opening.
    elevation('x',59.5,-1,287.5,683,y,300,[
      estimated(win(bath.y0,bath.y1,bath.sill,bath.top)),
      {a:545,b:620,void:true}
    ]);
    box('tile',49.5,65.5,y+205,y+300,545,620);
    windowMode=false;outerSkin=false;
    // The existing 4C model supplies the low outer wall and end return
    // indoors. Its exposed skin sits outside that wall.
    box('band',-91,67,y-14,y,295,683);
    box('tile',-91,-90,y,y+110,295,683);
    onlyTower=f===0;
    box('tile',-90,-75,y,y+110,295,683);
    onlyTower=false;
    box('tile',-90,-7.5,y,y+110,287.5,295);
    box('glass',-81,-10,y+113,y+243,291,292);
    for(const x of [-85,-45,-10])box('frame',x,x+4,y+110,y+247,289,295);
    for(const h of [110,243])box('frame',-85,-6,y+h,y+h+4,289,295);
    box('glass',-84,-83,y+113,y+243,298,680);
    for(const z of [295,388,485,581,679])
      box('frame',-87,-81,y+110,y+247,z,z+4);
    for(const h of [110,243])box('frame',-87,-81,y+h,y+h+4,299,679);
    onlyTower=f===0;
    box('tile',-90,67,y,y+300,683,698);
    onlyTower=false;
    if(f===0)elevation('x',-7.5,-1,0,295,y,300,[]);
    else elevation('x',0,-1,0,295,y,300,[guess(120,235)]);
    if(f===0){
      const [x,z0,z1]=units4.westBay;
      elevation('x',0,-1,683,z0,y,300,[guess(730,850,true)]);
      elevation('x',x,-1,z0,z1,y,300,[guess(z0+20,z1-20)]);
      elevation('z',z0,-1,x,0,y,300,[]);
      elevation('z',z1,1,x,0,y,300,[]);
      elevation('x',0,-1,z1,units4.southB,y,300,[guess(1120,1280,true)]);
      const [l,r,z]=units4.southBay;
      elevation('z',units4.southB,1,0,l,y,300,[guess(12,68)]);
      elevation('z',z,1,l,r,y,300,[guess(l+10,r-10)]);
      elevation('x',l,-1,units4.southB,z,y,300,[]);
      elevation('x',r,1,units4.southB,z,y,300,[]);
      elevation('z',units4.southB,1,r,945,y,300,[guess(350,600,true),guess(650,900)]);
      elevation('z',units4.southA,1,945,2042,y,300,[guess(970,1210),guess(1395,1635,true),guess(1690,1980)]);
      box('band',-83,0,y-14,y,z0,z1);
      box('band',l,r,y-14,y,units4.southB,z);
      const [n0,n1,nz,ez]=units4.northA;
      box('band',n0,n1,y-14,y,nz,420);
      elevation('z',nz,-1,n0,n1,y,300,[guess(1400,1590,true)]);
      elevation('x',n1,1,nz,ez,y,300,[]);
      elevation('z',ez,-1,n1,2042,y,300,[guess(1760,1990)]);
      elevation('x',2042,1,ez,units4.southA,y,300,[guess(540,710),guess(790,980,true),guess(1110,1300,true)]);
      // Open roof terraces beyond the 4A/4B outlines.
      box('band',0,2042,y,y+10,1510,1520);
      box('tile',0,2042,y+10,y+95,1510,1520);
      box('tile',2032,2042,y,y+95,units4.southA,1510);
      box('tile',0,10,y,y+95,units4.southB,1510);
      box('tile',1715,2042,y,y+95,420,430);
      box('tile',2032,2042,y,y+95,430,480);
      box('band',1715,2042,y-14,y,420,480);
    }else{
      elevation('x',0,-1,683,1510,y,300,[guess(730,875,true),guess(1050,1200),guess(1320,1460)]);
      elevation('z',420,-1,CORE.east,2042,y,300,[guess(1400,1590,true),guess(1700,1950)]);
      elevation('x',2042,1,420,1510,y,300,[guess(500,680),guess(790,980,true),guess(1110,1300,true)]);
      elevation('z',1510,1,0,2042,y,300,[guess(45,300),guess(350,610,true),guess(660,900,true),
        guess(970,1210),guess(1395,1635,true),guess(1690,1980)]);
    }
    box('band',-10,2049,y+4,y+18,1510,1528);
    box('band',-28,-8,y+4,y+18,0,287.5);
    box('band',-101,-90,y+4,y+18,295,683);
    if(f===0){
      box('band',-28,-8,y+4,y+18,683,861);
      box('band',-103,-90,y+4,y+18,861,1071);
      box('band',-28,-8,y+4,y+18,1071,1366);
    }else box('band',-28,-8,y+4,y+18,683,1510);
    box('band',2040,2058,y+4,y+18,420,1510);
    if(f===0){
      box('band',1339,1715,y+4,y+18,390,402);
      box('band',1715,2042,y+4,y+18,410,422);
      box('band',1715,2042,y+4,y+18,470,482);
    }else box('band',1339,2042,y+4,y+18,410,422);
  }
  // The original shaft's south wall crosses the 4F landing. Leave its
  // entrance open at 4F and retain the wall above the landing.
  box('tile',CORE.west,CORE.east,300,2540,685,715);
  // Extend the existing roof coping into a parapet. Roof plant is estimated.
  for(const [a,b,z,s] of [[0,1339,0,-1],[1339,2042,420,-1],[0,2042,1510,1]]){
    box('tile',a,b,1824,1880,z-9,z+9);
    box('band',a-2,b+2,1880,1887,z-12,z+12);
  }
  for(const [x,a,b] of [[0,0,1510],[2042,420,1510],[1339,0,420]]){
    box('tile',x-9,x+9,1824,1880,a+9,b-9);
    box('band',x-12,x+12,1880,1887,a+12,b-12);
  }
  box('tile',1530,1800,1788,2015,720,930);
  box('band',1524,1806,2015,2027,714,936);
  box('frame',1570,1650,1790,1990,712,720);
  // Louvered machine-room vent on the south wall.
  box('rail',1665,1765,1850,1955,930,936);
  for(let h=1855;h<1950;h+=10)box('frame',1669,1761,h,h+4,936,941);
  box('band',1400,1510,1788,1820,980,1200);
  box('band',1560,1670,1788,1820,980,1200);
  // North canopy is part of the 1F lobby.
  return {boxes,windows};
}

export function buildFacade(T,model) {
  const {boxes,windows}=facadeLayout(model);
  const group=new T.Group(),cube=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
  group.name='Home exterior';
  group.userData.windows=windows;
  // Everything above the 4F ceiling lives in `upper`: the 4F section view hides it.
  const upper=new T.Group();upper.name='Home exterior · above 4F';group.add(upper);
  group.userData.upper=upper;
  group.userData.setSectionMode=on=>{upper.visible=!on;};
  const towerWindows=new T.Group();group.add(towerWindows);
  const panes=[];
  group.userData.setTowerMode=on=>{
    towerWindows.visible=on;
    for(const m of panes){
      if(m.transparent===!on)continue;
      m.transparent=!on;m.depthWrite=on;m.opacity=on?1:m.userData.tint;
      m.needsUpdate=true;
    }
  };
  group.userData.setTowerMode(false);
  const colors={tile:0xc4aaa6,band:0x75443d,frame:0x92887f,rail:0x696361,
    glass:0x70878a,stone:0xa69a90};
  for(const mode of ['all','tower'])for(const [finish,color] of Object.entries(colors)){
    for(const high of [false,true]){
    const parts=boxes.filter(b=>b.finish===finish&&b.mode===mode&&(b.lo[1]>=UPPER_Y)===high);
    if(!parts.length)continue;
    const material=new T.MeshLambertMaterial({color,...(finish==='glass'?
      {transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide}:{})});
    if(finish==='tile'||finish==='stone'){
      // Coordinate-local joints stay stable when the world origin moves.
      material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vHomePos; varying vec3 vHomeNormal;')
          .replace('#include <begin_vertex>','#include <begin_vertex>\nvec4 hp = vec4(position,1.0);\n#ifdef USE_INSTANCING\nhp = instanceMatrix * hp;\n#endif\nvHomePos = hp.xyz; vHomeNormal = normal;');
        const size=finish==='tile'?'vec2(20.0, 10.0)':'vec2(85.0, 42.0)';
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vHomePos; varying vec3 vHomeNormal;')
          .replace('#include <color_fragment>',`#include <color_fragment>
            vec2 uvh = abs(vHomeNormal.x) > 0.5 ? vHomePos.zy : vHomePos.xy;
            vec2 cell = fract(uvh / ${size});
            vec2 aa = min(fwidth(uvh / ${size}),vec2(0.5));
            vec2 joint = smoothstep(vec2(0.0),max(aa,vec2(0.025)),min(cell,1.0-cell));
            diffuseColor.rgb *= mix(0.78,1.0,min(joint.x,joint.y));`);
      };
      material.customProgramCacheKey=()=> 'home-finish-'+finish;
    }
    const mesh=new T.InstancedMesh(cube,material,parts.length);
    // Evening: warm interior light shows through the glazing (material only).
    if(finish==='glass'){
      panes.push(material);material.userData.tint=.32;
      material.emissive.setHex(0xffb766);
      duskDrive(mesh,e=>{
        material.emissiveIntensity=2.2*e;
        material.userData.tint=.32+.22*e;
        material.opacity=material.transparent?material.userData.tint:1;
      });
    }
    parts.forEach(({lo,hi},i)=>{
      dummy.position.set(...lo.map((v,k)=>(v+hi[k])/2));
      dummy.scale.set(...lo.map((v,k)=>hi[k]-v));dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;(high?upper:mode==='tower'?towerWindows:group).add(mesh);
    }
  }
  const tankGeo=new T.CylinderGeometry(1,1,1,16);
  const tankMat=new T.MeshLambertMaterial({color:0xa9afb2});
  const tanks=new T.InstancedMesh(tankGeo,tankMat,2);
  for(let i=0;i<2;i++){
    dummy.position.set(1455+i*160,1895,1090);dummy.scale.set(48,150,48);
    dummy.updateMatrix();tanks.setMatrixAt(i,dummy.matrix);
  }
  tanks.instanceMatrix.needsUpdate=true;upper.add(tanks);
  // Bands and caps meet the tank shells and sit on the roof plinths.
  const bands=new T.InstancedMesh(tankGeo,tankMat,8);
  let index=0;
  for(let i=0;i<2;i++)for(const [h,r,thickness] of
    [[1840,49,4],[1895,49,4],[1950,49,4],[1973,45,6]]){
    dummy.position.set(1455+i*160,h,1090);dummy.scale.set(r,thickness,r);
    dummy.updateMatrix();bands.setMatrixAt(index++,dummy.matrix);
  }
  bands.instanceMatrix.needsUpdate=true;upper.add(bands);
  return group;
}

// Keep the original stair tower and roof while removing its generic perimeter
// instances. The original meshes remain available for the non-environment view.
export function filterTower(T,tower,cx=0,cz=0) {
  const patches=[],matrix=new T.Matrix4(),pos=new T.Vector3(),scale=new T.Vector3(),rot=new T.Quaternion();
  for(const mesh of [...tower.children]){
    if(!mesh.isInstancedMesh)continue;
    const keep=[];
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);matrix.decompose(pos,rot,scale);
      pos.x+=cx;pos.z+=cz;
      const landingWall=Math.abs(pos.z-700)<1&&scale.y>2000&&scale.z===30;
      if(landingWall)continue;
      const shaft=scale.y>350 || (pos.z< -10&&pos.x>=930&&pos.x<=1360) ||
        ((Math.abs(pos.x-928)<12||Math.abs(pos.x-1356)<12)&&pos.z>=230&&pos.z<=370);
      if(pos.y>=1800||shaft)keep.push(matrix.clone());
    }
    const replacement=new T.InstancedMesh(mesh.geometry,mesh.material,keep.length);
    keep.forEach((m,i)=>replacement.setMatrixAt(i,m));
    replacement.instanceMatrix.needsUpdate=true;
    replacement.visible=false; tower.add(replacement);
    patches.push({mesh,replacement,visible:mesh.visible});
  }
  return {
    set(on){for(const p of patches){p.mesh.visible=on?false:p.visible;p.replacement.visible=on&&p.visible;}},
    dispose(){for(const p of patches){tower.remove(p.replacement);p.replacement.dispose();p.mesh.visible=p.visible;}}
  };
}
