const USDZ_MIME = 'model/vnd.usdz+zip';

function copyGeometry(geometry, THREE) {
  copyGeometry.cache ||= new WeakMap();
  if (copyGeometry.cache.has(geometry)) return copyGeometry.cache.get(geometry);
  copyGeometry.shared ||= new Map();
  const p = geometry.parameters || {};
  let key = null, candidate = null, scale = [1, 1, 1];
  const segment = (value, limit, minimum = 3) => Math.max(minimum, Math.min(limit, value || limit));
  if (geometry.type === 'BoxGeometry') {
    key = 'box:unit'; candidate = () => new THREE.BoxGeometry(1, 1, 1);
    scale = [p.width || 1, p.height || 1, p.depth || 1];
  } else if (geometry.type === 'SphereGeometry') {
    const widthSegments = segment(p.widthSegments, 10, 6), heightSegments = segment(p.heightSegments, 8, 4);
    const shape = [widthSegments, heightSegments, p.phiStart || 0, p.phiLength ?? Math.PI * 2,
      p.thetaStart || 0, p.thetaLength ?? Math.PI];
    key = `sphere:${shape.join(':')}`;
    candidate = () => new THREE.SphereGeometry(1, ...shape);
    scale = [p.radius || 1, p.radius || 1, p.radius || 1];
  } else if (geometry.type === 'CylinderGeometry') {
    const radius = Math.max(p.radiusTop || 0, p.radiusBottom || 0, 0.0001);
    const shape = [(p.radiusTop || 0) / radius, (p.radiusBottom || 0) / radius,
      segment(p.radialSegments, 10, 6), 1, !!p.openEnded, p.thetaStart || 0, p.thetaLength ?? Math.PI * 2];
    key = `cylinder:${shape.join(':')}`;
    candidate = () => new THREE.CylinderGeometry(...shape);
    scale = [radius, p.height || 1, radius];
  } else if (geometry.type === 'TorusGeometry') {
    const outer = Math.max((p.radius || 0) + (p.tube || 0), 0.0001);
    const shape = [(p.radius || 0) / outer, (p.tube || 0) / outer,
      segment(p.radialSegments, 6, 4), segment(p.tubularSegments, 12, 6), p.arc ?? Math.PI * 2];
    key = `torus:${shape.join(':')}`;
    candidate = () => new THREE.TorusGeometry(...shape);
    scale = [outer, outer, outer];
  } else if (geometry.type === 'CircleGeometry') {
    const shape = [segment(p.segments, 12, 6), p.thetaStart || 0, p.thetaLength ?? Math.PI * 2];
    key = `circle:${shape.join(':')}`;
    candidate = () => new THREE.CircleGeometry(1, ...shape);
    scale = [p.radius || 1, p.radius || 1, 1];
  } else if (geometry.type === 'PlaneGeometry') {
    const shape = [p.widthSegments || 1, p.heightSegments || 1];
    key = `plane:${shape.join(':')}`;
    candidate = () => new THREE.PlaneGeometry(1, 1, ...shape);
    scale = [p.width || 1, p.height || 1, 1];
  }
  let exported = geometry.clone();
  if (key) {
    if (!copyGeometry.shared.has(key)) copyGeometry.shared.set(key, candidate());
    exported = copyGeometry.shared.get(key);
  }
  const result = {geometry:exported, scale};
  copyGeometry.cache.set(geometry, result);
  return result;
}

function isTinyDetail(source, THREE) {
  if (!source.isMesh || source.isInstancedMesh || !source.geometry) return false;
  const geometry = source.geometry, p = geometry.parameters || {};
  let size;
  if (geometry.type === 'BoxGeometry') size = new THREE.Vector3(p.width, p.height, p.depth);
  else if (geometry.type === 'SphereGeometry') size = new THREE.Vector3(2*p.radius, 2*p.radius, 2*p.radius);
  else if (geometry.type === 'CylinderGeometry') size = new THREE.Vector3(2*Math.max(p.radiusTop, p.radiusBottom), p.height, 2*Math.max(p.radiusTop, p.radiusBottom));
  else if (geometry.type === 'TorusGeometry') size = new THREE.Vector3(2*(p.radius+p.tube), 2*(p.radius+p.tube), 2*p.tube);
  else if (geometry.type === 'CircleGeometry') size = new THREE.Vector3(2*p.radius, 2*p.radius, 0);
  else if (geometry.type === 'PlaneGeometry') size = new THREE.Vector3(p.width, p.height, 0);
  else {
    const copy = geometry.clone();
    copy.computeBoundingBox();
    size = copy.boundingBox?.getSize(new THREE.Vector3());
    copy.dispose();
  }
  if (!size) return false;
  return Math.max(size.x * Math.abs(source.scale.x), size.y * Math.abs(source.scale.y), size.z * Math.abs(source.scale.z)) <= 2.5;
}

export async function detectAR(nav,link,timeout=3000){
  const ios=/iPhone|iPad|iPod/.test(nav.userAgent) ||
    (nav.platform==='MacIntel' && nav.maxTouchPoints>1);
  try{
    if(ios && link.relList?.supports?.('ar'))return 'quicklook';
  }catch{/* Older WebKit may reject the token. */}
  let timer;
  try{
    if(!nav.xr?.isSessionSupported)return 'none';
    return await Promise.race([
      nav.xr.isSessionSupported('immersive-ar').then(ok=>ok?'webxr':'none'),
      new Promise(resolve=>{timer=setTimeout(()=>resolve('unknown'),timeout);})
    ]);
  }catch{return 'unknown';}
  finally{clearTimeout(timer);}
}

export function arHint(mode){
  if(mode==='checking')return '載入中・正在確認 AR 支援…';
  if(mode==='quicklook')return '支援 Quick Look。選擇比例，封裝完成後點「在 AR 中檢視」。';
  const reason=mode==='webxr'?'裝置支援 WebXR，但本頁僅提供 USDZ Quick Look。':
    mode==='unknown'?'無法確認 AR 支援。':'此裝置不支援 AR。';
  return reason+'請用 iPhone 或 iPad 的 Safari 開啟同一頁，或在此選比例下載 USDZ。';
}

function cloneMaterial(material, THREE) {
  if (!material) return material;
  const source = Array.isArray(material) ? material : [material];
  const converted = source.map(old => {
    cloneMaterial.cache ||= new WeakMap();
    if (cloneMaterial.cache.has(old)) return cloneMaterial.cache.get(old);
    const props = {color: old.color?.clone?.() ?? new THREE.Color(0xffffff),
      map: usableImage(old.map) ? old.map : null, side: old.side, transparent: old.transparent,
      opacity: old.opacity, alphaMap: usableImage(old.alphaMap) ? old.alphaMap : null,
      roughness: 0.82, metalness: 0};
    if (old.emissive) props.emissive = old.emissive.clone();
    if (usableImage(old.alphaMap)) props.alphaMap = old.alphaMap;
    const result = new THREE.MeshStandardMaterial(props);
    cloneMaterial.cache.set(old, result);
    return result;
  });
  return Array.isArray(material) ? converted : converted[0];
}

function usableImage(texture) {
  if (!texture?.isTexture) return false;
  const image = texture.source?.data ?? texture.image;
  if (!image) return false;
  const kind = Object.prototype.toString.call(image);
  const isImage = kind === '[object HTMLImageElement]' || kind === '[object ImageBitmap]' ||
    kind === '[object HTMLCanvasElement]' || kind === '[object OffscreenCanvas]';
  const width = image.naturalWidth || image.videoWidth || image.width || 0;
  const height = image.naturalHeight || image.videoHeight || image.height || 0;
  return isImage && width > 0 && height > 0 && !image.videoWidth;
}

function isExportable(source) {
  return source.visible !== false && !source.isSprite && !source.isLine && !source.isLineSegments &&
    !source.isPoints && !source.isLight && !source.isCamera && !source.isBoxHelper &&
    !source.userData?.excludeFromAR && !source.userData?.isDog;
}

function copyRenderable(source, THREE, {furniture = false, preserveDetails = false} = {}) {
  if (!isExportable(source)) return null;
  if (furniture && !preserveDetails && isTinyDetail(source, THREE)) return null;
  if (source.isInstancedMesh) {
    const group = new THREE.Group();
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
    const limit = Math.min(source.count, 5000);
    const geometry = copyGeometry(source.geometry, THREE);
    for (let i = 0; i < limit; i++) {
      source.getMatrixAt(i, matrix);
      const mesh = new THREE.Mesh(geometry.geometry, cloneMaterial(source.material, THREE));
      matrix.decompose(position, quaternion, scale);
      mesh.position.copy(position); mesh.quaternion.copy(quaternion);
      mesh.scale.copy(scale).multiply(new THREE.Vector3(...geometry.scale));
      group.add(mesh);
    }
    return group;
  }
  const copy = source.clone(false);
  if (source.isMesh) {
    const geometry = copyGeometry(source.geometry, THREE);
    copy.geometry = geometry.geometry;
    copy.scale.multiply(new THREE.Vector3(...geometry.scale));
    copy.material = cloneMaterial(source.material, THREE);
  }
  copy.children = [];
  for (const child of source.children) {
    const childCopy = copyRenderable(child, THREE, {furniture, preserveDetails});
    if (childCopy) copy.add(childCopy);
  }
  return copy;
}

function releaseTree(root) {
  root.traverse(object => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) if (material) material.dispose();
  });
}

// Attach independently of the large scene module and its asynchronous imports.
const entries=new WeakMap();
export function prepareAREntry(button){
  if(entries.has(button))return entries.get(button);
  const dialog=document.getElementById('arDialog');
  const support=document.getElementById('arSupport');
  const state=document.getElementById('arState');
  const entry={mode:'checking',hide:()=>{dialog.hidden=true;},loading:()=>{
    dialog.hidden=false;
    state.textContent='載入中・等待室內模型…';
    clearTimeout(entry.timer);
    entry.timer=setTimeout(()=>state.textContent='模型尚未就緒，請重新整理後再試。',15000);
  }};
  entries.set(button,entry);
  button.addEventListener('click',entry.loading);
  document.getElementById('arClose').addEventListener('click',entry.hide);
  dialog.querySelectorAll('[data-ar-scale]').forEach(option=>option.disabled=true);
  support.textContent=arHint(entry.mode);
  detectAR(navigator,document.getElementById('arLink')).then(result=>{
    entry.mode=result;
    support.textContent=arHint(result);
  });
  return entry;
}

export function setupARExport({THREE, scene, lowerFloors, openRoot, furnRoot, labels, getItems, floorY = 0, center, button}) {
  const dialog = document.getElementById('arDialog');
  const state = document.getElementById('arState');
  const link = document.getElementById('arLink');
  const download = document.getElementById('arDownload');
  const retry = document.getElementById('arRetry');
  const options = [...dialog.querySelectorAll('[data-ar-scale]')];
  let busy = false, dismissed = false, blobUrl = null, lastScale = null;

  const entry=prepareAREntry(button);
  button.removeEventListener('click',entry.loading);
  document.getElementById('arClose').removeEventListener('click',entry.hide);
  clearTimeout(entry.timer);
  if(!dialog.hidden)queueMicrotask(()=>button.click());
  function clearURL() {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null; link.removeAttribute('href'); download.removeAttribute('href');
    link.hidden = download.hidden = true;
  }
  function close() {
    dismissed = true; dialog.hidden = true; clearURL(); retry.hidden = true; state.textContent = '';
  }
  function fail(error) {
    state.textContent = `匯出失敗：${error?.message || '未知錯誤'}。可重試。`;
    retry.hidden = false; busy = false; options.forEach(option => option.disabled = false);
  }
  function makeExportScene(scale) {
    scene.updateMatrixWorld(true);
    const result = new THREE.Scene();
    const labelsSet = new Set(labels);
    // Restrict the separately built window surroundings to the apartment footprint.
    for (const child of openRoot.children) {
      if (!isExportable(child) || child.name.includes('Site')) continue;
      child.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(child);
      if (box.isEmpty() || box.min.y < -20 || box.max.y > 420) continue;
      if (box.max.x < center.x * -1 - 120 || box.min.x > center.x * -1 + 1100 ||
          box.max.z < center.z * -1 - 180 || box.min.z > center.z * -1 + 840) continue;
      result.add(copyRenderable(child, THREE));
    }
    for (const child of scene.children) {
      if (child === lowerFloors || child === openRoot || child === furnRoot || labelsSet.has(child) || !isExportable(child)) continue;
      // The apartment shell, slab and room finish meshes are scene-level objects.
      if (child.isMesh || child.isGroup) result.add(copyRenderable(child, THREE));
    }
    for (const child of furnRoot.children) {
      const item = getItems().find(candidate => candidate.id === child.userData.id);
      if (item?.visible === false || item?.category === 'dog' || !isExportable(child)) continue;
      const copy = copyRenderable(child, THREE, {furniture:true, preserveDetails:item?.category === 'doordeco'});
      if (copy) result.add(copy);
    }
    // Existing world X/Z are centred around cx/cy; only Y needs floor datum correction.
    result.scale.setScalar(0.01 * scale);
    result.position.y = -floorY * 0.01 * scale;
    result.updateMatrixWorld(true);
    return result;
  }

  async function exportAt(scale) {
    if (busy) return;
    busy = true; lastScale = scale; clearURL(); retry.hidden = true;
    options.forEach(option => option.disabled = true);
    state.textContent = '載入中 1/3・準備匯出工具…';
    let exportScene;
    try {
      cloneMaterial.cache = new WeakMap();
      copyGeometry.cache = new WeakMap();
      copyGeometry.shared = new Map();
      const {USDZExporter} = await import('three/addons/exporters/USDZExporter.js');
      state.textContent = '載入中 2/3・整理室內模型…';
      await new Promise(resolve=>setTimeout(resolve,32));
      exportScene = makeExportScene(scale);
      exportScene.updateMatrixWorld(true);
      state.textContent = '載入中 3/3・封裝 USDZ…';
      await new Promise(resolve=>setTimeout(resolve,32));
      const data = await new USDZExporter().parse(exportScene, {quickLookCompatible:true});
      const blob = data instanceof Blob ? data : new Blob([data], {type:USDZ_MIME});
      if (!blob.size) throw new Error('產生的檔案是空的');
      blobUrl = URL.createObjectURL(new Blob([blob], {type:USDZ_MIME}));
      if (dismissed) { clearURL(); busy = false; options.forEach(option => option.disabled = false); return; }
      link.href = blobUrl; link.hidden = false;
      download.href = blobUrl; download.download = `home3d-4c-${scale === 0.02 ? '1-50' : '1-1'}.usdz`; download.hidden = false;
      state.textContent = `完成・${(blob.size / 1024 / 1024).toFixed(1)} MB。${entry.mode==='quicklook' ? '點「在 AR 中檢視」開啟 Quick Look。' : '可下載 USDZ 檔案。'}`;
      if (entry.mode!=='quicklook') link.hidden = true;
      busy = false; options.forEach(option => option.disabled = false);
    } catch (error) {
      console.error('Home3D USDZ export failed', error);
      if (dismissed) { busy = false; options.forEach(option => option.disabled = false); }
      else fail(error);
    } finally {
      if (exportScene) releaseTree(exportScene);
    }
  }

  button.addEventListener('click', () => {
    dismissed=false;
    dialog.hidden=false;
    const outside=globalThis.__fpvActive || document.body.classList.contains('tower-mode');
    if(!busy){
      options.forEach(option=>option.disabled=!!outside);
      state.textContent=outside?'請先退出第一人稱或返回室內，再匯出模型。':'請選擇模型比例。';
    }else if(!state.textContent)state.textContent='載入中・正在匯出…';
    document.getElementById('arClose').focus({preventScroll:true});
  });
  options.forEach(option => option.addEventListener('click', () => exportAt(Number(option.dataset.arScale))));
  retry.addEventListener('click', () => { if (lastScale !== null) exportAt(lastScale); });
  document.getElementById('arClose').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.hidden) close(); });
}
