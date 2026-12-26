import {blendForecoat} from './dog_fur_seam.js';
// Finishing touches on the sculpted dogs (dog_rig.js).
export function dressPart(THREE, mesh, name, isSara) {
  if (thinCoat()) dropHair(mesh);
  furMaterial(THREE, mesh.material);
  noHairShadow(THREE, mesh);
  if (name === 'body' || name === 'tail' || /^(front|rear)-(near|far)-hip$/.test(name))
    finishBrokenCoat(THREE, mesh, name, isSara);
  if(name==='body'||/^(front|rear)-(near|far)-hip$/.test(name)) coatLocks(THREE,mesh,name,isSara);
  if (name === 'body' || name.startsWith('front-')) blendForecoat(THREE, mesh, name, isSara);
  if (name === 'tail') plumeSurface(THREE, mesh, isSara);
  if (name === 'head' && !isSara) deepenTan(mesh);
}

// Ripple the existing surface along the rump and backs of the upper legs.
// Keep the sole and the harness path clear of these changes.
function finishBrokenCoat(T,mesh,name,sara){
  if(name==='tail'||thinCoat())return;
  const g=mesh.geometry=mesh.geometry.clone(),p=g.attributes.position,uv=g.attributes.uv,c=g.attributes.color;
  if(!p)return;
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  const body=name==='body';
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(body){
      const w=(1-smooth(-14,-9,x))*smooth(24,31,y);
      const wave=w*.55*Math.sin(x*1.1+z*.6)*Math.cos(z*.85-y*.45);
      const hair=uv&&uv.getX(i)<.8 ? w*uv.getY(i)**2*1.25:0;
      p.setXYZ(i,x-wave*.4-hair*.8,y+wave-hair*.25,z+Math.sign(z)*(wave*.65+hair*.25));
      const tan=(1-smooth(-22,-15,x))*smooth(25,30,y)*(1-smooth(2,6,Math.abs(z)))*.65;
      if(c&&c.getX(i)>.25&&tan>0)c.setXYZ(i,c.getX(i)*(1-tan)+.40*tan,c.getY(i)*(1-tan)+.23*tan,c.getZ(i)*(1-tan)+.12*tan);
    }
  }
  p.needsUpdate=true;g.computeBoundingSphere();
}

// Surface-rooted locks on the rear of the legs and rump. Keep the sole and
// harness path clear. All locks share the sculpt's draw and skin carrier.
function coatLocks(T,mesh,name,sara){
  if(thinCoat())return;
  const g=mesh.geometry=mesh.geometry.clone(),{position:p,normal:n,color:c,uv}=g.attributes,ix=g.index;
  if(!p||!n||!c||!uv||!ix)return;
  const body=name==='body',faces=[],paws=[];
  for(let j=0;j<ix.count;j+=3){
    const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)];
    if(ids.some(i=>uv.getX(i)<.8||uv.getY(i)>.5))continue;
    const avg=(a,k)=>ids.reduce((v,i)=>v+a[k](i),0)/3;
    const x=avg(p,'getX'),y=avg(p,'getY'),z=avg(p,'getZ');
    if(avg(c,'getX')<.35)continue;
    if(body ? x< -10&&x> -23&&y>16 : y> -15.5&&y< -3&&x<.7)
      faces.push(ids);
    else if(!body&&y> -16&&y< -11&&Math.abs(z)>1.3) paws.push(ids);
  }
  if(!faces.length)return;
  let seed=(sara?834:217)+(body?3:name.includes('near')?13:19)+(name.startsWith('rear')?31:0);
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const data={};
  for(const [key,a] of Object.entries({position:p,normal:n,color:c,uv})){
    const v=[];for(let i=0;i<a.count;i++){v.push(a.getX(i),a.getY(i));if(key!=='uv')v.push(a.getZ(i));}
    data[key]=v;
  }
  const indices=Array.from(ix.array);let base=p.count;
  for(let k=0;k<(body?80:46);k++){
    const onPaw=!body&&k%2===0&&paws.length;
    const pool=onPaw?paws:faces,ids=pool[Math.floor(rand()*pool.length)];
    let u=rand(),v=rand();if(u+v>1){u=1-u;v=1-v;}
    const weights=[1-u-v,u,v],q=new T.Vector3(),nn=new T.Vector3(),col=new T.Vector3(),tex=new T.Vector2();
    ids.forEach((i,j)=>{q.addScaledVector(new T.Vector3().fromBufferAttribute(p,i),weights[j]);
      nn.addScaledVector(new T.Vector3().fromBufferAttribute(n,i),weights[j]);
      col.addScaledVector(new T.Vector3().fromBufferAttribute(c,i),weights[j]);
      tex.x+=uv.getX(i)*weights[j];tex.y+=uv.getY(i)*weights[j];});
    nn.normalize();
    const dir=body?new T.Vector3(-1,-.6,Math.sign(q.z)*.2):new T.Vector3(-.6,-1,Math.sign(q.z)*.18);
    dir.addScaledVector(nn,-dir.dot(nn)).normalize();
    const side=new T.Vector3().crossVectors(dir,nn).normalize();
    const len=onPaw?.55+rand()*.55:.8+rand()*.85;
    const width=onPaw?.25+rand()*.23:.32+rand()*.32,lift=.28+rand()*.4;
    const mid=q.clone().addScaledVector(dir,len*.5).addScaledVector(nn,lift);
    const points=[q.clone().addScaledVector(side,-width).addScaledVector(nn,-.08),
      q.clone().addScaledVector(side,width).addScaledVector(nn,-.08),
      mid.clone().addScaledVector(side,-width*.65),mid.clone().addScaledVector(side,width*.65),
      q.clone().addScaledVector(dir,len).addScaledVector(nn,lift*.7)];
    const strandUV=[[.012,.03],[.175,.03],[.045,.49],[.145,.49],[.093,.96]];
    points.forEach((pt,j)=>{data.position.push(...pt.toArray());data.normal.push(...nn.toArray());
      data.color.push(...col.toArray());data.uv.push(...(k%3? [.91,.35]:strandUV[j]));});
    indices.push(base,base+1,base+3,base,base+3,base+2,base+2,base+3,base+4);base+=5;
  }
  const out=new T.BufferGeometry();
  for(const key of Object.keys(data))out.setAttribute(key,new T.Float32BufferAttribute(data[key],key==='uv'?2:3));
  out.setIndex(indices);out.computeBoundingSphere();mesh.geometry=out;
}

// 瑪吉's tan is clear in the photos and cream in the sculpt: deepen only what already carries some.
function deepenTan(mesh) {
  const g = mesh.geometry, c = g.attributes.color;
  if (!c) return;
  const color = g.attributes.color = c.clone();
  for (let i = 0; i < c.count; i++) {
    const r = c.getX(i), gr = c.getY(i), b = c.getZ(i);
    if (r < .2 || gr >= r) continue;   // eyes, nose, mouth and white
    const t = Math.min(1, Math.max(0, (1 - b / r - .12) / .3));
    if (t) color.setXYZ(i, r * (1 - .08 * t), gr * (1 - .22 * t), b * (1 - .34 * t));
  }
}

// Keep the sculpt's connected skin and hair topology. Recess the cap into
// the rump and narrow each section about the original curved centre line.
function plumeSurface(T,mesh,sara){
  const g=mesh.geometry=mesh.geometry.clone(),p=g.attributes.position,c=g.attributes.color;
  // The atlas locks have six vertices each. Pull their ends back toward
  // their roots, keeping the skin and shared roots welded.
  const uv=g.attributes.uv,ix=g.index,parent=Array.from({length:p.count},(_,i)=>i);
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(2)).join(',');
  const skin=new Set();
  for(let j=0;j<ix.count;j+=3){
    const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)];
    if(ids.every(i=>uv.getX(i)<.8)){for(const i of ids)parent[find(i)]=find(ids[0]);}
    else for(const i of ids)skin.add(key(i));
  }
  const roots=new Map(),adjust=new Map();
  for(let i=0;i<p.count;i++)if(uv.getX(i)<.8&&uv.getY(i)<.1){
    const id=find(i),r=roots.get(id)||{v:new T.Vector3(),n:0};
    r.v.add(new T.Vector3().fromBufferAttribute(p,i));r.n++;roots.set(id,r);
  }
  for(const r of roots.values())r.v.divideScalar(r.n);
  for(let i=0;i<p.count;i++)if(uv.getX(i)<.8&&!skin.has(key(i))){
    const r=roots.get(find(i));if(!r)continue;
    const w=uv.getY(i)**2,delta=r.v.clone().sub(new T.Vector3().fromBufferAttribute(p,i)).multiplyScalar(.68*w);
    const angle=find(i)*2.39996;delta.x+=Math.cos(angle)*.55*w;delta.z+=Math.sin(angle)*.7*w;
    adjust.set(key(i),delta);
  }
  const centers=[[3,-5,0],[1.7,-1,0],[0,.9,0],[-1,3,.5],[-2,5,1.5],
    [0,7,4],[2.4,9,5.8],[2.6,11,6.6],[2.4,13,6.7],[2,16,7]];
  const target=[[3,-5,0],[1,-1,0],[-.3,.9,0],[-1,3,.5],[-1.4,5,1.8],
    [-1.5,7,3.3],[-1.1,9,4.6],[-.2,11,5.8],[1.4,13,6.8],[3.5,16,7.6]];
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    let j=0;while(j<centers.length-2&&y>centers[j+1][1])j++;
    const a=centers[j],b=centers[j+1],t=Math.max(0,Math.min(1,(y-a[1])/(b[1]-a[1])));
    const cx=a[0]+(b[0]-a[0])*t,cz=a[2]+(b[2]-a[2])*t;
    const tx=target[j][0]+(target[j+1][0]-target[j][0])*t;
    const tz=target[j][2]+(target[j+1][2]-target[j][2])*t;
    const root=1-smooth(-4,4,y),rad=Math.hypot(x-cx,z-cz);
    const shrink=.12+.40*root-.28*smooth(3,9,y)+.45*smooth(3.8,6,rad);
    const delta=adjust.get(key(i));
    const dx=-(x-cx)*shrink+(tx-cx)+root*2.0+(delta?.x||0);
    const dy=-root*.65+(delta?.y||0);
    const dz=-(z-cz)*shrink+(tz-cz)+(delta?.z||0);
    // Limit displacement to the skin's original support envelope.
    const d=Math.hypot(dx,dy,dz),k=d>3.05?3.05/d:1;
    p.setXYZ(i,x+dx*k,y+dy*k,z+dz*k);
    if(c&&c.getX(i)>.25){
      const w=smooth(1,5,y);
      c.setXYZ(i,c.getX(i)*(1-w)+.86*w,c.getY(i)*(1-w)+.81*w,c.getZ(i)*(1-w)+.72*w);
    }
  }
  p.needsUpdate=true;if(c)c.needsUpdate=true;
  g.computeBoundingSphere();
}

// The sculpts (tools/blender/dog_coat.py) carry hair lying on a smooth skin. Where u > .8 the vertex is not a
// tuft of the atlas, and v says what it is: skin with the lie head to tail (< .25), skin with the lie downward
// (< .5), plain (< .75: harness, eyes, nose, mouth), single hair.

// A really small device (or ?dogFur=0) draws the skin alone. Safari may report fewer cores than an iPad has,
// and the hair costs only about 7 % more triangles, so the bound is lower than index.html's softCoat.
export function thinCoat(win = globalThis.window) {
  if (!win) return false;
  const fur = new URLSearchParams(win.location?.search).get('dogFur'), device = win.navigator || {};
  return fur === '0' || fur === 'low' || (device.hardwareConcurrency || 4) < 4 || (device.deviceMemory ?? 4) < 4;
}
export function dropHair(mesh) {
  const g = mesh.geometry, uv = g.attributes.uv, index = g.index;
  if (!uv || !index) return;
  const keep = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    if (uv.getX(a) > .8 && uv.getY(a) < .75) keep.push(a, index.getX(i + 1), index.getX(i + 2));
  }
  mesh.geometry = g.clone();
  mesh.geometry.setIndex(keep);
}

// The strand atlas: four tufts across the left three quarters, solid on the right. Drawn once, shared.
let atlas, lie, depth;
export function strandPixels(width = 256, height = 128) {
  const alpha = new Float32Array(width * height);
  let seed = 9;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const tile = width * .1875;
  for (let t = 0; t < 4; t++) for (let k = 0; k < 20; k++) {
    // Locks of hair: roots spread, ends drawn together and bent, none the same length.
    const from = tile * (.08 + .84 * random()), drift = (tile * .5 - from) * .55 + tile * .5 * (random() - .5);
    const long = .35 + .65 * random(), start = height * .2 * random() * random();
    const thick = 2 + 2 * random();
    for (let y = Math.floor(start); y < height * long; y++) {
      const u = (y - start) / (height * long - start), half = thick * (1 - .85 * u) / 2 + .2;
      const x = tile * t + from + drift * u * u;
      for (let px = Math.floor(x - half - 1); px <= x + half + 1; px++) {
        const local = px - tile * t;
        if (local < 1 || local > tile - 2) continue;
        const cover = Math.min(1, Math.max(0, half + .5 - Math.abs(px + .5 - x))) * Math.min(1, .25 + (y - start) / 8);
        const i = y * width + px;
        alpha[i] = Math.max(alpha[i], cover);
      }
    }
  }
  for (let y = 0; y < height; y++) for (let x = Math.floor(width * .78); x < width; x++) alpha[y * width + x] = 1;
  // Colour comes from the vertices alone: a card is the colour of the coat under it.
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let i = 0; i < alpha.length; i++) data[4 * i + 3] = Math.round(alpha[i] * 255);
  return { data, width, height };
}

// The lie of the coat: short strokes along u, light and dark around the middle grey, tiling both ways.
export function liePixels(size = 256) {
  const value = new Float32Array(size * size).fill(.5);
  let seed = 31;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let k = 0; k < 1500; k++) {
    const x = random() * size, y = random() * size, long = 26 + 50 * random(), tone = k % 2 ? 1 : 0;
    const slope = (random() - .5) * .25, thick = 1.5 + 2 * random();
    for (let s = 0; s < long; s++) {
      const u = s / long, half = thick * Math.sin(Math.PI * (.08 + .84 * u)) / 2, cy = y + slope * s;
      for (let py = Math.floor(cy - half); py <= cy + half; py++) {
        const i = ((py % size + size) % size) * size + (Math.floor(x + s) % size);
        value[i] += (tone - value[i]) * .75;
      }
    }
  }
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < value.length; i++) data.fill(Math.round(value[i] * 255), 4 * i, 4 * i + 3);
  return { data, width: size, height: size };
}

// Plain mipmaps thin the strands away with distance; each level keeps the share of pixels that pass.
function mipmaps(base, cut) {
  const share = (level, k) => {
    let n = 0, all = 0;
    for (let i = 3; i < level.data.length; i += 4) { n += level.data[i] * k > cut * 255; all++; }
    return n / all;
  };
  const levels = [base], want = share(base, 1);
  let last = base;
  while (last.width > 1 || last.height > 1) {
    const width = Math.max(1, last.width >> 1), height = Math.max(1, last.height >> 1);
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 4; c++) {
      let sum = 0;
      for (const dy of [0, 1]) for (const dx of [0, 1])
        sum += last.data[4 * (Math.min(last.height - 1, 2 * y + dy) * last.width + Math.min(last.width - 1, 2 * x + dx)) + c];
      data[4 * (y * width + x) + c] = Math.round(sum / 4);
    }
    last = { data, width, height };
    let low = 1, high = 1.8;
    for (let i = 0; i < 8; i++) { const mid = (low + high) / 2; if (share(last, mid) < want) low = mid; else high = mid; }
    const boosted = data.slice();
    for (let i = 3; i < boosted.length; i += 4) boosted[i] = Math.min(255, Math.round(boosted[i] * low));
    levels.push({ data: boosted, width, height });
  }
  return levels;
}

function textures(THREE) {
  if (atlas) return;
  const base = strandPixels();
  atlas = new THREE.DataTexture(base.data, base.width, base.height);
  atlas.mipmaps = mipmaps(base, .4);
  atlas.generateMipmaps = false;
  const grain = liePixels();
  lie = new THREE.DataTexture(grain.data, grain.width, grain.height);
  lie.wrapS = lie.wrapT = THREE.RepeatWrapping;
  lie.generateMipmaps = true;
  for (const texture of [atlas, lie]) {
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
}

function furMaterial(THREE, material) {
  if (!material?.isMeshStandardMaterial || material.map) return;
  textures(THREE);
  material.map = atlas;
  material.alphaTest = .4;
  material.alphaToCoverage = true;   // soft edges under multisampling, nothing sorted
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = shader => {
    shader.uniforms.dogLie = { value: lie };
    shader.vertexShader = 'varying vec3 dogAt, dogOut;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndogAt = position; dogOut = objectNormal;');
    shader.fragmentShader = 'uniform sampler2D dogLie; varying vec3 dogAt, dogOut;\n' + shader.fragmentShader
      // About 8 cm to a tile, streaks running head to tail on body and head, downward on legs and tail.
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dogGrain = .5;
        if (vMapUv.x > .8 && vMapUv.y < .5 && vColor.r > .16) {
          vec3 w = dogOut * dogOut / max(dot(dogOut, dogOut), 1e-4), q = dogAt * .125;
          dogGrain = vMapUv.y < .25
            ? texture2D(dogLie, q.xy).r * w.z + texture2D(dogLie, q.xz).r * w.y + texture2D(dogLie, q.yz).r * w.x
            : texture2D(dogLie, q.yx).r * w.z + texture2D(dogLie, q.yz).r * w.x + texture2D(dogLie, q.xz).r * w.y;
          diffuseColor.rgb *= 1. + (dogGrain - .5) * .12;
        }`)
      // A card seen from behind is lit like the coat it lies on, not like the underside of a sheet.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(dogGrain) * r1 + dFdy(dogGrain) * r2) * .045;
          normal = normalize(abs(det) * normal - grad);
        }`);
  };
  material.customProgramCacheKey = () => 'dog-strand-fur';
  material.needsUpdate = true;
}

// Hair lies on the coat and would only speckle it with its own shadow.
function noHairShadow(THREE, mesh) {
  if (!mesh.geometry.attributes.uv) return;
  if (!depth) {
    depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 dogKind;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ndogKind = uv;');
      shader.fragmentShader = 'varying vec2 dogKind;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (dogKind.x < .8 || dogKind.y > .75) discard;');
    };
    depth.customProgramCacheKey = () => 'dog-hairless-shadow';
  }
  mesh.customDepthMaterial = depth;
}
