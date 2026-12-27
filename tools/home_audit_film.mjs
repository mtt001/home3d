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
        const h=Math.min(v.height,Math.max(64,Math.abs(top.y-bottom.y)*v.height*.65));
        const x=(p.x+1)*v.width/2, y=(1-p.y)*v.height/2;
        ctx.drawImage(v,x-h/2,y-h/2,h,h,0,count*(tile+24),tile,tile);
      }
      const cam=new T.PerspectiveCamera(42,1,2,1500);
      cam.position.copy(center).addScaledVector(dir,245);
      cam.lookAt(center);cam.updateMatrixWorld(true);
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
