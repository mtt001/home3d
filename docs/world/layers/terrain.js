import {gridHeight} from '../../walk3d/terrain_minimap.js';
import {disposeGeometry} from '../world.js';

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
  const material=new THREE.MeshLambertMaterial({color:0x9da982});
  const roadMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  return {THREE,data,transform,grid:g,tiles,material,roadMaterial,ground:(x,z)=>gridHeight(g,x,z)};
}

export function terrainLayer(){
  return {
    id:'terrain',region:c=>c.tiles,minDist:0,maxDist:650,
    build({THREE:T,grid:g,material},tile){
      const {i,j,i1,j1}=tile, width=i1-i+1, pos=[], idx=[];
      for(let z=j;z<=j1;z++)for(let x=i;x<=i1;x++)
        pos.push(g.x0+x*g.step,g.h[z*g.nx+x],g.z0+z*g.step);
      for(let z=0;z<j1-j;z++)for(let x=0;x<i1-i;x++){
        const a=z*width+x;
        idx.push(a,a+width,a+1,a+width,a+width+1,a+1);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setIndex(idx);geo.computeVertexNormals();
      return new T.Mesh(geo,material);
    },
    dispose:disposeGeometry
  };
}
