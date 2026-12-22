import {inPolygon,polygonDistance,segmentDistance,paintedGeometry,randomAt,lumpy} from './vegetation.js';
import {SKY_TINT} from './dusk.js';

// The walking scene uses a fixed lake level and a small offset for other water.
export const waterLevel=w=>w.n==='大湖'?15.6:w.e+.25;

function bounds(p){
  return p.reduce(([l,t,r,b],[x,z])=>[Math.min(l,x),Math.min(t,z),Math.max(r,x),Math.max(b,z)],
    [Infinity,Infinity,-Infinity,-Infinity]);
}

// A small linear data texture records distance to the mapped shore in metres.
export function shoreField(T,poly,size=96){
  const box=bounds(poly),[l,t,r,b]=box,data=new Uint8Array(size*size*4);
  // Saturation at 16 m means only nearby edges can change a texel.
  const edges=poly.map((a,i)=>{
    const c=poly[(i+1)%poly.length];
    return {a,c,left:Math.min(a[0],c[0])-16,right:Math.max(a[0],c[0])+16,
      top:Math.min(a[1],c[1])-16,bottom:Math.max(a[1],c[1])+16};
  });
  for(let j=0;j<size;j++){
    const z=t+(j+.5)/size*(b-t);
    const row=edges.filter(e=>e.top<=z&&e.bottom>=z);
    for(let i=0;i<size;i++){
      const x=l+(i+.5)/size*(r-l),p=[x,z];
      let distance=16;
      if(!inPolygon(p,poly))distance=0;
      else for(const e of row)if(x>=e.left&&x<=e.right)
        distance=Math.min(distance,segmentDistance(p,e.a,e.c));
      const n=(j*size+i)*4;
      data[n]=data[n+1]=data[n+2]=Math.round(distance*255/16);data[n+3]=255;
    }
  }
  const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
  texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  return {texture,box};
}
export function duckSpots(poly,bridge){
  const [l,t,r,b]=bounds(poly),spots=[],candidates=[];
  for(let z=t+6;z<b;z+=4)for(let x=l+6;x<r;x+=4){
    const p=[x,z];
    if(!inPolygon(p,poly)||polygonDistance(p,poly)<9||
      (bridge&&segmentDistance(p,...bridge)<12))continue;
    candidates.push(p);
  }
  if(bridge){
    const mid=[(bridge[0][0]+bridge[1][0])/2,(bridge[0][1]+bridge[1][1])/2];
    const score=p=>Math.abs(Math.hypot(p[0]-mid[0],p[1]-mid[1])-20);
    candidates.sort((a,b)=>score(a)-score(b));
  }
  for(const p of candidates){
    if(spots.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<9))continue;
    spots.push(p);
    if(spots.length===3)break;
  }
  return spots;
}
function duckGeometry(T){
  return paintedGeometry(T,[
    [new T.IcosahedronGeometry(1,0).scale(.24,.19,.43).translate(0,.15,0),0xb49a65],
    [new T.IcosahedronGeometry(.17,0).translate(0,.35,.26),0x356247],
    [new T.ConeGeometry(.09,.19,4).rotateX(Math.PI/2).translate(0,.32,.44),0xd1a33e]
  ]);
}

function lakeMaterial(T,poly){
  const {texture,box:[l,t,r,b]}=shoreField(T,poly);
  const clock={value:0};
  // 大湖 reads green-blue; the sky reflection (Fresnel) supplies the bright
  // tone at grazing angles, so the body colour stays fairly deep.
  const material=new T.MeshPhongMaterial({color:0x2f7f86,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-2,shininess:90,specular:0x2a4448,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.lakeTime=clock;
    shader.uniforms.lakeShore={value:texture};
    shader.uniforms.lakeBox={value:new T.Vector4(l,t,r-l,b-t)};
    shader.uniforms.shallowColor={value:new T.Color(0x6e9f86)};
    shader.uniforms.skyTop=SKY_TINT.top;shader.uniforms.skyHorizon=SKY_TINT.horizon;
    shader.vertexShader='varying vec2 vLakeXZ;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vLakeXZ = position.xz;');
    shader.fragmentShader='varying vec2 vLakeXZ; uniform float lakeTime; uniform sampler2D lakeShore; uniform vec4 lakeBox; uniform vec3 shallowColor; uniform vec3 skyTop, skyHorizon;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 shoreUV = (vLakeXZ-lakeBox.xy)/lakeBox.zw;
        float depth = texture2D(lakeShore,shoreUV).r;
        diffuseColor.rgb = mix(shallowColor,diffuseColor.rgb,smoothstep(0.0,0.8,depth));
        float shimmer = sin(vLakeXZ.x*2.1+vLakeXZ.y*3.4+lakeTime*0.7)
          * sin(vLakeXZ.y*1.6-vLakeXZ.x*0.5-lakeTime*0.45);
        diffuseColor.rgb += vec3(0.045,0.065,0.065)*smoothstep(0.72,1.0,shimmer);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        // Four gentle wave trains in different directions plus a fine chop.
        float waveA = sin(vLakeXZ.x*1.9+vLakeXZ.y*0.8+lakeTime*0.8);
        float waveB = sin(vLakeXZ.y*2.7-vLakeXZ.x*0.6-lakeTime*0.6);
        float waveC = sin(dot(vLakeXZ,vec2(0.43,-0.91))*4.3+lakeTime*1.3);
        float waveD = sin(dot(vLakeXZ,vec2(-0.77,-0.64))*7.1-lakeTime*1.7);
        normal = normalize(normal + vec3(waveA*0.03+waveC*0.022+waveD*0.012,
          waveB*0.03+waveC*0.018-waveD*0.012,0.0));`)
      .replace('#include <envmap_fragment>',`#include <envmap_fragment>
        // Sky reflection: strong at grazing angles, faint when looking down.
        float lakeFacing = clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.0,1.0);
        float lakeFresnel = pow(1.0-lakeFacing,3.0);
        // The shore hills and trees mirror in the far water, so the horizon
        // tint is darkened toward their green before mixing.
        vec3 lakeSky = mix(mix(skyHorizon,vec3(0.13,0.24,0.17),0.45),skyTop,0.4*lakeFacing);
        outgoingLight = mix(outgoingLight,lakeSky,0.08+0.5*lakeFresnel);`);
  };
  material.customProgramCacheKey=()=> 'home3d-lake-ripples-v2-sky';
  return {material,texture,clock};
}

// Shoreline dressing for 大湖: half-sunk stones on the water edge, patches of
// reeds in the shallows and a few egrets. 推估 placement from the mapped
// outline; bridge approaches stay open so 錦帶橋 reads from the path.
export function shoreDressing(poly,blocked=[]){
  const rocks=[],reeds=[],egrets=[];
  const open=p=>blocked.every(([a,b,r])=>segmentDistance(p,a,b)>=r);
  let travelled=0;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],c=poly[(i+1)%poly.length],dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
    if(len<.01)continue;
    let nx=-dz/len,nz=dx/len;
    const mid=[a[0]+dx/2,a[1]+dz/2];
    if(!inPolygon([mid[0]+nx*.6,mid[1]+nz*.6],poly)){nx=-nx;nz=-nz;}
    for(let s=(1.6-travelled%1.6)%1.6;s<len;s+=1.6){
      const q=[a[0]+dx*s/len,a[1]+dz*s/len],along=travelled+s;
      const k=randomAt(q[0],q[1],61);
      const at=d=>[q[0]+nx*d,q[1]+nz*d];
      const rock=at(.25+k*.6);
      if(inPolygon(rock,poly)&&open(rock)&&randomAt(q[0],q[1],62)<.62)
        rocks.push({p:rock,s:.2+randomAt(q[0],q[1],63)*.45,a:k*6.283,c:.78+randomAt(q[0],q[1],64)*.3});
      // Reeds grow in patches roughly 10-30 m long.
      const patch=randomAt(Math.floor(along/22),7,65);
      if(patch<.42)for(const d of [1.1+k*1.4,2.4+randomAt(q[0],q[1],66)*1.6]){
        const p=at(d);
        if(!inPolygon(p,poly)||polygonDistance(p,poly)<.6||!open(p))continue;
        reeds.push({p,s:.8+randomAt(p[0],p[1],67)*.55,a:randomAt(p[0],p[1],68)*6.283,
          c:.82+randomAt(p[0],p[1],69)*.3});
        if(patch<.12&&d>2&&egrets.every(e=>Math.hypot(e.p[0]-p[0],e.p[1]-p[1])>45)&&egrets.length<5){
          const e=at(d+1.6);
          if(inPolygon(e,poly)&&open(e))egrets.push({p:e,a:randomAt(e[0],e[1],70)*6.283});
        }
      }
    }
    travelled+=len;
  }
  return {rocks,reeds,egrets};
}
function rockGeometry(T){
  return lumpy(paintedGeometry(T,[[new T.IcosahedronGeometry(1,0).scale(1,.55,.8),0x8a857a]]),.28,.35);
}
function reedGeometry(T){
  const pos=[],rgb=[],base=new T.Color(0x4f6f34),tip=new T.Color(0x9fae5c),head=new T.Color(0x6b4a2c);
  for(let i=0;i<9;i++){
    const a=i*2.39996,dx=Math.cos(a),dz=Math.sin(a),r=.05+(i%3)*.05,h=1.05+(i%4)*.18,lean=.18+(i%2)*.12;
    const w=.03;
    pos.push(dx*r-dz*w,0,dz*r+dx*w, dx*r+dz*w,0,dz*r-dx*w, dx*(r+lean),h,dz*(r+lean));
    rgb.push(base.r,base.g,base.b,base.r,base.g,base.b,tip.r,tip.g,tip.b);
    if(i%4===0){
      // A cattail head on a few stems.
      const x=dx*(r+lean*.8),z=dz*(r+lean*.8),y=h*.82;
      pos.push(x-.04,y,z, x+.04,y,z, x,y+.22,z, x,y-.02,z-.04, x,y-.02,z+.04, x,y+.22,z);
      for(let k=0;k<6;k++)rgb.push(head.r,head.g,head.b);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
  return g;
}
function egretGeometry(T){
  const white=0xf2f1ea;
  return paintedGeometry(T,[
    [new T.IcosahedronGeometry(1,1).scale(.13,.13,.3).rotateX(-.35).translate(0,.62,0),white],
    [new T.CylinderGeometry(.03,.045,.42,5).rotateX(.45).translate(0,.86,.2),white],
    [new T.IcosahedronGeometry(.065,0).translate(0,1.06,.29),white],
    [new T.ConeGeometry(.022,.17,4).rotateX(Math.PI/2).translate(0,1.05,.42),0xd8b43a],
    [new T.CylinderGeometry(.012,.012,.55,4).translate(-.05,.27,0),0x2a2a26],
    [new T.CylinderGeometry(.012,.012,.55,4).translate(.05,.27,0),0x2a2a26]
  ]);
}
function swayMaterial(T,clock){
  const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  m.onBeforeCompile=shader=>{
    shader.uniforms.lakeTime=clock;
    shader.vertexShader='uniform float lakeTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float reedPhase = instanceMatrix[3].x*0.21+instanceMatrix[3].z*0.17;
      #else
        float reedPhase = 0.0;
      #endif
      transformed.xz += vec2(sin(lakeTime*1.1+reedPhase),cos(lakeTime*0.8+reedPhase))*0.05*position.y*position.y;`);
  };
  m.customProgramCacheKey=()=> 'home3d-lake-reeds-v1';
  return m;
}
function instances(T,geometry,material,items,y,scaleY=1){
  const mesh=new T.InstancedMesh(geometry,material,items.length),dummy=new T.Object3D(),col=new T.Color();
  items.forEach((o,i)=>{
    dummy.position.set(o.p[0],y,o.p[1]);dummy.rotation.set(0,o.a,0);
    dummy.scale.set(o.s??1,(o.s??1)*scaleY,o.s??1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    if(o.c)mesh.setColorAt(i,col.setScalar(o.c));
  });
  mesh.computeBoundingSphere();return mesh;
}

// Flatten shoreline-touching DEM triangles, matching the walking scene.
export function waterTerrainGrid(data){
  const source=data.grid,g={...source,h:source.h.slice()};
  for(const w of data.water){
    const [l,t,r,b]=bounds(w.p),margin=g.step*Math.SQRT2,level=waterLevel(w)-.06;
    // The lake datum can be 15 m below the next DEM sample. Blend back
    // over six grid cells instead of creating a cliff through paths and roads.
    const blend=w.n==='大湖'?6*g.step:0,pad=margin+blend;
    for(let j=0;j<g.nz;j++)for(let i=0;i<g.nx;i++){
      const x=g.x0+i*g.step,z=g.z0+j*g.step;
      if(x<l-pad||x>r+pad||z<t-pad||z>b+pad)continue;
      const k=j*g.nx+i,d=inPolygon([x,z],w.p)?0:polygonDistance([x,z],w.p);
      if(d<=margin)g.h[k]=level;
      else if(d<pad){
        const u=(d-margin)/blend;
        g.h[k]=level+(g.h[k]-level)*u*u*(3-2*u);
      }
    }
  }
  return g;
}
export function waterLayer(){
  return {id:'water',minDist:0,maxDist:900,animated:true,
    region:context=>context.data.water.map((w,i)=>({key:String(i),bounds:bounds(w.p),water:w})),
    build({THREE:T,data},tile){
      const w=tile.water,shape=new T.Shape(w.p.map(([x,z])=>new T.Vector2(x,-z)));
      const geometry=new T.ShapeGeometry(shape).rotateX(-Math.PI/2);
      const lake=w.n==='大湖'?lakeMaterial(T,w.p):null;
      const material=lake?.material??new T.MeshPhongMaterial({
        color:w.n.includes('游泳池')?0x41d7e9:0x368ea5,polygonOffset:true,
        polygonOffsetFactor:-1,polygonOffsetUnits:-2,shininess:72,specular:0x183338,side:T.DoubleSide});
      const group=new T.Group(),surface=new T.Mesh(geometry,material);
      surface.position.y=waterLevel(w);group.add(surface);
      const bridge=data.roads.find(r=>r.n==='錦帶橋'&&r.p.length===2);
      const spots=lake?duckSpots(w.p,bridge?.p):[];
      let ducks=null;
      if(spots.length){
        ducks=new T.InstancedMesh(duckGeometry(T),new T.MeshLambertMaterial({vertexColors:true}),spots.length);
        group.add(ducks);
      }
      const dressing=[];
      if(lake){
        const blocked=data.roads.filter(r=>r.br||r.n==='錦帶橋').flatMap(r=>r.p.slice(1).map((q,i)=>[r.p[i],q,r.n==='錦帶橋'?14:7]));
        const {rocks,reeds,egrets}=shoreDressing(w.p,blocked),level=waterLevel(w);
        const plain=new T.MeshLambertMaterial({vertexColors:true});
        if(rocks.length)dressing.push(instances(T,rockGeometry(T),plain,rocks,level-.07));
        if(reeds.length)dressing.push(instances(T,reedGeometry(T),swayMaterial(T,lake.clock),reeds,level-.05));
        if(egrets.length)dressing.push(instances(T,egretGeometry(T),new T.MeshLambertMaterial({vertexColors:true}),egrets,level-.22));
        for(const mesh of dressing)group.add(mesh);
      }
      const dummy=new T.Object3D();
      group.userData.animate=(_,state)=>{
        const time=state.time??0;
        if(lake)lake.clock.value=time%10000;
        if(ducks){
          spots.forEach(([x,z],i)=>{
            const a=time*.08+i*2.1;
            dummy.position.set(x+Math.cos(a)*2,waterLevel(w)+.015,z+Math.sin(a)*2);
            // Local +Z is the bill direction, tangent to the swimming circle.
            dummy.rotation.y=Math.atan2(-Math.sin(a),Math.cos(a));dummy.updateMatrix();ducks.setMatrixAt(i,dummy.matrix);
          });
          ducks.instanceMatrix.needsUpdate=true;
        }
      };
      group.userData.animate(0,{time:0});
      group.userData.dispose=()=>{
        geometry.dispose();material.dispose();lake?.texture.dispose();
        if(ducks){ducks.dispose();ducks.geometry.dispose();ducks.material.dispose();}
        for(const mesh of dressing){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
      };
      return group;
    },
    dispose(group){group.userData.dispose();}
  };
}
