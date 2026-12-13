// Bedroom 1 east-wall shelf calibration from photos 2, 4 and 5.
// Coordinates are room-plan cm; furniture geometry stays in index.html.
export function applyR1Shelf(M) {
  const f = M.furniture;
  const byId = id => f.find(x => x.id === id);
  // Keep the existing IDs so saved layouts retain visibility and edits. Old defaults
  // are migrated by the host's calibrated-default pass; custom positions survive.
  Object.assign(byId('臥室1-9'), {w:76, h:170}); // east iron rack shortened
  Object.assign(byId('臥室1-10'), {x:310, y:78, w:76, d:38, h:170, angle:-Math.PI/2});
  Object.assign(byId('臥室1-12'), {name:'東牆木層架（上）', x:309, y:136, w:98, d:26, h:3, elev:207, angle:-Math.PI/2});
  Object.assign(byId('臥室1-13'), {name:'東牆木層架（下）', x:309, y:136, w:112, d:26, h:3, elev:151, angle:-Math.PI/2});
  Object.assign(byId('臥室1-14'), {x:291, y:174, angle:-Math.PI/2});
  Object.assign(byId('臥室1-16'), {name:'吊桿衣夾與毛巾', x:296, y:150, w:78, d:26, h:72, elev:72, angle:-Math.PI/2});
  // Restored by the seen-ID migration, never overwrite a saved object with this ID.
  const added = [
    {id:'臥室1-19',category:'shelfcustom',name:'透明把手展示收納箱',x:309,y:136,w:46,d:26,h:35,elev:211,style:'case',angle:-Math.PI/2,source:'照片2、4、5'},
    {id:'臥室1-20',category:'shelfcustom',name:'摺衣與布品收納',x:309,y:136,w:88,d:25,h:28,elev:155,style:'folds',angle:-Math.PI/2,source:'照片4、5'},
    {id:'臥室1-21',category:'shelfcustom',name:'下方吊桿衣架與毛巾',x:309,y:136,w:90,d:26,h:77,elev:73,style:'hang',angle:-Math.PI/2,source:'照片4、5'}
  ];
  for (const n of added) if (!f.some(x => x.id === n.id)) f.push(n);
  return M;
}
