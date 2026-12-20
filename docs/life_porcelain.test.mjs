import test from 'node:test';
import assert from 'node:assert/strict';
import { porcelainBowl } from './life_porcelain.js';
import { dinnerBowl } from './life_carry.js';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
test('plain bowl stays available without texture support', () => {
  assert.equal(porcelainBowl({}), null);
});

test('porcelain: a recessed foot, unchanged rack and table contacts, seamless exterior glaze',
  { skip: !modulePath }, async () => {
    const T = await import(modulePath);
    const mesh = (parent, geometry, color, x, y, z) => {
      const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    const { bowl, rice } = dinnerBowl(T, new T.Group(), mesh, assert.fail);
    assert.equal(bowl.children.length, 1);
    assert.equal(bowl.children[0], rice);
    const { position, uv, normal } = bowl.geometry.attributes;
    let foot = 0, rim = 0, base = Infinity;
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i));
      const y = position.getY(i);
      assert.ok(r < 8.001 && Math.abs(y) <= 4.5);
      if (r < 0.1) base = Math.min(base, y);
      if (y === -4.5) {
        assert.ok(r > 3.2 && r < 4);
        foot++;
      }
      if (y === 4.5) {
        assert.ok(r >= 7.39 && r < 7.81);
        rim++;
      }
      assert.ok(Number.isFinite(normal.getY(i)));
      assert.ok(uv.getY(i) > 0 && uv.getY(i) < 1);
    }
    assert.ok(base > -4.1 && foot >= 80 && rim >= 80);
    const map = bowl.material.map;
    assert.equal(map.wrapS, T.RepeatWrapping);
    assert.ok(map.generateMipmaps && map.minFilter === T.LinearMipmapLinearFilter);
    const { width, height, data } = map.image;
    assert.ok(data.length <= 512 * 128 * 4);
    const blue = (x, y) => {
      const k = 4 * (y * width + x);
      return data[k + 2] - data[k] > 60;
    };
    let painted = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (y >= 120) assert.ok(!blue(x, y), 'unpainted interior');
        if (y >= 32 && y < 90 && blue(x, y)) painted++;
      }
    }
    assert.ok(painted > width * 9 && painted < width * 30);
    assert.deepEqual(porcelainBowl(T, new T.Group(), mesh).material.map.image.data, data);
  });
