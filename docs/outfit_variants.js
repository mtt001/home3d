// His other clothes. The whole figure is one baked skinned mesh (avatar_outfit.js), so a change of
// clothes rewrites colours and a few radii in place, the way life_socks.js changes his shoes: no new
// meshes, no extra draw call. 'day' puts the saved arrays back, bit for bit.
const SIDES=18,SLEEVE_RINGS=32,LEG_RINGS=30;

const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
export const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);

export const LOOKS={
  sport:{top:0xa9c5d8,rib:0x7f9fb6,legs:0x2b303c,stripe:0x9aa6b4},
  sleep:{top:0x8497b3,legs:0x76889f,piping:0xe4e0d4,button:0xece8dc}
};

export function makeWardrobe(root){
  let mesh=null,saved=null,worn='day';
  const names=['position','normal','color','bodyRegion'];
  function pick(){
    const found=root.getObjectByName('outfit-baked');
    if(!found?.userData.parts)return false;
    if(found===mesh)return true;
    mesh=found;saved=new Map();worn='day';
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
    const s=open(part),base=rgb(part.color),colour=rgb(hex);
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
  function resize(s,r,radius,centre){
    const own=ring(s,r),a=touch(s,'position'),k0=radius/own.radius;
    for(let j=0;j<SIDES;j++){
      const i=r*SIDES+j;
      for(let k=0;k<3;k++)a[3*(s.from+i)+k]=(centre??own.centre)[k]+(s.data.position[3*i+k]-own.centre[k])*k0;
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
    const s=open(part),look=LOOKS[kind],base=rgb(part.color),top=rgb(look.top);
    const skin=[0,1,2].map(k=>{let v=0;for(let j=0;j<SIDES;j++)v+=s.data.color[3*(23*SIDES+j)+k]/SIDES;return v;});
    const arm=ring(s,22).radius;
    const each=(r,fn)=>{for(let j=0;j<SIDES;j++)fn(r*SIDES+j,j);};
    const cloth=(r,colour,keep)=>{each(r,i=>paint(s,i,colour,1+(toneOf(s,i,base)-1)*keep));region(s,r,1);};
    if(kind==='sport'){
      const hem=ring(s,13);
      for(let r=0;r<=13;r++)cloth(r,top,.6);
      resize(s,13,hem.radius*1.03);
      // Ring 14 closes the edge of the sleeve onto the arm; it moves with the hem, so copy its weights.
      resize(s,14,arm*1.12,hem.centre);
      for(const [r,k] of [[15,1.1],[16,1.06],[17,1.01],[18,1],[19,1],[20,.98]])resize(s,r,arm*k);
      for(let r=14;r<SLEEVE_RINGS;r++)if(r<=20){each(r,i=>paint(s,i,skin));region(s,r,0);}
      relight(s,9,21);
      return;
    }
    const full=ring(s,14).radius;
    for(let r=0;r<14;r++)cloth(r,top,.6);
    for(let r=14;r<=24;r++){
      const u=(r-14)/10;
      resize(s,r,full*.98+(arm*1.24-full*.98)*u);
      each(r,i=>paint(s,i,top,.97+.03*Math.sin(3*i+r)));region(s,r,1);
    }
    resize(s,25,arm*1.2);
    each(25,i=>paint(s,i,rgb(look.piping)));region(s,25,1);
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
    if(kind!=='sleep')return;
    for(let r=9;r<=18;r++)resize(s,r,ring(s,r).radius*(1.04+.05*Math.min(1,(r-9)/4)));
    const knee=ring(s,18).radius*1.05;
    for(let r=19;r<=26;r++)resize(s,r,knee+(.166-knee)*(r-19)/7);
    relight(s,9,26);
  }
  // The T-shirt's opening, meridian by meridian from the front round his left: a crew neck sits lower at the throat.
  function opening(part){
    const s=open(part),turns=25,rings=part.vertexCount/turns,sides=part.doubleSided?2:1,p=s.data.position,a=touch(s,'position'),edge=[];
    for(let m=0;m<turns;m++){
      const front=Math.max(0,Math.cos(m*Math.PI/12))**2;
      for(const [back,drop] of [[3,.030],[2,.058],[1,.10]]){
        for(let side=0;side<sides;side++){
          const i=side*part.vertexCount+m*rings+rings-back;
          a[3*(s.from+i)+1]=p[3*i+1]-drop*(back===1?1:front);
        }
      }
      const i=3*(s.from+m*rings+rings-2);
      edge.push([a[i],a[i+1],a[i+2]]);
    }
    return edge;
  }
  // The band round the neck becomes a ribbed crew neck that stands on that edge all the way round.
  function crew(part,edge){
    dye(part,LOOKS.sport.rib,.3);
    const s=open(part),a=touch(s,'position'),columns=28;
    const mid=[0,2].map(k=>(edge[6][k]+edge[18][k]+edge[0][k]+edge[12][k])/4);
    const profile=[[.026,-.036],[.015,.010],[.002,.026],[-.012,.019],[-.020,-.045]];
    for(let i=0;i<s.count;i++){
      const turn=((6-24*(i%part.vertexCount%columns)/columns)%24+24)%24,m=Math.floor(turn),k=turn-m;
      const [x,y,z]=[0,1,2].map(c=>edge[m][c]*(1-k)+edge[m+1][c]*k);
      const dx=x-mid[0],dz=z-mid[1],l=Math.hypot(dx,dz)||1,[out,up]=profile[Math.floor(i%part.vertexCount/columns)];
      a[3*(s.from+i)]=x+out*dx/l;a[3*(s.from+i)+1]=y+up;a[3*(s.from+i)+2]=z+out*dz/l;
    }
    smooth(s,0,s.count);
  }
  // Pale piping on the folded and free edges, where the baked shading already marks them.
  function piped(part,edge){
    const s=open(part),base=rgb(part.color),top=rgb(LOOKS.sleep.top),pale=rgb(LOOKS.sleep.piping);
    for(let i=0;i<s.count;i++){
      const tone=toneOf(s,i,base);
      if(edge(tone))paint(s,i,pale);else paint(s,i,top,.96);
    }
  }
  function dress(kind){
    const look=LOOKS[kind];
    const collars=mesh.userData.parts.filter(p=>p.name==='outfit-collar');
    const edge=kind==='sport'&&opening(mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso'));
    const band=collars.reduce((a,b)=>b.vertexCount>a.vertexCount?b:a,collars[0]);
    for(const part of mesh.userData.parts){
      const name=part.name.slice('outfit-'.length);
      if(name.startsWith('continuous-sleeve-'))sleeve(part,kind);
      else if(name.startsWith('continuous-trouser-')||name==='round-trouser-pelvis')leg(part,kind);
      else if(name==='smooth-shirt-torso')dye(part,look.top,.6);
      else if(kind==='sport'){
        if(part===band)crew(part,edge);
        else if(name==='collar'||name==='collar-leaf'||name==='placket'||name==='pocket-flap'||name.startsWith('breast-pocket')||name.startsWith('shirt-button-'))tuckAway(part);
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
    /** 'day', 'sport' or 'sleep'. True once the figure wears it. */
    wear(kind){
      if(!pick())return false;
      if(kind===worn)return true;
      restore();
      if(LOOKS[kind])dress(kind);
      worn=LOOKS[kind]?kind:'day';
      return true;
    }
  };
}
