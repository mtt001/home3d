// Illustrative preview profiles, not a weather forecast. Actual solar angles
// come from solar_math for the selected calendar date in Taipei.
export const profiles={
  spring:{month:4,rain:.42,sky:0x88c5db},
  summer:{month:7,rain:.55,sky:0x398edf},
  autumn:{month:10,rain:.23,sky:0xeab275},
  winter:{month:1,rain:.34,sky:0xb2bfd5}
};
export function seasonOf(day){
  return ['winter','spring','summer','autumn'][Math.floor((+day.slice(5,7)%12)/3)];
}
export function shower(day,minute){
  // Stable per date, with one passing shower at most during playback.
  const seed=Number(day.replaceAll('-',''));
  const roll=n=>(Math.imul(seed+n,2654435761)>>>0)/4294967296;
  return roll(0)<profiles[seasonOf(day)].rain && Math.abs(minute-(720+roll(3)*360))<55;
}
export function lampPower(elevation){
  return Math.min(1,Math.max(0,(6-elevation)/9));
}
