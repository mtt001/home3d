// A compact, seamless textile swatch: fine cross-weave with scattered, varied botanical sprigs.
function makeCurtainWeave(T) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const c = canvas.getContext('2d');
  c.fillStyle = '#eee8d9'; c.fillRect(0, 0, 256, 256);
  // Low-contrast warp and weft keep the cream cloth tactile without looking striped.
  for (let i = 0; i < 256; i += 3) {
    c.strokeStyle = i % 6 ? 'rgba(139,125,101,.055)' : 'rgba(255,255,255,.22)';
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke();
    c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke();
  }
  const sprigs = [[32,37,-.25], [101,25,.38], [183,48,-.45], [224,111,.25],
    [67,135,.2], [145,159,-.3], [24,218,.45], [204,228,-.2]];
  for (const [x,y,a] of sprigs) {
    c.save(); c.translate(x,y); c.rotate(a); c.lineWidth = 1.35;
    c.strokeStyle = 'rgba(105,119,82,.65)'; c.beginPath(); c.moveTo(0,19); c.quadraticCurveTo(-2,8,0,-19); c.stroke();
    for (let j=0;j<4;j++) {
      const yy=12-j*8;
      for (const side of [-1,1]) {
        c.fillStyle = j%2 ? 'rgba(145,157,111,.72)' : 'rgba(124,143,99,.7)';
        c.beginPath(); c.ellipse(side*4,yy,2.2,4.6,side*.55,0,Math.PI*2); c.fill();
      }
    }
    c.fillStyle='rgba(182,112,96,.82)';
    for (const [bx,by] of [[-2,-15],[3,-11],[0,-7]]) { c.beginPath(); c.arc(bx,by,2.8,0,Math.PI*2); c.fill(); }
    c.restore();
  }
  const tex = new T.CanvasTexture(canvas); tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace; tex.repeat.set(1.5, 3); return tex;
}

// Detailed living-room window furniture. Coordinates are local to the furniture origin;
// the rack and curtain remain ordinary editable furniture objects in the caller.
export function makeWindowFurniture(THREE, g, f, w, d, h) {
  const box = (sx, sy, sz, color, x, y, z, mat = null) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      mat || new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };
  const cylinder = (radiusTop, radiusBottom, height, color, x, y, z, radial = 12) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial),
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };

  if (f.id === '客廳掃描-10') {
    const width = w, depth = d - 6, height = h;
    const black = new THREE.MeshLambertMaterial({ color: '#17191b' });
    // Four slender uprights and open wire shelves; front is +z.
    for (const x of [-width / 2 + 1.2, width / 2 - 1.2]) {
      for (const z of [-depth / 2 + 1.2, depth / 2 - 1.2]) {
        cylinder(0.85, 0.85, height, '#17191b', x, height / 2, z, 8);
      }
    }
    for (const y of [3, 48, 93, 138, 157]) {
      box(width - 3, 1.5, 1.5, '#17191b', 0, y, -depth / 2 + 1.2, black);
      box(width - 3, 1.5, 1.5, '#17191b', 0, y, depth / 2 - 1.2, black);
      for (let x = -width / 2 + 5; x < width / 2 - 3; x += 5) {
        box(1, 1.1, depth - 3, '#17191b', x, y, 0, black);
      }
      for (let z = -depth / 2 + 5; z < depth / 2 - 3; z += 5) {
        box(width - 3, 1.1, 1, '#17191b', 0, y, z, black);
      }
    }
    // Folded cream fabric sits fully on the upper shelf.
    box(38, 5, 27, '#e8dfce', -4, 141.05, -5);
    box(33, 4, 25, '#f1eadc', -5, 145.55, -4);
    box(28, 3, 22, '#e5dac7', -3, 149.05, -4);
    // Two woven storage baskets on a middle shelf, modeled as solid, low-detail bins.
    for (const x of [-16, 14]) {
      box(20, 17, 20, '#b58b62', x, 57.05, -7);
      box(20, 2, 20, '#c49a70', x, 66.55, -7);
      for (let y = 52; y <= 64; y += 4) box(19, 0.8, 0.8, '#8f6b4c', x, y, 3.2);
    }
    // Folded quilt, lower storage tubs and a soft case above the wire deck.
    for(const [y,tint] of [[3,'#947664'],[93,'#696269']]){
      box(43,22,32,tint,1,y+11.55,0);
      box(44,2,33,'#c3bdb4',1,y+23.55,0);
      box(11,4,.4,'#e5dfd2',1,y+14,16.15);
    }
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1,24,12),new THREE.MeshLambertMaterial({color:'#802f49'}));
    bag.scale.set(27,8,17); bag.position.set(0,165,0); g.add(bag);
    const front=depth/2-1;
    box(17,34,3,'#807a74',-17,114,front+1.5).rotation.z=.06;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(7,.65,6,18,Math.PI),black);
    handle.position.set(-17,130.7,front+1);g.add(handle);
    // Keep the back of the rack clear of the curtain, within the scanned footprint.
    for(const child of g.children) child.position.z+=3;
    return true;
  }
  if(f.id!=='客廳-6') return false;
  const drop=Math.min(h,219);
  const cloth=new THREE.PlaneGeometry(w,drop,144,22),pos=cloth.attributes.position;
  for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)/w+.5,v=pos.getY(i)/drop+.5;
    const phase=u*24*Math.PI+.5*Math.sin(10*u+3*v);
    pos.setZ(i,Math.sin(phase)*1.1+.24*Math.sin(phase*2)-2.65);
  }
  cloth.computeVertexNormals();
  const map=makeCurtainWeave(THREE);
  const curtain=new THREE.Mesh(cloth,new THREE.MeshStandardMaterial({map,emissiveMap:map,transparent:true,side:THREE.DoubleSide,roughness:.94,forceSinglePass:true}));
  curtain.position.y=drop/2;g.add(curtain);
  box(w,1,3,'#a59b86',0,drop+.5,-1.5);
  return true;
}
