// The 2027 spring couplet 八方吉羊 on the white pier between the glass cabinet
// and the street window, where the owner circled it (2026-12-24).
// A flat sheet with the owner's picture of it; not furniture, nothing is saved.
// The glass cabinet stands proud to x 622, so the face one sees runs from 623 to 668: hang on its middle.
export const PIER={left:622.5,right:668.5};
export const COUPLET={x:645.5,y:62.7,w:33,h:88.4,mid:191};
// The New Year card with the three sheep, taped up under it.
export const CARD={x:645.5,y:62.7,w:24,h:17.8,mid:131.5};
export function installCouplet({T,scene,cx,cy,load,shown=()=>true,ceiling=()=>280,url='./assets/couplet_2027.webp'}){
  const hang=(at,file,name,cut)=>{
    const texture=(load??(u=>new T.TextureLoader().load(u)))(file);
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
    const mesh=new T.Mesh(new T.PlaneGeometry(at.w,at.h),new T.MeshStandardMaterial({map:texture,roughness:.62,metalness:0,alphaTest:cut}));
    mesh.name=name;mesh.position.set(at.x-cx,at.mid,at.y-cy);
    mesh.receiveShadow=true;mesh.raycast=()=>{};mesh.userData.excludeFromAR=true;scene.add(mesh);
    return mesh;
  };
  const mesh=hang(COUPLET,url,'spring-couplet-2027',0),card=hang(CARD,'./assets/card_2027.webp','new-year-card-2027',.5);
  // With the walls cut low there is no wall to hang on.
  const refresh=()=>{mesh.visible=shown()&&ceiling()>=COUPLET.mid+COUPLET.h/2;card.visible=shown()&&ceiling()>=CARD.mid+CARD.h/2;};
  refresh();
  return {mesh,card,refresh};
}
