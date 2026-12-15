// Neighboring 4F apartments. Plan x/y corresponds to world X/Z in centimetres.
export function buildFloor4Units(THREE, scene, data, cx, cy, labels = []) {
  const root = new THREE.Group();
  root.name = '4F 鄰戶';
  scene.add(root);
  const wallMat = new THREE.MeshLambertMaterial({color:'#fbfaf7', transparent:true, opacity:0.18, depthWrite:false});
  const glassMat = new THREE.MeshLambertMaterial({color:'#9fd3f5', transparent:true, opacity:0.22, depthWrite:false});
  const edgeMat = new THREE.LineBasicMaterial({color:'#8d999f', transparent:true, opacity:0.65});
  const walls = [];
  function piece(w, start, end, bottom, top, mat) {
    if (end-start < 0.01 || top-bottom < 0.01) return;
    const dx=w.b[0]-w.a[0], dz=w.b[1]-w.a[1], len=Math.hypot(dx,dz);
    const t=(start+end)/2/len;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(end-start,1,w.t),mat);
    mesh.position.set(w.a[0]+dx*t-cx,(bottom+top)/2,w.a[1]+dz*t-cy);
    mesh.rotation.y=-Math.atan2(dz,dx);
    mesh.userData.bounds=[bottom,top];
    root.add(mesh); walls.push(mesh);
  }
  for (const unit of data.units4) {
    const points=unit.outline.map(([x,z])=>new THREE.Vector3(x-cx,0.8,z-cy));
    root.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),edgeMat));
    unit.walls.forEach((w,i)=>{
      const len=Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1]);
      const ops=unit.openings.filter(o=>o.wall===i).sort((a,b)=>a.offset-b.offset);
      let cursor=0;
      for (const o of ops) {
        piece(w,cursor,o.offset,0,w.h,wallMat);
        if (o.sill>0) piece(w,o.offset,o.offset+o.width,0,o.sill,wallMat);
        piece(w,o.offset,o.offset+o.width,o.top,w.h,wallMat);
        if (o.type==='window') piece(w,o.offset,o.offset+o.width,o.sill,o.top,glassMat);
        cursor=o.offset+o.width;
      }
      piece(w,cursor,len,0,w.h,wallMat);
    });
    for (const r of unit.rooms) {
      const c=document.createElement('canvas'); c.width=512; c.height=160;
      const g=c.getContext('2d'); g.textAlign='center'; g.fillStyle='#1f2328';
      g.font='bold 54px -apple-system, "PingFang TC", sans-serif'; g.fillText(unit.id+' '+r.name,256,70);
      g.font='36px -apple-system, "PingFang TC", sans-serif'; g.fillStyle='#555'; g.fillText(r.area.toFixed(2)+' m²',256,130);
      const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), depthTest:false,transparent:true}));
      sp.position.set(r.at[0]-cx,40,r.at[1]-cy); sp.scale.set(155,49,1); sp.renderOrder=10; sp.userData.neighborLabel=true;
      root.add(sp); labels.push(sp);
    }
  }
  return {
    root,
    setVisible(visible) { root.visible=visible; },
    setWallScale(f) {
      for (const mesh of walls) {
        const [bottom,top]=mesh.userData.bounds;
        mesh.scale.y=(top-bottom)*f;
        mesh.position.y=(top+bottom)*f/2;
      }
    }
  };
}
