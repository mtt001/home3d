// Loaded when the wardrobe menu opens.
export function outfitTiles(group, outfits, row, pick, selected){
  const colours={auto:'#dce8df',day:'#646b52',sport:'#a9c5d8',sleep:'#8497b3',
    home:'#879e92',jacket:'#536b76',apron:'#537b77',christmas:'#873e43'};
  for(const [id,name] of outfits){
    const b=row(name,()=>pick(id,name),group);
    b.style.setProperty('--swatch',colours[id]);
    b.setAttribute('aria-pressed',String(selected===id));
  }
}
