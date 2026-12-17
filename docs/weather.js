// Small exterior-only seasonal tint and optional courtyard rain. No clock or light changes.
const SEASON_TINTS = Object.freeze({
  spring: 0xa8d86b,
  summer: 0x7fba55,
  autumn: 0xc77b3b,
  winter: 0x929d85,
});

export async function fetchDaylightWeather({fetchImpl=globalThis.fetch, latitude=25.08, longitude=121.56, now=Date.now()}={}) {
  const url=new URL('https://api.open-meteo.com/v1/forecast');
  url.search=new URLSearchParams({latitude,longitude,current:'cloud_cover,precipitation,rain,wind_speed_10m,direct_normal_irradiance,diffuse_radiation'}).toString();
  const response=await fetchImpl(url); if(!response.ok) throw new Error(`weather HTTP ${response.status}`);
  const data=await response.json(), current=data.current;
  return {source:'Open-Meteo',time:current.time, fetchedAt:now, cloudCover:current.cloud_cover, precipitation:current.precipitation, rain:current.rain, wind:current.wind_speed_10m, dni:current.direct_normal_irradiance, dhi:current.diffuse_radiation};
}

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

export function createWeather(THREE, { garden, trees, reducedMotion = false, motionQuery = null } = {}) {
  const foliage = new Map();
  const roots = [garden, trees].filter(Boolean);
  for (const root of roots) root.traverse(object => {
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
      foliage.set(material, material.color.getHex());
    }
  });

  let season = 'original', rainy = false, rain = null;
  function paint() {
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
    setSeason(value) { season = SEASON_TINTS[value] ? value : 'original'; paint(); },
    setRain(value) { rainy = Boolean(value); if (rainy) makeRain(); if (rain) rain.visible = rainy; },
    update(dt) {
      if (!rainy || reducedMotion || motionQuery?.matches || !rain) return;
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
