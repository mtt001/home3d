// Shoes off in bed: he slept with his sneakers on. The shoes are part of the baked outfit, so
// repaint those vertices as plain wool socks and slim them to the foot, once per change.
const WOOL=[.46,.45,.43],FIT=.90;

export function makeSocks(root){
  let on=false,mesh=null,saved=null;
  function pick(){
    const found=root.getObjectByName('outfit-baked');
    if(!found||found===mesh)return found;
    mesh=found;saved=[];
    const {position,color,aRough}=mesh.geometry.attributes;
    for(const side of ['l','r']){
      const parts=(mesh.userData.parts||[]).filter(p=>p.name.includes('sneaker')&&p.name.endsWith('-'+side));
      const shoe=parts.find(p=>p.name.includes('round'));
      if(!shoe)continue;
      const c=[0,0,0];
      for(let i=0;i<shoe.vertexCount;i++)for(let k=0;k<3;k++)c[k]+=position.array[3*(shoe.vertexStart+i)+k]/shoe.vertexCount;
      for(const p of parts){
        const from=p.vertexStart,to=from+p.vertexCount*(p.doubleSided?2:1);
        saved.push({c,from,to,position:position.array.slice(3*from,3*to),color:color.array.slice(3*from,3*to),rough:aRough.array.slice(from,to)});
      }
    }
    return mesh;
  }
  return want=>{
    if(want===on||!pick())return;
    on=want;
    const {position,color,aRough}=mesh.geometry.attributes;
    for(const s of saved)for(let i=0;i<s.to-s.from;i++){
      for(let k=0;k<3;k++){
        const v=s.position[3*i+k];
        position.array[3*(s.from+i)+k]=on?s.c[k]+(v-s.c[k])*FIT:v;
        color.array[3*(s.from+i)+k]=on?WOOL[k]:s.color[3*i+k];
      }
      aRough.array[s.from+i]=on?.97:s.rough[i];
    }
    position.needsUpdate=color.needsUpdate=aRough.needsUpdate=true;
  };
}
