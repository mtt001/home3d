// Optional, reversible warm toon pass for the Home3D scene.
export function createToonMode(THREE, scene, button) {
  const originals = new Map();
  const toonMaterials = new Set();
  const materialToons = new Map();
  const gradient = new THREE.DataTexture(new Uint8Array([74, 132, 205, 255]), 4, 1, THREE.RedFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 2;
  skyCanvas.height = 256;
  const ctx = skyCanvas.getContext('2d');
  const skyGradient = ctx.createLinearGradient(0, 0, 0, 256);
  skyGradient.addColorStop(0, '#a9d9f5');
  skyGradient.addColorStop(.58, '#d9e8f3');
  skyGradient.addColorStop(1, '#f2c6b8');
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, 2, 256);
  const sky = new THREE.CanvasTexture(skyCanvas);
  sky.colorSpace = THREE.SRGBColorSpace;

  let backgroundBeforeEnable = scene.background;
  let enabled = false;
  let beforeEnable = () => {};

  function stylize(material, outlined) {
    if (!material?.isMaterial || !(
      material.isMeshStandardMaterial || material.isMeshPhysicalMaterial ||
      material.isMeshLambertMaterial || material.isMeshPhongMaterial
    )) return material;

    const toon = new THREE.MeshToonMaterial();
    THREE.Material.prototype.copy.call(toon, material);
    for (const key of [
      'color', 'map', 'lightMap', 'lightMapIntensity', 'aoMap', 'aoMapIntensity',
      'emissive', 'emissiveMap', 'emissiveIntensity', 'specularMap', 'alphaMap',
      'envMap', 'combine', 'reflectivity', 'refractionRatio', 'wireframe',
      'flatShading', 'side', 'vertexColors', 'opacity', 'transparent', 'depthFunc',
      'depthTest', 'depthWrite', 'colorWrite', 'polygonOffset', 'polygonOffsetFactor',
      'polygonOffsetUnits', 'alphaTest', 'visible', 'fog', 'toneMapped', 'name'
    ]) {
      const value = material[key];
      if (value?.isColor) toon[key]?.copy(value);
      else if (value?.isTexture || typeof value !== 'object') toon[key] = value;
    }
    toon.gradientMap = gradient;
    toon.color.multiply(new THREE.Color('#f0e5d2'));
    if (outlined && !toon.transparent) {
      const prior = toon.onBeforeCompile;
      toon.onBeforeCompile = shader => {
        prior?.(shader);
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `float toonEdge = smoothstep(0.28, 0.58, dot(normalize(normal), normalize(vViewPosition)));
           outgoingLight *= mix(vec3(0.24, 0.17, 0.12), vec3(1.0), toonEdge);
           #include <opaque_fragment>`
        );
      };
      toon.customProgramCacheKey = () => 'home3d-toon-soft-brown-edge-v2';
    }
    toon.needsUpdate = true;
    toonMaterials.add(toon);
    materialToons.set(material, toon);
    return toon;
  }

  function applyTree(root) {
    if (!enabled || !root) return;
    let inheritedOutline = false;
    for (let parent = root; parent; parent = parent.parent) inheritedOutline ||= !!(parent.userData?.isAvatar || parent.userData?.isDog);
    const visit = (object, outlined = inheritedOutline) => {
      outlined ||= !!(object.userData?.isAvatar || object.userData?.isDog);
      if (object.material && !originals.has(object)) {
        const original = object.material;
        originals.set(object, original);
        object.material = Array.isArray(original) ? original.map(material => stylize(material, outlined)) : stylize(original, outlined);
      }
      for (const child of object.children) visit(child, outlined);
    };
    visit(root);
  }

  function setEnabled(next) {
    const turningOn = !!next;
    if (!turningOn) beforeEnable();
    if (turningOn === enabled) return;
    if (turningOn) {
      beforeEnable();
      backgroundBeforeEnable = scene.background;
      enabled = true;
      applyTree(scene);
      scene.background = sky;
    } else {
      enabled = false;
      for (const [object, material] of originals) object.material = material;
      originals.clear();
      for (const material of toonMaterials) material.dispose();
      toonMaterials.clear();
      materialToons.clear();
      scene.background = backgroundBeforeEnable;
    }
    button.setAttribute('aria-pressed', String(enabled));
    button.classList.toggle('on', enabled);
    button.title = enabled ? '關閉動畫風' : '開啟動畫風';
  }

  button.addEventListener('click', () => setEnabled(!enabled));
  function syncTransparency() {
    for (const original of originals.values()) {
      const sync = material => {
        const toon = materialToons.get(material);
        if (!toon) return;
        toon.opacity = material.opacity;
        toon.transparent = material.transparent;
        toon.depthWrite = material.depthWrite;
        toon.needsUpdate = true;
      };
      if (Array.isArray(original)) original.forEach(sync);
      else sync(original);
    }
  }
  return { applyTree, setEnabled, syncTransparency, setBeforeEnable(callback) { beforeEnable = callback || (() => {}); }, get enabled() { return enabled; } };
}
