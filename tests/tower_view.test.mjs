import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Run the page's actual aimBuilding body against a small THREE/camera mock.
test('tower aim clears neighbour roof and fits the full outline on iPad views', () => {
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  const match = html.match(/function aimBuilding\(kind='tower'\) \{([\s\S]*?)\n\}\n/);
  assert.ok(match, 'aimBuilding source found in docs/index.html');
  class Vector3 {
    constructor(x=0,y=0,z=0){ Object.assign(this,{x,y,z}); }
    normalize(){ const n=Math.hypot(this.x,this.y,this.z); this.x/=n;this.y/=n;this.z/=n;return this; }
    copy(v){ Object.assign(this,{x:v.x,y:v.y,z:v.z});return this; }
    add(v){ this.x+=v.x;this.y+=v.y;this.z+=v.z;return this; }
    multiplyScalar(s){ this.x*=s;this.y*=s;this.z*=s;return this; }
  }
  for (const aspect of [1.55,.55]) {
    const camera={aspect,fov:45,position:new Vector3(),updateProjectionMatrix(){}};
    const controls={target:new Vector3(),update(){}};
    const THREE={Vector3,MathUtils:{degToRad:d=>d*Math.PI/180}};
    const document={body:{classList:{add(){},remove(){}}}};
    const cx=0,cy=0;
    new Function('THREE','camera','controls','document','cx','cy',`return function aimBuilding(kind='tower'){${match[1]} };`)(THREE,camera,controls,document,cx,cy)();
    const d=new Vector3(camera.position.x-controls.target.x,camera.position.y-controls.target.y,camera.position.z-controls.target.z);
    const distance=Math.hypot(d.x,d.y,d.z); d.normalize();
    // North neighbour: trace the actual segment, not the infinite camera line.
    const target=controls.target;
    const t=(-4250-target.z)/(camera.position.z-target.z);
    assert.ok(t>1 || target.y+t*(camera.position.y-target.y)>1100,
      'the north roof must not obscure the building centre');
    const len=Math.hypot(d.x,d.z);
    const halfTan=Math.tan(camera.fov*Math.PI/360);
    for(const x of [0,2042]) for(const y of [-1060,2685]) for(const z of [0,1510]){
      const a=x-camera.position.x,b=y-camera.position.y,c=z-camera.position.z;
      const depth=-(a*d.x+b*d.y+c*d.z);
      const right=(a*d.z-c*d.x)/len;
      const up=(b+d.y*depth)/len;
      assert.ok(depth>0 && Math.abs(right)<depth*halfTan*aspect && Math.abs(up)<depth*halfTan,
        `corner ${x},${y},${z} outside viewport at aspect ${aspect}`);
    }
  }
});
