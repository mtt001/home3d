// Site plan cm, heights above grade. Planting and trim are visual estimates (推估).
// Reuse the gate's box and foliage batches, including the apron above the DEM.
import * as dusk from './dusk.js';

export function addVerge(kit,y){
  const slab=(x,z,w,d,h,c,t=1)=>kit.box('front',x-w/2,x+w/2,y+h-t,y+h,z-d/2,z+d/2,c);
  const leaf=(x,z,h,a,b,c,color)=>kit.blob('front',x,y+h,z,a,b,c,color);
  const timber=(x,z,h,dx,dy,width)=>{
    kit.rbox('front',x+dx/2,z,y+h+dy/2-width/2,y+h+dy/2+width/2,
      Math.hypot(dx,dy),width,0,0x675a47);
    kit.items.at(-1).slope=Math.atan2(dy,dx);
  };
  // Inner bed radius 286; stay inside it and clear of the existing window trees.
  for(const [x,z,lean] of [[310,-2360,-31],[555,-2410,26]]){
    timber(x,z,95,lean,406,35);
    for(const s of [-1,1]){
      timber(x+lean*.73,z,389,s*144,172,19);
      for(let k=0;k<4;k++)leaf(x+lean+s*(102+54*(k%2)),z+Math.sin(k*4+s)*120,
        606+k*65,157+11*k,137,161,[0x365a32,0x466f38,0x598044,0x688f48][k]);
    }
    leaf(x+lean,z,858,186,146,190,0x618341);
  }
  // Recessed escutcheons around the milk-glass half domes in garden.js.
  for(const offset of [-.66,0,.66]){
    const a=Math.PI*1.5+offset;
    kit.rbox('front',440+313*Math.cos(a),-2240+313*Math.sin(a),y+96,y+126,30,3,Math.PI/2-a,0x65675f);
  }
  leaf(66,-2494,54,41,67,33,0x686b60);
  leaf(29,-2498,21,32,26,34,0x55594c);
  // Paved apron across the gap between surveyed parcel and mapped road.
  slab(567,-2640.5,1850,231,7,0xa8a69e,9);
  slab(276,-2434.5,1268,181,7,0xa8a69e,9);
  slab(1130,-2750,680,28,8,0x838582,3);
  for(const x of [58,460,895,1358]){
    slab(x,-2720,49,33,8,0x373d3b);
    for(let k=-5;k<=5;k++)slab(x+k*4,-2720,1.7,31,8.7,0x757973);
  }
  slab(1125,-2541,430,27,8,0x343a39);
  for(let x=915;x<1340;x+=10)slab(x,-2541,4.8,25,8.8,0x777b79);
  for(let i=0;i<45;i++){
    const a=Math.PI+(i+.5)*Math.PI/45;
    const r=443+4*Math.sin(i*8);
    kit.rbox('front',440+r*Math.cos(a),-2240+r*Math.sin(a),y+7,y+7.8,33,
      11+7*Math.sin(i*2),Math.PI/2-a,i%3?0x6a773d:0x7d874d);
  }
  // Fine inlet grilles, narrow red curb and ferns on the gate approach.
  for(let z=-2070;z<1780;z+=190){
    if(z>-1430&&z<-810)continue;
    const h=z<-1430?20:11;
    slab(-286,z,7,190,h,0xb8544d);
    slab(-273,z,20,38,h+.2,0x353e40);
    for(let i=-2;i<=2;i++)slab(-273,z+i*7,20,3,h+1,0x838787);
    if(z< -1620||z> -810&&z< -380)
      for(let i=0;i<4;i++)leaf(-30,z+i*34,80,23,22,31,i%2?0x547d31:0x658f42);
  }
}

// Site pavement uses the same instanced batch as walls and trim. Limit the
// wet treatment to upward-facing low surfaces, in stable plan coordinates.
export function wetVerge(material,grade){
  material.customProgramCacheKey=()=> 'home-paving-1';
  material.onBeforeCompile=s=>{
    s.uniforms.vergeWet=dusk.WET;
    s.uniforms.siteGrade={value:grade};
    s.vertexShader='varying vec3 siteP; varying float siteUp;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      siteP=(instanceMatrix*vec4(position,1.)).xyz;
      siteUp=(mat3(instanceMatrix)*normal).y;
    `);
    s.fragmentShader='uniform float vergeWet,siteGrade; varying vec3 siteP; varying float siteUp;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      if(vergeWet>0. && siteUp>0. && siteP.y>siteGrade && siteP.y<siteGrade+48.){
        vec2 p=siteP.xz;
        bool verge=(p.x< -70. && p.x> -1150. && p.y<2440.) ||
          (p.y>1795. && p.y<2140. && p.x>=0. && p.x<2540.) ||
          (p.y< -2340. && p.x<1492. && p.x> -360.);
        if(verge){
          float basin=sin(p.x*.038+sin(p.y*.045))+cos(p.y*.066+p.x*.021)
                     +.34*sin(p.x*.121+p.y*.055);
          float pool=smoothstep(1.12,1.22,basin);
          float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          vec3 damp=outgoingLight*vec3(.53,.58,.63);
          vec3 reflection=vec3(.22,.32,.41)*(.14+grazing);
          outgoingLight=mix(outgoingLight,mix(damp,damp*.43+reflection,pool),vergeWet);
        }
      }
      #include <opaque_fragment>
    `);
  };
}
