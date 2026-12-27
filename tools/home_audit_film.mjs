// Three views of the same drawn frame, using the page renderer.
export function auditFilm(D){
  const {THREE:T,renderer,scene,camera}=D, render=renderer.render.bind(renderer);
  const tile=420,canvas=document.createElement('canvas');
  canvas.width=tile*3;canvas.height=(tile+24)*8;
  const ctx=canvas.getContext('2d');let count=0;
  function capture(cur,label){
    if(count>=8)return;
    const side=cur.side.clone().normalize(),front=new T.Vector3().crossVectors(new T.Vector3(0,1,0),side).normalize();
    const center=cur.body.clone();center.y=85;
    const pageDir=camera.position.clone().sub(center).normalize();
    for(const [i,dir] of [pageDir,front,side].entries()){
      if(i===0){
        render(scene,camera);
        const v=renderer.domElement, p=center.clone().project(camera);
        const top=center.clone().add(new T.Vector3(0,85,0)).project(camera);
        const bottom=center.clone().add(new T.Vector3(0,-85,0)).project(camera);
        const h=Math.min(v.width,v.height,Math.max(64,Math.abs(top.y-bottom.y)*v.height*.65));
        const x=Math.max(h/2,Math.min(v.width-h/2,(p.x+1)*v.width/2));
        const y=Math.max(h/2,Math.min(v.height-h/2,(1-p.y)*v.height/2));
        ctx.drawImage(v,x-h/2,y-h/2,h,h,0,count*(tile+24),tile,tile);
      }
      const cam=new T.PerspectiveCamera(42,1,2,2000);
      const aim=center.clone();
      if(i!==0){
        // Fit the drawn bones, including raised hands and prone poses.
        const up=new T.Vector3(0,1,0),right=new T.Vector3().crossVectors(up,dir).normalize();
        const points=[];
        D.fpv.avatarRoot.traverse(o=>{if(o.isBone)points.push(o.getWorldPosition(new T.Vector3()));});
        if(points.length){
          let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
          for(const p of points){const d=p.clone().sub(center),x=d.dot(right),y=d.y;
            loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y);}
          aim.addScaledVector(right,(loX+hiX)/2);aim.y+=(loY+hiY)/2;
          const tan=Math.tan(21*Math.PI/180);let distance=0;
          for(const p of points){const d=p.clone().sub(aim),depth=d.dot(dir);
            distance=Math.max(distance,depth+(Math.max(Math.abs(d.dot(right)),Math.abs(d.y))+12)/tan);}
          cam.position.copy(aim).addScaledVector(dir,Math.max(245,distance*1.01));
        }
      }else cam.position.copy(aim).addScaledVector(dir,245);
      if(i!==0&&!cam.position.lengthSq())cam.position.copy(aim).addScaledVector(dir,245);
      cam.lookAt(aim);cam.updateMatrixWorld(true);
      if(i!==0){
        const masks=[],enable=o=>{masks.push([o,o.layers.mask]);o.layers.enable(31);};
        D.fpv.avatarRoot.traverse(enable);scene.traverse(o=>{if(o.isLight)enable(o);});
        cam.layers.set(31);
        try{render(scene,cam);ctx.drawImage(renderer.domElement,i*tile,count*(tile+24),tile,tile);}
        finally{for(const [o,mask] of masks.reverse())o.layers.mask=mask;}
      }
      ctx.fillStyle='#18232c';ctx.fillRect(i*tile,count*(tile+24)+tile,tile,24);
      ctx.fillStyle='white';ctx.font='15px sans-serif';
      ctx.fillText(label+' · '+['page angle','front','side'][i],i*tile+8,count*(tile+24)+tile+17);
    }
    count++;
  }
  return {capture,png:()=>canvas.toDataURL('image/png'),get count(){return count}};
}
