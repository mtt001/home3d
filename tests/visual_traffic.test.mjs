import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {placeVehicle,trafficMaterial} from '../docs/world/layers/traffic.js';
import {frameStairParty} from '../docs/world/journey_stairs.js';
import {createJourneyAvoid} from '../docs/world/journey_avoid.js';
import {buildPavement} from '../docs/walk3d/pedestrian.js';

const three=process.env.HOME3D_THREE_MODULE;
test('vehicle pitch follows both axles for every heading', {skip:!three},async()=>{
  const T=await import(pathToFileURL(three));
  const obj=new T.Object3D(),ground=(x,z)=>.12*x-.08*z;
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/4]){
    placeVehicle(obj,'bus',3,-2,yaw,ground);
    for(const axle of [-2.8,2.8]){
      const p=obj.localToWorld(new T.Vector3(0,0,axle));
      assert.ok(Math.abs(p.y-ground(p.x,p.z)-.12)<1e-6);
    }
  }
});
test('vehicle batch retains body paint without tinting rider and glass', {skip:!three}, async()=>{
  const T=await import(pathToFileURL(three)),mat=trafficMaterial(T);
  const shader={vertexShader:T.ShaderLib.lambert.vertexShader};
  mat.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/#include <color_vertex>[\s\S]+USE_INSTANCING_COLOR[\s\S]+vColor.rgb = color.rgb/);
});
test('switchback keeps the dog off an adjacent lower trail',()=>{
  const ground=(x,z)=>z>.65?-1:0;
  const a=createJourneyAvoid([]);
  const p=a.step({dt:1,owner:[0,0],dir:[1,0],dogs:[[-1,1],[-1,-1]],ground});
  assert.equal(ground(...p.dogs[0]),0);
  assert.deepEqual(p.dogs[1],[-1,-1]);
});
test('outdoor framing reserves space below paws, keeping head in view',()=>{
  const view={camera:[-400,220,0],target:[0,100,0]},party=[[0,0,0],[-220,0,-75],[-100,0,75]];
  const normal=frameStairParty(view,party),room=frameStairParty(view,party,{bottomInset:.11});
  const pitch=v=>Math.atan2(v.target[1]-220,Math.hypot(v.target[0]+400,v.target[2]));
  assert.ok(pitch(room)<pitch(normal));
  assert.ok(Math.atan2(-30,400)-pitch(room)<=68*Math.PI/360*.8+1e-6);
});
test('paint follows sloping asphalt and ignores an overhead deck',()=>{
  for(const y of [.27,3]){
    const roadPositions=[-5,y,-5,10,y+.15,-5,-5,y,10],heights=[];
    const batch={finish(){},quad(a,b,c,d){for(const [x,h] of [a,b,c,d])heights.push(h-(y>1?.165:y+.01*(x+5)+.018));}};
    buildPavement({roads:[],sidewalks:[],crosswalks:[{p:[[0,0],[1,0]],w:2}],roadPositions},batch,()=>0);
    assert.ok(heights.length&&heights.every(v=>Math.abs(v)<1e-6));
  }
});
test('dusk headlamps and their pool follow vehicle pitch', {skip:!three},async()=>{
  const T=await import(pathToFileURL(three));
  const {createVehicleLights}=await import('../docs/world/layers/dusk.js');
  const lights=createVehicleLights(T,1);
  lights.place(0,{x:0,y:0,z:0,yaw:0,pitch:-.12,front:2,back:2,half:.6,reach:5,wid:1.5});
  const p=lights.points.geometry.attributes.position;
  assert.ok(Math.abs(p.getY(0)-p.getY(2)-4*Math.sin(.12))<1e-6);
  const matrix=new T.Matrix4();
  lights.pool.getMatrixAt(0,matrix);
  assert.ok(matrix.elements[13]>.5);
  lights.dispose();
});
