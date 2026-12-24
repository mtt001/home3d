// [energy, playfulness, food drive, curiosity, attachment]. Stable per dog.
const traits=[
  {energy:.89,play:.94,food:.67,curiosity:.9,attachment:.61},
  {energy:.68,play:.72,food:.91,curiosity:.58,attachment:.94}
];
export const personality=id=>traits[/2$/.test(id)?1:0];
// Manners in one place. 瑪吉 goes first; 莎拉 sometimes stands, tilts her head
// and watches before she follows (never every time).
// Who starts something: 瑪吉 more often, never the same dog a third time running. After a throw 莎拉
// sometimes stops to look (not twice running) and then either follows or heads the ball off.
export const manners={watchChance:.65,watchSeconds:1.4,watchCooldown:45,
  leadChance:.65,greetChance:.85,
  // After a throw: cut the ball off, look first and then hang back, just hang back; else race for it.
  ballCut:.4,ballWatch:.12,ballHang:.36,ballWatchSeconds:1,cutSeconds:.25};
export const keepChance=id=>{
  const p=personality(id);
  return .12+.6*p.play*(1-p.attachment);
};

export function newNeeds(id){
  const p=personality(id);
  return {play:.52*p.play,rest:.24,food:.36*p.food,attention:.44*p.attachment};
}
const unit=x=>Math.max(0,Math.min(1,x));
// Deficits, not resources. A nap relieves tiredness, a sprint spends energy.
export function stepNeeds(id,n,dt,state,near){
  const p=personality(id);
  const moving=['walk','chase','zoom'].includes(state);
  const playing=['stretch','keep','tug','chase','zoom','bow','bounce'].includes(state);
  const resting=['sleep','down','rest'].includes(state);
  n.play=unit(n.play+dt*(playing?-.093:.004*p.play));
  n.rest=unit(n.rest+dt*(resting?-.041:(moving?.008:.002)/p.energy));
  n.food=unit(n.food+dt*(state==='eat'?-.18:.0033*p.food));
  n.attention=unit(n.attention+dt*(near||playing?-.022:.0046*p.attachment));
}
export function desire(id,n){
  const p=personality(id);
  const scores={rest:n.rest,food:n.food*(.8+.25*p.food),
    attention:n.attention*(.78+.3*p.attachment),play:n.play*(.82+.25*p.play)};
  return Object.keys(scores).reduce((best,k)=>scores[k]>(scores[best]??.57)?k:best,'explore');
}
export function activity(room){
  const action=room?.ownerActivity;
  if(!Number.isFinite(action?.x)||!Number.isFinite(action?.y))return null;
  const id=String(action.id).toLowerCase();
  if(/cook|eat|din(e|ing)|meal|kitchen/.test(id))return 'beg';
  if(/desk|work|computer|read/.test(id))return 'desk';
  if(/tv|television/.test(id))return 'tv';
  return null;
}
