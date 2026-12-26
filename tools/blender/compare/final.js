const T=await import('three'),D='/docs/';
const [{createAvatar},{attach},{createSim}]=await Promise.all([import(D+'avatar_rig.js'),import(D+'blender_hand_runtime.js'),import('/tools/blender/sim.mjs')]);
const mods={ownerLife:await import(D+'owner_life.js'),nav:await import(D+'fpv_nav.js'),kitchen:await import(D+'kitchen_photo.js'),exercise:await import(D+'avatar_exercise.js')};
const scene=new T.Scene();scene.background=new T.Color(0xdfe5e8);scene.add(new T.HemisphereLight(0xffffff,0xb8aa98,1.7));
const sun=new T.DirectionalLight(0xffffff,1.9);scene.add(sun,sun.target);
const V=[];for(const b of [0,1]){const a=createAvatar({THREE:T,scene,onError:e=>{throw e}});await a.load();a.setGear({pack:false,cap:false});
 const o=a.root.getObjectByName('outfit-baked');if(b)await attach(T,o,o.userData.parts);
 const parts=o.userData.parts.filter(p=>/^outfit-(smooth-hand-r|hand-fingers-r|thumb-r|finger-r-|nail-r-|continuous-sleeve-r)/.test(p.name)),ix=[];
 for(const p of parts)for(let i=p.indexStart;i<p.indexStart+p.indexCount;i++)ix.push(o.geometry.index.array[i]);
 if(globalThis.ONLY!==false)o.geometry.setIndex(ix);
 a.root.traverse(m=>{if(m.isMesh&&m!==o&&m.name!=='blender-hand-right'&&m.isSkinnedMesh)m.layers.set(5)});
 V.push({a,o,sim:createSim({THREE:T,avatar:a,mods,model:await (await fetch(D+'model.json')).json()})});a.root.visible=false}
const P=[['站立放鬆','idle',3],['坐姿扶腿','sit',3.5],['握拳','idle',3,'fist'],['張開手掌','idle',3,'open'],['握杯','coffee',5,'mug'],['拿球給狗的手勢','give',.9],['摸狗','pet',3],['伏地挺身','pushup',4.2]];
const S=300,HD=70,LB=44,c=document.createElement('canvas');c.width=S*8;c.height=HD+2*(2*S+LB);let TH;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#182b40';g.font='bold 32px "PingFang TC",sans-serif';g.fillText('主人的手：左手 three.js（現在）｜右手 Blender（新做）',20,46);
const pack=(a,A)=>{const u=new Uint8Array(a.buffer??new A(a).buffer);let t='';for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(t)};
const OUT={poses:P.map(p=>p[0]),h:[{pos:[],nor:[]},{pos:[],nor:[]},{pos:[],nor:[]}],mug:[]};
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.outputColorSpace=T.SRGBColorSpace;r.setPixelRatio(1);r.setSize(S,S);
const cam=new T.OrthographicCamera(-11,11,11,-11,.1,400),X=new T.Vector3(1,0,0);
for(const [k,[label,id,t,mode]] of P.entries())for(const [v,{a,o,sim}] of V.entries()){
 a.root.visible=true;if(!TH){const I=n=>o.skeleton.boneInverses[o.skeleton.bones.findIndex(b=>b.name===n)];TH=I('PalmR').clone().multiply(I('Thumb1R').clone().invert())}sim.run(sim.list.find(q=>q.id===id),t);const B=n=>o.skeleton.bones.find(b=>b.name===n);
 const turn=(x,y,z)=>{const b=B('Thumb1R'),u=new T.Vector3(-.34,.76,-.07).normalize();const q=new T.Quaternion().setFromUnitVectors(u,new T.Vector3(x,y,z).normalize());a.root.updateMatrixWorld(true);
  const pos=new T.Vector3(),rot=new T.Quaternion(),sc=new T.Vector3();TH.decompose(pos,rot,sc);
  new T.Matrix4().copy(b.parent.matrixWorld).invert().multiply(B('PalmR').matrixWorld).multiply(new T.Matrix4().compose(pos,rot.premultiply(q),sc)).decompose(b.position,b.quaternion,b.scale)};
 if(mode==='mug')turn(-.30,.93,.02);else if(mode){for(let f=0;f<4;f++)for(const [j,s] of ['a','b','c'].entries()){const b=B(`fseg-r-${f}-${s}`);b.quaternion.identity?.();b.quaternion.setFromAxisAngle(X,mode==='fist'?-[1.35,1.55,.95][j]:-[-.05,.02,.02][j])}
  if(mode==='fist')turn(.52,.62,-.60);}
 a.root.updateMatrixWorld(true);const p=B('PalmR'),q=p.getWorldQuaternion(new T.Quaternion()),d=(x,y,z)=>new T.Vector3(x,y,z).applyQuaternion(q);
 for(const e of v?[1,2]:[0]){const m=e===1?a.root.getObjectByName('blender-hand-right'):o,G=m.geometry,inv=p.matrixWorld.clone().invert(),idx=G.index.array,H=OUT.h[e];
  if(!H.ids){const seen=new Map();H.ids=[];const ii=[];for(let i=0;i<idx.length;i++){const q=idx[i];if(!seen.has(q)){seen.set(q,H.ids.length);H.ids.push(q)}ii.push(seen.get(q))}
   H.index=pack(new Uint16Array(ii));H.n=H.ids.length;const at=(A,n,f)=>pack(new Float32Array(H.ids.flatMap(i=>Array.from({length:n},(_,k)=>A.getComponent(i,k)))));
   if(e===1)H.uv=at(G.attributes.uv,2);else H.color=at(G.attributes.color,3)}
  const pp=[],nn=[],x=new T.Vector3(),n=new T.Vector3(),M=new T.Matrix4(),N=new T.Matrix3(),sk=m.skeleton,W4=new T.Matrix4(),toP=inv.clone().multiply(m.matrixWorld).multiply(m.bindMatrixInverse);
  for(const i of H.ids){m.getVertexPosition(i,x).applyMatrix4(m.matrixWorld).applyMatrix4(inv);pp.push(x.x*8000,x.y*8000,x.z*8000);
   W4.elements.fill(0);for(let q=0;q<4;q++){const w=G.attributes.skinWeight.getComponent(i,q);if(!w)continue;const j=G.attributes.skinIndex.getComponent(i,q);M.multiplyMatrices(sk.bones[j].matrixWorld,sk.boneInverses[j]);for(let e=0;e<16;e++)W4.elements[e]+=w*M.elements[e]}
   N.setFromMatrix4(M.multiplyMatrices(toP,W4).multiply(m.bindMatrix));n.fromBufferAttribute(G.attributes.normal,i).applyMatrix3(N).normalize();nn.push(n.x*127,n.y*127,n.z*127)}
  H.pos.push(pack(new Int16Array(pp.map(v=>Math.max(-32767,Math.min(32767,v))))));H.nor.push(pack(new Int8Array(nn)));
  if(e===1&&mode==='mug')a.root.traverseVisible(q=>{if(!q.isMesh||q.isSkinnedMesh||q.material.transparent||!q.geometry.attributes.position)return;const b=new T.Box3().setFromObject(q);if(b.distanceToPoint(p.getWorldPosition(new T.Vector3()))>9||b.getSize(new T.Vector3()).length()>40)return;
   const g2=q.geometry.index?q.geometry.toNonIndexed():q.geometry;const A=g2.attributes.position,f=[];for(let i=0;i<A.count;i++){x.fromBufferAttribute(A,i).applyMatrix4(q.matrixWorld).applyMatrix4(inv);f.push(x.x,x.y,x.z)}if(f.length<30000)OUT.mug.push({name:q.name,c:q.material.color.getHex(),p:pack(new Float32Array(f))})})}
 const aim=p.getWorldPosition(new T.Vector3()).add(d(-1,6.5,-1));
 for(const [side,z] of [[0,1],[1,-1]]){cam.position.copy(aim).add(d(-9,3,20*z));cam.up.copy(d(0,1,0));cam.lookAt(aim);cam.near=6;cam.updateProjectionMatrix();
  sun.position.copy(aim).add(d(-60,70,90*z));sun.target.position.copy(aim);sun.target.updateMatrixWorld();r.render(scene,cam);
  const x=(k%4)*2*S+v*S,y=HD+LB+(k>>2)*(2*S+LB)+side*S;g.save();if(!v){g.translate(x+S,y);g.scale(-1,1);g.drawImage(r.domElement,0,0)}else g.drawImage(r.domElement,x,y);g.restore();
  if(!side){g.fillStyle='#182b40';g.font='bold 22px "PingFang TC",sans-serif';if(!v)g.fillText(label,x+12,y-14);g.font='17px "PingFang TC",sans-serif';g.fillStyle=v?'#0a6b55':'#5a6b7c';g.fillText(v?'Blender':'three.js',x+12,y+24)}}
 a.root.visible=false}
for(const h of OUT.h)delete h.ids;await fetch('/__data',{method:'POST',body:JSON.stringify(OUT)});return {n:OUT.h.map(h=>h.n),mug:OUT.mug.map(m=>m.name+m.p.length),png:c.toDataURL('image/png')};
