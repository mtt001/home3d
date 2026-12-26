// Local proof only. Prepare temporary modules in the worktree with:
// git show 3f2711d:docs/avatar_outfit.js > docs/_body_baseline_outfit.js
// git show 3f2711d:docs/avatar_rig.js | sed 's|./avatar_outfit.js|./_body_baseline_outfit.js|' > docs/_body_baseline_rig.js
// Remove those two temporary modules after the look.py capture.
// Inject PROOF_MODE and this script through the authorized local look.py runner.
// Injected into look.py's page. Set PROOF_MODE before this script.
window.requestAnimationFrame=()=>0; // Stop the page animation while the isolated proof runs.
const T=await import('three');
const {createAvatar}=await import('./avatar_rig.js');
const {createAvatar:beforeAvatar}=await import('./_body_baseline_rig.js');
const ex=await import('./avatar_exercise.js');
const scenes=[];
for(const make of [beforeAvatar,createAvatar]){
 const scene=new T.Scene();scene.background=new T.Color(0xe3e8eb);
 const avatar=make({THREE:T,scene,onError:e=>{throw e}});await avatar.load();
 avatar.setGear({pack:false,cap:false});
 for(let i=0;i<50&&!avatar.root.getObjectByName('owner-hands');i++)await w(60);
 if(!avatar.root.getObjectByName('owner-hands'))throw Error('Replacement hands missing');
 const hemi=new T.HemisphereLight(0xffffff,0x9cabb9,2.0);scene.add(hemi);
 const sun=new T.DirectionalLight(0xfff5e6,2.5);sun.position.set(-95,180,-100);sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-180,right:180,top:180,bottom:-180,near:1,far:600});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.bias=-.0004;sun.shadow.normalBias=.15;scene.add(sun);
 const floor=new T.Mesh(new T.PlaneGeometry(1000,1000),new T.MeshStandardMaterial({color:0xe3e8eb,roughness:1}));
 floor.rotation.x=-Math.PI/2;floor.position.y=-.15;floor.receiveShadow=true;scene.add(floor);
 scenes.push({scene,avatar});
}
const [mode,view]=PROOF_MODE.split('-');
const poseName=mode==='close'?(view==='seat'?'sit':'pushup'):mode;
function poseAvatar(a,id){
 const base={x:0,z:0,yaw:0,visible:true,dt:1/30};
 if(id==='pushup'||id==='squat'){
  const move=ex.FITNESS.find(m=>m.id===id),pose=ex.makePose();
  for(let i=0;i<180;i++){ex.movePose(pose,move,id==='pushup'?i/30*.7:i/30);a.update({...base,exercise:{pose}})}
 }else{
  for(let i=0;i<120;i++)a.update({...base,seated:id==='sit',walking:id==='walk',
   walkDistance:id==='walk'?i*1.5:0,z:id==='walk'?-i*1.5:0});
 }
 a.root.updateMatrixWorld(true);
}
for(const {avatar} of scenes)poseAvatar(avatar,poseName);
const frame=window.frameElement;
Object.assign(frame.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',transform:'none',zIndex:'2147483647'});
await w(100);
document.body.replaceChildren();Object.assign(document.body.style,{margin:'0',overflow:'hidden',background:'#e3e8eb'});
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;
document.body.append(renderer.domElement);
const errors=[];renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getProgramInfoLog(p)+' '+gl.getShaderInfoLog(f));
const dirs=[[0,0,-1],[1,0,0],[0,0,1],[.72,0,-.72]];
function bounds(){
 const box=new T.Box3();
 for(const {avatar} of scenes)avatar.root.traverseVisible(o=>{
  if(!o.isSkinnedMesh)return;
  const p=new T.Vector3();
  for(let i=0;i<o.geometry.attributes.position.count;i++)box.expandByPoint(o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld));
 });
 return box;
}
const box=bounds();
function cameraFor(dir,region,aspect){
 const center=region.getCenter(new T.Vector3()), d=new T.Vector3(...dir).normalize();
 const cam=new T.OrthographicCamera(-1,1,1,-1,.1,1600);
 cam.position.copy(center).addScaledVector(d,500);cam.lookAt(center);cam.updateMatrixWorld();
 const points=[];
 for(const x of [region.min.x,region.max.x])for(const y of [region.min.y,region.max.y])for(const z of [region.min.z,region.max.z])
  points.push(new T.Vector3(x,y,z).applyMatrix4(cam.matrixWorldInverse));
 const sx=Math.max(...points.map(p=>Math.abs(p.x)))*2,sy=Math.max(...points.map(p=>Math.abs(p.y)))*2;
 const h=Math.max(sy,sx/aspect)*1.13;cam.left=-h*aspect/2;cam.right=h*aspect/2;cam.top=h/2;cam.bottom=-h/2;cam.updateProjectionMatrix();return cam;
}
function materialCheck(){
 const mesh=scenes[1].avatar.root.getObjectByName('outfit-baked'),g=mesh.geometry;
 const shirt=mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
 const tag=g.attributes.aRough,uv=g.attributes.uv;
 let tagged=0,wrong=0,uvRange=[Infinity,-Infinity];
 for(let i=0;i<tag.count;i++){
  const on=Math.abs(tag.getX(i)-.742)<.0004, inside=i>=shirt.vertexStart&&i<shirt.vertexStart+shirt.vertexCount;
  if(on){tagged++;uvRange[0]=Math.min(uvRange[0],uv.getX(i));uvRange[1]=Math.max(uvRange[1],uv.getX(i));}
  if(on!==inside)wrong++;
 }
 const m=mesh.material;
 return {tagged,wrong,uvRange,mapLoaded:!!m.normalMap?.image?.complete,mapSize:[m.normalMap?.image?.width,m.normalMap?.image?.height]};
}
if(PROOF_MODE==='bench'){
 renderer.setSize(640,480);
 const cam=cameraFor([.72,.1,-.72],box,640/480);
 const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),results=[];
 const isolation=[];
 for(const {scene,avatar} of scenes){
  const floor=scene.children.find(o=>o.isMesh&&o.geometry.type==='PlaneGeometry');
  floor.visible=false;renderer.shadowMap.enabled=false;
  renderer.render(scene,cam);
  const figure={...renderer.info.render};
  floor.visible=true;renderer.shadowMap.enabled=true;
  renderer.render(scene,cam);
  isolation.push({figure,sceneWithShadows:{...renderer.info.render}});
 }
 const mat=scenes[1].avatar.root.getObjectByName('outfit-baked').material;
 const pixels=()=>{const a=new Uint8Array(640*480*4);gl.readPixels(0,0,640,480,gl.RGBA,gl.UNSIGNED_BYTE,a);return a};
 renderer.render(scenes[1].scene,cam);const mapped=pixels();
 const scale=mat.normalScale.clone();mat.normalScale.set(0,0);
 renderer.render(scenes[1].scene,cam);const flat=pixels();mat.normalScale.copy(scale);
 let changedPixels=0;for(let i=0;i<mapped.length;i+=4)
  if(Math.abs(mapped[i]-flat[i])+Math.abs(mapped[i+1]-flat[i+1])+Math.abs(mapped[i+2]-flat[i+2])>3)changedPixels++;
 for(let round=0;round<2;round++)for(let s=0;s<2;s++){
  const {scene,avatar}=scenes[s];const cpu=[],queries=[];
  for(let i=0;i<45;i++){
   await new Promise(r=>parent.requestAnimationFrame(r));
   const p=ex.makePose();ex.movePose(p,ex.FITNESS.find(m=>m.id==='pushup'),i/30);
   const t=performance.now();avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose:p}});
   const q=ext&&i>=10?gl.createQuery():null;
   if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
   renderer.render(scene,cam);
   if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(q)}
   if(i>=10)cpu.push(performance.now()-t);
  }
  gl.flush();let gpu=[];
  for(let tries=0;tries<30&&queries.some(q=>!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE));tries++)await w(20);
  if(ext&&!gl.getParameter(ext.GPU_DISJOINT_EXT))for(const q of queries){
   if(gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
  }
  for(const q of queries)gl.deleteQuery(q);
  results.push({round,version:s?'after':'before',cpu,gpu,render:{...renderer.info.render}});
 }
 return {results,isolation,changedPixels,material:materialCheck(),errors};
}
const vi=['front','side','back','quarter'].indexOf(view);
const views=mode==='close'?[view==='left'?[1,0,0]:view==='right'?[-1,0,0]:[.72,0,.72]]:[dirs[vi]];
const cols=2,tw=Math.floor(innerWidth/cols),th=innerHeight-66;
const label=document.createElement('div');Object.assign(label.style,{position:'absolute',top:'0',left:'0',width:'100%',height:'34px',background:'#263746',color:'white',font:'20px sans-serif',padding:'5px 12px',boxSizing:'border-box'});
label.textContent='主人身形比較　'+({idle:'站立',walk:'慢走',sit:'坐姿',pushup:'伏地挺身',squat:'深蹲',close:'關節細節'}[mode]);document.body.append(label);
for(let c=0;c<cols;c++){
 const dir=views[0];
 let region=box.clone();
 if(mode==='close'){
  region.makeEmpty();
  for(const {avatar} of scenes)avatar.root.traverse(o=>{
   const match=view==='seat'?/^(hips|upperleg[lr])$/i:view==='left'?/^lowerarml$/i:/^lowerarmr$/i;
   if(o.isBone&&match.test(o.name))region.expandByPoint(o.getWorldPosition(new T.Vector3()));
  });
  region.expandByScalar(view==='seat'?15:10);
 }
 const cam=cameraFor(dir,region,tw/th);
 for(let r=0;r<2;r++){
  const y=66,x=r*tw;
  renderer.setScissorTest(true);renderer.setViewport(x,innerHeight-y-th,tw,th);renderer.setScissor(x,innerHeight-y-th,tw,th);
  renderer.render(scenes[r].scene,cam);
  const l=document.createElement('div');Object.assign(l.style,{position:'absolute',left:(x+7)+'px',top:(y+4)+'px',background:'#ffffffdd',color:'#233646',font:'17px sans-serif',padding:'3px 7px'});
  l.textContent=(r?'修改後':'修改前')+' · '+(mode==='close'?({left:'左肘',right:'右肘',seat:'坐姿臀部'}[view]):['正面','側面','背面','四分之三'][vi]);
  l.style.top='37px';document.body.append(l);
 }
}
await w(150);
return {material:materialCheck(),errors,render:{...renderer.info.render}};
