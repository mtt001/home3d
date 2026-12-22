// Faces that share a plane flicker when the camera moves; each builder keeps them apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeR1WoodWardrobe} from './r1_wood.js';

const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
for (const [name, code] of [
  ['wall cabinet carcass stops on its bottom board', "box(w, h-1.5, d, surface('wood',c), 0, 1.5+(h-1.5)/2, 0)"],
  ['window AC trim sits behind the front', "-d/2+1.9));"],
  ['coffee cabinet back fits between the sides', "box(w*0.74-2, 86, 2, '#b98a52'"],
  ['coffee cabinet shelves stay inside the back face', "box(w*0.72, 3, d-4.8, wd, -w*0.14, 28, 1.6)"],
  ['shelf cart back fits between the sides', "box(w-4, h-base, 1.5, ed,"],
  ['built-in base stops under the counter', "box(w, B-1.5, d, wd, 0, (B-1.5)/2, 0)"],
  ['washer worktop body stops under the veneer', "box(w,h-0.8,d,'#8b4e27'"],
  ['suitcase bands stand proud', "box(w*0.48+0.4, 0.8, d+0.4, '#111'"],
  ['wall map patches have their own depth', "-d/2-0.2-k*0.03"],
  ['cooker panel is above the lid', "h+21.4, -9)"],
  ['dog bowl lid is above the rim', "'#fbfbf8',b.x,14.8,z)"],
]) test(name, () => assert.ok(html.includes(code)));

const three=process.env.HOME3D_THREE_MODULE;
test('bedroom wardrobe boards of different colours do not share a face', {skip:!three&&'needs Three'}, async () => {
  const T=await import(pathToFileURL(three));
  const g=makeR1WoodWardrobe(T,{w:185,d:60,h:200});
  g.updateMatrixWorld(true);
  const boxes=g.children.filter(o=>o.geometry?.type==='BoxGeometry'&&!o.rotation.z&&!o.material.transparent)
    .map(o=>({c:o.material.color.getHex(),b:new T.Box3().setFromObject(o)}));
  const bad=[];
  for (let i=0;i<boxes.length;i++) for (let j=i+1;j<boxes.length;j++) {
    const A=boxes[i],B=boxes[j]; if (A.c===B.c) continue;
    for (const [a,u,v] of [['x','y','z'],['y','x','z'],['z','x','y']]) for (const side of ['min','max']) {
      const over=k=>Math.min(A.b.max[k],B.b.max[k])-Math.max(A.b.min[k],B.b.min[k]);
      // Undersides on the floor are never seen.
      if (a==='y'&&side==='min'&&A.b.min.y<.01) continue;
      if (Math.abs(A.b[side][a]-B.b[side][a])<.05&&over(u)>1&&over(v)>1&&over(u)*over(v)>10) bad.push([a,side,+A.b[side][a].toFixed(1),A.c.toString(16),B.c.toString(16),+(over(u)*over(v)).toFixed()]);
    }
  }
  assert.deepEqual(bad,[]);
});
