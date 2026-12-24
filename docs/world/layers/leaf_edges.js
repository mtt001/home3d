import * as weather from '../../weather.js';
import {fadeObstruction} from '../walk_fade.js';
// 1 while the cards are drawn: only then may a near crown open gaps behind them (trees.js).
export const leafGaps={value:0};

// A cluster of pointed leaves with gaps between them, drawn once in code. Shades of grey: the card takes its
// crown's colour. Clear texels keep a middle shade so that no dark fringe forms where the card is cut out.
export function leafTexture(T,size=128){
  const data=new Uint8Array(size*size*4);
  for(let i=0;i<data.length;i+=4){data[i]=data[i+1]=data[i+2]=205;}
  let state=7;
  const next=()=>(state=(state*48271)%2147483647)/2147483647;
  for(let n=0;n<46;n++){
    const a=next()*Math.PI*2,r=Math.sqrt(next())*.37,cx=(.5+r*Math.cos(a))*size,cy=(.5+r*Math.sin(a))*size;
    const turn=a+(next()-.5)*1.9,long=(.085+next()*.05)*size,wide=long*(.38+next()*.14);
    const shade=165+Math.floor(next()*90),c=Math.cos(turn),s=Math.sin(turn);
    for(let y=Math.max(0,Math.floor(cy-long));y<Math.min(size,cy+long);y++)
      for(let x=Math.max(0,Math.floor(cx-long));x<Math.min(size,cx+long);x++){
        const u=((x-cx)*c+(y-cy)*s)/long,v=((y-cy)*c-(x-cx)*s)/wide;
        if(Math.abs(v)>1-u*u)continue;
        const i=(y*size+x)*4,rib=Math.abs(v)<.14?.82:v>0?1:.9;
        data[i]=data[i+1]=data[i+2]=Math.round(shade*rib);data[i+3]=255;
      }
  }
  const map=new T.DataTexture(data,size,size,T.RGBAFormat);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

// One card: a unit quad turned to the camera in the vertex shader. It grows from nothing between 33 and 26 m, so
// crossing the near limit shows no jump, and shrinks away when it is only a few of its own widths from the lens, so no spray fills the picture.
export const CARD_GROW=[2600,3300],CARD_LENS=[1.6,5];
export function cardMaterial(T,map){
  const material=fadeObstruction(new T.MeshLambertMaterial({vertexColors:true,map,alphaTest:.45}));
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey?.()??'';
  material.customProgramCacheKey=()=>'leaf-cards-v1'+key;
  material.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer);
    shader.vertexShader='attribute vec3 leafOut;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=leafOut;')
      .replace('walkView=mvPosition.xyz;',`{
        mat4 card=modelViewMatrix*instanceMatrix;
        vec4 centre=card*vec4(0.,0.,0.,1.);
        float wide=length(card[0].xyz);
        float grow=(1.-smoothstep(${CARD_GROW[0]}.,${CARD_GROW[1]}.,length(centre.xyz)))*smoothstep(wide*${CARD_LENS[0].toFixed(1)},wide*${CARD_LENS[1].toFixed(1)},-centre.z);
        float turn=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.99,78.23,37.72)))*43758.55)*6.283;
        vec2 corner=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*position.xy;
        mvPosition=centre+vec4(corner*wide*grow,0.,0.);
        gl_Position=projectionMatrix*mvPosition;
      }
      walkView=mvPosition.xyz;`);
  };
  return material;
}

// The pooled instance buffer covers every crown near the camera: mapped trees, the hill forest, the slope's
// acacias and the lane shrubs. One draw call, two triangles a card, independent of the tile count.
export const CARDS=7000;
const REACH=34.5;
export function nearLeaves(T,world){
  const quad=new T.PlaneGeometry(1,1);
  quad.setAttribute('color',new T.Float32BufferAttribute(new Array(12).fill(1),3));
  const out=new T.InstancedBufferAttribute(new Float32Array(CARDS*3),3);
  quad.setAttribute('leafOut',out);
  const map=leafTexture(T),m=new T.InstancedMesh(quad,cardMaterial(T,map),CARDS);
  m.name='Near crown edges';m.frustumCulled=false;m.count=0;world.root.add(m);
  const crowns=[],tree=new T.Matrix4(),card=new T.Matrix4(),tint=new T.Color(),leaf=new T.Color(),p=new T.Vector3();
  let revision,lastX=Infinity,lastZ=Infinity,lastFx=0,lastFz=0;
  // A new season repaints the crowns; gather again at once so the cards follow even while he stands still.
  const stopSeason=weather.observeSeason?.(()=>{lastX=Infinity;});
  // A crown is an ellipsoid {x,y,z,rx,ry,rz} in metres with a colour. Cards sit on its surface, lighter on top.
  function cover(o){
    const s=o.size??Math.max(.5,Math.min(1.7,.42*o.rx));
    const area=4.19*(o.rx*o.ry+o.rz*o.ry+o.rx*o.rz);
    const n=o.cards??Math.max(8,Math.min(48,Math.round(area/(s*s*1.5))));
    for(let k=0;k<n&&m.count<CARDS;k++){
      const u=1-(k+.5)/n*1.7,ring=Math.sqrt(1-u*u),a=k*2.39996+o.x*3.1+o.z;
      const h=Math.sin(k*91.7+o.x*13+o.z*7),g=Math.sin(k*47.3+o.z*11);
      const dx=Math.cos(a)*ring,dz=Math.sin(a)*ring,reach=.98+.16*h;
      const size=s*(1+.25*g);
      card.makeScale(size,size,size).setPosition(o.x+dx*o.rx*reach,o.y+u*o.ry*reach,o.z+dz*o.rz*reach);
      m.setMatrixAt(m.count,card);
      const len=Math.hypot(dx,u+.6,dz)||1;
      out.setXYZ(m.count,dx/len,(u+.6)/len,dz/len);
      leaf.fromArray(o.color).multiplyScalar(.98+.34*u+.14*g);
      m.setColorAt(m.count++,leaf);
    }
  }
  // Mapped trees: one ellipsoid per leaf mass of the near geometry, after any winter thinning.
  function mapped({mesh,index,cx,cz}){
    mesh.getMatrixAt(index,tree);mesh.getColorAt(index,tint);
    tree.elements[12]+=cx;tree.elements[14]+=cz;
    const {position,color}=mesh.geometry.attributes,e=tree.elements;
    const wide=Math.hypot(e[0],e[1],e[2]),tall=Math.hypot(e[4],e[5],e[6]),deep=Math.hypot(e[8],e[9],e[10]);
    const list=[];
    for(const start of mesh.geometry.userData.rims){
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],rgb=[0,0,0];
      for(let i=start;i<start+84;i++){
        const v=[position.getX(i),position.getY(i),position.getZ(i)];
        for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}
        rgb[0]+=color.getX(i)/84;rgb[1]+=color.getY(i)/84;rgb[2]+=color.getZ(i)/84;
      }
      p.set((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2).applyMatrix4(tree);
      list.push({x:p.x,y:p.y,z:p.z,rx:(hi[0]-lo[0])/2*wide,ry:(hi[1]-lo[1])/2*tall,rz:(hi[2]-lo[2])/2*deep,
        color:[rgb[0]*tint.r*1.08,rgb[1]*tint.g*1.08,rgb[2]*tint.b*1.08]});
    }
    return list;
  }
  return {
    tick(x,z,fx,fz){
      m.visible=world.context.journeyActive&&world.context.journeyOutdoor&&!world.reduced;
      leafGaps.value=m.visible?1:0;
      if(!m.visible){lastX=Infinity;return;}
      if(revision===world.detailRevision&&(x-lastX)**2+(z-lastZ)**2<1.4**2&&Math.abs(fx-lastFx)+Math.abs(fz-lastFz)<.26)return;
      revision=world.detailRevision;
      lastX=x;lastZ=z;lastFx=fx;lastFz=fz;crowns.length=0;
      // Distance to the crown's edge; crowns wholly behind the camera are left out.
      const near=(cx,cz,r,behind=3)=>{
        const dx=cx-x,dz=cz-z;
        return dx*fx+dz*fz< -behind-r?null:Math.hypot(dx,dz)-r;
      };
      const add=(o,limit=REACH,behind)=>{const d=near(o.x,o.z,o.rx,behind);if(d!==null&&d<limit)crowns.push([d,o]);};
      for(const tile of world.layers.get('trees')?.loaded.values()??[]){
        if(!tile.visible)continue;
        const group=tile.children[0];
        for(const o of group?.userData.edgeTrees??[])
          if(near(o.x,o.z,6)<REACH)for(const crown of mapped(o))add(crown);
        const forest=group?.children?.find(c=>c.name==='Forest canopy');
        if(!forest)continue;
        // The season repaints the shared blob; the cards take the same tone.
        const {color}=forest.geometry.attributes,base=forest.geometry.userData.base;
        const tone=[0,1,2].map(k=>base?color.array[k]/base[k]:1);
        for(let i=0;i<forest.count;i++){
          forest.getMatrixAt(i,tree);
          const e=tree.elements,ox=e[12]+forest.position.x,oz=e[14]+forest.position.z;
          const rx=Math.hypot(e[0],e[1],e[2]);
          if(near(ox,oz,rx)===null||Math.hypot(ox-x,oz-z)-rx>=REACH)continue;
          forest.getColorAt(i,tint);
          const ry=Math.hypot(e[4],e[5],e[6]);
          add({x:ox,y:e[13]+.2*ry,z:oz,rx:rx*.94,ry:ry*1.02,rz:Math.hypot(e[8],e[9],e[10])*.94,
            color:[tint.r*tone[0],tint.g*tone[1],tint.b*tone[2]]});
        }
      }
      for(const id of ['landmarks'])for(const tile of world.layers.get(id)?.loaded.values()??[])
        if(tile.visible)for(const o of tile.userData.foliage??[])add(o);
      for(const id of ['lanes','home-gate'])for(const tile of world.layers.get(id)?.loaded.values()??[]){
        if(!tile.visible)continue;
        for(const o of tile.userData.shrubs??[])
          add({x:o.x,y:o.y+o.h*.45,z:o.z,rx:o.r,ry:o.h*.55,rz:o.r*.84,color:o.color,size:o.r*.5,cards:34},15,1);
      }
      crowns.sort((a,b)=>a[0]-b[0]);
      m.count=0;
      for(const [,o] of crowns){if(m.count>=CARDS)break;cover(o);}
      m.instanceMatrix.needsUpdate=true;out.needsUpdate=true;
      if(m.instanceColor)m.instanceColor.needsUpdate=true;
    },
    dispose(){leafGaps.value=0;stopSeason?.();world.root.remove(m);m.geometry.dispose();m.material.dispose();map.dispose();m.dispose();}
  };
}
