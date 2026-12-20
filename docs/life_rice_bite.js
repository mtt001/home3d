// One indexed mesh per dinner, including a soft packed centre between the
// chopstick tips. All dimensions are in the same centimetres as the bowl.
const enabled = new URLSearchParams(globalThis.location?.search).get('lifeRiceBite') !== 'off';

export function riceBite(T, map) {
  const core = new T.SphereGeometry(1, 10, 7);
  const uv = core.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.45, uv.getY(i) * 0.22);
  if (!enabled || !map || !T.BufferGeometry || !T.Float32BufferAttribute)
    return core.scale(1.32, 0.94, 1.15);

  // A pinched, uneven spoonful. Use a spiral to space the surface grains,
  // then turn each long axis along the local surface instead of radiating out.
  const kernel = new T.SphereGeometry(1, 6, 4);
  const positions = [], normals = [], tex = [], indices = [];
  const point = new T.Vector3(), normal = new T.Vector3(), out = new T.Vector3();
  const along = new T.Vector3(), across = new T.Vector3(), centre = new T.Vector3();
  const basis = new T.Matrix4(), up = new T.Vector3(0, 1, 0);
  const radii = new T.Vector3(1.29, 0.76, 0.98);
  function mound(v) {
    return v.set(v.x * (1 - 0.18 * v.y) + 0.14 * v.z, v.y - 0.14 * v.x, v.z);
  }
  function append(geo, grain) {
    const offset = positions.length / 3;
    const a = geo.attributes;
    for (let i = 0; i < a.position.count; i++) {
      point.fromBufferAttribute(a.position, i);
      normal.fromBufferAttribute(a.normal, i);
      if (grain) {
        point.multiply(grain).applyMatrix4(basis).add(centre);
        normal.divide(grain).transformDirection(basis).lerp(out, 0.42).normalize();
        // Sample a small patch of the existing rice map on each individual grain.
        tex.push(0.5 + point.x * 0.032, 0.5 + (point.z + point.y) * 0.032);
      } else {
        point.multiply(radii);
        normal.divide(radii).normalize();
        tex.push(0.03 + a.uv.getX(i), a.uv.getY(i));
      }
      mound(point);
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
    }
    for (const i of geo.index.array) indices.push(i + offset);
  }
  append(core);
  const count = 52, scale = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const y = (i + 0.5) * 2 / count - 1, r = Math.sqrt(1 - y * y), angle = i * 2.399963;
    centre.set(r * Math.cos(angle), y, r * Math.sin(angle)).multiply(radii);
    out.copy(centre).divide(radii).divide(radii).normalize();
    along.crossVectors(up, out).normalize().applyAxisAngle(out, 1.4 * Math.sin(i * 7.7));
    across.crossVectors(out, along);
    basis.makeBasis(along, across, out);
    append(kernel, scale.set(0.38 + 0.055 * Math.sin(i * 3.7), 0.205, 0.19 + 0.04 * Math.cos(i * 2.1)));
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
  geo.setIndex(indices);
  return geo;
}
