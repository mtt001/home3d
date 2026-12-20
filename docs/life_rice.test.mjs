import test from 'node:test';
import assert from 'node:assert/strict';
import { steamedRice, riceScoops } from './life_rice.js';
import { dinnerBowl } from './life_carry.js';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
test('dinner can keep the plain rice when texture support is missing', () => {
  assert.equal(steamedRice({}), null);
});

test('rice texture stays registered to the bowl and the pickup height survives the raised surface',
  { skip: !modulePath }, async () => {
    const T = await import(modulePath);
    const mesh = (p, geo, color, x, y, z) => {
      const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }));
      p.add(m);
      m.position.set(x, y, z);
      return m;
    };
    const { bowl, rice } = dinnerBowl(T, new T.Group(), mesh, assert.fail);
    assert.equal(bowl.children[0], rice);
    assert.equal(rice.children.length, 0);
    assert.ok(rice.material.transparent);
    const map = rice.material.map;
    assert.ok(map.generateMipmaps && map.minFilter === T.LinearMipmapLinearFilter);
    assert.equal(map.colorSpace, T.SRGBColorSpace);
    const { data } = map.image;
    assert.ok(data.length <= 256 * 256 * 4);
    assert.deepEqual(steamedRice(T, new T.Group(), mesh).material.map.image.data, data);
    const tones = new Set();
    for (let i = 0; i < data.length; i += 4) {
      tones.add(data[i + 1]);
      assert.equal(data[i + 3], 255);
    }
    assert.ok(tones.size > 50);
    const { position, normal, uv } = rice.geometry.attributes;
    let outer = 0;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i), y = position.getY(i);
      const radius = Math.hypot(x, z);
      assert.ok(normal.getY(i) > 0.9 && radius < 7.35);
      assert.ok(Math.abs(uv.getX(i) * 14.68 - 7.34 - x) < 1e-5);
      assert.ok(Math.abs(uv.getY(i) * 14.68 - 7.34 + z) < 1e-5);
      if (radius < 0.01) assert.ok(Math.abs(rice.position.y + y - 4.35) < 0.001);
      if (radius > 7.3) {
        assert.ok(y < 0 && y > -0.25);
        outer++;
      }
    }
    assert.ok(outer >= 60);
  });

test('the cylinder fallback and bowls without a grain map skip the scoop layer', () => {
  assert.equal(riceScoops({}, { material: { map: {} }, geometry: { type: 'CylinderGeometry' } }), null);
  assert.equal(riceScoops({}, { material: {}, geometry: { type: 'PlaneGeometry' } }), null);
});
