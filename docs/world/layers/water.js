import {inPolygon,polygonDistance,segmentDistance,paintedGeometry} from './vegetation.js';

// The walking scene uses a fixed lake level and a small offset for other water.
export const waterLevel=w=>w.n==='大湖'?15.6:w.e+.25;

function bounds(p){
  return p.reduce(([l,t,r,b],[x,z])=>[Math.min(l,x),Math.min(t,z),Math.max(r,x),Math.max(b,z)],
    [Infinity,Infinity,-Infinity,-Infinity]);
}

// A small linear data texture records distance to the mapped shore in metres.
export function shoreField(T,poly,size=96){
  const box=bounds(poly),[l,t,r,b]=box,data=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const p=[l+(i+.5)/size*(r-l),t+(j+.5)/size*(b-t)];
    const depth=inPolygon(p,poly)?Math.min(1,polygonDistance(p,poly)/16):0;
    const n=(j*size+i)*4;
    data[n]=data[n+1]=data[n+2]=Math.round(depth*255);data[n+3]=255;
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
  const material=new T.MeshPhongMaterial({color:0x368ea5,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-2,shininess:72,specular:0x183338,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.lakeTime=clock;
    shader.uniforms.lakeShore={value:texture};
    shader.uniforms.lakeBox={value:new T.Vector4(l,t,r-l,b-t)};
    shader.uniforms.shallowColor={value:new T.Color(0x70b2a4)};
    shader.vertexShader='varying vec2 vLakeXZ;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vLakeXZ = position.xz;');
    shader.fragmentShader='varying vec2 vLakeXZ; uniform float lakeTime; uniform sampler2D lakeShore; uniform vec4 lakeBox; uniform vec3 shallowColor;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 shoreUV = (vLakeXZ-lakeBox.xy)/lakeBox.zw;
        float depth = texture2D(lakeShore,shoreUV).r;
        diffuseColor.rgb = mix(shallowColor,diffuseColor.rgb,smoothstep(0.0,0.8,depth));
        float shimmer = sin(vLakeXZ.x*2.1+vLakeXZ.y*3.4+lakeTime*0.7)
          * sin(vLakeXZ.y*1.6-vLakeXZ.x*0.5-lakeTime*0.45);
        diffuseColor.rgb += vec3(0.045,0.065,0.065)*smoothstep(0.72,1.0,shimmer);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float waveA = sin(vLakeXZ.x*1.9+vLakeXZ.y*0.8+lakeTime*0.8);
        float waveB = sin(vLakeXZ.y*2.7-vLakeXZ.x*0.6-lakeTime*0.6);
        normal = normalize(normal + vec3(waveA*0.035,waveB*0.035,0.0));`);
  };
  material.customProgramCacheKey=()=> 'home3d-lake-ripples-v1';
  return {material,texture,clock};
}

// Flatten shoreline-touching DEM triangles, matching the walking scene.
export function waterTerrainGrid(data){
  const source=data.grid,g={...source,h:source.h.slice()};
  for(const w of data.water){
    const [l,t,r,b]=bounds(w.p),margin=g.step*Math.SQRT2,level=waterLevel(w)-.06;
    for(let j=0;j<g.nz;j++)for(let i=0;i<g.nx;i++){
      const x=g.x0+i*g.step,z=g.z0+j*g.step;
      if(x<l-margin||x>r+margin||z<t-margin||z>b+margin)continue;
      if(inPolygon([x,z],w.p)||polygonDistance([x,z],w.p)<=margin)g.h[j*g.nx+i]=level;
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
      };
      return group;
    },
    dispose(group){group.userData.dispose();}
  };
}
