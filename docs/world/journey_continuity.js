// Plan centimetres per story second. Leave normal motion untouched, including pauses and seeks.
export function followStep(previous, next, seconds, rate) {
  if (!previous || !(seconds > 0) || seconds > .5) return next;
  const distance = Math.hypot(next[0]-previous[0],next[1]-previous[1],next[2]-previous[2]);
  const budget = rate * seconds;
  return distance <= budget ? next : next.map((v,i)=>previous[i]+(v-previous[i])*budget/distance);
}

// Keep the harness on the passage side until both ends of the lead clear the open leaf.
export function clearLeaf(point, owner, leaf) {
  const [x,y,z]=point, {lo,hi}=leaf;
  if (y < lo[1]-5 || y > hi[1] || x < lo[0]-100 || x >= hi[0]+24 ||
      owner[0]<hi[0] || Math.min(z,owner[2])>hi[2]+25) return point;
  const weight=Math.max(0,Math.min(1,(Math.max(z,owner[2])-lo[2]+100)/70));
  return [x+(hi[0]+24-x)*weight,y,z];
}

// Match the fixed gate slab at the start and end of the outdoor path.
// Use plan distance so a seek or reversal has exactly the same floor.
export function gateFloor(height, distance, slab) {
  const t = Math.min(1, Math.max(0, distance / 80));
  return slab + (height - slab) * t * t * (3 - 2 * t);
}

// A delayed aim can lose the cap at a hairpin. Move only far enough
// towards the crown to bring it inside the safe part of the lens.
export function frameCrown(aim, eye, owner, fov, aspect) {
  const x=aim[0]-eye[0], y=aim[1]-eye[1], z=aim[2]-eye[2];
  const dx=owner[0]-eye[0], dy=owner[1]+180-eye[1], dz=owner[2]-eye[2];
  const flat=Math.hypot(x,z), len=Math.hypot(flat,y);
  if(!flat)return;
  const forward=(x*dx+z*dz)/flat, side=(x*dz-z*dx)/flat;
  const up=(dy*flat-forward*y)/len, depth=(forward*flat+dy*y)/len;
  const need=Math.max(Math.abs(side)/aspect,Math.abs(up))/(.88*Math.tan(fov*Math.PI/360));
  if(depth>=need)return;
  const scale=len/Math.max(1,Math.hypot(dx,dy,dz));
  // Add a component along the crown ray until the angle fits.
  const k=(need-depth)/Math.max(1,need-depth+len/scale);
  aim[0]+=k*(dx*scale-x);aim[1]+=k*(dy*scale-y);aim[2]+=k*(dz*scale-z);
}
