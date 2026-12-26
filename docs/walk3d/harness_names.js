// Centimetres in each sculpt's unscaled body space. The backing bridges
// the two webbing bands, rising slightly over the shoulder at the front.
const profiles=[
  [[11,11,11.35,11.78,11.84],[10.7,10.8,11.1,11.53,11.62],[9.5,9.65,10.1,10.8,11.03]],
  [[10.1,10.15,10.52,11.05,11.15],[9.85,9.94,10.43,10.98,11.12],[8.72,8.87,9.47,10.33,10.7]]
];
function nameMap(T){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=512;
  const c=canvas.getContext('2d');
  if(!c)throw new Error('Canvas unavailable');
  for(const [i,name] of ['瑪吉','莎拉'].entries()){
    const ink=i?'#323421':'#fff7dc',trim=i?'#e96085':'#22c7b7';
    c.save();c.translate(0,i*256);
    c.fillStyle=trim;c.fillRect(0,0,512,256);
    c.fillStyle=i?'#d3e363':'#12385b';c.fillRect(10,12,492,232);
    c.strokeStyle=ink;c.lineWidth=3;c.setLineDash([10,7]);c.strokeRect(23,26,466,204);
    c.fillStyle=ink;c.font='bold 149px "PingFang TC",sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.fillText(name,311,135,311);
    c.translate(94,128);c.rotate(-.2);
    for(const [x,y,rx,ry] of [[0,17,33,23],[-37,-9,10,15],[-14,-32,11,17],[14,-32,11,17],[37,-9,10,15]]){
      c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();
    }
    c.restore();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function harnessNames(T,scene,dogs,map=nameMap(T)){
  const points=[],uv=[],indices=[],ranges=[];
  for(let k=0;k<2;k++){
    const start=points.length/3;
    for(const side of [-1,1]){
      for(let row=0;row<3;row++)for(let col=0;col<5;col++){
        const n=points.length/3;
        points.push(.85+2.5*col,22.8+row*2.15,side*profiles[k][row][col]);
        uv.push(side>0?col/4:1-col/4,1-(k+1)*.5+.012+.476*row/2);
        if(col<4&&row<2){
          if(side>0)indices.push(n,n+1,n+5,n+1,n+6,n+5);
          else indices.push(n,n+5,n+1,n+1,n+5,n+6);
        }
      }
    }
    ranges.push({start,end:points.length/3});
  }
  const geometry=new T.BufferGeometry(),local=new T.Float32BufferAttribute(points,3);
  const pos=local.clone().setUsage(T.DynamicDrawUsage),p=new T.Vector3();
  geometry.setAttribute('position',pos);geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  // Reuse the print itself: pale ink picks up more light than dark fabric.
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({
    map,flatShading:true,emissive:0xffffff,emissiveMap:map,emissiveIntensity:0
  }));
  mesh.name='Harness names';mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  const holders=[];
  return (enabled,dusk=0)=>{
    mesh.material.emissiveIntensity=.68*dusk;
    mesh.visible=false;
    if(!enabled)return;
    for(let k=0;k<2;k++){
      const dog=dogs[k],{start,end}=ranges[k];
      if(!holders[k]&&new RegExp('^assets/dogs/'+(k?'sara':'maji')+'-sculpt-v[0-9]+\\.glb$').test(dog.userData.sculpt||''))
        holders[k]=dog.getObjectByName('sculpt-body');
      const holder=dog.visible&&holders[k];
      if(holder){holder.updateWorldMatrix(true,false);mesh.visible=true;}
      for(let i=start;i<end;i++){
        if(holder)p.fromBufferAttribute(local,i).applyMatrix4(holder.matrixWorld);
        else p.set(0,0,0);
        pos.setXYZ(i,p.x,p.y,p.z);
      }
    }
    if(mesh.visible)pos.needsUpdate=true;
  };
}
