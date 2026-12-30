// Load the page's two body choices with real local assets. Keep the normal
// headless fixture separate: it also exercises the original fallback face.
import assert from 'node:assert/strict';
export async function withFigure(figure,run){
  const saved=['window','self','location','createImageBitmap'].map(k=>[k,globalThis[k]]);
  try{
    globalThis.window??={};globalThis.self??=globalThis;
    globalThis.location={search:'?figure='+figure};
    globalThis.createImageBitmap??=async()=>({width:1,height:1});
    return await run();
  }finally{
    for(const [k,v] of saved)if(v===undefined)delete globalThis[k];else globalThis[k]=v;
  }
}
export async function loadFigure(figure){
  const {load}=await import('./motion_fixture.mjs?figure='+figure);
  const rig=await withFigure(figure,load);
  const root=rig.avatar.root;
  assert.equal(!!root.getObjectByName('real-trousers'),figure==='real');
  assert.ok(root.getObjectByName('owner-v7-r5')&&root.getObjectByName('owner-hands'));
  return rig;
}
