// The 30 cm lens is inside the followed rig. Mask only for this render pass,
// including stereo eyes and optional postprocessing. Do not change the near
// plane: a larger near plane would also cut through nearby doors and furniture.
export function renderDogView(groups,id,render) {
  const rig=id && groups.get(id);
  if (!rig?.visible) return render();
  rig.visible=false;
  try { return render(); }
  finally { rig.visible=true; }
}
