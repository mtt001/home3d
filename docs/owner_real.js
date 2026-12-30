import {LOOKS} from './outfit_variants.js';
// R3 in the production skeleton. The closed source is fitted offline. Only
// exposed faces, bind transforms, joint corrections and woven slopes ship.
const names=['torso','head',...['l','r'].flatMap(s=>
  ['upperarm','lowerarm','palm','upperleg','lowerleg','foot'].map(n=>n+s)),
  ...['l','r'].flatMap(s=>[1,2,3].map(i=>'forearm-twist-'+s+'-'+i)),'body'];
const ease=x=>(x=Math.max(0,Math.min(x,1)),x*x*(3-2*x));

async function read(T,byName){
  const r=await fetch(new URL('./assets/owner-real-v2.bin',import.meta.url).href);
  if(!r.ok)throw Error('Missing fitted figure');
  const buf=await r.arrayBuffer(),b=new Uint8Array(buf),header=new DataView(buf);
  if(buf.byteLength!==467692||header.getUint32(0)!==0x52484332)throw Error('Wrong figure');
  let crc=-1;
  for(let i=8;i<b.length;i++){
    crc^=b[i];
    for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  if((~crc>>>0)!==header.getUint32(4,true))throw Error('Corrupt figure');
  let at=8;
  function take(type,n){
    const a=new type(buf,at,n);at+=(a.byteLength+3)&~3;
    return a.slice();
  }
  const inverses=names.map(()=>new T.Matrix4().fromArray(take(Float32Array,16)));
  const bones=names.map(n=>byName[n]);
  if(bones.some(n=>!n))throw Error('Missing joint');
  const rig=new T.Skeleton(bones,inverses);
  let dye;
  function layer(skin){
    const [n,count]=take(Uint32Array,2),g=new T.BufferGeometry();
    const order=skin?null:take(Uint16Array,n);
    const floats=k=>new T.BufferAttribute(take(Float32Array,n*k),k);
    g.setAttribute('position',floats(3));g.setAttribute('normal',floats(3));
    g.setAttribute('skinWeight',floats(4));g.setAttribute('skinIndex',new T.BufferAttribute(take(Uint8Array,4*n),4));
    g.morphTargetsRelative=true;
    for(const key of ['position','normal'])g.morphAttributes[key]=Array.from({length:skin?4:3},()=>floats(3));
    g.setIndex(new T.BufferAttribute(take(Uint16Array,count),1));
    if(!skin)dye=trouserUV(T,g,order);
    else{
      // The top of the study arm was tucked tightly into a hollow roll.
      // Fill out the first exposed section, then fade into the CC0 belly.
      const p=g.attributes.position,axis=new T.Vector3(),v=new T.Vector3();
      const press=[0,1].map(()=>new Float32Array(3*p.count));
      const inside=press.map(a=>a.slice());
      const exposed=new Float32Array(p.count*3);
      const rest=inverses.map(b=>new T.Vector3().setFromMatrixPosition(b.clone().invert()));
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);
        const j=v.x<rest[0].x?3:9;
        axis.subVectors(rest[j+1],rest[j]).normalize();
        v.sub(rest[j]);
        const along=v.dot(axis),l=1-ease((along-4)/5);
        press[j===3?0:1][3*i]=(j===3?-1:1)*7.1*(1-ease((along-4)/23));
        v.addScaledVector(axis,-along).multiplyScalar(1+.18*l*ease((along-2)/4)-.14*ease((along-1)/2)*l);
        // With a short sleeve there is no roll compressing the elbow.
        // Restore the proximal volume while leaving the wrist registered.
        const roll=.21*ease((along-1)/2)*(1-ease((along-6)/3));
        v.clone().multiplyScalar(.52*l*ease((along+1)/3)+roll).toArray(exposed,3*i);
        v.multiplyScalar(1-roll);
        // The study's cut boundary is several sections inside the
        // turned-back sleeve. Draw it towards the elbow pivot so that a
        // tightly folded arm cannot show that hidden cut through the cloth.
        const tuck=ease((2-along)/5);
        v.multiplyScalar(1-.67*tuck).addScaledVector(axis,along*(1-.56*tuck)).add(rest[j]);
        for(const delta of g.morphAttributes.position)for(let k=0;k<3;k++)delta.array[3*i+k]*=1-tuck;
        // The study wrist is offset towards the back of the scanned
        // hand. Re-centre the last few millimetres on the live palm and
        // tuck the open edge just under it, without editing the fingers.
        // Deep bends bring the inner roll up against the forearm.
        // Compress only the covered portion towards the pivot.
        const squeeze=.46*ease(along/2)*(1-ease((along-4)/3));
        v.clone().sub(rest[j]).multiplyScalar(-squeeze).toArray(inside[j===3?0:1],3*i);
        const wrist=rest[j+1],end=along-rest[j].distanceTo(wrist);
        const blend=ease((end+4)/4.6);
        if(blend){
          v.z-=1.24*blend;
          v.lerp(wrist,.13*blend);
          v.addScaledVector(axis,blend*(.95-end*.45));
        }
        p.setXYZ(i,v.x,v.y,v.z);
      }
      for(const field of [...press,exposed,...inside]){
        g.morphAttributes.position.push(new T.BufferAttribute(field,3));
        g.morphAttributes.normal.push(new T.BufferAttribute(new Float32Array(field.length),3));
      }
    }
    const mat=new T.MeshStandardMaterial({color:skin?0xd9aa8b:0xffffff,vertexColors:!skin,roughness:skin?.86:.93,side:T.DoubleSide});
    const m=new T.SkinnedMesh(g,mat);
    m.name=skin?'real-forearms':'real-trousers';
    m.bind(rig,new T.Matrix4());m.frustumCulled=false;
    // Like the live outfit, refresh for the colour pass after shadows.
    m.onBeforeRender=()=>rig.update();
    m.castShadow=m.receiveShadow=true;
    return m;
  }
  const arms=layer(true),legs=layer(false);
  const size=512,pixels=new Uint8Array(size*size*4);
  for(let i=0;i<pixels.length;i+=4){
    const q=b[at++],x=((q&15)-8)*9,y=((q>>4)-8)*9;
    pixels[i]=128+x;pixels[i+1]=128+y;
    pixels[i+2]=128+Math.sqrt(127*127-x*x-y*y);pixels[i+3]=255;
  }
  if(at!==b.length)throw Error('Wrong weave');
  const normal=new T.DataTexture(pixels,size,size);
  normal.generateMipmaps=true;normal.minFilter=T.LinearMipmapLinearFilter;
  normal.magFilter=T.LinearFilter;normal.needsUpdate=true;normal.channel=1;
  legs.material.normalMap=normal;
  return {arms,legs,bones,normal,dye};
}

// Split only the UV seams. Retain identical weights and normal corrections
// on either side of each seam, including the saddle between the legs.
function trouserUV(T,g,order){
  const index=g.index.array,ids=[],uv=[],lower=[],map=new Map();
  for(let i=0;i<index.length;i++){
    const q=Math.floor(i/6),zone=q<128?0:q<440?1:2,cols=zone?24:32;
    const start=zone===2?440:zone?128:0;
    const col=(q-start)%cols,row=Math.floor((q-start)/cols);
    const corner=(zone===2?[3,2,1,1,0,3]:[0,1,2,2,3,0])[i%6];
    const u=(col+(corner===1||corner===2?1:0))/cols;
    const v=(row+(corner>=2?1:0))/(zone?13:4);
    // Duplicate the shorts edge, but keep the same weights on both
    // sides. Interpolating a skin vertex into a fabric vertex makes a fade.
    const below=zone>0&&row>=4;
    const k=zone+':'+order[index[i]]+':'+(u===1)+':'+below;
    if(!map.has(k)){
      map.set(k,ids.length);ids.push(index[i]);lower.push(below);
      uv.push((zone===2?.5:0)+(2+u*(zone?252:508))/512,(zone?2+316*v:322+60*v)/512);
    }
    index[i]=map.get(k);
  }
  // Take in the covered waistband, not the visible hip. Otherwise the
  // seated corrective can put the top of the trousers over the placket.
  const p=g.attributes.position,c=new T.Vector3(),tones=[];
  for(let i=0;i<order.length;i++)if(order[i]<32)c.add(new T.Vector3().fromBufferAttribute(p,i));
  c.divideScalar(32);
  for(let i=0;i<order.length;i++){
    const id=order[i],v=new T.Vector3().fromBufferAttribute(p,i);
    const waist=id<167?1:.085*(Math.floor((id-167)%312/24)===0);
    v.x+=(c.x-v.x)*.083*waist;
    // The concealed yoke follows the pelvis. Prevent a lifting thigh
    // from carrying its top edge forward through the walking shirt.
    if(id<160){
      const w=g.attributes.skinWeight,si=g.attributes.skinIndex;
      const rib=ease((v.y-84)/32);
      si.setXYZW(i,20,0,0,0);w.setXYZW(i,1-rib,rib,0,0);
      g.morphAttributes.position[2].setXYZ(i,0,0,0);
    }
    v.z+=(c.z-v.z)*.195*waist;
    // Leave enough underlap when the spine folds over both raised knees.
    if(id<32)v.y+=1.9;
    let tone=1;
    if(id>=167){
      const j=(id-167)%24,r=Math.floor((id-167)%312/24);
      // The pressed line falls down the front and breaks over the shoe.
      const line=ease(r/2)*(1-ease((r-8)/3));
      const tip=j===2?1:j===1||j===3?-.38:0;
      v.z-=.37*line*tip;
      const phase=r*2.8+1.7*Math.cos(j*Math.PI/12);
      const ankle=ease((r-7)/2)*(1-ease(r-11));
      const fold=Math.sin(phase)*(.42*ankle+.255*ease((r-1)/2)*(1-ease((r-4)/2)));
      v.addScaledVector(new T.Vector3().fromBufferAttribute(g.attributes.normal,i),fold);
      tone+=.19*line*tip+.35*fold*ease((r-3)/4);
    }
    p.setXYZ(i,v.x,v.y,v.z);
    tones.push(tone,tone,tone);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  function expand(a){
    const n=a.itemSize,out=new a.array.constructor(n*ids.length);
    for(let i=0;i<ids.length;i++)for(let j=0;j<n;j++)out[n*i+j]=a.array[n*ids[i]+j];
    return new T.BufferAttribute(out,n);
  }
  for(const k in g.attributes)g.setAttribute(k,expand(g.attributes[k]));
  for(const k in g.morphAttributes)g.morphAttributes[k]=g.morphAttributes[k].map(expand);
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv,2));
  return dressLegs(T,g,ids.map(i=>order[i]),lower);
}

// The R3 top uses the site's collar, sleeve and articulated front hem.
// Avoid changing the armhole weld. Blend the cap into the slope of the
// upper arm and press a few creases below the moving shoulder.
function shirt(T,m,normal){
  const g=m.geometry,p=g.attributes.position,parts=m.userData.parts;
  const uv=new Float32Array(p.count*2),rise=[0,1].map(()=>new Float32Array(p.count*3));
  const sit=new Float32Array(p.count*3);
  const sideFold=[0,1].map(()=>new Float32Array(p.count*3));
  const stride=[0,1].map(()=>new Float32Array(p.count*3));
  const press=[0,1].map(()=>new Float32Array(p.count*3));
  const torso=parts.find(o=>o.name==='outfit-smooth-shirt-torso');
  const source=p.array.slice(),sleeves=parts.filter(o=>o.name.startsWith('outfit-continuous-sleeve-'));
  if(sleeves.length!==2||torso.vertexCount!==525||sleeves.some(o=>o.vertexCount!==576))throw Error('Unexpected shirt');
  for(const piece of sleeves){
    const first=piece.vertexStart,side=piece.name.endsWith('-l')?0:1;
    for(let r=21;r<=25;r++)for(let j=0;j<18;j++)
      press[side][3*(first+18*r+j)]=(side?-1:1)*.201*(1-ease((r-20)/5));
    for(let r=1;r<=20;r++){
      const c=new T.Vector3(),v=new T.Vector3();
      for(let j=0;j<18;j++)c.add(v.fromBufferAttribute(p,first+r*18+j));
      c.divideScalar(18);
      for(let j=0;j<18;j++){
        const i=first+r*18+j;
        v.fromBufferAttribute(p,i).sub(c);
        // Spread the folded sleeve over the outside of the elbow as
        // it presses into the ribs. Both ends remain registered.
        press[side][3*i]=(side?-1:1)*.201*ease((r-7)/10);
        const wave=Math.sin(r*2.4+1.7*Math.cos(j*Math.PI/9));
        const cap=ease(r/8)*(1-ease((r-11)/4));
        const fold=ease((r-9)/3)*(1-ease((r-14)/3));
        v.clone().multiplyScalar(fold*.046*wave).toArray(rise[side],3*i);
        const roll=r===20?-.018:r===19?-.04:0;
        if(r===20){
          const color=g.attributes.color,trim=i-18;
          color.setXYZ(i,.75*color.getX(trim),.75*color.getY(trim),.75*color.getZ(trim));
        }
        v.multiplyScalar(1-.029*cap+.009*fold*wave-roll).add(c);
        // Fair the sleeve lengthwise, across the change in tangent where
        // the last shoulder ring turns down towards the upper arm.
        if(r>=3&&r<=14){
          const near=new T.Vector3().fromArray(source,(i-36)*3);
          const far=new T.Vector3().fromArray(source,(i+36)*3);
          v.lerp(near.lerp(far,.5),.21*ease((r-2)/5));
        }
        p.setXYZ(i,v.x,v.y,v.z);
      }
    }
  }
  for(let j=0;j<25;j++)for(let r=1;r<=13;r++){
    const i=torso.vertexStart+j*21+r,a=j*Math.PI/12;
    const w=(1-ease((r-3)/8))*ease(Math.min(j,24-j)/3);
    uv[2*i]=(2+j*508/24)/512;uv[2*i+1]=(386+124*(r-1)/12)/512;
    const back=ease((-p.getZ(i)-.04)/.29);
    for(let k=0;k<3;k++){
      const t=3*i+k,mean=(source[t-63]+source[t+63])*.5;
      if(w)p.array[t]+=(mean-source[t])*w*(.31-back*.18);
    }
    // A relaxed hand alongside a gym top presses the side in, rather
    // than moving the elbow or changing any of the hand targets.
    const x=p.getX(i);
    sideFold[x<0?0:1][3*i]=-Math.sign(x)*.105*ease((Math.abs(x)-.25)/.16)*(1-ease((r-4)/5));
    // The two live hem hinges already lift the lap independently.
    // Let compression gather above them, not at the back edge.
    sit[3*i+2]=.021*w*Math.sin(2.5*r+2*Math.cos(a))*ease((r-1)/3);
  }
  // The simulated trousers carry the advancing thigh higher than the
  // fitted cut. Let each front panel slide over its own thigh, including
  // the button stand, while the opposite skirt hangs at rest.
  for(const part of parts){
    if(!/^outfit-(smooth-shirt-torso|placket|shirt-button-)/.test(part.name))continue;
    for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++){
      const x=p.getX(i),z=p.getZ(i),f=ease((-p.getY(i)-.39)/.43)*ease((z+.05)/.31);
      for(let j=0;j<2;j++){
        const side=j?-1:1,d=f*ease((side*x+.19)/.38);
        stride[j][3*i]=side*d*.045;
        stride[j][3*i+1]=d*.054;
        stride[j][3*i+2]=d*.09;
      }
    }
  }
  const n=g.attributes.normal;
  g.deleteAttribute('normal');g.computeVertexNormals();
  for(const part of sleeves)for(let i=18*4;i<18*20;i++){
    const k=part.vertexStart+i;
    const v=new T.Vector3().fromBufferAttribute(g.attributes.normal,k);
    if(v.dot(new T.Vector3().fromBufferAttribute(n,k))<0)v.negate();
    v.lerp(new T.Vector3().fromBufferAttribute(n,k),.4).normalize();
    n.setXYZ(k,v.x,v.y,v.z);
  }
  g.setAttribute('normal',n);
  g.setAttribute('uv1',new T.BufferAttribute(uv,2));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[sit,...rise,...press,...stride,...sideFold].map(a=>new T.BufferAttribute(a,3));
  m.updateMorphTargets();
  m.material.normalMap=normal;m.material.normalScale.set(.78,.78);
  m.material.needsUpdate=true;
  p.needsUpdate=true;
  return m.morphTargetInfluences;
}

// All seven looks use the same simulation cage. Below the short hem, take
// out the cloth ease at the calf and fade the knee creases into bare skin.
// Use the original cage ids so both sides of each UV split move together.
function dressLegs(T,g,ids,lower){
  const {position:p,color:c,normal:n,uv1:uv}=g.attributes;
  // Join the shading across the panel cut. The shorts use the same
  // pairs as two separate edges, linked by a narrow return under the leg.
  const base=g.index.array,full=new Uint16Array(base.length+2*24*6);
  full.set(base);
  const turn=[];
  for(const panel of [128,440])for(let j=0;j<24;j++){
    const k=(panel+3*24+j)*6;
    const left=panel===128;
    // Keep both UV endpoints at the back seam on each leg.
    const a=base[k+(left?4:0)],b=base[k+(left?2:1)];
    const c=base[k+144+(left?1:3)],d=base[k+144+(left?0:4)];
    if(left)turn.push(a,b,c,c,d,a);
    else turn.push(b,a,d,d,c,b);
  }
  full.set(turn,base.length);
  // The long trouser has no split at the knee. Share adjacent triangles
  // there so recalculating normals also works in flat preview renderers.
  const joined=base.slice(),weld=new Map();
  for(let i=0;i<ids.length;i++){
    const key=ids[i]+':'+uv.getX(i);
    if(lower[i]&&Math.floor((ids[i]-167)%312/24)===3)weld.set(i,weld.get(key));
    else weld.set(key,i);
  }
  for(let i=0;i<joined.length;i++)joined[i]=weld.get(joined[i])??joined[i];
  const active=new T.BufferAttribute(full,1);
  g.setIndex(active);
  const rest=p.array.slice(),tones=c.array.slice(),normals=n.array.slice(),map=uv.array.slice();
  const fold=g.morphAttributes.position,offsets=fold.map(a=>a.array.slice());
  const calf=rest.slice(),centre=new T.Vector3(),v=new T.Vector3();
  const ring=new Map(ids.map((id,i)=>[id,i]));
  for(const start of [167,479])for(let r=2;r<13;r++){
    const first=start+24*r;
    centre.setScalar(0);
    for(let j=0;j<24;j++)centre.add(v.fromBufferAttribute(p,ring.get(first+j)));
    centre.divideScalar(24);
    const radius=[6.65,5.15,5.45,5.5,4.95,3.88,3.33,3.10,3.03,2.99][r-3];
    for(let i=0;i<ids.length;i++)if(ids[i]>=first&&ids[i]<first+24){
      v.fromBufferAttribute(p,i).sub(centre);
      const y=v.y;
      if(r===2){
        v.y=0;v.setLength(v.length()+.78);v.y=y;
        v.add(centre).toArray(calf,3*i);
        continue;
      }
      v.y=0;v.setLength(radius);v.z*=1.08;
      if(r===3&&!lower[i])v.setLength(v.length()+1.33);
      v.y=r===3?y+(lower[i]?.32:0):y*.28;
      v.add(centre).toArray(calf,3*i);
    }
  }
  const skin=new T.Color(0xd9aa8b),stripe=new T.Color(LOOKS.sport.stripe);
  const tint=new T.Color();
  return name=>{
    const shorts=name==='home';
    active.array.set(shorts?base:joined);
    active.needsUpdate=true;
    active.count=shorts?full.length:base.length;
    g.setDrawRange(0,active.count);
    tint.set(LOOKS[name]?.legs??0x63666b);
    p.array.set(shorts?calf:rest);uv.array.set(map);
    for(let k=0;k<fold.length;k++)fold[k].array.set(offsets[k]);
    for(let i=0;i<ids.length;i++){
      const id=ids[i],row=id<167?-1:Math.floor((id-167)%312/24);
      const bare=shorts&&lower[i];
      const col=(id-167)%24;
      const pigment=bare?skin:name==='sport'&&row>=0&&col===8?stripe:tint;
      const shade=bare?1:tones[3*i];
      c.setXYZ(i,pigment.r*shade,pigment.g*shade,pigment.b*shade);
      if(bare){
        uv.setXY(i,0,0);
        if(row>3)for(const a of fold)a.setXYZ(i,0,0,0);
      }
    }
    if(shorts){
      g.computeVertexNormals();
      // The two sides of a UV seam are one physical surface.
      for(let i=0;i<ids.length;i++)if(lower[i]){
        const j=ring.get(ids[i]);
        if(i!==j)n.copyAt(i,n,j);
      }
    }else n.array.set(normals);
    for(const a of [p,c,n,uv,...fold])a.needsUpdate=true;
  };
}

// Put the apron on the shirt skeleton in the same draw. Keep its original
// bib and articulated hem. The narrow straps and tie only need one strip.
// The material is front-sided, so orient each strip towards the wearer’s outside.
function addBib(T,m,apron){
  const g=m.geometry,a=apron.geometry,offset=g.attributes.position.count;
  if(a.attributes.position.count!==610)throw Error('Unexpected apron');
  const faces=[];
  function panel(first,width,rows,cols,reverse){
    for(let r=1;r<rows.length;r++)for(let j=1;j<cols.length;j++){
      const i=first+rows[r-1]*width,k=first+rows[r]*width,x=cols[j-1],y=cols[j];
      if(reverse)faces.push(i+x,k+x,i+y,i+y,k+x,k+y);
      else faces.push(i+x,i+y,k+x,i+y,k+y,k+x);
    }
  }
  const seq=(n,step=1)=>Array.from({length:n/step+1},(_,i)=>step*i);
  panel(0,13,seq(18),seq(12),true);
  for(const start of [247,340])panel(start,3,seq(30),[0,2],false);
  panel(433,41,[0,2],seq(40),false);
  panel(556,9,[0,1,3,5],[0,2,4,6,8],true);
  for(const [key,attr] of Object.entries(g.attributes)){
    const size=attr.itemSize,values=new attr.array.constructor((offset+610)*size);
    values.set(attr.array);
    if(a.attributes[key])values.set(a.attributes[key].array,offset*size);
    if(key==='normal')for(let i=0;i<610;i++)if(i<247||i>=556){
      for(let k=0;k<3;k++)values[3*(offset+i)+k]*=-1;
    }
    if(key==='aRough')values.fill(.92,offset);
    if(key==='bodyRegion')values.fill(1,offset);
    const next=new T.BufferAttribute(values,size,attr.normalized);
    next.setUsage(attr.usage);g.setAttribute(key,next);
  }
  const p=g.attributes.position;
  for(let i=offset;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i);
    if(z>0)p.setZ(i,z+.023*ease((-.55-y)/.3));
  }
  return faces.map(i=>i+offset);
}

function patterns(T,m,bib){
  const g=m.geometry,parts=m.userData.parts,base=g.index;
  function cut(last,apron=false){
    const list=[],ranges=[];
    for(const part of parts){
      const from=list.length,begin=part.indexStart,end=begin+part.indexCount;
      if(apron&&/^outfit-(placket|breast-pocket|pocket-flap|shirt-button)/.test(part.name)){
        // The base wardrobe tucks these under the bib.
      }else if(last&&part.name.startsWith('outfit-continuous-sleeve-')){
        const rim=part.vertexStart+last*18;
        for(let i=begin;i<end;i+=3){
          const a=base.array[i],b=base.array[i+1],c=base.array[i+2];
          if(Math.max(a,b,c)<rim+18)list.push(a,b,c);
        }
        // Close the underside against the tucked forearm. It follows the
        // bent sleeve exactly, even with the palm fully rolled over.
        for(let j=1;j<17;j++)list.push(rim,rim+j+1,rim+j);
      }else if(!part.name.includes('trouser'))list.push(...base.array.subarray(begin,end));
      ranges.push([from,list.length-from]);
    }
    if(apron)list.push(...bib);
    return [new T.Uint16BufferAttribute(list,1),ranges];
  }
  const day=cut(20),long=cut(0),work=cut(20,true);
  return (name)=>{
    const [ix,ranges]=name==='apron'?work:['day','home','sport'].includes(name)?day:long;
    g.setIndex(ix);
    for(let i=0;i<parts.length;i++)[parts[i].indexStart,parts[i].indexCount]=ranges[i];
  };
}

// The portrait shader presses the hair into the crown. Cull only fully
// covered triangles, leaving a generous border at the brim. The near
// strand levels and the shared portrait buffers are never modified.
function underCap(T,head,far){
  if(!head||!far)return;
  const [start,count]=far,g=head.geometry,p=g.attributes.position;
  const ix=g.index.array.slice(),hidden=[],render=head.onBeforeRender;
  function covered(k){
    const x=p.getX(k)/.4967,y=(p.getY(k)-.10)/.575,z=(p.getZ(k)-.045)/.4773;
    const d=Math.hypot(x,z);
    return Math.atan2(d,y)<1.17-.13*z/Math.max(.001,d);
  }
  let next=start;
  for(let i=start;i<start+count;i+=3){
    const a=ix[i],b=ix[i+1],c=ix[i+2];
    if(covered(a)&&covered(b)&&covered(c))hidden.push(a,b,c);
    else{ix[next++]=a;ix[next++]=b;ix[next++]=c}
  }
  ix.set(hidden,next);
  g.setIndex(new T.BufferAttribute(ix,1));
  head.onBeforeRender=function(renderer,scene,camera){
    render(renderer,scene,camera);
    if(head.userData.capOn.value&&g.drawRange.start===start)g.drawRange.count=next-start;
  };
}

export async function fitReal(T,root,far){
  const m=root.getObjectByName('outfit-baked'),hands=root.getObjectByName('owner-hands');
  if(!hands)throw Error('Hand fitting not ready');
  const byName=Object.fromEntries(m.skeleton.bones.map(b=>[b.name.toLowerCase(),b]));
  byName.body=byName.upperlegl.parent;
  const {arms,legs,bones,normal,dye}=await read(T,byName);
  const apron=root.getObjectByName('outfit-apron');
  arms.material.onBeforeCompile=hands.material.onBeforeCompile;
  arms.material.customProgramCacheKey=hands.material.customProgramCacheKey;
  const change=patterns(T,m,addBib(T,m,apron)),hem=shirt(T,m,normal);
  const points=bones.map(()=>new T.Vector3()),u=new T.Vector3(),v=new T.Vector3();
  const bend=(a,b,c)=>u.subVectors(b,a).angleTo(v.subVectors(c,b));
  const palms=[bones[4].quaternion.clone(),bones[10].quaternion.clone()];
  const inChest=new T.Matrix4(),elbow=new T.Vector3();
  const skin=arms.morphTargetInfluences,cloth=legs.morphTargetInfluences;
  let last;
  underCap(T,root.getObjectByName('owner-v7-r5'),far);
  root.add(arms,legs);
  function correct(name){
    if(last!==name){
      change(name);last=name;
      arms.visible=name==='day'||name==='home'||name==='sport'||name==='apron';
      skin[6]=name==='home'||name==='sport'?1:0;
      dye(name);
      m.userData.figure='real';
    }
    apron.visible=false;
    root.updateMatrixWorld(true);
    for(let i=0;i<14;i++)points[i].setFromMatrixPosition(bones[i].matrixWorld);
    let flex=0;
    for(let i=0;i<2;i++){
      const j=2+6*i;
      const angle=bend(points[j],points[j+1],points[j+2]);
      skin[i]=ease((angle-.2)/1.7);
      skin[7+i]=(1-skin[6])*ease((angle-1.75)/.5);
      skin[i+2]=ease((bones[j+2].quaternion.angleTo(palms[i])-.15)/1.05);
      cloth[i]=ease((bend(points[j+3],points[j+4],points[j+5])-.18)/1.42);
      const hip=bend(points[0],points[j+3],points[j+4]);
      flex+=ease((hip-.48)/1.12);
      // The sagittal angle keeps a wide, quiet stance from
      // triggering the stride correction intended for a raised thigh.
      const forward=v.subVectors(points[j+4],points[j+3]).normalize()
        .dot(u.set(0,0,1).transformDirection(bones[0].matrixWorld));
      hem[5+i]=name==='apron'?0:ease((forward-.07)/.30);
      hem[1+i]=ease((bend(points[j+3],points[j],points[j+1])-1.3)/1.45);
    }
    cloth[2]=hem[0]=flex*.5;
    inChest.copy(bones[0].matrixWorld).invert();
    // A reclined sleeper rests the elbows on the bed. Only an upright
    // trunk puts lateral pressure on the folded sleeve.
    const upright=ease((v.set(0,1,0).transformDirection(bones[0].matrixWorld).y-.10)/.4);
    for(let i=0;i<2;i++){
      elbow.copy(points[3+i*6]).applyMatrix4(inChest);
      const hand=points[4+i*6].applyMatrix4(inChest);
      hem[8-i]=name==='sport'?ease((.70-Math.abs(hand.x))/.18)*ease((.41-Math.abs(hand.z))/.17)
        *ease((-.35-hand.y)/.25)*upright:0;
      const ribs=ease((.62-Math.abs(elbow.x))/.29)*(1-ease((Math.abs(elbow.z)-.19)/.32));
      skin[i+4]=hem[i+3]=upright*ribs*ease((flex-.5)/1.1)*ease(skin[i]*2);
    }
  }
  correct('day');
  return correct;
}
