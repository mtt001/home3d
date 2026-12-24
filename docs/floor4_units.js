// Neighboring 4F apartments. Plan x/y corresponds to world X/Z in centimetres.
export function buildFloor4Units(THREE, scene, data, cx, cy, labels = []) {
  const root = new THREE.Group();
  root.name = '4F 鄰戶';
  scene.add(root);
  const wallMat = new THREE.MeshLambertMaterial({color:'#fbfaf7', transparent:true, opacity:0.18, depthWrite:false});
  const glassMat = new THREE.MeshLambertMaterial({color:'#9fd3f5', transparent:true, opacity:0.22, depthWrite:false});
  const edgeMat = new THREE.LineBasicMaterial({color:'#8d999f', transparent:true, opacity:0.65});
  // One mesh per flat and material: every piece was its own draw, over fifty of them in the overview.
  const walls = [];
  function piece(w, start, end, bottom, top, mat) {
    if (end-start < 0.01 || top-bottom < 0.01) return;
    const dx=w.b[0]-w.a[0], dz=w.b[1]-w.a[1], len=Math.hypot(dx,dz);
    const t=(start+end)/2/len;
    const box=new THREE.BoxGeometry(end-start,top-bottom,w.t).toNonIndexed();
    box.rotateY(-Math.atan2(dz,dx));
    box.translate(w.a[0]+dx*t-cx,(bottom+top)/2,w.a[1]+dz*t-cy);
    pieces.get(mat).push(box);
  }
  const pieces = new Map([[wallMat, []], [glassMat, []]]);
  function merge(id) {
    for (const [mat, boxes] of pieces) {
      if (!boxes.length) continue;
      const geometry = new THREE.BufferGeometry();
      for (const name of ['position', 'normal']) {
        const all = new Float32Array(boxes.reduce((n, g) => n + g.attributes[name].array.length, 0));
        let at = 0;
        for (const g of boxes) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
        geometry.setAttribute(name, new THREE.BufferAttribute(all, 3));
      }
      boxes.pieces = boxes.map(g => { g.computeBoundingBox(); return g.boundingBox.clone(); });
      for (const g of boxes.splice(0)) g.dispose();
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.name = '4F 鄰戶 ' + id + ' walls';
      mesh.userData.pieces = boxes.pieces;
      mesh.onBeforeRender = () => {};   // its visibility is set below: the render batchers must leave it alone
      root.add(mesh); walls.push(mesh);
    }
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
    merge(unit.id);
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
  // Cull by the pieces, not the whole mesh: a view between them draws nothing, as before. The scene
  // hook sees whichever camera is drawing (follow, dog's view), after its matrices are up to date.
  const frustum = new THREE.Frustum(), projection = new THREE.Matrix4(), box = new THREE.Box3();
  const prior = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, drawn, camera) {
    prior?.apply(this, arguments);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const mesh of walls) mesh.visible = !!camera.isArrayCamera || mesh.userData.pieces.some(piece => {
      box.copy(piece);
      box.min.y *= mesh.scale.y; box.max.y *= mesh.scale.y;
      return frustum.intersectsBox(box);
    });
  };
  return {
    root,
    setVisible(visible) { root.visible=visible; },
    setWallScale(f) {
      // Every piece is measured from the floor, so the whole mesh scales with it.
      for (const mesh of walls) mesh.scale.y = f;
    }
  };
}
