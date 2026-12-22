import test from 'node:test';
import assert from 'node:assert/strict';

const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
const skip=!T&&'needs HOME3D_THREE_MODULE';
const {createFrameInstances}=await import('./frame_instances.js');

test('frame batches upload only what changed, and only that span',{skip},()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1,1,500);
  camera.position.z=100;camera.updateMatrixWorld();
  const boxes=[0,1,2,3,4].map(i=>{
    const m=new T.Mesh(new T.BoxGeometry(2,3,4),new T.MeshLambertMaterial({color:'#336699'}));
    m.position.x=i*5;scene.add(m);return m;
  });
  const instances=createFrameInstances(T,scene);
  // What WebGLAttributes does: read the ranges, upload, clear them.
  const frame=()=>{
    scene.updateMatrixWorld();instances.begin(camera);
    const mesh=scene.children.find(o=>o.name==='Frame boxes');
    const read=a=>{const r={version:a.version,ranges:a.updateRanges.map(x=>[x.start,x.count])};a.clearUpdateRanges();return r;};
    const result={mesh,matrix:read(mesh.instanceMatrix),color:read(mesh.instanceColor)};
    instances.end();return result;
  };
  const first=frame(),still=frame();
  assert.equal(still.mesh,first.mesh);
  assert.equal(still.matrix.version,first.matrix.version,'a still room uploads nothing');
  assert.equal(still.color.version,first.color.version);
  assert.deepEqual(still.matrix.ranges,[]);

  boxes[2].position.y=7;
  const moved=frame();
  assert.equal(moved.matrix.version,first.matrix.version+1);
  assert.equal(moved.color.version,first.color.version);
  assert.deepEqual(moved.matrix.ranges,[[2*16+13,1]],'one float of one instance');
  const got=new T.Matrix4();moved.mesh.getMatrixAt(2,got);
  assert.equal(got.elements[13],7,'and the buffer holds the new place');

  boxes[4].material.color.set('#ff0000');
  const painted=frame();
  assert.equal(painted.matrix.version,moved.matrix.version);
  assert.ok(painted.color.ranges.length===1&&painted.color.ranges[0][0]>=12&&
    painted.color.ranges[0][0]+painted.color.ranges[0][1]<=15);

  boxes[0].visible=false;          // later instances slide down one slot
  const fewer=frame();
  assert.equal(fewer.mesh.count,4);
  const [start,count]=fewer.matrix.ranges[0];
  assert.ok(start+count<=4*16,'nothing past the used instances is sent');
  for(let i=0;i<4;i++){fewer.mesh.getMatrixAt(i,got);assert.equal(got.elements[12],(i+1)*5);}
  instances.dispose();
});
