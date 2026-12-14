// Resolve the first visible center-ray surface to its real door or seat metadata.
export function resolveReticleTarget({hits, furnitureById, isSeatFurniture, isIgnored = () => false}) {
  for (const hit of hits || []) {
    const object = hit.object;
    let hidden = false, id = null, doorName = '';
    for (let parent = object; parent; parent = parent.parent) {
      if (!parent.visible || parent.isSprite) hidden = true;
      id ||= parent.userData?.id;
      doorName ||= parent.userData?.doorName || '';
    }
    if (hidden || isIgnored(object)) continue;

    const furniture = id && furnitureById?.get(id);
    if (isSeatFurniture?.(furniture)) return furniture.name || '座位';
    if (doorName) return doorName;

    // This first visible surface blocks targets behind it, including walls and floor.
    return '';
  }
  return '';
}
