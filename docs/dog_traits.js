// [energy, playfulness, food drive, curiosity, attachment]. Stable per dog.
const traits=[
  {energy:.89,play:.94,food:.67,curiosity:.9,attachment:.61},
  {energy:.68,play:.72,food:.91,curiosity:.58,attachment:.94}
];
export const personality=id=>traits[/2$/.test(id)?1:0];
export const keepChance=id=>{
  const p=personality(id);
  return .12+.6*p.play*(1-p.attachment);
};
