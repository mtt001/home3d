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
