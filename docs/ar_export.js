const USDZ_MIME = 'model/vnd.usdz+zip';

function copyGeometry(geometry) {
  copyGeometry.cache ||= new WeakMap();
  if (!copyGeometry.cache.has(geometry)) copyGeometry.cache.set(geometry, geometry.clone());
  return copyGeometry.cache.get(geometry);
}

function isAppleAR() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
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

function copyRenderable(source, THREE) {
  if (!isExportable(source)) return null;
  if (source.isInstancedMesh) {
    const group = new THREE.Group();
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
    const limit = Math.min(source.count, 5000);
    for (let i = 0; i < limit; i++) {
      source.getMatrixAt(i, matrix);
      const mesh = new THREE.Mesh(copyGeometry(source.geometry), cloneMaterial(source.material, THREE));
      matrix.decompose(position, quaternion, scale);
      mesh.position.copy(position); mesh.quaternion.copy(quaternion); mesh.scale.copy(scale);
      group.add(mesh);
    }
    return group;
  }
  const copy = source.clone(false);
  if (source.isMesh) {
    copy.geometry = copyGeometry(source.geometry);
    copy.material = cloneMaterial(source.material, THREE);
  }
  copy.children = [];
  for (const child of source.children) {
    const childCopy = copyRenderable(child, THREE);
    if (childCopy) copy.add(childCopy);
  }
  return copy;
}

function mergeMeshes(root, THREE, mergeGeometries) {
  root.updateMatrixWorld(true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const buckets = new Map();
  root.traverse(object => {
    if (!object.isMesh || object.isSkinnedMesh || object.isInstancedMesh || object.children.length || !object.geometry || Array.isArray(object.material)) return;
    const geometry = object.geometry.clone().applyMatrix4(inverseRoot.clone().multiply(object.matrixWorld));
    const signature = Object.entries(geometry.attributes).sort(([a], [b]) => a.localeCompare(b))
      .map(([name, attribute]) => `${name}:${attribute.itemSize}:${attribute.array.constructor.name}:${attribute.normalized}`).join('|');
    const key = `${object.material.id}:${signature}:${geometry.index ? 'i' : 'n'}`;
    if (!buckets.has(key)) buckets.set(key, {material:object.material, geometries:[], objects:[]});
    buckets.get(key).geometries.push(geometry);
    buckets.get(key).objects.push(object);
  });
  for (const {material, geometries, objects} of buckets.values()) {
    if (geometries.length < 2) { for (const geometry of geometries) geometry.dispose(); continue; }
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    for (const object of objects) object.visible = false;
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = 'AR merged interior';
    root.add(mesh);
  }
}

function releaseTree(root) {
  root.traverse(object => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) if (material) material.dispose();
  });
}

export function setupARExport({THREE, scene, lowerFloors, openRoot, furnRoot, labels, getItems, floorY = 0, center, button}) {
  const dialog = document.getElementById('arDialog');
  const state = document.getElementById('arState');
  const link = document.getElementById('arLink');
  const download = document.getElementById('arDownload');
  const retry = document.getElementById('arRetry');
  const options = [...dialog.querySelectorAll('[data-ar-scale]')];
  let busy = false, dismissed = false, blobUrl = null, lastScale = null;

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
      const copy = copyRenderable(child, THREE);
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
    state.textContent = '正在整理室內模型…';
    let exportScene;
    try {
      cloneMaterial.cache = new WeakMap();
      copyGeometry.cache = new WeakMap();
      const {USDZExporter} = await import('three/addons/exporters/USDZExporter.js');
      const {mergeGeometries} = await import('three/addons/utils/BufferGeometryUtils.js');
      exportScene = makeExportScene(scale);
      mergeMeshes(exportScene, THREE, mergeGeometries);
      exportScene.updateMatrixWorld(true);
      state.textContent = '正在封裝 USDZ…';
      const data = await new USDZExporter().parse(exportScene, {quickLookCompatible:true});
      const blob = data instanceof Blob ? data : new Blob([data], {type:USDZ_MIME});
      if (!blob.size) throw new Error('產生的檔案是空的');
      blobUrl = URL.createObjectURL(new Blob([blob], {type:USDZ_MIME}));
      if (dismissed) { clearURL(); busy = false; options.forEach(option => option.disabled = false); return; }
      link.href = blobUrl; link.hidden = false;
      download.href = blobUrl; download.download = `home3d-4c-${scale === 0.02 ? '1-50' : '1-1'}.usdz`; download.hidden = false;
      state.textContent = `完成・${(blob.size / 1024 / 1024).toFixed(1)} MB。${isAppleAR() ? '點「在 AR 中檢視」開啟 Quick Look。' : '可下載 USDZ 檔案。'}`;
      if (!isAppleAR()) link.hidden = true;
      busy = false; options.forEach(option => option.disabled = false);
    } catch (error) {
      console.error('Home3D USDZ export failed', error);
      if (dismissed) { busy = false; options.forEach(option => option.disabled = false); }
      else fail(error);
    } finally {
      if (exportScene) releaseTree(exportScene);
    }
  }

  button.addEventListener('click', () => { if (!globalThis.__fpvActive && !document.body.classList.contains('tower-mode')) { dismissed = false; dialog.hidden = false; } });
  options.forEach(option => option.addEventListener('click', () => exportAt(Number(option.dataset.arScale))));
  retry.addEventListener('click', () => { if (lastScale !== null) exportAt(lastScale); });
  document.getElementById('arClose').addEventListener('click', close);
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.hidden) close(); });
}
