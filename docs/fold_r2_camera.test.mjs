import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const three=process.env.HOME3D_THREE_MODULE;

test('work surfaces and their attachments stay opaque through every fade path',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const {createSightline}=await import('./camera_occlusion.js');
  const {workSurfaces,createVeil}=await import('./camera_veil.js');
  for(const [id,item,extra] of [['takein',null,'陽台-16'],['wash','廚房-8','廚房-8'],
    ['cook','廚房-6','廚房-6'],['coffee','廚房-7','廚房-7'],['bowls','廚房-9','廚房-9']]){
    const using=workSurfaces({id,itemId:item});
    assert.ok(using.has(extra),id+' protects its surface');
    const root=new T.Group();root.userData.id=extra;
    const mat=new T.MeshBasicMaterial(),mesh=new T.Mesh(new T.BoxGeometry(100,180,12),mat);
    root.add(mesh);root.position.set(0,90,120);root.updateMatrixWorld(true);
    const camera=new T.PerspectiveCamera();camera.position.set(0,160,300);
    const sight=createSightline(T,camera);
    for(let i=0;i<60;i++)sight.update([mesh],new T.Vector3(),{dt:1/60,using,lens:()=>[mesh],film:{still:true,head:172,yaw:0}});
    assert.equal(mesh.material,mat,id+' stays solid');
    const veil=createVeil({roots:()=>[root],piece:()=>({box:new T.Box3().setFromObject(root),
      parts:[new T.Box3().setFromObject(root)],meshes:[mesh]})});
    assert.equal(veil(camera.position,new T.Vector3(0,100,0),.74,1.33,true,using).length,0,id+' not veiled');
    sight.restore();
  }
});
