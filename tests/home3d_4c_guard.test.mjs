// Guard for the owner's 4C plan (4F 室內) and the 4F section view.
// Owner 2026-12-15: 「小心 4F室內 結構被改掉」 — pink tower floors covered 4C after an orbit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {CORE} from '../docs/building_core.js';
import {buildFacade,UPPER_Y} from '../docs/world/layers/home_facade.js';
import {buildStairwell} from '../docs/building_core_stairwell.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);
const modelPath=new URL('../docs/model.json',import.meta.url);
const model=JSON.parse(readFileSync(modelPath,'utf8'));

// Committed values of the 4C plan data as of 2026-12-15 (origin/main 2be8bad).
const MODEL_SHA256='8016337ec6d6d88c3f814c60174489a4171f953184996e15494ee67b895022ff';
const WALL_COUNT=30,WALL_LENGTH_CM=5250.1;
const CEILING_Y=300;           // 4F floor y = 0, ceiling 300 (plan cm, home-shell frame)
const MAX_OPACITY=.35;

test('docs/model.json (4C plan) is byte-identical to the committed value',()=>{
  const sha=createHash('sha256').update(readFileSync(modelPath)).digest('hex');
  assert.equal(sha,MODEL_SHA256,'4C 平面資料被改動：需業主同意');
});

test('the 4C wall list built by index.html is unchanged (count and total length)',()=>{
  assert.equal(model.walls.length,WALL_COUNT,'4C 平面資料被改動：需業主同意（牆數）');
  const length=model.walls.reduce((s,w)=>s+Math.hypot(w.x1-w.x0,w.y1-w.y0),0);
  assert.ok(Math.abs(length-WALL_LENGTH_CM)<=1,'4C 平面資料被改動：需業主同意（牆總長 '+length.toFixed(1)+' cm）');
  // index.html must still build its wall meshes straight from M.walls.
  const html=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
  assert.match(html,/for \(const w of M\.walls\) \{[\s\S]{0,800}wallMeshes\.push\(mesh\)/);
});

test('home shell hides everything above 4F in the section view (wiring)',()=>{
  const shell=readFileSync(new URL('../docs/world/layers/home_shell.js',import.meta.url),'utf8');
  assert.match(shell,/upperShown=isTowerMode\(\)\|\|!!context\.journeyActive/);
  assert.match(shell,/facade\.userData\.setSectionMode\(!upperShown\)/);
  assert.match(shell,/tower\.visible=upperShown&&/);
  const journey=readFileSync(new URL('../docs/world/journey_player.js',import.meta.url),'utf8');
  assert.match(journey,/context\.journeyActive=true/);
  assert.match(journey,/context\.journeyActive=false/);
});

function visibleAbove(root){
  const hits=[],matrix=new T.Matrix4(),pos=new T.Vector3(),rot=new T.Quaternion(),scale=new T.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    if(!o.isMesh)return;
    for(let p=o;p;p=p.parent)if(!p.visible)return;
    const m=Array.isArray(o.material)?o.material[0]:o.material;
    const opacity=m.transparent?m.opacity:1;
    if(opacity<=MAX_OPACITY)return;
    let minY=Infinity;
    if(o.isInstancedMesh){
      for(let i=0;i<o.count;i++){o.getMatrixAt(i,matrix);matrix.decompose(pos,rot,scale);minY=Math.min(minY,pos.y-scale.y/2);}
    }else{
      o.geometry.computeBoundingBox();minY=o.geometry.boundingBox.min.y;
    }
    if(minY>=CEILING_Y-1)hits.push((o.parent?.name||'?')+' color '+m.color?.getHexString()+' minY '+minY);
  });
  return hits;
}

t3('section view: no facade mesh above the 4F ceiling is visible with opacity > 0.35',()=>{
  assert.ok(UPPER_Y<=CEILING_Y);
  const facade=buildFacade(T,model);
  facade.userData.setTowerMode(false);
  // 大樓/journey-outdoor mode shows them (sanity: there is something to hide).
  facade.userData.setSectionMode(false);
  assert.ok(visibleAbove(facade).length>0,'expected upper floors in outdoor mode');
  facade.userData.setSectionMode(true);
  assert.deepEqual(visibleAbove(facade),[],'4F section must not show 5F+ facade over 4C');
});

t3('stairwell enclosure above 4F stays translucent (<= 0.35) when 外牆透明 is on',()=>{
  const parent=new T.Group();
  const sw=buildStairwell(T,parent,CORE,null,0,0,{transparent:true});
  const roof=sw.boxes.filter(b=>b.floor===3&&b.side==='R');
  assert.ok(roof.length>0&&roof.every(b=>b.y0>=CEILING_Y-1));
  assert.deepEqual(visibleAbove(parent),[],'stairwell roof/parapet must not be opaque over 4F');
});
