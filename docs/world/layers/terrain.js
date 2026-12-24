import * as weather from '../../weather.js';
import {gridHeight} from '../../walk3d/terrain_minimap.js';
import {disposeGeometry} from '../world.js';
import {TRAIL_SPREAD} from './roads.js';

export function createTerrainContext(THREE,data,transform) {
  const source=data.grid, h=source.h.slice(), g={...source,h};
  // Blend the DEM to the existing site grade so it cannot cut through the yard.
  const smooth=t=>t*t*(3-2*t);
  for(let i=0;i<h.length;i++){
    const x=g.x0+(i%g.nx)*g.step,z=g.z0+Math.floor(i/g.nx)*g.step;
    const [px,pz]=transform.worldToPlan(x,z);
    const dx=Math.max(-894-px,0,px-2546)/100, dz=Math.max(-3525-pz,0,pz-4074)/100;
    const t=Math.min(1,Math.hypot(dx,dz)/16);
    h[i]=transform.altitude*(1-smooth(t))+h[i]*smooth(t);
  }
  const tiles=[], span=32;
  for(let j=0;j<g.nz-1;j+=span)for(let i=0;i<g.nx-1;i+=span){
    const i1=Math.min(i+span,g.nx-1),j1=Math.min(j+span,g.nz-1);
    tiles.push({key:i+','+j,i,j,i1,j1,bounds:[g.x0+i*g.step,g.z0+j*g.step,g.x0+i1*g.step,g.z0+j1*g.step]});
  }
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  // The DEM is coarse, so its vertex colours alone read as smooth painted plastic beside the trail. Two octaves of
  // value noise in the shader (no new geometry, draw call or texture) break it into tufts and patches.
  const ramp=transform.planToWorld?[...transform.planToWorld(910,-2525),...transform.planToWorld(1340,-1340)]:null;
  material.customProgramCacheKey=()=>ramp?'terrain-ramp-v4':'terrain-v4';
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 terrainXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n terrainXZ=position.xz;');
    shader.fragmentShader='varying vec2 terrainXZ;\n'+GROUND_NOISE+LAWN+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb*=groundMottle(terrainXZ)*lawnDetail(terrainXZ,(vColor.g-vColor.b)/max(vColor.r,.01)-.32);');
    // The site has a real sloped deck. Leave its rectangular opening clear
    // in the coarser DEM too, without making holes in adjacent grid cells.
    if(ramp){
      shader.uniforms.rampBounds={value:new THREE.Vector4(...ramp)};
      shader.fragmentShader='uniform vec4 rampBounds;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n if(all(greaterThan(terrainXZ,rampBounds.xy))&&all(lessThan(terrainXZ,rampBounds.zw))) discard;');
    }
  };
  const roadMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  // Dirt trails (roads.js trailUV.y = 1): a ragged border that shows the ground through, and a darker worn centre.
  roadMaterial.customProgramCacheKey=()=>'road-trail-v6';
  // Coverage from alpha (the renderer is multisampled): a trail's edge thins out into the ground without blending.
  roadMaterial.alphaToCoverage=true;
  // The picture's own alpha stays as it was: the canvas has one, and the page would shine through the trail's edge.
  Object.assign(roadMaterial,{blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
  roadMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 trailUV;varying vec2 vTrail;varying vec2 trailXZ;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vTrail=trailUV;trailXZ=position.xz;');
    // This three release writes alpha 1 for any opaque material, coverage or not: keep the trail's own alpha.
    shader.fragmentShader='varying vec2 vTrail;varying vec2 trailXZ;\n'+GROUND_NOISE+LAWN+shader.fragmentShader
      .replace('#include <opaque_fragment>','gl_FragColor=vec4(outgoingLight,diffuseColor.a);').replace(
      '#include <color_fragment>',`#include <color_fragment>
      // Antialias expansion joints in local slab space. World-space
      // aggregate stays fixed as the camera moves or a tile changes.
      vec2 footprint=max(fwidth(trailXZ),vec2(.00001));
      float pixel=max(footprint.x,footprint.y);
      // Fine aggregate: interpolated noise (no square pixels), two sizes, each gone before it can shimmer.
      float grain=groundValue(trailXZ*55.0)*(1.0-smoothstep(.006,.022,pixel))*.55
        +groundValue(trailXZ.yx*23.0+7.0)*(1.0-smoothstep(.015,.05,pixel))*.35;
      vec2 slab=vTrail*2.0;
      vec2 width=max(fwidth(slab),vec2(.0001));
      if(vTrail.y < -2.5){
        // Keep repaired areas legible without a hard change of asphalt tone.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.211,.224,.228),.48);
        diffuseColor.rgb*=.94+.21*groundValue(trailXZ*.75)+.28*grain;
        // A few worn and resurfaced patches, metres across.
        float patchy=groundValue(trailXZ*.34+19.0)+.12*groundValue(trailXZ*1.9);
        diffuseColor.rgb*=1.0-.11*smoothstep(.24,.3,patchy)+.07*(1.0-smoothstep(-.32,-.24,patchy));
      }else if(vTrail.y < -.5){
        vec2 edge=abs(fract(slab+.5)-.5);
        vec2 line=1.0-smoothstep(vec2(.004),vec2(.012)+width,edge);
        float joint=max(line.x,line.y)*(1.0-smoothstep(.025,.12,max(width.x,width.y)));
        // Slab by slab: a little lighter or darker and warmer or cooler, now and then a newer repair, and stains.
        vec2 cell=floor(slab+.001);
        float own=groundHash(cell*1.37+.21),warm=groundHash(cell.yx*2.11+7.3);
        diffuseColor.rgb*=1.0+(own-.5)*.2+vec3(.035,.0,-.035)*(warm-.5)*2.0;
        if(warm>.93)diffuseColor.rgb*=vec3(.8,.8,.82);
        float stain=smoothstep(.2,.34,groundValue(trailXZ*.9+3.0))*(1.0-smoothstep(.1,.35,pixel));
        diffuseColor.rgb*=1.0-.42*joint+.13*grain+.10*groundValue(trailXZ*3.0)-.13*stain;
      }else if(vTrail.y>.5){
        vec3 mottle=groundMottle(trailXZ);
        float side=abs(vTrail.x)*${TRAIL_SPREAD.toFixed(2)};
        float fine=1.0-smoothstep(.012,.05,pixel);
        float rag=side+groundValue(trailXZ*1.7)*.5+groundValue(trailXZ*6.0)*.3+groundValue(trailXZ*19.0)*.34*fine;
        // Grass thins the earth out over the last half metre. No fine noise in the cut itself (it punched lone dark
        // holes), and nothing is left at the strip's own straight border.
        float soft=side+groundValue(trailXZ*1.7)*.6+groundValue(trailXZ*6.0)*.22;
        diffuseColor.a=(1.0-smoothstep(.5,1.08,soft))*(1.0-smoothstep(.98,1.18,side));
        if(diffuseColor.a<.03)discard;
        float wear=1.0-smoothstep(.18,.76,side+groundValue(trailXZ*2.0)*.22);
        diffuseColor.rgb*=mottle*mix(vec3(.79,.83,.72),vec3(1.14,1.06,.96),wear)*(1.0+.32*grain);
        // Small stones in the worn earth, then grass creeping in over the edge instead of a dark rim.
        float pebble=groundValue(trailXZ*23.0+9.0)*fine;
        diffuseColor.rgb*=1.0+.32*smoothstep(.26,.4,pebble)-.14*smoothstep(.26,.4,-pebble);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.25,.11)*mottle*lawnDetail(trailXZ,1.0),.85*smoothstep(.55,.95,rag));
      }`);
  };
  return {THREE,data,transform,grid:g,tiles,material,roadMaterial,ground:(x,z)=>gridHeight(g,x,z)};
}

// Brightness and a slight warm/cool shift from world position (metres): 2.5 m patches and 0.45 m tufts. Each octave
// fades out once it is smaller than a few pixels, so distant hills do not shimmer. Averages 1.
export const GROUND_NOISE=`
float groundHash(vec2 p){p=fract(p*vec2(.3183099,.3678794));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
float groundValue(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(groundHash(i),groundHash(i+vec2(1,0)),f.x),mix(groundHash(i+vec2(0,1)),groundHash(i+vec2(1,1)),f.x),f.y)-.5;
}
vec3 groundMottle(vec2 xz){
  float px=max(fwidth(xz.x),fwidth(xz.y));
  float patchy=groundValue(xz*.4)*(1.0-smoothstep(.6,1.6,px));
  float tuft=groundValue(xz*2.2+37.0)*(1.0-smoothstep(.1,.3,px));
  // Low grass and scattered gravel resolve only within a few metres.
  float fleck=groundValue(xz*19.0)*(1.0-smoothstep(.014,.06,px));
  return vec3(1.0)+patchy*vec3(.34,.24,.16)+tuft*.38+fleck*vec3(.49,.42,.30);
}
`;

// Grass where the ground is grassy (green well above blue for its red, which also holds in the winter and autumn tints
// and not for bare soil): lush and dry patches a metre or two
// across, blades crossing two ways and clusters of small clover leaves close by. Each fades before it can shimmer.
export const LAWN=`
vec3 lawnDetail(vec2 xz,float green){
  float lawn=smoothstep(.0,.14,green);
  float px=max(fwidth(xz.x),fwidth(xz.y));
  float patchy=(groundValue(xz*.7+11.0)+.5*groundValue(xz*1.9))*(1.0-smoothstep(.25,.7,px));
  vec3 tone=mix(vec3(1.0),vec3(.72,1.04,.7),smoothstep(.0,.32,patchy));
  tone=mix(tone,vec3(1.3,1.1,.84),smoothstep(.04,.38,-patchy));
  vec2 a=vec2(xz.x*.8+xz.y*.6,xz.y*.8-xz.x*.6),b=vec2(xz.x*.5-xz.y*.87,xz.y*.5+xz.x*.87);
  float blade=max(groundValue(a*vec2(52.0,19.0)),groundValue(b*vec2(47.0,18.0)+31.0));
  float fleck=groundValue(xz*29.0+17.0);
  tone*=1.0+((blade-.16)*.42+fleck*.45)*(1.0-smoothstep(.012,.045,px));
  float clover=smoothstep(.12,.24,groundValue(xz*1.3+5.0))*(1.0-smoothstep(.02,.06,px));
  float leaf=groundValue(xz*17.0+3.0);
  tone=mix(tone,vec3(.72,1.04,.72)*(1.0+.45*smoothstep(.1,.36,leaf)-.22*smoothstep(.05,.36,-leaf)),clover*.6);
  return mix(vec3(1.0),tone,lawn);
}
`;

// Continuous fields sampled in world space keep colors identical at tile edges.
export function terrainColor(x,z,h,g){
  const ix=Math.round((x-g.x0)/g.step), iz=Math.round((z-g.z0)/g.step);
  const sample=(a,b)=>g.h[Math.max(0,Math.min(g.nz-1,b))*g.nx+Math.max(0,Math.min(g.nx-1,a))];
  const slope=Math.hypot(sample(ix+1,iz)-sample(ix-1,iz),sample(ix,iz+1)-sample(ix,iz-1))/(2*g.step);
  const clamp=v=>Math.max(0,Math.min(1,v));
  const field=Math.sin(x*.038+Math.sin(z*.027))*Math.cos(z*.041-x*.012);
  // Steep hillsides around 大湖 are wooded too, not only the high ground.
  const forest=clamp(Math.max((h-35)/85+field*.35,(slope-.2)*3));
  // Forest holds steep slopes; bare soil shows mainly on open ground.
  const soil=clamp((slope-.23)*2.3)*(1-.8*forest);
  const grass=[.25+field*.035,.34+field*.045,.13+field*.018];
  // Broadleaf hill forest seen from below: mottled dark, olive and
  // yellow-green canopy patches rather than one flat green.
  const patch=Math.sin(x*.11+Math.sin(z*.083)*1.7)*Math.sin(z*.097-x*.041);
  const fine=Math.sin(x*.37+z*.29)*Math.sin(z*.41-x*.23);
  const t=clamp(.5+patch*.6+fine*.25);
  const woods=[.085+.075*t+.02*fine,.17+.09*t,.075+.03*t-.02*Math.max(0,fine)], earth=[.35,.25,.15];
  return grass.map((v,k)=>(v*(1-forest)+woods[k]*forest)*(1-soil)+earth[k]*soil);
}

export function terrainLayer(){
  return {
    id:'terrain',region:c=>c.tiles,minDist:0,maxDist:650,
    build({THREE:T,grid:g,material},tile){
      const {i,j,i1,j1}=tile, width=i1-i+1, pos=[], idx=[], colors=[];
      for(let z=j;z<=j1;z++)for(let x=i;x<=i1;x++){
        const wx=g.x0+x*g.step,wz=g.z0+z*g.step,h=g.h[z*g.nx+x];
        pos.push(wx,h,wz);
        colors.push(...terrainColor(wx,wz,h,g));
      }
      for(let z=0;z<j1-j;z++)for(let x=0;x<i1-i;x++){
        const a=z*width+x;
        idx.push(a,a+width,a+1,a+width,a+width+1,a+1);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.setIndex(idx);geo.computeVertexNormals();
      const attr=geo.attributes.color,base=attr.array.slice();
      const release=weather.observeSeason?.(season=>{
        const factor={spring:[1.16,1.22,.88],summer:[.75,.94,.82],autumn:[1.88,.87,.55],winter:[1.1,.8,.96]}[season];
        attr.array.set(base);
        if(factor)for(let k=0;k<base.length;k+=3){
          if(base[k+1]>base[k])for(let i=0;i<3;i++)attr.array[k+i]*=factor[i];
        }
        attr.needsUpdate=true;
      });
      geo.addEventListener('dispose',()=>release?.());
      return new T.Mesh(geo,material);
    },
    dispose:disposeGeometry
  };
}
