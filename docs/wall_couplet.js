// The 2027 spring couplet 八方吉羊 on the plain white wall behind the sofa bed, between the tiled
// part and the Christmas tree (owner, 2026-12-24).
// A flat sheet with the owner's picture of it; not furniture, nothing is saved.
// The wall's face towards the room is x 945.2; the sheets hang just in front of it and look west.
export const WHITE_WALL={x:945.2,from:218,to:300};
export const COUPLET={x:944.4,y:263,w:33,h:88.4,mid:186,turn:-Math.PI/2};
// The New Year card with the three sheep, taped up under it.
export const CARD={x:944.4,y:263,w:24,h:17.8,mid:126.5,turn:-Math.PI/2};
export function installCouplet({T,scene,cx,cy,load,shown=()=>true,ceiling=()=>280,url='./assets/couplet_2027.webp'}){
  const hang=(at,file,name,cut)=>{
    // Never flash a blank rectangle on the wall during loading or a network failure.
    const texture=load?load(file):new T.Texture();
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
    const mesh=new T.Mesh(new T.PlaneGeometry(at.w,at.h),new T.MeshStandardMaterial({map:texture,roughness:.62,metalness:0,alphaTest:cut}));
    mesh.name=name;mesh.position.set(at.x-cx,at.mid,at.y-cy);mesh.rotation.y=at.turn||0;
    mesh.receiveShadow=true;mesh.raycast=()=>{};mesh.userData.excludeFromAR=true;scene.add(mesh);
    if(!load){
      mesh.visible=false;
      const loader=new T.TextureLoader();
      function fetchSheet(retry=false){
        loader.load(retry?file+'?retry=1':file,loaded=>{
          texture.image=loaded.image;
          texture.needsUpdate=true;
          loaded.dispose();
          mesh.visible=shown()&&ceiling()>=at.mid+at.h/2;
        },undefined,()=>{if(!retry)fetchSheet(true);});
      }
      fetchSheet();
    }
    return mesh;
  };
  const mesh=hang(COUPLET,url,'spring-couplet-2027',0),card=hang(CARD,'./assets/card_2027.webp','new-year-card-2027',.5);
  // With the walls cut low there is no wall to hang on.
  const refresh=()=>{mesh.visible=!!(load||mesh.material.map.image)&&shown()&&ceiling()>=COUPLET.mid+COUPLET.h/2;card.visible=!!(load||card.material.map.image)&&shown()&&ceiling()>=CARD.mid+CARD.h/2;};
  refresh();
  return {mesh,card,refresh};
}
