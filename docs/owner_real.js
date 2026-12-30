// R3 fitted to the live ring topology. The cuff, hip saddle, knee helpers
// and wrist keep their original connectivity and bone weights. There is
// no second skin underneath, nor a second render/update pass.
async function pattern(){
  const response=await fetch(new URL('./assets/owner-real-v1.bin',import.meta.url).href);
  if(!response.ok)throw Error('Missing figure profile');
  const bytes=await response.arrayBuffer(),view=new DataView(bytes);
  if(bytes.byteLength!==584||view.getUint32(0)!==0x52484331)throw Error('Wrong cut');
  const data=new Int8Array(bytes,8);
  let crc=-1;
  for(const byte of data){
    crc^=byte&255;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  if((~crc>>>0)!==view.getUint32(4,true))throw Error('Damaged cut');
  return data;
}

const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
function tailor(g,parts,data){
  const {position:p,color:c}=g.attributes;
  const changed=[];
  function part(name,count){
    const piece=parts.find(q=>q.name==='outfit-'+name);
    if(piece?.vertexCount!==count||piece.doubleSided)throw Error('Unexpected garment');
    return piece.vertexStart;
  }
  for(const [side,start] of [['l',0],['r',288]]){
    const arm=part('continuous-sleeve-'+side,576),leg=part('continuous-trouser-'+side,540);
    function shape(first,scale){
      let x=0,y=0,z=0;
      for(let i=first;i<first+18;i++){x+=p.getX(i);y+=p.getY(i);z+=p.getZ(i)}
      x/=18;y/=18;z/=18;
      for(let j=0;j<18;j++){
        const i=first+j,k=scale(j,i);
        p.setXYZ(i,x+k*(p.getX(i)-x),y+k*(p.getY(i)-y),z+k*(p.getZ(i)-z));
        changed.push(i);
      }
    }
    // The final cloth loop and the first skin loop share triangles.
    // Keep B's actual skin shader and vertex tint right through the wrist.
    for(let r=20;r<=24;r++){
      const fullness=[.91,.92,1.02,1.13,1.11][r-20];
      shape(arm+r*18,j=>fullness*(1+data[start+(r-20)*18+j]/650));
    }
    // The saddle is welded up to row seven. Below it keep the R3 depth
    // through the calf. Creases run diagonally across the flexion rings,
    // so they open with the knee and bunch at the back as it folds.
    const source=[0,0,1,1,2,2,3,4,5,6,7,8,8,9,10];
    for(let r=8;r<=22;r++){
      const gain=smooth((r-7)/4)*smooth((23-r)/3);
      shape(leg+r*18,(j,i)=>{
        const angle=j*Math.PI/9,back=Math.max(0,-Math.sin(angle));
        const wrinkle=r<12?.043*Math.cos(2.7*r+2*Math.sin(angle)):
          r<18?(.023+.048*back)*Math.sin(2.94*r+1.8*Math.cos(angle)):
          .052*Math.sin(2.55*r+2.1*Math.cos(angle));
        const relief=wrinkle*smooth((r-7)/2);
        const tone=1+relief*2.5;
        c.setXYZ(i,c.getX(i)*tone,c.getY(i)*tone,c.getZ(i)*tone);
        return 1+gain*(data[start+90+18*source[r-8]+j]/720+(r>=16?.07:.035))+relief;
      });
    }
  }
  const shirt=part('smooth-shirt-torso',525);
  // Smooth in the circumferential direction, across the duplicated UV
  // seam too. Preserve the folded edge, front opening and lap hinges.
  const base=p.array.slice(shirt*3,(shirt+525)*3);
  for(let j=1;j<24;j++)for(let r=1;r<=6;r++){
    const i=shirt+j*21+r,idx=3*(j*21+r);
    const a=3*(((j+23)%24)*21+r),b=3*(((j+1)%24)*21+r);
    const w=.23*smooth((7-r)/3)*smooth(Math.min(j,24-j)/3);
    const back=smooth((-base[idx+2]-.03)/.24)*smooth((7-r)/4);
    for(let k=0;k<3;k++){
      const v=base[idx+k],lap=base[a+k]+base[b+k]-2*v;
      p.array[i*3+k]=v+w*lap+(k===2?.012*back:k===1?.015*back:0);
    }
    changed.push(i);
  }
  // Reuse the 48 triangles of the hidden bottom fan. Its 24 duplicate
  // spokes now run directly to the waistband, so raising just one thigh
  // cannot open daylight even when the hem goes above the belt.
  const belt=[part('continuous-trouser-l',540),part('continuous-trouser-r',540)];
  const index=g.index.array;
  let sewn=0;
  for(let k=0;k<index.length;k++){
    const d=index[k]-shirt;
    if(d<0||d>=525||d%21)continue;
    const j=d/21;
    index[k]=j<=12?belt[0]+(24-j)%18:belt[1]+27-j;
    sewn++;
  }
  if(sewn!==72)throw Error('Unexpected hem');
  // Only replace normals on the reshaped panels. The site hand-tunes
  // seam, collar and face normals which a global recomputation would lose.
  const normal=g.attributes.normal;
  g.deleteAttribute('normal');g.computeVertexNormals();
  for(const i of changed)normal.copyAt(i,g.attributes.normal,i);
  g.setAttribute('normal',normal);
}

export async function fitReal(root){
  const data=await pattern(),mesh=root.getObjectByName('outfit-baked');
  const source=mesh.geometry,work=source.clone();
  try{
    tailor(work,mesh.userData.parts,data);
    // Publish only after all four limb panels and the hem succeeded.
    // Keep the attribute objects that wardrobe and hand rig code share.
    source.index.array.set(work.index.array);source.index.needsUpdate=true;
    for(const key of ['position','color','normal']){
      const target=source.attributes[key];
      target.array.set(work.attributes[key].array);target.needsUpdate=true;
    }
    mesh.userData.figure='real';
  }finally{work.dispose()}
}
