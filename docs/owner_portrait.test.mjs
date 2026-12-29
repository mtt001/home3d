import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {load} from '../tools/motion_fixture.mjs';
import {decodePortrait, portraitExpression, easeMouthFolds} from './owner_portrait.js';
const skip=!process.env.THREE_MODULE&&!process.env.HOME3D_THREE_MODULE;

test('R5 binds to the live head, removes only former facial triangles and tracks movement',{skip},async t=>{
  const old=globalThis.window;
  globalThis.window=globalThis;
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old});
  const {avatar,THREE:T,bone}=await load();
  const head=avatar.root.getObjectByName('owner-v7-r5');
  assert.equal(head.parent,bone('head').getObjectByName('head-fit'));
  const body=avatar.root.getObjectByName('outfit-baked');
  for(const p of body.userData.parts){
    const tri=body.geometry.index.array.subarray(p.indexStart,p.indexStart+p.indexCount);
    if(!tri.length)continue;
    assert.equal(tri.some(i=>i!==0),!/^head$/i.test(p.bone)||p.name==='outfit-neck',p.name);
  }
  const shader={...T.ShaderLib.standard,uniforms:{}};
  head.material.onBeforeCompile(shader);
  const cam=new T.PerspectiveCamera();
  const blinks=[];
  for(let i=0;i<130;i++){
    avatar.update({visible:true,walking:i>50,walkDistance:i*.04,dt:1/30,x:i,z:0,yaw:i/100});
    avatar.root.updateMatrixWorld(true);
    cam.position.copy(head.localToWorld(new T.Vector3(0,0,i>100?30:i>80?6:2)));
    cam.updateMatrixWorld(true);
    head.onBeforeRender(null,null,cam);
    // Less hair up close, a lighter mesh from about 70 cm, lighter still past 1.5 m (owner 12/22).
    const drawn=head.geometry.drawRange.count/3;
    assert.ok(drawn>0&&drawn<(i>100?20000:i>80?60000:260000),`${drawn} triangles`);
    assert.ok(head.geometry.drawRange.start+drawn*3<=head.geometry.index.count);
    assert.ok(head.matrixWorld.elements.every(Number.isFinite));
    blinks.push(shader.uniforms.life.value.y);
  }
  assert.ok(Math.max(...blinks)>.6);
  const bytes=gunzipSync(readFileSync(new URL('./assets/owner-v7-b1.bin',import.meta.url)));
  assert.throws(()=>decodePortrait(T,Uint8Array.from(bytes.subarray(0,-3)).buffer));
});

test('he rests with a slight smile and keeps most of it through a hard stretch', () => {
  assert.ok(portraitExpression() > .6 && portraitExpression() < .75, 'resting, not a grin');
  assert.ok(portraitExpression(0, 0, 1) > .5, 'effort does not turn him stern');
  assert.ok(portraitExpression(1, 0, 0) > portraitExpression(), 'play brightens him');
  // A dog or the camera gets a real smile, past the scan's own, but never a grin (owner 12/24).
  assert.ok(portraitExpression(1, 0, 0) > 1.15 && portraitExpression(1, 1, 0) <= 1.3);
});

test('his skin follows the light of the room and is no darker than his hands (owner 12/22)',{skip},async t=>{
  const old=globalThis.window;
  globalThis.window=globalThis;
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old});
  const {avatar,THREE:T}=await load();
  const shader={...T.ShaderLib.standard,uniforms:{}};
  avatar.root.getObjectByName('owner-v7-r5').material.onBeforeCompile(shader);
  const code=shader.fragmentShader;
  // Every painted highlight, the eyes included, is scaled by the light that reaches it.
  assert.match(code,/vec3 bare=outgoingLight\/exposure/);
  assert.match(code,/outgoingLight=soften\(bare,done\)\*exposure/);
  assert.match(code,/wetEye\(\)\*clamp\(exposure/);
  assert.ok(code.indexOf('vec3 exposure=')<code.indexOf('#include <opaque_fragment>'));
  // Average scanned skin (linear) after the lift, against the hands (#d9aa8b).
  const [r,g,b]=code.match(/healthy=vec3\(([^)]+)\)/)[1].split(',').map(Number),hand=new T.Color(0xd9aa8b);
  const lum=(r,g,b)=>.3*r+.6*g+.1*b,scan=[.434,.231,.168],face=scan.map((v,i)=>.32*1.42*v+.68*[r,g,b][i]);
  const ratio=lum(...face)/lum(hand.r,hand.g,hand.b);
  assert.ok(ratio>.85&&ratio<1.1,`face against hands ${ratio.toFixed(2)}`);
});

test('some of his hair is white, most of it at the temples (owner 12/22)',{skip},async t=>{
  const old=globalThis.window;
  globalThis.window=globalThis;
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old});
  const {avatar,THREE:T}=await load();
  const shader={...T.ShaderLib.standard,uniforms:{}};
  avatar.root.getObjectByName('owner-v7-r5').material.onBeforeCompile(shader);
  const [top,temple]=shader.fragmentShader.match(/share=mix\(([.\d]+),([.\d]+),side\)/).slice(1).map(Number);
  assert.ok(top>0&&top<.12,'only a few on top');
  assert.ok(temple>.2&&temple<.5,'greying, not white');
  assert.match(shader.fragmentShader,/whiten\(hairLight\(outgoingLight\),soft\)/);
  assert.match(shader.vertexShader,/place=position;/);
});

test('the folds beside his mouth are eased, so warm side light leaves no smudge (owner 12/22)', () => {
  const attr = (size, rows) => { const a = rows.map(r => r.slice()); return { count: a.length,
    getX: i => a[i][0], getY: i => a[i][1], getZ: i => a[i][2], getW: i => a[i][3], setXYZ: (i, ...v) => { a[i] = v; } }; };
  // A sheet of skin whose normals tip sharply one way beside the fold, the other way past it.
  const detail = [], normal = [];
  for (let x = -.34; x <= .34; x += .004) for (let y = -.3; y <= -.04; y += .004) {
    detail.push([x, y, .42, 1]);
    const lean = Math.abs(Math.abs(x) - .2) < .015 ? .6 : 0;
    normal.push([lean, 0, Math.sqrt(1 - lean * lean)]);
  }
  const d = attr(4, detail), n = attr(3, normal);
  easeMouthFolds({ attributes: { aDetail: d, normal: n } });
  const at = (x, y) => detail.findIndex(p => Math.abs(p[0] - x) < .0021 && Math.abs(p[1] - y) < .0021);
  for (const x of [-.2, .2]) assert.ok(n.getX(at(x, -.164)) < .45, 'the fold is much shallower');
  for (const [x, y] of [[-.2, -.056], [0, -.216], [.2, -.3]]) {
    const i = at(x, y);
    assert.equal(n.getX(i), normal[i][0], 'lips, eyes and jaw are untouched');
  }
  for (let i = 0; i < detail.length; i += 97) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-6);
});

test('the white cap is worn on walks only, and the hair is pressed under it (owner 12/22)', () => {
  const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(read('./world/journey_player.js'), /avatar\.setGear\?\.\(\{cap:true\}\)/);
  assert.match(read('./world_core.js'), /avatar\.setGear\?\.\(\{cap:true\}\)/);
  assert.match(read('./fpv.js'), /avatar\.setGear\?\.\(\{cap:false, pack:false, shoes:false\}\)/);
  assert.match(read('./avatar_rig.js'), /gearMeshes\.hair\.value = gearWanted\.cap \? 1 : 0/);
  // The crown and the press-down in the shader are the same ellipsoid.
  const [, k, tall] = read('./avatar_outfit.js').match(/const k = ([\d.]+), tall = ([\d.]+)/);
  const [, x, y, z] = read('./owner_portrait.js').match(/vec3\(0\.,\.10,\.045\)\)\/vec3\(([\d.]+),([\d.]+),([\d.]+)\)/);
  assert.ok(Math.abs(x - .462 * k) < .001 && Math.abs(y - tall) < .001 && Math.abs(z - .444 * k) < .001);
});

test('V7 closed smile tapers inside the lip and keeps stubble off it',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const shader={...T.ShaderLib.standard,uniforms:{}};
  avatar.root.getObjectByName('owner-v7-r5').material.onBeforeCompile(shader);
  const src=shader.fragmentShader;
  const taper=src.match(/bell\(seam,([.\d]+)\)\*([.\d]+)\*\(1\.-smoothstep\(([.\d]+),([.\d]+),l0\)\)/);
  assert.ok(taper && Number(taper[4])<=1 && Number(taper[3])>=.65,'crease extends beyond the lip');
  assert.doesNotMatch(src,/smileGap|\btooth\b/);
  assert.match(src,/jaw\s*\*=\s*1\.\s*-\s*w/);
  assert.ok(Number(src.match(/float bottom=([.\d]+)\*h/)[1])<=.045);
});

test('resting portrait keeps a visible smile through the outer lip and softens the lower lid',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const s={...T.ShaderLib.standard,uniforms:{}};
  avatar.root.getObjectByName('owner-v7-r5').material.onBeforeCompile(s);
  const match=s.fragmentShader.match(/bell\(seam,[.\d]+\)\*[.\d]+\*\(1\.-smoothstep\(([.\d]+),([.\d]+),l0\)\)/);
  assert.ok(+match[1]>=.81 && +match[2]<=1);
  assert.match(s.vertexShader,/aBlink\.y>0\./);
});
