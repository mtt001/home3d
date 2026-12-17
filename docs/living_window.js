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
    pos.setZ(i,Math.sin(phase)*2.1+.52*Math.sin(phase*2)-1.75);
  }
  cloth.computeVertexNormals();
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=768;
  const c=canvas.getContext('2d');c.fillStyle='#eadbc4';c.fillRect(0,0,384,768);
  for(let i=0;i<8;i++){
    const x=i*48+22;
    c.strokeStyle='#a59476';c.lineWidth=1.1;c.beginPath();c.moveTo(x,0);
    c.bezierCurveTo(x+26,256,x-26,512,x,768);c.stroke();
    for(let j=0;j<8;j++){
      const y=j*96+(i%2?23:66),side=(i+j)%2?1:-1;
      c.fillStyle=['#598d91','#939965','#428494','#b4ad87'][(i+3*j)%4];
      c.beginPath();c.ellipse(x+side*8+7*Math.sin(2*Math.PI*y/768),y,6,13,side*.74,0,2*Math.PI);c.fill();
    }
  }
  const weave=canvas.getContext('2d');
  for(let i=0;i<canvas.height;i+=3){
    weave.fillStyle='rgba(84,62,42,.07)';
    weave.fillRect(0,i,canvas.width,1);
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  const curtain=new THREE.Mesh(cloth,new THREE.MeshStandardMaterial({map,emissiveMap:map,transparent:true,side:THREE.DoubleSide,roughness:.94,forceSinglePass:true}));
  curtain.position.y=drop/2;g.add(curtain);
  box(w,1,3,'#a59b86',0,drop+.5,-1.5);
  return true;
}
