// What stands between the lens and him, walls included, is looked through (owner 12/23).
// The sightline rays clear his body; this clears the rest of the picture: the wall, door
// or cupboard that fills a good part of it from in front.
import {boxEntry} from './fpv_workout_view.js';
const COLS=16, ROWS=12;
// Furniture used by the current job remains solid, including separate boards
// and the stack. A root can be a group or a batched mesh carrying its id.
export function workSurfaces(activity){
  const ids=new Set();
  if(!activity)return ids;
  if(activity.itemId)ids.add(activity.itemId);
  if(activity.id==='takein'||activity.id==='laundry')
    for(const id of ['陽台-5','陽台-16','陽台-12','house-wash','house-takein','house-laundry'])ids.add(id);
  if(activity.id==='brew'||activity.fromBrew)
    for(const id of ['廚房-9','廚房-8','廚房-14'])ids.add(id);
  return ids;
}
export function usedSurface(object,using){
  if(!using)return false;
  for(let p=object;p;p=p.parent)
    if(typeof using==='string' ? p.userData?.id===using :
      using.has(p.userData?.id)||using.has(p.name))return true;
  return false;
}
export function createVeil({roots,piece,outer=()=>false}){
  const shares=new Map(), held=new Set(), found=[], parts=[], broad=new Set();
  /** `eye`, `chest`: scene cm. Returns the meshes to fade. Filming, `veil.broad` then holds those
   *  of walls and large panels over much of the picture, outer walls among them. */
  function veil(eye,chest,tan,aspect,filming=false,using){
    let fx=chest.x-eye.x,fy=chest.y-eye.y,fz=chest.z-eye.z;
    const reach=Math.hypot(fx,fy,fz), limit=reach-45;
    found.length=parts.length=0;shares.clear();broad.clear();
    if(limit<20){held.clear();return found;}
    fx/=reach;fy/=reach;fz/=reach;
    for(const root of roots()){
      if(!root.visible||root.userData.isDog||usedSurface(root,using)||!filming&&outer(root))continue;
      const e=piece(root);
      e.parts.forEach(part=>{
        if(part.isEmpty()||part.max.y<=20)return;
        if(part.distanceToPoint(eye)>limit*1.6)return;
        // The counter or table he stands at stays: he works there.
        if(!root.isMesh&&part.min.y<100&&part.distanceToPoint(chest)<75)return;
        parts.push(part,root);
      });
    }
    const rl=Math.hypot(fx,fz)||1, rx=-fz/rl, rz=fx/rl, ux=-rz*fy, uy=rz*fx-rx*fz, uz=rx*fy;
    for(let row=0;row<ROWS;row++){
      const v=(1-(row+.5)*2/ROWS)*tan;
      for(let col=0;col<COLS;col++){
        const across=(col+.5)*2/COLS-1, h=across*tan*aspect;
        let x=fx+rx*h+ux*v,y=fy+uy*v,z=fz+rz*h+uz*v;
        const l=Math.hypot(x,y,z);x/=l;y/=l;z/=l;
        const far=limit/(x*fx+y*fy+z*fz), weight=Math.abs(across)<.55?1:.25;
        let last=null;
        for(let i=0;i<parts.length;i+=2){
          if(parts[i+1]===last||boxEntry(parts[i],eye,x,y,z)>=far)continue;
          last=parts[i+1];
          shares.set(last,(shares.get(last)||0)+weight);
        }
      }
    }
    for(const root of held)if(!shares.has(root))held.delete(root);
    for(const [root,sum] of shares){
      const share=sum/(COLS*ROWS), away=piece(root).box.distanceToPoint(eye);
      // A window or door frame is many thin bars, each a small part of the picture: one across the
      // middle or right at the lens is enough.
      const large=filming&&share>=.25&&(root.isMesh||piece(root).box.max.y>150);
      // The street behind an outer wall would only distract, unless that wall is most of the picture.
      if(outer(root)&&!large){held.delete(root);continue;}
      const least=root.isMesh?.01:away<70?.02:.06;
      if(share>(held.has(root)?least*.55:least)){held.add(root);for(const mesh of piece(root).meshes){found.push(mesh);if(large)broad.add(mesh);}}
      else held.delete(root);
    }
    return found;
  }
  veil.broad=broad;
  return veil;
}
