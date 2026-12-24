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
