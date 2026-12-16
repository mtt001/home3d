// Performance culling for the walk (HOME3D-PERF). Pure helpers, no THREE.
// Layers skipped while the walk is inside the upper-floor lift core: the core has no window
// that shows the ground, but small openings do show the skyline, so terrain, buildings,
// trees, roads, landmarks, water and sky stay.
export const CORE_HIDDEN_LAYERS=Object.freeze(['park','lanes','traffic','streetscape','pedestrians','home-courtyard','home-gate','home-shopfront']);
// The apartment's entry door is at plan x≈960 cm; the 4F lobby and the lift lie east of x=1000.
export const CORE_X=1000,UPPER_FLOOR_Y=-900,CAMERA_REACH=450,STOREY=290;
// True when the party walks (or rides) in the core above 1F and the follow camera stays in that
// storey close to the owner, so nothing outside the core can be in view. Stairs keep everything
// (the stairwell has windows); any zoom-out, orbit far away or first-person view disables it.
export function inUpperCore([x,y,z],type,camera,mode='follow'){
  if(mode!=='follow'||type==='stairs'||type==='outdoor-route')return false;
  if(!(y>UPPER_FLOOR_Y)||x<CORE_X)return false;
  if(!camera)return false;
  const [cx,cy,cz]=camera;
  return cy-y<STOREY&&cy>y&&Math.hypot(cx-x,cz-z)<CAMERA_REACH;
}
