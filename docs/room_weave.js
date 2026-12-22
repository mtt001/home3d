const cache = new WeakMap();

/** Build a small, neutral repeat map. Material color supplies the final tint. */
export function surfaceMap(T, kind) {
  if (!T?.CanvasTexture || !['linen', 'tile'].includes(kind) || typeof document === 'undefined') return null;
  let maps = cache.get(T);
  if (!maps) { maps = new Map(); cache.set(T, maps); }
  if (maps.has(kind)) return maps.get(kind);

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = kind === 'linen' ? '#eeeae1' : '#dedbd4';
  ctx.fillRect(0, 0, size, size);
  if (kind === 'linen') {
    // Crossing ivory threads and gently changing broad bands make a seamless weave.
    for (let i = 0; i < size; i += 4) {
      const broad = Math.sin(i / size * Math.PI * 2) * 2;
      ctx.fillStyle = `rgba(255,253,246,${0.12 + (i % 8) / 80})`;
      ctx.fillRect(0, i + broad, size, 1.5);
      ctx.fillStyle = 'rgba(130,127,119,0.10)';
      ctx.fillRect(i, 0, 1, size);
    }
    for (let y = 2; y < size; y += 4) for (let x = 2; x < size; x += 4) {
      ctx.fillStyle = 'rgba(255,255,250,0.24)'; ctx.fillRect(x, y, 2, 1);
    }
  } else {
    // One tile per repeat, with narrow grout visible on all four edges.
    ctx.fillStyle = '#aaa8a2'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#e9e5dc'; ctx.fillRect(1, 1, size - 2, size - 2);
    // Fixed low-amplitude mottling; no random state and no image assets.
    for (let i = 0; i < 26; i++) {
      const x = 8 + (i * 47 % 108), y = 8 + (i * 73 % 108);
      ctx.fillStyle = i % 2 ? 'rgba(155,149,137,0.045)' : 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.arc(x, y, 3 + i % 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  const texture = new T.CanvasTexture(canvas);
  if (T.SRGBColorSpace) texture.colorSpace = T.SRGBColorSpace;
  maps.set(kind, texture);
  return texture;
}

// Frosted panels and brushed steel reflect a broad, abstract window.
// Shade in view space so the highlights travel without a second render pass.
export function satin(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 ray = reflect(-normalize(vViewPosition),normal);
      float pane = smoothstep(.62,.83,cos(ray.x*7.0+ray.y*1.7));
      float horizon = 1.0-smoothstep(.08,.85,abs(ray.y-.18));
      outgoingLight += vec3(.76,.87,.99)*(.021+.14*pane)*horizon;
      #include <opaque_fragment>
    `);
  };
  return material;
}

const halos=new WeakMap();
function glow(T, parent, x, y, z, width) {
  if(!halos.has(T)){
    const cv=document.createElement('canvas');cv.width=cv.height=64;
    const c=cv.getContext('2d'),radial=c.createRadialGradient(32,32,0,32,32,32);
    for(const [offset,a] of [[0,.93],[.12,.64],[.43,.22],[1,0]])
      radial.addColorStop(offset,'rgba(255,255,255,'+a+')');
    c.fillStyle=radial;c.fillRect(0,0,64,64);
    halos.set(T,new T.SpriteMaterial({map:new T.CanvasTexture(cv),color:0xffd596,
      blending:T.AdditiveBlending,depthWrite:false,transparent:true}));
  }
  const halo=new T.Sprite(halos.get(T));halo.position.set(x,y,z);
  halo.scale.set(width,width,1);halo.raycast=()=>{};parent.add(halo);
}

// 推估：吊燈沿用既有室內點光源的平面中心，檯燈相對書桌定位。
export function lamp(T,parent,x,y,z,pendant=false){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);
  const rod=new T.MeshLambertMaterial({color:0x605046});
  const shade=new T.MeshStandardMaterial({color:0xedd5af,roughness:.84});
  const piece=(a,b,h,at,m)=>{
    const mesh=new T.Mesh(new T.CylinderGeometry(a,b,h,20),m);
    mesh.position.y=at;g.add(mesh);return mesh;
  };
  if(!pendant)piece(7,7,1.5,.75,rod);
  piece(.68,.68,25,pendant?-12.5:12.5,rod);
  const center=pendant?-30:27;
  const diffuser=piece(pendant?9:5,pendant?19:10,12,center,shade);
  const glowGroup=new T.Group();g.add(glowGroup);
  glow(T,glowGroup,0,center-6.5,0,pendant?84:45);
  const halo=glowGroup.children[0];
  halo.material=halo.material.clone();
  // The cutaway has no ceiling. Hide suspended fixtures in overhead views.
  const update=(lit,overhead)=>{
    g.visible=!pendant||!overhead;
    const power=Number(lit);
    glowGroup.visible=power>0;
    halo.material.opacity=power;
    shade.emissive.setHex(0xffa757);
    shade.emissiveIntensity=power*2.6;
  };
  if(!pendant)update.diffuser=diffuser;
  return update;
}

// The shared scalar fades detail out at Low and when leaving the apartment.
export const detail={value:0};
export function threadSheen(material){
  material.onBeforeCompile=shader=>{
    shader.uniforms.fabricPower=detail;
    shader.fragmentShader='uniform float fabricPower;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=fabricPower*(.035+.26*rim)*sqrt(max(diffuseColor.rgb,vec3(0.)))
        *min(vec3(1.),reflectedLight.indirectDiffuse+reflectedLight.directDiffuse);
      #include <opaque_fragment>`);
  };
}

// Height differences in the actual plank texture follow every knot and seam.
export function normalPixels(rgba,n){
  const pixels=new Uint8Array(n*n*4);
  const height=(x,y)=>rgba[4*(((y+n)%n)*n+(x+n)%n)+1];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=(height(x-1,y)-height(x+1,y))*.012;
    const v=(height(x,y-1)-height(x,y+1))*.012;
    const k=127/Math.hypot(u,v,1);
    pixels.set([128+u*k,128+v*k,128+k,255],4*(y*n+x));
  }
  return pixels;
}
const normals=new WeakMap();
export function grainNormal(T,material,across){
  if(!T.DataTexture||!material.map?.image)return;
  const n=256;
  let pair=normals.get(T);
  if(!pair){pair=[];normals.set(T,pair)}
  const index=Number(across);
  if(!pair[index]){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d');
    if(!ctx?.getImageData)return;
    ctx.drawImage(material.map.image,0,0,n,n);
    const data=ctx.getImageData(0,0,n,n)?.data;
    if(!data)return;
    const normal=new T.DataTexture(normalPixels(data,n),n,n);
    normal.wrapS=normal.wrapT=T.RepeatWrapping;
    normal.flipY=true;normal.repeat.copy(material.map.repeat);
    normal.generateMipmaps=true;normal.magFilter=T.LinearFilter;normal.minFilter=T.LinearMipmapLinearFilter;
    normal.needsUpdate=true;pair[index]=normal;
  }
  material.normalMap=pair[index];material.normalScale.setScalar(.36);
  material.bumpMap=null;
}

// A rolled steel lip, dark inner edge and drain on the existing sink face.
export function basin(material){
  material.onBeforeCompile=shader=>{
    shader.uniforms.steelPower=detail;
    shader.vertexShader='varying vec2 steelUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsteelUV=uv;');
    shader.fragmentShader='varying vec2 steelUV;uniform float steelPower;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=(steelUV-.5)*vec2(1.3,1.);
      vec2 q=abs(p)-vec2(.51,.35);
      float edge=length(max(q,0.))+min(max(q.x,q.y),0.)-.08;
      float inset=1.-smoothstep(-.02,.004,edge);
      float radius=length(p-vec2(.05,.14));
      float drain=1.-smoothstep(.042,.055,radius);
      float rim=exp(-abs(edge-.015)*96.)+.4*exp(-abs(radius-.059)*180.);
      float brush=.96+.04*sin(steelUV.y*440.);
      // The bowl and drain are the sink itself, so they stay when detail fades
      // out; otherwise the face reads as a flat grey lid. Only the sheen fades.
      vec3 bowl=outgoingLight*mix(1.,.24+.42*smoothstep(.0,.20,-edge),inset)*(1.-drain*.82);
      outgoingLight=mix(bowl,bowl*brush+rim*.30,steelPower);
      #include <opaque_fragment>`);
  };
}
