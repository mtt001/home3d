// The sky layer owns its fog while the world is enabled. Preserve any fog
// already present when a walk starts, including custom scene settings.
export function captureJourneyFog(scene){
  const fog=scene.fog;
  const color=fog?.color?.clone();
  const values=fog?Object.fromEntries(['near','far','density'].filter(k=>k in fog).map(k=>[k,fog[k]])):{};
  return ()=>{
    // Do not overwrite a fog object installed by another scene owner.
    if(fog&&scene.fog===fog){
      if(color)fog.color.copy(color);
      Object.assign(fog,values);
    }
  };
}
