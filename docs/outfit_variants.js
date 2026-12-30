// Recolour the baked figure in place. The apron is one additional skinned
// surface, visible only when worn. 'day' restores the saved arrays.
const SIDES=18,SLEEVE_RINGS=32,LEG_RINGS=30;

const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
export const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);

export const LOOKS={
  home:{top:0x879e92,legs:0x777b69},
  jacket:{top:0x536b76,rib:0x394e58,legs:0x50545a,piping:0xa8afb0},
  apron:{top:0xc2b59d,legs:0x63666b,cloth:0x537b77,trim:0x385b58},
  christmas:{top:0x873e43,rib:0x683037,legs:0x50545a,band:0xe1d8bd},
  sport:{top:0xa9c5d8,rib:0x7f9fb6,legs:0x2b303c,stripe:0x9aa6b4},
  sleep:{top:0x8497b3,legs:0x76889f,piping:0xe4e0d4,button:0xece8dc}
};

export function makeWardrobe(root,onWear){
  let mesh=null,apron=null,saved=null,worn='day',gathered=false,shirtBlend=null;
  const names=['position','normal','color','bodyRegion','skinIndex','skinWeight'];
  function pick(){
    const found=root.getObjectByName('outfit-baked');
    if(!found?.userData.parts)return false;
    if(found===mesh)return true;
    mesh=found;apron=root.getObjectByName('outfit-apron');saved=new Map();worn='day';
    // The lower bib passes over the advancing thighs. Give the cloth a
    // little separation from the fitted shirt at the transition to the skirt.
    if(apron){
      const g=apron.geometry,p=g.attributes.position;
      if(!g.userData.bibClearance){
        for(let i=0;i<p.count;i++){
          const y=p.getY(i),z=p.getZ(i);
          const t=Math.max(0,Math.min(1,(-.55-y)/.3));
          if(z>0)p.setZ(i,z+.018*t*t*(3-2*t));
        }
        p.needsUpdate=true;g.computeVertexNormals();g.userData.bibClearance=true;
      }
    }
    return true;
  }
  // Keep the untouched slice of a part the first time it is rewritten.
  function open(part){
    let s=saved.get(part);
    if(s)return s;
    const from=part.vertexStart,count=part.vertexCount*(part.doubleSided?2:1);
    s={part,from,count,data:{},changed:new Set()};
    for(const name of names){
      const a=mesh.geometry.attributes[name];
      if(a)s.data[name]=a.array.slice(from*a.itemSize,(from+count)*a.itemSize);
    }
    saved.set(part,s);
    return s;
  }
  // motion_dynamics.js uploads only the ranges it names, so name ours too or the change never shows.
  function upload(a,s){a.addUpdateRange?.(s.from*a.itemSize,s.count*a.itemSize);a.needsUpdate=true;}
  function touch(s,name){
    const a=mesh.geometry.attributes[name];
    if(!a)return null;
    if(!s.changed.has(name)){s.changed.add(name);upload(a,s);}
    return a.array;
  }
  function restore(){
    for(const s of saved.values()){
      for(const name of s.changed){
        const a=mesh.geometry.attributes[name];
        a.array.set(s.data[name],s.from*a.itemSize);upload(a,s);
      }
      s.changed.clear();
    }
  }
  // Cloth tone of vertex i: how much lighter or darker than the material it was dyed with.
  const toneOf=(s,i,base)=>(s.data.color[3*i]/base[0]+s.data.color[3*i+1]/base[1]+s.data.color[3*i+2]/base[2])/3;
  function paint(s,i,colour,tone=1){
    const a=touch(s,'color');
    for(let k=0;k<3;k++)a[3*(s.from+i)+k]=colour[k]*tone;
  }
  // Same colour over a whole part, keeping `keep` of its baked folds and seams.
  function dye(part,hex,keep=1){
    const s=open(part),base=rgb(part.renderColor??part.color),colour=rgb(hex);
    for(let i=0;i<s.count;i++)paint(s,i,colour,1+(toneOf(s,i,base)-1)*keep);
  }
  // Zero-area triangles are not drawn: the pocket, button or flap is gone until the next change.
  function tuckAway(part){
    const s=open(part),p=s.data.position,at=[0,0,0];
    for(let i=0;i<s.count;i++)for(let k=0;k<3;k++)at[k]+=p[3*i+k]/s.count;
    const a=touch(s,'position');
    for(let i=0;i<s.count;i++){a[3*(s.from+i)]=at[0];a[3*(s.from+i)+1]=at[1];a[3*(s.from+i)+2]=at[2]-.06;}
  }
  function ring(s,r){
    const p=s.data.position,centre=[0,0,0];let radius=0;
    for(let j=0;j<SIDES;j++)for(let k=0;k<3;k++)centre[k]+=p[3*(r*SIDES+j)+k]/SIDES;
    for(let j=0;j<SIDES;j++){
      const i=3*(r*SIDES+j);
      radius+=Math.hypot(p[i]-centre[0],p[i+1]-centre[1],p[i+2]-centre[2])/SIDES;
    }
    return {centre,radius};
  }
  // Draw ring r in or out to `radius`, round its own centre or (for a hem) round another ring's.
  function resize(s,r,radius,centre,round=false){
    const own=ring(s,r),a=touch(s,'position'),p=s.data.position,c=own.centre;
    for(let j=0;j<SIDES;j++){
      const i=3*(r*SIDES+j);
      const scale=radius/(round?Math.hypot(p[i]-c[0],p[i+1]-c[1],p[i+2]-c[2]):own.radius);
      for(let k=0;k<3;k++)a[3*s.from+i+k]=(centre??c)[k]+(p[i+k]-c[k])*scale;
    }
  }
  // Smooth normals of the rings first..last of one part from its own triangles.
  function relight(s,first,last){smooth(s,first*SIDES,(last+1)*SIDES);}
  function smooth(s,begin,end){
    const p=mesh.geometry.attributes.position.array,index=mesh.geometry.index.array;
    const sum=new Float32Array(s.count*3),{indexStart,indexCount}=s.part;
    for(let t=indexStart;t<indexStart+indexCount;t+=3){
      const v=[index[t],index[t+1],index[t+2]];
      const [a,b,c]=v.map(i=>3*i);
      const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
      const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
      for(const i of v)for(let k=0;k<3;k++)sum[3*(i-s.from)+k]+=n[k];
    }
    if(s.part.name==='outfit-smooth-shirt-torso'){
      const rows=s.part.vertexCount/25;
      for(let i=0;i<3*rows;i++){
        const other=i+24*rows*3;
        sum[i]=sum[other]=sum[i]+sum[other];
      }
    }
    const out=touch(s,'normal');
    for(let i=begin;i<end;i++){
      const l=Math.hypot(sum[3*i],sum[3*i+1],sum[3*i+2]);
      if(l<1e-12)continue;
      for(let k=0;k<3;k++)out[3*(s.from+i)+k]=sum[3*i+k]/l;
    }
  }
  function region(s,r,value){
    const a=s.data.bodyRegion&&touch(s,'bodyRegion');
    if(a)for(let j=0;j<SIDES;j++)a[s.from+r*SIDES+j]=value;
  }
  // Rings 0..31 run shoulder to wrist; the everyday shirt is rolled up to ring 19, bare below.
  function sleeve(part,kind){
    if(part.vertexCount!==SIDES*SLEEVE_RINGS)return;
    const s=open(part),look=LOOKS[kind],base=rgb(part.renderColor??part.color),top=rgb(look.top);
    const skin=[0,1,2].map(k=>{let v=0;for(let j=0;j<SIDES;j++)v+=s.data.color[3*(23*SIDES+j)+k]/SIDES;return v;});
    // The fitted forearms are one even skin colour; the bare upper arm must meet them without a line.
    if(mesh.userData.figure==='real')skin.splice(0,3,...rgb(0xd9aa8b));
    const arm=ring(s,22).radius;
    const each=(r,fn)=>{for(let j=0;j<SIDES;j++)fn(r*SIDES+j,j);};
    const cloth=(r,colour,keep)=>{each(r,i=>paint(s,i,colour,1+(toneOf(s,i,base)-1)*keep));region(s,r,1);};
    if(kind==='sport'||kind==='home'){
      const hem=ring(s,13);
      for(let r=0;r<=13;r++)cloth(r,top,.6);
      resize(s,13,hem.radius*1.03);
      // Ring 14 closes the edge of the sleeve onto the arm; it moves with the hem, so copy its weights.
      resize(s,14,arm*1.12,hem.centre);
      cloth(14,top,.6);
      for(const [r,k] of [[16,1.06],[17,1.01],[18,1],[19,1],[20,.98]])resize(s,r,arm*k);
      // The fitted forearm already includes the elbow. Ease the end
      // of the exposed upper arm inside it, avoiding a second elbow.
      if(mesh.userData.figure==='real'){
        for(const [r,k] of [[16,1.04],[17,.94],[18,.89],[19,.81],[20,.62]])resize(s,r,arm*k);
      }
      // Ring 15 is the skin side of the same edge as the cloth lip.
      // Separate vertices keep the two colours from interpolating down the arm.
      const pos=touch(s,'position');
      for(let j=0;j<SIDES;j++)for(let k=0;k<3;k++)
        pos[3*(s.from+15*SIDES+j)+k]=pos[3*(s.from+14*SIDES+j)+k];
      // The turned-in edge shares the outer ring's motion. Without this,
      // the forearm pulls the inner lip away when the elbow bends.
      for(const name of ['skinIndex','skinWeight']){
        const a=touch(s,name),src=s.data[name];
        if(!a||!src)continue;
        for(let r=14;r<=15;r++)for(let j=0;j<SIDES;j++)for(let k=0;k<4;k++)
          a[4*(s.from+r*SIDES+j)+k]=src[4*(13*SIDES+j)+k];
      }
      for(let r=15;r<=20;r++){each(r,i=>paint(s,i,skin));region(s,r,0);}
      relight(s,9,21);
      return;
    }
    const full=ring(s,14).radius;
    for(let r=0;r<14;r++)cloth(r,top,.6);
    for(let r=14;r<=24;r++){
      const u=(r-14)/10;
      resize(s,r,full*.98+(arm*(kind==='christmas'?1.42:1.24)-full*.98)*u);
      each(r,i=>paint(s,i,top,kind==='christmas'&&r>=22?(.84+.12*Math.cos(i%18*Math.PI/3)): .97+.03*Math.sin(3*i+r)));region(s,r,1);
    }
    resize(s,25,arm*1.2);
    if(kind==='jacket'||kind==='christmas'){
      for(let r=22;r<=25;r++){
        resize(s,r,arm*(kind==='christmas'?1.29:1.22));
        each(r,i=>paint(s,i,rgb(look.rib),.86+.13*Math.cos(i%SIDES*Math.PI)));
        region(s,r,1);
      }
    }
    if(kind!=='christmas')each(25,i=>paint(s,i,rgb(look.rib??look.top)));region(s,25,1);
    relight(s,11,25);
  }
  // Rings 0..7 are the seat; 8 downwards are the legs, 27..29 the sock.
  function leg(part,kind){
    if(part.vertexCount!==SIDES*LEG_RINGS)return dye(part,LOOKS[kind].legs,.3);
    const s=open(part),look=LOOKS[kind],base=rgb(part.color),legs=rgb(look.legs),left=part.name.endsWith('-l');
    for(let r=0;r<LEG_RINGS-3;r++){
      for(let j=0;j<SIDES;j++){
        const i=r*SIDES+j,stripe=kind==='sport'&&j===(left?0:9)&&r>=3&&r<=25;
        paint(s,i,stripe?rgb(look.stripe):legs,1+(toneOf(s,i,base)-1)*(r<8?.45:.18));
      }
    }
    if(kind==='home'){
      const armPart=mesh.userData.parts.find(p=>p.name==='outfit-continuous-sleeve-l');
      const armData=open(armPart),skin=[0,1,2].map(k=>{
        let n=0;for(let j=0;j<SIDES;j++)n+=armData.data.color[3*(23*SIDES+j)+k]/SIDES;return n;
      });
      // Bind-space knee is near ring 15; cuff rings 23..29 lie at the ankle.
      resize(s,15,ring(s,15).radius*1.07);
      // Fold the hem inward before the bare knee.
      resize(s,16,ring(s,15).radius*.80,ring(s,15).centre);
      for(let r=16;r<30;r++){
        if(r>=17&&r<=22){
          // Smooth out the fabric creases on the exposed lower leg.
          resize(s,r,[.163,.167,.147,.131,.113,.10][r-17],null,r>=19);
        }
        // Keep the original foot-following end rings and their shoe overlap.
        for(let j=0;j<SIDES;j++)paint(s,r*SIDES+j,skin);
        if(r>=23&&r<=27)resize(s,r,.10);
        region(s,r,0);
      }
      relight(s,15,29);
      return;
    }
    if(kind!=='sleep')return;
    for(let r=9;r<=18;r++)resize(s,r,ring(s,r).radius*(1.04+.05*Math.min(1,(r-9)/4)));
    const knee=ring(s,18).radius*1.05;
    for(let r=19;r<=26;r++)resize(s,r,knee+(.166-knee)*(r-19)/7);
    relight(s,9,26);
  }
  // The T-shirt's opening, meridian by meridian from the front round his left: a crew neck sits lower at the throat.
  function opening(part){
    const s=open(part),turns=25,rings=part.vertexCount/turns,sides=part.doubleSided?2:1,a=touch(s,'position'),edge=[];
    for(let m=0;m<turns;m++){
      // A pullover has a continuous round opening, independent of the
      // open shirt's two low front points. Join it to the same shoulder.
      const angle=m%24*Math.PI/12,z=Math.cos(angle);
      const level=.89-.05*Math.max(0,z)**2+.047*Math.max(0,-z)**2;
      for(let side=0;side<sides;side++){
        const end=side*part.vertexCount+(m+1)*rings;
        // Replace the descending V under the rib as well as the rim.
        // Keep every course at its sewn width, including the armhole.
        const base=3*(s.from+end-7),blend=Math.max(0,Math.min(1,(z-.51)*3));
        // The sin(2π) endpoint must coincide exactly with the first column.
        if(m===0||m===24)for(let j=1;j<=6;j++)a[base+3*j]=0;
        for(let j=1;j<=4;j++){
          const k=base+3*j,t=j/5;
          a[k+1]+=blend*(a[base+1]*(1-t)+level*t-a[k+1]-.018*t);
          a[k+2]+=blend*(a[base+2]*(1-t)+(.03+z*.224)*t-a[k+2]);
        }
        for(const [back,r,y] of [[2,.224,level],[1,0,level-.086]]){
          const k=3*(s.from+end-back);
          a[k+1]=y;a[k+2]=.03+r*z;
        }
      }
      const i=3*(s.from+m*rings+rings-2);
      edge.push([a[i],a[i+1],a[i+2]]);
    }
    smooth(s,0,s.count);
    return edge;
  }
  // The band round the neck becomes a ribbed crew neck that stands on that edge all the way round.
  function crew(part,edge,kind){
    dye(part,LOOKS[kind].rib??LOOKS[kind].top,.3);
    const s=open(part),a=touch(s,'position'),columns=28;
    const mid=[0,2].map(k=>(edge[6][k]+edge[18][k]+edge[0][k]+edge[12][k])/4);
    const rise=kind==='jacket'?.102:kind==='christmas'?.052:0;
    const profile=[[.026,-.036],[.015,.010],[.002,.026],[-.012,.019],[-.020,-.045]];
    for(let i=0;i<s.count;i++){
      const turn=((6-24*(i%part.vertexCount%columns)/columns)%24+24)%24,m=Math.floor(turn),k=turn-m;
      const [x,y,z]=[0,1,2].map(c=>edge[m][c]*(1-k)+edge[m+1][c]*k);
      const dx=x-mid[0],dz=z-mid[1],l=Math.hypot(dx,dz)||1,[out,up]=profile[Math.floor(i%part.vertexCount/columns)];
      a[3*(s.from+i)]=x+out*dx/l;a[3*(s.from+i)+1]=y+up+(up>0?rise:0);a[3*(s.from+i)+2]=z+out*dz/l;
    }
    smooth(s,0,s.count);
  }
  // Pale piping on the folded and free edges, where the baked shading already marks them.
  function piped(part,edge){
    const s=open(part),base=rgb(part.renderColor??part.color),top=rgb(LOOKS.sleep.top),pale=rgb(LOOKS.sleep.piping);
    for(let i=0;i<s.count;i++){
      const tone=toneOf(s,i,base);
      if(edge(tone))paint(s,i,pale);else paint(s,i,top,.96);
    }
  }
  // At the blender both elbows stay close to the ribs. Gather the loose
  // cloth at the sides under the arms, leaving the front and armholes fixed.
  function gather(){
    const s=open(mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso'));
    const pos=touch(s,'position'),rows=s.part.vertexCount/25,tucks=[.015,.026,.068,.081];
    for(let m=0;m<25;m++){
      const u=Math.sin(m*Math.PI/12),side=u*Math.min(1,Math.abs(u)*1.4);
      for(let j=7;j<=10;j++)
        pos[3*(s.from+m*rows+j)]-=tucks[j-7]*side;
    }
  }
  function dress(kind){
    const look=LOOKS[kind];
    const collars=mesh.userData.parts.filter(p=>p.name==='outfit-collar');
    const edge=['sport','home','jacket','christmas'].includes(kind)&&opening(mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso'));
    const band=collars.reduce((a,b)=>b.vertexCount>a.vertexCount?b:a,collars[0]);
    for(const part of mesh.userData.parts){
      const name=part.name.slice('outfit-'.length);
      if(name==='throat'&&kind!=='apron'&&kind!=='sleep')tuckAway(part);
      else if(name.startsWith('shoulder-cap-'))dye(part,look.top,.6);
      else if(name.startsWith('continuous-sleeve-')){
        if(kind!=='apron')sleeve(part,kind);
        if(kind==='christmas'){
          const s=open(part),a=touch(s,'bodyRegion');
          if(a)for(let i=0;i<s.count;i++)a[s.from+i]=255;
        }
      }
      else if(name.startsWith('continuous-trouser-')||name==='round-trouser-pelvis'){if(kind!=='apron')leg(part,kind);}
      else if(name==='smooth-shirt-torso'){
        if(kind==='apron'){
          // Tuck the hidden front hem under the apron. The original slice is
          // restored when he takes it off.
          const s=open(part),a=touch(s,'position'),p=s.data.position;
          const smooth=(lo,hi,x)=>{const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return t*t*(3-2*t);};
          for(let i=0;i<s.count;i++){
            const x=p[3*i],y=p[3*i+1],z=p[3*i+2];
            const tuck=smooth(.48,.82,-y)*(1-smooth(.40,.52,Math.abs(x)))*smooth(.035,.22,z);
            a[3*(s.from+i)+2]=z-.025*tuck;
          }
        }
        else if(kind==='christmas'){
          dye(part,look.top,.6);
          const s=open(part),a=touch(s,'bodyRegion');
          if(a)for(let i=0;i<s.count;i++)a[s.from+i]=255;
        }
        else {
          dye(part,look.top,.6);
          if(kind==='jacket'){
            const s=open(part),a=touch(s,'position');
            const flag=touch(s,'bodyRegion');if(flag)for(let i=0;i<s.count;i++)flag[s.from+i]=254;
            // The loose shirt already includes room around the waist.
            // Preserve the jacket layer without flaring the bottom twice.
            const allowance=mesh.userData.figure==='real'?.012:.035;
            for(let i=0;i<s.count;i++){
              const y=s.data.position[3*i+1],
                // Wider from the chest down only: at the armholes it would open a gap to the sleeves.
                low=Math.max(0,Math.min(1,(.12-y)/.3)),flare=1+allowance*low*low*(3-2*low)+allowance*Math.max(0,Math.min(1,(-y-.45)/.4));
              a[3*(s.from+i)]*=flare;
              a[3*(s.from+i)+2]=.035+(a[3*(s.from+i)+2]-.035)*flare;
            }
          }
        }
      }
      else if(edge){
        if(part===band)crew(part,edge,kind);
        else if(name==='collar'||name==='collar-leaf'||name==='placket'||name==='pocket-flap'||name.startsWith('breast-pocket')||name.startsWith('shirt-button-'))tuckAway(part);
      }else if(kind==='apron'){
        if(name==='placket'||name.startsWith('breast-pocket')||name==='pocket-flap'||name.startsWith('shirt-button-'))tuckAway(part);
        // Keep the everyday shirt and its details under the apron.
      }else{
        if(part===band)dye(part,look.top,.3);
        else if(name==='collar-leaf')piped(part,tone=>tone<.8);
        else if(name==='breast-pocket-left')piped(part,tone=>tone>1.15);
        else if(name==='breast-pocket'||name==='pocket-flap')tuckAway(part);
        else if(name==='placket')dye(part,look.top,0);
        else if(name.startsWith('shirt-button-'))dye(part,look.button,0);
      }
    }
  }
  return {
    get worn(){return worn;},
    workAtBlender(active,stamp){
      // The first visible pose has no preceding shirt to blend from.
      const first=!mesh;
      if(first&&!pick())return;
      if((active||worn==='apron')!==gathered){
        const now=stamp??(active?(root.userData.juiceClock??0)*1000:performance.now());
        this.wear(worn,active,now,active);
        if(first)shirtBlend=null;
      }
      if(!shirtBlend)return;
      if(shirtBlend.lifeClock&&root.userData.juiceClock==null){
        shirtBlend.start=performance.now()-shirtBlend.elapsed;
        shirtBlend.lifeClock=false;
      }
      const now=stamp??(shirtBlend.lifeClock?root.userData.juiceClock*1000:performance.now());
      shirtBlend.elapsed=Math.max(0,now-shirtBlend.start);
      const {s,from,to,start}=shirtBlend,p=mesh.geometry.attributes.position;
      const t=Math.max(0,Math.min(1,(now-start)/400)),k=t*t*(3-2*t);
      const a=p.array,offset=3*s.from;
      for(let i=0;i<from.length;i++)a[offset+i]=from[i]+(to[i]-from[i])*k;
      if(!p.updateRanges.includes(shirtBlend.range))p.updateRanges.push(shirtBlend.range);
      p.needsUpdate=true;
      if(t===1)shirtBlend=null;
    },
    /** Wear a key from LOOKS, or 'day' to restore the original figure. */
    wear(kind,working=gathered&&worn!=='apron',now=performance.now(),lifeClock=false){
      if(!pick())return false;
      // The strings of the apron gather the shirt as he ties it on, not later when he starts to work.
      working||=kind==='apron';
      if(kind===worn&&working===gathered)return true;
      const apronChange=(kind==='apron')!==(worn==='apron');
      const shirt=apronChange||((working||kind==='apron')!==gathered)?open(mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso')):null;
      const from=shirt?mesh.geometry.attributes.position.array.slice(3*shirt.from,3*(shirt.from+shirt.count)):null;
      shirtBlend=null;
      restore();
      if(apron)apron.visible=kind==='apron';
      // Relight against the new triangles. Otherwise the rolled cuff's
      // closing disk tilts an entire ring of normals on a long sleeve.
      onWear?.selectCut?.(kind);
      if(Object.hasOwn(LOOKS,kind))dress(kind);
      gathered=working;
      if(gathered)gather();
      if(shirt){
        touch(shirt,'position');   // restore() must know that the blend writes here
        const a=mesh.geometry.attributes.position.array;
        shirtBlend={s:shirt,from,to:a.slice(3*shirt.from,3*(shirt.from+shirt.count)),start:now,lifeClock,elapsed:0,range:{start:3*shirt.from,count:3*shirt.count}};
      }
      worn=Object.hasOwn(LOOKS,kind)?kind:'day';
      // The faded swap can run between animation ticks. Publish both
      // layers in this same callback so the first visible frame matches.
      onWear?.(worn);
      return true;
    }
  };
}
