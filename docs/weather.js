// Small exterior-only seasonal tint and optional courtyard rain. No clock or light changes.
const SEASON_TINTS = Object.freeze({
  spring: 0xa8d86b,
  summer: 0x7fba55,
  autumn: 0xc77b3b,
  winter: 0x929d85,
});

export function tintFoliage(originalHex, season) {
  const tint = SEASON_TINTS[season];
  if (tint === undefined) return originalHex;
  const amount = season === 'autumn' ? 0.34 : 0.27;
  let result = 0;
  for (const shift of [16, 8, 0]) {
    const base = (originalHex >> shift) & 255, target = (tint >> shift) & 255;
    result |= Math.round(base + (target - base) * amount) << shift;
  }
  return result;
}

let selectedSeason='original';
const listeners=new Set();
export function observeSeason(onSeason){
  listeners.add(onSeason);
  onSeason(selectedSeason);
  return ()=>listeners.delete(onSeason);
}
export function createWeather(THREE, { garden, trees, reducedMotion = false, motionQuery = null } = {}) {
  const foliage = new Map();
  const roots = [garden, trees].filter(Boolean);
  for (const root of roots) root.traverse(object => {
    if (object.name?.startsWith('courtyard-tree-wood')) return;
    if (!/foliage/i.test(object.name || '') && root === garden) {
      // Garden foliage shares green materials; exclude paving, trunks, and other scenery.
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (!materials.some(material => {
        const c = material?.color;
        return c && c.g > c.r * 1.12 && c.g > c.b * 1.08 && c.g > 0.12;
      })) return;
    }
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) if (material?.color && !foliage.has(material)) {
      (material.userData??={}).seasonal=true;
      foliage.set(material, material.color.getHex());
    }
  });

  let season = 'original', rainy = false, rain = null, festivalDry=false;
  function paint() {
    trees?.traverse?.(o=>o.userData?.setLeafSeason?.(season));
    for (const [material, original] of foliage) {
      material.color.setHex(season === 'original' ? original : tintFoliage(original, season));
    }
  }
  function makeRain() {
    if (rain) return;
    const count = 96, positions = new Float32Array(count * 6);
    let seed = 176;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < count; i++) {
      const x = 80 + random() * 900, z = -2950 + random() * 950, y = 220 + random() * 1280;
      const j = i * 6;
      positions.set([x, y, z, x - 10, y - 34, z + 2], j);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({ color: 0xb8d9e8, transparent: true, opacity: 0.46, depthWrite: false });
    rain = new THREE.LineSegments(geometry, material);
    rain.name = 'Exterior rain'; rain.frustumCulled = false; garden.add(rain);
  }
  return {
    setSeason(value) { season = SEASON_TINTS[value] ? value : 'original'; paint();
      selectedSeason=season;
      for(const paintTrees of listeners)paintTrees(season); },
    setRain(value) { rainy = Boolean(value); if (rainy) makeRain(); if (rain) rain.visible = rainy&&!festivalDry; },
    setFestivalDry(value){festivalDry=!!value;if(rain)rain.visible=rainy&&!festivalDry;},
    update(dt) {
      if (!rainy || festivalDry || reducedMotion || motionQuery?.matches || !rain) return;
      const attr = rain.geometry.attributes.position, p = attr.array;
      for (let i = 0; i < p.length; i += 6) {
        p[i + 1] -= Math.min(0.5, Math.max(0, dt)) * 520;
        p[i + 4] -= Math.min(0.5, Math.max(0, dt)) * 520;
        if (p[i + 1] < 40) { const rise = 1080 + (i % 11) * 31; p[i + 1] = rise; p[i + 4] = rise - 34; }
      }
      attr.needsUpdate = true;
    },
    dispose() { if (rain) { garden.remove(rain); rain.geometry.dispose(); rain.material.dispose(); rain = null; } },
  };
}
