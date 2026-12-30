import {LOOKS} from './outfit_variants.js';
// R3 in the production skeleton. The closed source is fitted offline. Only
// exposed faces, bind transforms, joint corrections and woven slopes ship.
const names=['torso','head',...['l','r'].flatMap(s=>
  ['upperarm','lowerarm','palm','upperleg','lowerleg','foot'].map(n=>n+s)),
  ...['l','r'].flatMap(s=>[1,2,3].map(i=>'forearm-twist-'+s+'-'+i)),'body'];
const ease=x=>(x=Math.max(0,Math.min(x,1)),x*x*(3-2*x));

async function read(T,byName,buf){
  if(!buf){
    const r=await fetch(new URL('./assets/owner-real-v2.bin',import.meta.url).href);
    if(!r.ok)throw Error('Missing fitted figure');
    buf=await r.arrayBuffer();
  }
  const b=new Uint8Array(buf),header=new DataView(buf);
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
  // Cut a straight waistband and a full seat. Compress the covered
  // cloth only as the thighs approach the torso, never while standing.
  const p=g.attributes.position,tones=[];
  const rings=[[13.8,8.8],[15.24,11.72],[15.2,11.8],[15.5,12],[16.68,12.55]];
  const centres=rings.map(()=>new T.Vector3());
  for(let i=0;i<order.length;i++)if(order[i]<160)
    centres[order[i]>>5].add(new T.Vector3().fromBufferAttribute(p,i));
  for(const c of centres)c.divideScalar(32);
  for(let i=0;i<order.length;i++){
    const id=order[i],v=new T.Vector3().fromBufferAttribute(p,i);
    if(id<160){
      const w=g.attributes.skinWeight,si=g.attributes.skinIndex;
      const rib=ease((v.y-84)/32);
      si.setXYZW(i,20,0,0,0);w.setXYZW(i,1-rib,rib,0,0);
      const row=id>>5,c=centres[row],[rx,rz]=rings[row];
      const angle=Math.atan2((v.x-c.x)*.66,v.z-c.z);
      const dx=Math.sin(angle)*rx,dz=Math.cos(angle)*rz;
      v.x=c.x+dx;v.z=c.z+dz;
      g.morphAttributes.position[2].setXYZ(i,-.135*dx,0,-.32*dz);
    }
    if(id>=167){
      const row=Math.floor((id-167)%312/24);
      const centre=centres[4],dx=v.x-centre.x,dz=v.z-centre.z;
      const side=ease((Math.abs(dx)-6)/9);
      const hip=row===0?1:row===1?.22:0;
      v.x-=dx*side*hip*.088;
      v.z+=dz*.12*hip;
      const a=g.morphAttributes.position[2];
      const tuck=row===0?1:row===1?.64:row===2?.16:0;
      a.setX(i,a.getX(i)-dx*side*.088*tuck);
      a.setZ(i,a.getZ(i)-Math.min(0,dz)*.18*tuck);
    }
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
      // Keep the woven contrast subtle. Geometry already catches light at the crease.
      tone+=.044*line*tip+.09*fold*ease((r-3)/4);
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
  const lapLift=[0,1].map(()=>new Float32Array(p.count*3));
  const lean=new Float32Array(p.count*3);
  const sit=new Float32Array(p.count*3);
  const sideFold=[0,1].map(()=>new Float32Array(p.count*3));
  const rollEase=[0,1].map(()=>new Float32Array(p.count*3));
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
          // The inward return is the same fabric. Its shadow comes from the fold.
          const color=g.attributes.color;
          color.copyAt(i,color,i-18);
        }
        // A sharply folded elbow flattens the sleeve just above the
        // roll. Reserve room there only while the arm is folded.
        v.clone().multiplyScalar(.21*ease((r-13)/2)*(1-ease((r-16)/2))).toArray(rollEase[side],3*i);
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
  // The top hangs outside the waistband. Carry the placket, buttons,
  // tie and apron pocket with the panel instead of stretching the edges.
  function easePanel(p,i,bib=false,pack=false){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const f=ease((-.094-y)/.39),low=ease((-.64-y)/.22);
    const extra=ease((-.10-y)/.19)*(1-ease((-.34-y)/.22));
    const length=bib||pack?0:low*(.102+.049*(1-ease(Math.abs(z-.04)/.28)));
    const dx=x*(.043*f+.008*extra+.016*low);
    const dz=(z-.039)*(.121*f+.176*extra)*(bib?1-ease((-y-.79)/.47):1);
    p.setXYZ(i,x+dx,y-length,z+dz);
    // As he leans to leave the chair, the lower panels swing out
    // over the knees instead of travelling back with the shoulders.
    if(!pack){
      for(let j=0;j<2;j++){
        const h=ease((-.38-y)/.46)*ease((z+.18)/.43)*ease((.18+(j?-x:x))/.36);
        lapLift[j][3*i+1]=h*.099;
        lapLift[j][3*i+2]=h*.048;
        lapLift[j][3*i]=h*x*.12;
      }
      const lower=ease((-.15-y)/.73);
      lean[3*i+1]=lower*(.138+.248*(z-.04));
      lean[3*i+2]=lower*.30;
    }
    if(!bib&&!pack){
      const lap=ease((z+.08)/.31);
      sit[3*i+1]+=length*.93+f*lap*.082;
      sit[3*i]+=x*.08*f;
      sit[3*i+2]+=lap*.03*f;
    }
  }
  for(const part of parts){
    if(!/^outfit-(smooth-shirt-torso|placket|shirt-button-)/.test(part.name))continue;
    for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++)easePanel(p,i);
  }
  for(let i=p.count-610;i<p.count;i++)easePanel(p,i,true);
  const pack=m.parent.getObjectByName('hike-pack');
  if(pack){
    const a=pack.geometry.attributes.position;
    for(let i=0;i<a.count;i++)if(pack.geometry.attributes.aCarry.getX(i)===0)easePanel(a,i,false,true);
    // The final box is the orange clip on the shoulder webbing.
    // Seat its back against the webbing, not out in front of it.
    for(let i=a.count-24;i<a.count;i++)a.setZ(i,a.getZ(i)-.027);
    a.needsUpdate=true;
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
  g.morphAttributes.position=[sit,...rise,...press,...stride,...sideFold,lean,...lapLift,...rollEase].map(a=>new T.BufferAttribute(a,3));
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
  let previousShorts=false;
  return name=>{
    const shorts=name==='home';
    // r160 caches the morph texture by geometry and target count. A
    // changed attribute version alone does not upload the new calf folds.
    if(previousShorts!==shorts)g.dispose();
    previousShorts=shorts;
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
  function cut(last,apron=false,plain=false){
    const list=[],ranges=[];
    for(const part of parts){
      const from=list.length,begin=part.indexStart,end=begin+part.indexCount;
      if((apron||plain)&&/^outfit-(placket|breast-pocket|pocket-flap|shirt-button)/.test(part.name)){
        // A hidden placket can unfold through a plain top under morphs.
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
  const day=cut(20),long=cut(0),work=cut(20,true),tee=cut(20,false,true),coat=cut(0,false,true);
  // One element buffer for the avatar's lifetime. Replacing g.index
  // on every change would leave the previous WebGL buffer unowned.
  const active=new T.BufferAttribute(new Uint16Array(Math.max(day[0].count,long[0].count,work[0].count)),1);
  g.setIndex(active);
  let selected;
  return (name)=>{
    if(selected===name)return;
    selected=name;
    const [ix,ranges]=name==='apron'?work:name==='day'?day:name==='sleep'?long:
      name==='home'||name==='sport'?tee:coat;
    active.array.set(ix.array);active.array.fill(0,ix.count);
    active.count=ix.count;active.needsUpdate=true;
    g.setDrawRange(0,ix.count);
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

// Press the trousers under the hanging shirt in the current pose. Sample
// four courses of the shirt in chest space. Transfer only the excess at
// the hip back through each vertex's blended skin matrix. The trousers
// below the opening and every joint remain free to travel with the leg.
function underHem(T,m,legs,torso){
  const first=m.userData.parts.find(x=>x.name==='outfit-smooth-shirt-torso').vertexStart;
  const g=legs.geometry,{position:p,skinIndex:id,skinWeight:w}=g.attributes;
  const rest=p.array.slice(),blend=new T.Matrix4(),frame=new T.Matrix4();
  legs.userData.cut=rest;
  const bones=legs.skeleton.bones,inv=legs.skeleton.boneInverses;
  const maps=bones.map(()=>new T.Matrix4()),v=new T.Vector3(),d=new T.Vector3();
  const rows=[2,5,6,7],shell=Array.from({length:96},()=>new T.Vector3());
  const origin=new T.Vector3(),up=new T.Vector3(),side=new T.Vector3(),front=new T.Vector3();
  const around=new T.Matrix4(),upper=new T.Vector3(),chestUp=new T.Vector3();
  const rim=new Uint8Array(p.count);
  for(let j=0;j<32;j++){
    rim[g.index.getX(6*j)]=rim[g.index.getX(6*j+1)]=1;
  }
  const ids=[],fold=g.morphAttributes.position,weight=legs.morphTargetInfluences;
  for(let i=0;i<p.count;i++)if(p.getY(i)>45)ids.push(i);
  // These four courses use only five joints. Cache each joint transform
  // once per frame and visit only the morphs that affect each sample.
  const fabric=m.geometry,attr=fabric.attributes,rig=m.skeleton;
  const links=new Map(),delta=new T.Vector3();
  const samples=shell.map((out,n)=>{
    const i=first+21*Math.floor(n/4)+rows[n%4],bones=[],fields=[];
    for(let k=4*i;k<4*i+4;k++){
      const weight=attr.skinWeight.array[k];
      if(!weight)continue;
      const j=attr.skinIndex.array[k];
      if(!links.has(j))links.set(j,new T.Matrix4());
      bones.push({weight,map:links.get(j)});
    }
    fabric.morphAttributes.position.forEach((a,k)=>{
      const offset=new T.Vector3().fromBufferAttribute(a,i);
      if(offset.lengthSq())fields.push({offset,k});
    });
    return {i,out,bones,fields};
  });
  const last=p.array.slice();
  let pressure=0;
  return (reset,seated,vertical,dt,lap)=>{
    const bed=Math.max(1-ease((vertical-.74)/.18),weight[2]*(1-ease((vertical-.957)/.038)));
    if(reset)rest.set(p.array);
    else p.array.set(rest);
    frame.copy(torso.matrixWorld).invert();
    for(const [j,map] of links)
      map.multiplyMatrices(rig.bones[j].matrixWorld,rig.boneInverses[j]).premultiply(frame).multiply(m.bindMatrix);
    for(const {i,out,bones,fields} of samples){
      v.fromBufferAttribute(attr.position,i);
      for(const f of fields)v.addScaledVector(f.offset,m.morphTargetInfluences[f.k]);
      out.setScalar(0);
      for(const b of bones)out.addScaledVector(delta.copy(v).applyMatrix4(b.map),b.weight);
    }
    // When rising from a seat the chest leans ahead of the pelvis.
    // Follow the lower shirt rather than the chest around that bend.
    origin.setScalar(0);up.setScalar(0);
    for(let j=0;j<96;j+=12){origin.add(shell[j]);up.add(shell[j+2])}
    origin.multiplyScalar(.125);
    up.multiplyScalar(.125).sub(origin).normalize();
    front.subVectors(shell[0],shell[48]);
    side.crossVectors(up,front).normalize();front.crossVectors(side,up);
    around.makeBasis(side,up,front).setPosition(origin).invert();
    around.elements[13]-=.91;around.elements[14]+=.04;
    // In a folded squat the waistband can turn almost perpendicular to
    // the shirt. Keep its concealed cut above the opening even then.
    let highest=-Infinity;
    upper.setScalar(0);
    for(let j=0;j<96;j+=4){
      highest=Math.max(highest,shell[j].y);
      upper.add(shell[j+3]);
    }
    upper.multiplyScalar(1/24);
    upper.y=Math.max(highest+.18,upper.y);
    const headroom=upper.y-highest-.12;
    upper.applyMatrix4(around);
    chestUp.set(0,1,0).transformDirection(around);
    frame.premultiply(around);
    for(let j=0;j<96;j++)shell[j].applyMatrix4(around);
    for(let i=0;i<maps.length;i++)maps[i].multiplyMatrices(bones[i].matrixWorld,inv[i]).premultiply(frame);
    for(let h=0;h<ids.length;h++){
      const i=ids[h],at=3*i,b=blend.elements;
      if(rest[at+1]<=61-16*bed)continue;
      b[0]=b[1]=b[2]=b[4]=b[5]=b[6]=b[8]=b[9]=b[10]=b[12]=b[13]=b[14]=b[15]=0;
      for(let k=4*i;k<4*i+4;k++){
        const f=w.array[k];if(!f)continue;
        const mat=maps[id.array[k]].elements;
        b[0]+=mat[0]*f;b[1]+=mat[1]*f;b[2]+=mat[2]*f;
        b[4]+=mat[4]*f;b[5]+=mat[5]*f;b[6]+=mat[6]*f;
        b[8]+=mat[8]*f;b[9]+=mat[9]*f;b[10]+=mat[10]*f;
        b[12]+=mat[12]*f;b[13]+=mat[13]*f;b[14]+=mat[14]*f;b[15]+=f;
      }
      v.fromArray(rest,at);
      for(let k=0;k<3;k++)v.addScaledVector(d.fromBufferAttribute(fold[k],i),weight[k]);
      v.applyMatrix4(blend);

      if(rim[i]){
        const distance=d.subVectors(upper,v).dot(chestUp);
        if(distance>headroom){
          const fraction=1-headroom/distance;
          blend.invert();
          p.setXYZ(i,rest[at]+fraction*(b[0]*d.x+b[4]*d.y+b[8]*d.z),
            rest[at+1]+fraction*(b[1]*d.x+b[5]*d.y+b[9]*d.z),
            rest[at+2]+fraction*(b[2]*d.x+b[6]*d.y+b[10]*d.z));
          continue;
        }
      }
      const x=v.x,z=v.z-.04,r=Math.sqrt(x*x+z*z);
      if(r<.18)continue;
      const theta=Math.floor(Math.atan2(x,z)*12/Math.PI+24);
      let limit=10,lip=-10;
      for(let j=theta-2;j<=theta+3;j++){
        let k=j%24*4;
        const h=shell[k].y;
        if(v.y<h-.35)continue;
        if(v.y>shell[k+1].y)k++;
        if(v.y>shell[k+1].y)k++;
        const a=shell[k],b=shell[k+1],f=Math.min(1,Math.max(0,(v.y-a.y)/Math.max(.01,b.y-a.y)));
        const px=a.x+(b.x-a.x)*f,pz=a.z+(b.z-a.z)*f-.04;
        const proj=(px*x+pz*z)/r;
        if(proj<=0)continue;
        const bound=(px*px+pz*pz)/proj;
        if(bound<limit){limit=bound;lip=h}
      }
      if(limit>r+.28)continue;
      const flex=ease((lip+.98)/.29);
      const excess=r-limit+.030-.013*ease((Math.abs(x)-.30)/.10)*(1-ease((v.y+.92)/.12))+.024*flex+.052*weight[2]+.158*ease((z-.13)/.24)*ease((r-.43)/.22);
      if(excess<=0)continue;
      // Above a raised thigh the lip lies on the lap. Release the cloth
      // towards the knee below it rather than folding the thigh back.
      const thigh=ease((80-rest[at+1])/9);
      const release=thigh*ease((r-limit+.07)/.15);
      const drop=Math.max(0,v.y-lip+.22);
      const free=(1-seated*ease((81-rest[at+1])/9))*ease((rest[at+1]-61+16*bed)/7);
      const down=-Math.min(.19+.33*bed,drop)*release*free;
      const push=-Math.min(.19+.51*bed,excess)*ease((v.y-lip+.28)/.15)*(1-.55*release)*free/r;
      blend.invert();
      p.setXYZ(i,rest[at]+push*(b[0]*x+b[8]*z)+down*b[4],rest[at+1]+push*(b[1]*x+b[9]*z)+down*b[5],
        rest[at+2]+push*(b[2]*x+b[10]*z)+down*b[6]);
    }
    // The dog settles into the fabric, without moving the supporting
    // knees or the hands. Both copies of each UV seam follow the load.
    pressure+=Math.sign(lap-pressure)*Math.min(dt*3,Math.abs(lap-pressure));
    if(pressure>0)for(const i of ids){
      const k=i*3,y=rest[k+1],z=rest[k+2];
      const contact=ease((y-46)/7)*ease((72-y)/11)*ease((-z-14)/6);
      p.array[k+2]+=2.74*pressure*contact;
    }
    // Bound only the cloth displacement in bind space. A scene cut or
    // wardrobe change starts with the new fit, without dragging old folds.
    const limit=reset?Infinity:Math.min(2.92,dt*69);
    if(Number.isFinite(limit))for(const i of ids){
      const k=i*3,a=p.array,x=a[k]-last[k],y=a[k+1]-last[k+1],z=a[k+2]-last[k+2];
      const d=x*x+y*y+z*z;
      if(d>limit*limit){
        const f=limit/Math.sqrt(d);
        a[k]=last[k]+x*f;a[k+1]=last[k+1]+y*f;a[k+2]=last[k+2]+z*f;
      }
    }
    last.set(p.array);
    p.needsUpdate=true;
  };
}

// Fit the last few centimetres to the same palm section as the scanned
// hand. The study and the outfit use different bind poses and units.
function armEdges(T,m,arms){
  const g=m.geometry,skin=arms.geometry;
  const {position:p,normal:n}=skin.attributes;
  const {position,normal,aRough}=g.attributes;
  const V=()=>new T.Vector3(),v=V(),r=V(),target=V(),dir=V();
  const parts=m.userData.parts.filter(a=>a.name.startsWith('outfit-continuous-sleeve-'));
  const slot=(mesh,b)=>mesh.skeleton.bones.indexOf(b);
  const rest=b=>arms.skeleton.boneInverses[b].clone().invert();
  const exposed=skin.morphAttributes.position[6],light=skin.morphAttributes.normal[6];
  for(const part of parts){
    const j=part.name.endsWith('-l')?3:9,first=part.vertexStart;
    const elbow=V().setFromMatrixPosition(rest(j)),wrist=V().setFromMatrixPosition(rest(j+1));
    const axis=wrist.clone().sub(elbow).normalize(),length=wrist.distanceTo(elbow);
    const intoStudy=rest(j+1).multiply(m.skeleton.boneInverses[slot(m,arms.skeleton.bones[j+1])]).multiply(m.bindMatrix);
    const ring=[];
    for(let k=0;k<18;k++){
      const id=first+31*18+k;
      const at=V().fromBufferAttribute(position,id).applyMatrix4(intoStudy).sub(wrist);
      at.addScaledVector(axis,-at.dot(axis));
      ring.push({at,ray:at.clone().normalize(),normal:V().fromBufferAttribute(normal,id).transformDirection(intoStudy)});
    }
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).sub(elbow);
      const h=v.dot(axis),end=h-length;
      r.copy(v).addScaledVector(axis,-h);
      if(r.length()>10)continue;
      dir.copy(r).normalize();
      if(end> -5){
        let a=0,b=1;
        for(let k=1;k<18;k++)if(dir.dot(ring[k].ray)>dir.dot(ring[a].ray))a=k;
        b=dir.dot(ring[(a+1)%18].ray)>dir.dot(ring[(a+17)%18].ray)?(a+1)%18:(a+17)%18;
        const u=dir.angleTo(ring[a].ray)/ring[a].ray.angleTo(ring[b].ray);
        const w=ease((end+5)/5);
        target.lerpVectors(ring[a].at,ring[b].at,u);
        v.lerp(target.multiplyScalar(.99).addScaledVector(axis,h-Math.max(0,end-.45)*.73),w).add(elbow);
        p.setXYZ(i,v.x,v.y,v.z);
        target.lerpVectors(ring[a].normal,ring[b].normal,u);
        v.fromBufferAttribute(n,i).lerp(target,w).normalize();
        n.setXYZ(i,v.x,v.y,v.z);
      }else if(h<9){
        // The elbow and sleeve overlap. Use a round section with a
        // shared radial normal through the overlap, fading to the scan.
        const w=ease((h+1)/3)*ease((9-h)/4);
        target.fromBufferAttribute(exposed,i);
        target.lerp(dir.clone().multiplyScalar(3.32+.12*h).sub(r),w);
        exposed.setXYZ(i,target.x,target.y,target.z);
        target.fromBufferAttribute(n,i);
        dir.sub(target).multiplyScalar(w);
        light.setXYZ(i,dir.x,dir.y,dir.z);
      }
    }
  }
  // Both rims turn with the forearm through the overlap. The sleeve
  // helper still rounds the upper elbow, away from the seam.
  const {skinIndex,skinWeight}=g.attributes;
  const rims=parts.map(part=>{
    const j=part.name.endsWith('-l')?3:9;
    const start=4*(part.vertexStart+18*18),end=start+3*18*4;
    return {start,end,joint:slot(m,arms.skeleton.bones[j]),indices:skinIndex.array.slice(start,end),weights:skinWeight.array.slice(start,end)};
  });
  const rough=parts.map(({vertexStart:i})=>aRough.array.slice(i+270,i+378));
  return short=>{
    parts.forEach(({vertexStart:start},k)=>{
      const rim=rims[k];
      if(short)for(let at=rim.start;at<rim.end;at+=4){
        const blend=at-rim.start<72?.20:0;
        skinIndex.setXYZW(at/4,rim.joint,rim.indices[at-rim.start],0,0);
        skinWeight.setXYZW(at/4,1-blend,blend,0,0);
      }else{
        skinIndex.array.set(rim.indices,rim.start);
        skinWeight.array.set(rim.weights,rim.start);
      }
      for(const attribute of [skinIndex,skinWeight]){
        attribute.addUpdateRange(rim.start,rim.end-rim.start);attribute.needsUpdate=true;
      }
      const begin=start+270;
      if(short)aRough.array.fill(.86,begin,begin+108);
      else aRough.array.set(rough[k],begin);
      aRough.addUpdateRange(begin,108);
      if(short)for(let row=17;row<=20;row++){
        const base=start+row*18,c=V();
        for(let i=base;i<base+18;i++)c.add(v.fromBufferAttribute(position,i));
        c.divideScalar(18);
        for(let i=base;i<base+18;i++){
          dir.fromBufferAttribute(position,i).sub(c).normalize();
          normal.setXYZ(i,dir.x,dir.y,dir.z);
        }
      }
    });
    aRough.needsUpdate=true;
    if(short)normal.needsUpdate=true;
  };
}

export async function fitReal(T,root,far,bytes){
  const m=root.getObjectByName('outfit-baked'),hands=root.getObjectByName('owner-hands');
  if(!hands)throw Error('Hand fitting not ready');
  const byName=Object.fromEntries(m.skeleton.bones.map(b=>[b.name.toLowerCase(),b]));
  byName.body=byName.upperlegl.parent;
  const {arms,legs,bones,normal,dye}=await read(T,byName,bytes);
  const apron=root.getObjectByName('outfit-apron');
  arms.material.onBeforeCompile=hands.material.onBeforeCompile;
  arms.material.customProgramCacheKey=hands.material.customProgramCacheKey;
  const change=patterns(T,m,addBib(T,m,apron)),hem=shirt(T,m,normal);
  const edges=armEdges(T,m,arms);
  const points=bones.map(()=>new T.Vector3()),u=new T.Vector3(),v=new T.Vector3();
  const bend=(a,b,c)=>u.subVectors(b,a).angleTo(v.subVectors(c,b));
  const palms=[bones[4].quaternion.clone(),bones[10].quaternion.clone()];
  const inChest=new T.Matrix4(),elbow=new T.Vector3();
  const skin=arms.morphTargetInfluences,cloth=legs.morphTargetInfluences;
  const drape=underHem(T,m,legs,bones[0]);
  let last,released=false;
  const head=root.getObjectByName('owner-v7-r5');
  underCap(T,head,far);
  root.add(arms,legs);
  const panels=[0,5,6,10,11],previous=new Float32Array(12),target=new Float32Array(12);
  function correct(name,walking=false,seat=0,dt=Infinity,lap=false){
    if(released)return;
    const reset=last!==name;
    if(reset){
      change(name);last=name;
      arms.visible=name==='day'||name==='home'||name==='sport'||name==='apron';
      skin[6]=name==='home'||name==='sport'?1:0;
      edges(!!skin[6]);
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
      hem[12+i]=skin[7+i]=(1-skin[6])*ease((angle-1.75)/.5);
      skin[i+2]=ease((bones[j+2].quaternion.angleTo(palms[i])-.15)/1.05);
      cloth[i]=ease((bend(points[j+3],points[j+4],points[j+5])-.18)/1.42);
      const hip=bend(points[0],points[j+3],points[j+4]);
      flex+=ease((hip-.48)/1.12);
      // The sagittal angle keeps a wide, quiet stance from
      // triggering the stride correction intended for a raised thigh.
      const forward=v.subVectors(points[j+4],points[j+3]).normalize()
        .dot(u.set(0,0,1).transformDirection(bones[0].matrixWorld));
      const raised=v.dot(u.set(0,1,0).transformDirection(bones[0].matrixWorld));
      hem[10+i]=ease((forward-.54)/.41)+ease((raised+.12)/.7);
      hem[5+i]=name==='apron'?0:ease((forward-.07)/.30);
      hem[1+i]=ease((bend(points[j+3],points[j],points[j+1])-1.3)/1.45);
    }
    cloth[2]=hem[0]=flex*.5;
    inChest.copy(bones[0].matrixWorld).invert();
    // A reclined sleeper rests the elbows on the bed. Only an upright
    // trunk puts lateral pressure on the folded sleeve.
    const pitch=-v.set(0,0,1).transformDirection(bones[0].matrixWorld).y;
    hem[9]=ease((pitch-.16)/.53)*ease(seat/.087);
    const vertical=v.set(0,1,0).transformDirection(bones[0].matrixWorld).y;
    for(let i=10;i<12;i++)hem[i]*=1-ease(seat/.24);
    const upright=ease((vertical-.10)/.4);
    for(let i=0;i<2;i++){
      elbow.copy(points[3+i*6]).applyMatrix4(inChest);
      const hand=points[4+i*6].applyMatrix4(inChest);
      hem[8-i]=name==='sport'?ease((.70-Math.abs(hand.x))/.18)*ease((.41-Math.abs(hand.z))/.17)
        *ease((-.35-hand.y)/.25)*upright:0;
      const swing=walking?ease((.78-Math.abs(elbow.x))/.23)*ease((.41-Math.abs(elbow.z))/.23):0;
      const ribs=ease((.62-Math.abs(elbow.x))/.29)*(1-ease((Math.abs(elbow.z)-.19)/.32));
      skin[i+4]=hem[i+3]=Math.max(upright*ribs*ease((flex-.5)/1.1)*ease(skin[i]*2),swing*.39,name==='apron'?.115:0);
    }
    // At the handoff from walking to sitting a thigh can switch targets
    // in one tick. Let the loose panels catch up without delaying the
    // skeleton, or carrying the preceding pose through a scene cut.
    for(const k of panels){
      const step=hem[k]-previous[k],limit=dt*(Math.abs(hem[k]-target[k])>.32 ? .24 : 4.5);
      target[k]=hem[k];
      if(!reset&&(step<0||seat>.09||seat===0)&&Math.abs(step)>limit)hem[k]=previous[k]+Math.sign(step)*limit;
      previous[k]=hem[k];
    }
    // Let the panel trail a sudden upward hinge for the handoff frame.
    if(!reset&&seat>.09&&hem[9]>.5)for(let i=0;i<2;i++){
      hem[10+i]-=.50*ease((target[5+i]-hem[5+i]-.24)/.32);
    }
    drape(reset,ease((seat-.89)/.11)*ease((vertical-.965)/.022)*(1-ease((Math.abs(v.set(1,0,0).transformDirection(bones[0].matrixWorld).y)-.022)/.076)),vertical,dt,lap?seat:0);
  }
  // The wardrobe, hands and portrait can survive a hide or a synchronous
  // reparent. Only retire the private layers when this body is discarded.
  // Capture the original materials since toon temporarily substitutes its own.
  const skinMat=arms.material,pantMat=legs.material,top=m.material;
  function detached(){
    queueMicrotask(()=>{if(!root.parent||!m.parent)dispose()});
  }
  function dispose(event){
    if(released)return;
    released=true;
    root.removeEventListener('removed',detached);
    m.removeEventListener('removed',detached);
    m.geometry.removeEventListener('dispose',dispose);
    arms.removeFromParent();legs.removeFromParent();
    top.normalMap=pantMat.normalMap=null;
    normal.dispose();arms.skeleton.dispose();
    arms.geometry.dispose();legs.geometry.dispose();
    skinMat.dispose();pantMat.dispose();
    if(event?.target!==m.geometry)m.geometry.dispose();
    top.dispose();
    if(head&&far){
      // The source portrait owns its shared vertex attributes. Dispose
      // the instance's private cap index without retiring those attributes.
      const g=head.geometry;
      for(const key in g.attributes)g.deleteAttribute(key);
      g.dispose();
    }
  }
  root.addEventListener('removed',detached);
  m.addEventListener('removed',detached);
  m.geometry.addEventListener('dispose',dispose);
  correct.selectCut=change;
  correct('day');
  return correct;
}
