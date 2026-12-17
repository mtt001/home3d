// Compass orientation and exterior windows of the 4C home (data: home_orientation.json).
// Plan cm: +x east, +y south (= scene +z). World vectors: x east, y up, z south (world/world.js).
// northBearingDeg is the compass bearing of the model -z axis; 0 means model -z = true north.

export const ORIENTATION_URL = new URL('./home_orientation.json', import.meta.url);

export function parseHomeOrientation(data) {
  if (!data || !Number.isFinite(data.northBearingDeg)) throw Error('home_orientation: missing northBearingDeg');
  if (!Array.isArray(data.windows) || !data.windows.length) throw Error('home_orientation: no windows');
  for (const w of data.windows) {
    const [nx, ny] = w.normalPlan || [];
    if (!w.name || !Number.isFinite(nx) || !Number.isFinite(ny)) throw Error('home_orientation: bad window ' + w.name);
    if (!(w.headCm > w.sillCm)) throw Error('home_orientation: head below sill ' + w.name);
  }
  return data;
}

export async function loadHomeOrientation(url = ORIENTATION_URL, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(url);
  if (!res.ok) throw Error('home_orientation: HTTP ' + res.status);
  return parseHomeOrientation(await res.json());
}

// Unit world vector (x east, y up, z south) for a compass bearing in degrees.
export function bearingToWorld(deg) {
  const r = deg * Math.PI / 180;
  return [Math.sin(r), 0, -Math.cos(r)];
}

// Compass bearing of a plan-direction vector [x, y] for a given model north bearing.
export function planBearing([x, y], northBearingDeg = 0) {
  return ((Math.atan2(x, -y) * 180 / Math.PI + northBearingDeg) % 360 + 360) % 360;
}

// One entry per window: outward unit normal in world axes and the opening centre in plan cm
// ([x, height above the 4F floor, z]). Override northBearingDeg to test a calibration change.
export function windowNormalsWorld(data, {northBearingDeg = data.northBearingDeg} = {}) {
  return data.windows.map(w => {
    const bearing = planBearing(w.normalPlan, northBearingDeg);
    const p = w.plan;
    return {
      name: w.name, room: w.room, exposure: w.exposure,
      bearingDeg: bearing,
      normal: bearingToWorld(bearing),
      centerPlan: [(p.x0 + p.x1) / 2, (w.sillCm + w.headCm) / 2, (p.y0 + p.y1) / 2],
      widthCm: w.widthCm, heightCm: w.headCm - w.sillCm,
    };
  });
}
