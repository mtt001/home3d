const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);

export function captureView(camera,controls){
  const eye=camera?.position?.toArray?.(),aim=controls?.target?.toArray?.();
  return vector(eye)&&vector(aim)?{eye,aim}:undefined;
}

export function restoreView(ctx,view){
  if(!vector(view?.eye)||!vector(view?.aim)||!ctx.camera?.position?.fromArray||!ctx.controls?.target?.fromArray)return false;
  if(ctx.fpv?.active)ctx.fpv.setActive(false);
  ctx.camera.position.fromArray(view.eye);
  ctx.controls.target.fromArray(view.aim);
  ctx.controls.update?.();
  return true;
}
