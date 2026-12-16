// Stairwell (梯間) enclosure of the 明湖經典 core, 1F-4F plus the 4F roof cap and parapet.
// Plan centimetres, X east, Z south, Y up. Dimensions follow CORE (P1-30 p10: 梯間 394 wide, walls 15);
// the north window width (150 = 122+150+122 dimension string) is from the drawing, window heights, the
// parapet height are estimates (推估). The fire door sits in the existing stairDoor frame of building_core_detail (x 960-1040, z 212).
export const E_WINDOW=Object.freeze([10,130,160,270]); // z0,z1,sill,head (推估)
const WALL=15,SILL=90,HEAD=220,DOOR=[960,1100],DOOR_H=212,Z1=217,ZD=207,PARAPET=90,SLAB=14;
// Returns boxes {group,kind,floor,side,x0,x1,y0,y1,z0,z1}. `group` ('<floor>-<side>') fades as one piece.
export function stairwellEnclosure(CORE,coreFlights){
  const out=[],S=CORE.stair,hs=CORE.floorHeights;
  const add=(floor,side,kind,x0,x1,y0,y1,z0,z1)=>{
    if(x1<=x0||y1<=y0||z1<=z0)return;
    out.push({group:floor+'-'+side,kind,floor,side,x0,x1,y0,y1,z0,z1});
  };
  const strip=(floor,side,x0,x1,y0,y1,z0,z1,win)=>{
    // A wall run with one optional window opening [a,b] along x (axis 'x') or z (axis 'z').
    if(!win){add(floor,side,'wall',x0,x1,y0,y1,z0,z1);return;}
    const [axis,a,b,s,h]=win;
    if(axis==='x'){
      add(floor,side,'wall',x0,a,y0,y1,z0,z1);add(floor,side,'wall',b,x1,y0,y1,z0,z1);
      add(floor,side,'wall',a,b,y0,y0+s,z0,z1);add(floor,side,'wall',a,b,y0+h,y1,z0,z1);
      add(floor,side,'glass',a,b,y0+s,y0+h,(z0+z1)/2-2,(z0+z1)/2+2);
    }else{
      add(floor,side,'wall',x0,x1,y0,y1,z0,a);add(floor,side,'wall',x0,x1,y0,y1,b,z1);
      add(floor,side,'wall',x0,x1,y0,y0+s,a,b);add(floor,side,'wall',x0,x1,y0+h,y1,a,b);
      add(floor,side,'glass',(x0+x1)/2-2,(x0+x1)/2+2,y0+s,y0+h,a,b);
    }
  };
  for(let f=0;f<4;f++){
    const y=hs[f],top=hs[f+1]??y+300,t=CORE.stair1F,wx=[CORE.centerX-75,CORE.centerX+75];
    if(f===0){
      // 1F: the strip opens west onto the 門廳; walls close its east edge and its north end.
      // East window (推估): the north end is the building face / entrance hall.
      strip(f,'E',t.x1-WALL,t.x1,y,top,CORE.entrance.north,S.endZ,['z',-250,-130,SILL,HEAD]);
      strip(f,'N',CORE.entrance.doorX1,t.x1-WALL,y,top,CORE.entrance.north,CORE.entrance.north+WALL);
      continue;
    }
    strip(f,'W',CORE.west,CORE.west+WALL,y,top,CORE.north,Z1);
    // 2F/3F: a second window on the half landing (east wall), as in the stairwell photos.
    strip(f,'E',S.x1,CORE.east,y,top,CORE.north,S.endZ,f<3?['z',E_WINDOW[0],E_WINDOW[1],E_WINDOW[2],E_WINDOW[3]]:undefined);
    strip(f,'N',CORE.west+WALL,CORE.east-WALL,y,top,CORE.north,CORE.north+WALL,['x',wx[0],wx[1],SILL,HEAD]); // corners belong to the W/E strips
    // Open doorway to the lift lobby (廊): 140 cm opening with a lintel; the lift shaft closes the east part.
    // Glazed lattice panel between the opening and the lift shaft: only the sill strip and the head stay solid.
    add(f,'S','wall',DOOR[1],CORE.lift.x0,y,y+25,ZD,Z1);add(f,'S','wall',DOOR[1],CORE.lift.x0,y+205,top,ZD,Z1);
    add(f,'S','wall',DOOR[0],DOOR[1],y+DOOR_H,top,ZD,Z1);
  }
  // Roof cap and parapet above 4F.
  const y4=hs[3]+300;
  add(3,'R','wall',CORE.west,CORE.east,y4,y4+SLAB,CORE.north,Z1);
  const p=10,py=y4+SLAB;
  add(3,'R','wall',CORE.west,CORE.east,py,py+PARAPET,CORE.north,CORE.north+p);
  add(3,'R','wall',CORE.west,CORE.east,py,py+PARAPET,Z1-p,Z1);
  add(3,'R','wall',CORE.west,CORE.west+p,py,py+PARAPET,CORE.north+p,Z1-p);
  add(3,'R','wall',CORE.east-p,CORE.east,py,py+PARAPET,CORE.north+p,Z1-p);
  return out;
}
export const STAIRWELL_FOOTPRINT=Object.freeze({x0:945,x1:1339,z0:-340,z1:212});
// Two instanced meshes (walls with a per-instance fade, glass): 2 draw calls.
export function buildStairwell(T,parent,CORE,coreFlights,cx=0,cz=0,{transparent=true}={}){
  const boxes=stairwellEnclosure(CORE,coreFlights);
  const group=new T.Group();group.name='梯間外牆';parent.add(group);
  const walls=boxes.filter(b=>b.kind==='wall'),glass=boxes.filter(b=>b.kind==='glass');
  const dummy=new T.Object3D();
  const build=(list,material,name)=>{
    const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,Math.max(1,list.length));
    list.forEach((b,i)=>{
      dummy.position.set((b.x0+b.x1)/2-cx,(b.y0+b.y1)/2,(b.z0+b.z1)/2-cz);
      dummy.scale.set(b.x1-b.x0,b.y1-b.y0,b.z1-b.z0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    });
    mesh.count=list.length;mesh.instanceMatrix.needsUpdate=true;mesh.name=name;group.add(mesh);return mesh;
  };
  const wallMat=new T.MeshLambertMaterial({color:0xffffff,emissive:0x2c2a27,transparent:true,opacity:transparent?.3:1,side:T.DoubleSide});
  // Procedural white 20 cm ceramic tiles with grey grout and a thin brown accent band (no texture, no extra draw call).
  wallMat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float aFade; varying float vFade; varying vec3 vTilePos; varying vec3 vTileN;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFade=aFade;\nvec4 tp=vec4(position,1.0);\n#ifdef USE_INSTANCING\ntp=instanceMatrix*tp;\n#endif\nvTilePos=tp.xyz; vTileN=normal;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFade; varying vec3 vTilePos; varying vec3 vTileN;')
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec2 tuv=abs(vTileN.x)>0.5?vec2(vTilePos.z,vTilePos.y):vec2(vTilePos.x,vTilePos.y);
      if(abs(vTileN.y)>0.5)tuv=vTilePos.xz;
      vec2 cell=abs(fract(tuv/20.0)-0.5);
      float tj=1.0-smoothstep(0.455,0.485,max(cell.x,cell.y));
      float yr=vTilePos.y<-600.0?vTilePos.y+1020.0:mod(vTilePos.y+600.0,300.0);
      float band=step(112.0,yr)*step(yr,119.0);
      vec3 tile=vec3(0.95,0.93,0.90);
      tile=mix(tile,vec3(0.48,0.35,0.29),band*step(abs(vTileN.y),0.5));
      diffuseColor.rgb*=mix(vec3(0.55,0.54,0.52),tile,tj);`)
      .replace('#include <dithering_fragment>','gl_FragColor.a*=vFade;\n#include <dithering_fragment>');
  };
  wallMat.customProgramCacheKey=()=>'stairwell-fade-tiles-v2';
  const wallMesh=build(walls,wallMat,'梯間外牆 walls');
  const fade=new T.InstancedBufferAttribute(new Float32Array(Math.max(1,walls.length)).fill(1),1);
  fade.setUsage(T.DynamicDrawUsage);wallMesh.geometry.setAttribute('aFade',fade);
  const glassMat=new T.MeshLambertMaterial({color:0x9fd3f5,transparent:true,opacity:.3,depthWrite:false});
  const glassMesh=glass.length?build(glass,glassMat,'梯間外牆 glass'):null;
  const members=new Map();walls.forEach((b,i)=>{if(!members.has(b.group))members.set(b.group,[]);members.get(b.group).push(i);});
  const ray=new T.Raycaster(),dir=new T.Vector3(),from=new T.Vector3(),local=new T.Vector3();
  const F=STAIRWELL_FOOTPRINT;
  let translucent=transparent,journeyAt=-Infinity,lastCast=-Infinity,faded=new Set(),camInside=false;
  const apply=()=>{
    const solid=!translucent||camInside;
    wallMat.opacity=solid?1:.3;wallMat.depthWrite=solid&&!faded.size;
    glassMat.opacity=solid?.18:.3;
  };
  const write=set=>{
    faded=set;fade.array.fill(1);
    for(const g of set)for(const i of members.get(g)||[])fade.array[i]=.25;
    fade.needsUpdate=true;apply();
  };
  // Walls turn solid while the camera is inside the stairwell, and release the fade shortly after the journey stops calling.
  wallMesh.onBeforeRender=(renderer,scene,camera)=>{
    camera.getWorldPosition(from);group.worldToLocal(local.copy(from));
    const x=local.x+cx,z=local.z+cz,inside=x>F.x0&&x<F.x1&&z>F.z0&&z<F.z1&&local.y>CORE.floorHeights[0]-10&&local.y<CORE.floorHeights[3]+330;
    const stale=faded.size&&performance.now()-journeyAt>400;
    if(inside!==camInside||stale){camInside=inside;if(stale)write(new Set());else apply();}
  };
  wallMesh.frustumCulled=false;
  function update(camera,targets,now=performance.now()){
    journeyAt=now;
    if(now-lastCast<80)return;
    lastCast=now;
    camera.getWorldPosition(from);
    const hit=new Set();
    for(const point of targets){
      dir.copy(point).sub(from);const d=dir.length();if(d<35)continue;
      ray.set(from,dir.normalize());ray.near=2;ray.far=d-22;
      for(const h of ray.intersectObject(wallMesh,false))if(h.instanceId!==undefined)hit.add(walls[h.instanceId].group);
    }
    const same=hit.size===faded.size&&[...hit].every(g=>faded.has(g));
    if(!same)write(hit);
  }
  return {group,boxes,wallMesh,glassMesh,update,
    setTransparent(on){translucent=!!on;apply();},
    get fadedGroups(){return [...faded];}};
}
