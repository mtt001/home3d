import test from 'node:test';
import assert from 'node:assert/strict';
import { roomAt, wallRoomSide } from './wall_tile.js';

const rooms = [
  { name: '浴廁', points: [[0, 0], [100, 0], [100, 100], [0, 100]] },
  { name: '後陽台', points: [[-100, 0], [0, 0], [0, 100], [-100, 100]] },
  { name: '走道', points: [[100, 0], [200, 0], [200, 100], [100, 100]] }
];

test('room lookup respects polygon bounds', () => {
  assert.equal(roomAt(rooms, 50, 50), '浴廁');
  assert.equal(roomAt(rooms, -50, 50), '後陽台');
  assert.equal(roomAt(rooms, 250, 50), null);
});

test('wall side chooses only the bathroom or rear balcony interior face', () => {
  assert.deepEqual(wallRoomSide({ x0: 0, y0: 0, x1: 0, y1: 100, t: 10 }, rooms), { room: '後陽台', face: 4 });
  assert.deepEqual(wallRoomSide({ x0: 0, y0: 0, x1: 0, y1: 100, t: 10 }, [rooms[0]]), { room: '浴廁', face: 5 });
  assert.deepEqual(wallRoomSide({ x0: 100, y0: 0, x1: 100, y1: 100, t: 10 }, [rooms[0], rooms[2]]), { room: '浴廁', face: 4 });
  assert.equal(wallRoomSide({ x0: 500, y0: 0, x1: 500, y1: 100, t: 10 }, rooms), null);
});

test('actual partition keeps both room bounds, existing indoor light and exterior clones',
  {skip:!process.env.HOME3D_THREE_MODULE},async()=>{
    const T=await import(process.env.HOME3D_THREE_MODULE);
    const {readFileSync}=await import('node:fs');
    const {createWallTileMaterials}=await import('./wall_tile.js');
    const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url),'utf8'));
    const base=new T.MeshStandardMaterial();
    base.onBeforeCompile=s=>{s.uniforms.indoorProbe={value:1};};
    const layer=createWallTileMaterials(T,base,M.rooms,10,30);
    const partition=M.walls.find(w=>w.x0===59.5&&w.y0===287.5&&w.x1===59.5);
    const {material}=layer.forWall(partition);
    const clone=material.clone();layer.copyFinish(material,clone);
    for(const mat of [material,clone]){
      const shader={...T.ShaderLib.standard,uniforms:{}};
      mat.onBeforeCompile(shader);
      assert.equal(shader.uniforms.indoorProbe.value,1);
      assert.deepEqual(shader.uniforms.tileBath.value.toArray(),[57,265,211.2,513.3-30]);
      assert.deepEqual(shader.uniforms.tileBalcony.value.toArray(),[-85,265,42,653]);
      assert.match(shader.fragmentShader,/insideTileRoom\(sampleAt,tileBalcony\)/);
      assert.match(shader.vertexShader,/vTileWorld=/);
    }
    assert.equal(layer.forWall({x0:450,x1:660,y0:400,y1:400,t:12}),null);
  });
