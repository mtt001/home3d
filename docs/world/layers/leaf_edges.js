import {fadeObstruction} from '../walk_fade.js';

// One opaque spray: short folded leaves around a small irregular core.
// No textures, alpha testing, shadow pass or per-leaf object.
export function sprayGeometry(T){
  const core=new T.IcosahedronGeometry(1,0).scale(.75,.52,.74);
  const p=Array.from(core.attributes.position.array),colors=[];
  core.dispose();
  for(let i=0;i<p.length;i+=3){
    const v=.94+.29*p[i+1];colors.push(v,v,v);
  }
  for(let i=0;i<8;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a),y=Math.sin(4*a)*.55;
    const end=[c*(1.05+i*.06),y+.08,s*(1.05+i*.06)];
    const start=[c*.15,0,s*.15];
    for(const sign of [-1,1]){
      p.push(...start,.78*c+.24*sign*s,y*.54+.17,.78*s-.24*sign*c,...end);
      const v=1.05+.20*sign+.14*y;
      colors.push(.74,.81,.71,v,v,v,v*1.14,v*1.08,v*.95);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();return g;
}

// Sample the actual leaf-mass faces after seasonal thinning. A pooled
// instance buffer follows the nearest trees, independent of tile count.
const MAX=700, BUSHES=16, SPRAYS=37;
export function nearLeaves(T,world){
  const m=new T.InstancedMesh(sprayGeometry(T),fadeObstruction(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})),MAX+BUSHES*SPRAYS);
  m.name='Near crown edges';m.frustumCulled=false;m.count=0;world.root.add(m);
  const shrubs=[],ring=[],tree=new T.Matrix4(),spray=new T.Matrix4(),tint=new T.Color(),leaf=new T.Color();
  let revision,lastX=Infinity,lastZ=Infinity,lastFx=0,lastFz=0;
  function place(o){
    const {mesh,index,cx,cz}=o;
    mesh.getMatrixAt(index,tree);mesh.getColorAt(index,tint);
    tree.elements[12]+=cx;tree.elements[14]+=cz;
    const {position:p,color}=mesh.geometry.attributes;
    for(const start of mesh.geometry.userData.rims){
      // Each 12 vertices are one sector: upper, two sides, lower.
      for(let k=0;k<7;k++)for(const face of [0,3,9]){
        if(m.count===MAX)return;
        const i=start+k*12+face;
        const x=.24*p.getX(i)+.52*p.getX(i+1)+.24*p.getX(i+2);
        const y=.24*p.getY(i)+.52*p.getY(i+1)+.24*p.getY(i+2);
        const z=.24*p.getZ(i)+.52*p.getZ(i+1)+.24*p.getZ(i+2);
        const seed=Math.sin(x*41+z*37+y*51);
        const size=.37+.13*seed;
        spray.makeRotationY(seed*6).multiplyScalar(size).setPosition(x,y,z);
        spray.elements[15]=1;spray.premultiply(tree);
        m.setMatrixAt(m.count,spray);
        leaf.fromBufferAttribute(color,i+1).multiply(tint).multiplyScalar(1.08+.16*seed);
        m.setColorAt(m.count++,leaf);
      }
    }
  }
  // An irregular dome over the existing skirt. Keep every tuft anchored in
  // metres as the camera moves, including at the edge of the nearest set.
  function bush(o){
    for(let k=0;k<SPRAYS;k++){
      const u=(k+.5)/SPRAYS,a=k*2.4+o.x;
      const f=Math.sin(a*7+o.z),r=o.r*Math.sqrt(1-u*u)*(.94+.06*f);
      const size=o.r*(.205+.045*f);
      spray.makeRotationY(a).multiplyScalar(size);
      spray.elements[15]=1;
      spray.setPosition(o.x+r*Math.cos(a),o.y+o.h*u,o.z+r*.84*Math.sin(a));
      m.setMatrixAt(m.count,spray);
      leaf.fromArray(o.color).multiplyScalar(.69+.6*u+.16*f);
      m.setColorAt(m.count++,leaf);
    }
  }
  function nearest(list,o,limit,d){
    let j=0;
    while(j<list.length&&list[j].d<=d)j++;
    if(j>=limit)return;
    o.d=d;
    for(let i=Math.min(limit-1,list.length);i>j;i--)list[i]=list[i-1];
    list[j]=o;
  }
  return {
    tick(x,z,fx,fz){
      m.visible=world.context.journeyActive&&world.context.journeyOutdoor&&!world.reduced;
      if(!m.visible){lastX=Infinity;return;}
      if(revision===world.detailRevision&&(x-lastX)**2+(z-lastZ)**2<1.4**2&&Math.abs(fx-lastFx)+Math.abs(fz-lastFz)<.26)return;
      revision=world.detailRevision;
      lastX=x;lastZ=z;lastFx=fx;lastFz=fz;ring.length=0;
      for(const tile of world.layers.get('trees').loaded.values()){
        const list=tile.children[0]?.userData.edgeTrees;
        if(!list||!tile.visible)continue;
        for(const o of list){
          const dx=o.x-x,dz=o.z-z,d=dx*dx+dz*dz;
          if(d>26**2||dx*fx+dz*fz< -3)continue;
          nearest(ring,o,6,d);
        }
      }
      m.count=0;
      for(const o of ring)place(o);
      shrubs.length=0;
      for(const id of ['lanes','home-gate'])for(const tile of world.layers.get(id)?.loaded.values()??[]){
        if(!tile.visible||!tile.userData.shrubs)continue;
        for(const o of tile.userData.shrubs){
          const dx=o.x-x,dz=o.z-z,d=dx*dx+dz*dz;
          if(d>15**2||dx*fx+dz*fz< -1)continue;
          nearest(shrubs,o,BUSHES,d);
        }
      }
      for(const o of shrubs)bush(o);
      m.instanceMatrix.needsUpdate=true;
      if(m.instanceColor)m.instanceColor.needsUpdate=true;
    },
    dispose(){world.root.remove(m);m.geometry.dispose();m.material.dispose();m.dispose();}
  };
}
