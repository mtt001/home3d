// Optional, reversible warm toon pass for the Home3D scene.
export function createToonMode(THREE, scene, button) {
  const originals = new Map();
  const toonMaterials = new Set();
  const gradient = new THREE.DataTexture(new Uint8Array([74, 112, 166, 205, 255]), 5, 1, THREE.RedFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 2; skyCanvas.height = 256;
  const ctx = skyCanvas.getContext('2d');
  const skyGradient = ctx.createLinearGradient(0, 0, 0, 256);
  skyGradient.addColorStop(0, '#c9d3d1'); skyGradient.addColorStop(.55, '#e4dfd2'); skyGradient.addColorStop(1, '#f1e8d8');
  ctx.fillStyle = skyGradient; ctx.fillRect(0, 0, 2, 256);
  const sky = new THREE.CanvasTexture(skyCanvas);
  let backgroundBeforeEnable = scene.background;
  let enabled = false;
  const observer = new MutationObserver(records => {
    if (!enabled) return;
    for (const record of records) for (const node of record.addedNodes) if (node.isObject3D) applyTree(node);
  });
  observer.observe(scene, { childList: true, subtree: true });

  function stylize(material, outlined) {
    if (!material || !material.isMaterial || material.isMeshBasicMaterial || material.isMeshLineMaterial) return material;
    const toon = new THREE.MeshToonMaterial();
    toon.copy(material);
    toon.gradientMap = gradient;
    toon.color.multiply(new THREE.Color('#f0e5d2'));
    if (outlined && !toon.transparent) {
      const prior = toon.onBeforeCompile;
      toon.onBeforeCompile = shader => {
        prior?.(shader);
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `float toonEdge = smoothstep(0.16, 0.38, dot(normalize(normal), normalize(vViewPosition)));
           outgoingLight *= mix(vec3(0.24, 0.17, 0.12), vec3(1.0), toonEdge);
           #include <opaque_fragment>`
        );
      };
      toon.customProgramCacheKey = () => 'home3d-toon-soft-brown-edge-v1';
    }
    toon.needsUpdate = true;
    toonMaterials.add(toon);
    return toon;
  }

  function applyTree(root) {
    if (!enabled || !root) return;
    let inheritedOutline = false;
    for (let parent = root; parent; parent = parent.parent) inheritedOutline ||= !!(parent.userData?.isAvatar || parent.userData?.isDog);
    const visit = (object, outlined = inheritedOutline) => {
      outlined = outlined || !!(object.userData?.isAvatar || object.userData?.isDog);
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
    enabled = !!next;
    if (enabled) {
      backgroundBeforeEnable = scene.background;
      applyTree(scene);
      scene.background = sky;
    } else {
      for (const [object, material] of originals) object.material = material;
      originals.clear();
      for (const material of toonMaterials) material.dispose();
      toonMaterials.clear();
      scene.background = backgroundBeforeEnable;
    }
    button.setAttribute('aria-pressed', String(enabled));
    button.classList.toggle('on', enabled);
    button.title = enabled ? '關閉動畫風' : '開啟動畫風';
  }
  button.addEventListener('click', () => setEnabled(!enabled));
  return { applyTree, setEnabled, get enabled() { return enabled; } };
}
