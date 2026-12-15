// The native range uses 10,000 steps for all route lengths.
const STEPS=10000;
export const seekPosition=(distance,total)=>Math.round(STEPS*distance/total);
export const seekDistance=(position,total)=>total*position/STEPS;
export const seekPercent=position=>100*position/STEPS;
