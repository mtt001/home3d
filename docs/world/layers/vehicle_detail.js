// Continuous per-instance LOD. The walk camera uses centimetres. Keep
// the original vertex count, culling volumes, shared wheels and paint.
export function parkedDetail(material,scooter){
  material.customProgramCacheKey=()=>scooter?'scooter-profile-v1':'car-profile-v1';
  material.onBeforeCompile=shader=>{
    const profile=scooter?`
      // +X forward. Tuck in the cowl, lift the passenger end of the
      // saddle, sweep back the grips and narrow the footboard.
      vec3 shape=position;
      if(position.y>.31 && abs(position.z)>.09){
        if(position.x<0.){
          float tail=smoothstep(.22,.8,-position.x);
          shape.y+=tail*.066;
          shape.z*=.84+.16*smoothstep(.34,.68,position.y);
          if(position.y>.78)shape.z*=.85;
          if(position.y<.4)shape.x+=.095;
        }else if(position.y>1. && abs(position.z)>.25){
          shape.x-=.085;
          shape.y+=.045;
          shape.z*=.95;
        }else if(position.y<.92){
          shape.z*=.73;
        }else{
          shape.x-=.045;
          shape.z*=.92;
        }
      }
      vec3 bevel=vec3(position.x*.36,position.y-.61,position.z*2.);
      objectNormal=normalize(objectNormal+detail*.65*bevel);
    `:`
      // Per-panel local centimetres. Keep the contact edges of glass,
      // belt and roof aligned while narrowing the greenhouse towards the top.
      vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 shape=position;
      if(size.z>140.){
        if(size.y>50.)shape.z*=1.-.10*(position.y+.5);
        else if(size.y<9.){
          if(size.x>170.)shape.z*=.91;
          else shape.z*=1.-.10*(.5+sign(instanceMatrix[0].y)*position.x);
        }else if(size.y>20. && position.y<0.)shape.z*=.92;
        // Correct for the normal matrix of the nonuniform box.
        vec3 bevel=position*size/max(dot(abs(objectNormal),size),1.);
        objectNormal=normalize(objectNormal+detail*.65*bevel);
      }
    `;
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      float detail=1.-smoothstep(800.,2200.,length((modelViewMatrix*instanceMatrix[3]).xyz));
      ${profile}`).replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed=mix(position,shape,detail);`);
    if(!scooter)return;
    shader.vertexShader='varying vec3 scooterPos; varying float scooterDetail;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      scooterPos=position;scooterDetail=detail;
      // Keep metal hubs and the headlight neutral on dark paint.
      if((position.y<.31 && abs(position.z)>.066 && abs(position.z)<.07) ||
         (position.y>.98 && position.x>.45))vColor.rgb=mix(vColor.rgb,color.rgb,detail);`);
    shader.fragmentShader='varying vec3 scooterPos; varying float scooterDetail;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      if(scooterDetail>0.){
        vec3 p=scooterPos;
        float side=abs(p.z);
        if(p.y<.31 && side>.066 && side<.07){
          float radius=length(vec2(p.x-(p.x<0.?-.65:.62),p.y-.215));
          float metal=smoothstep(.016,.023,radius)*(1.-smoothstep(.067,.078,radius));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.027+.35*metal),scooterDetail);
        }
        if(p.x<-.14 && p.y>.34 && p.y<.68 && side>.16){
          float seam=abs(p.y-.49+.13*p.x);
          float stripe=1.-smoothstep(.009,.02,seam);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.35,.36),stripe*scooterDetail);
        }
        if(p.x<-.77 && p.y>.54 && p.y<.66 && side<.175)
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.033,.012),scooterDetail);
      }`);
  };
  return material;
}
