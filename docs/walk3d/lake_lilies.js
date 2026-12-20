import {lakeFireflies} from './lake_fireflies.js';
import {padRunoff} from './lake_runoff.js';
import {dragonflies} from './lake_dragonflies.js';

// Small pockets on either side of the swimming loop. The centre of each
// flower sits beside a notched pad, leaving the birds' feeding lane open.
export const lilyBeds=[
  [-54.15,-769.8,.97],[-54.02,-768.84,.76],[-54.32,-765.4,.85],
  [-54.18,-764.35,.72],[-53.76,-762.58,1],[-53.42,-761.8,.8],
  [-51.28,-763.8,1],[-50.68,-763.34,.8],[-50.73,-762.54,.73],
  [-51.45,-766.42,.87],[-50.97,-766.94,.7]
];

export function lakeLilies(T,water,inside){
  const positions=[],closed=[],colors=[],beds=[];
  const tint=new T.Color(),details=[],shades=[],paths=[];
  function detail(a,b,c,color){
    details.push(...a,...b,...c);
    tint.setHex(color);
    for(let i=0;i<3;i++)shades.push(tint.r,tint.g,tint.b);
  }
  // Follow the actual sloping pad triangles, including the scalloped rim.
  function closePad(mid,rim,angle,j){
    const at=(k,f,h=0)=>{
      const edge=rim(angle+.16+k*.298);
      return mid.map((v,i)=>v+(edge[i]-v)*f+(i===1?h:0));
    };
    paths.push({mid,edge:at(j===0?18:2,1),offset:[0,1.2,1.8,.6][j]});
    for(let k=1;k<20;k+=3){
      for(const side of [-1,1]){
        detail(at(k,.36,.0016),at(k,.44,.0016),at(k+side*.92,.75,.0016),0x97b764);
      }
    }
    for(const [k,f,r] of [[4+j,.61,.014],[5+j,.77,.0065],[13+j,.52,.009],[16-j,.68,.005]]){
      const [x,y,z]=at(k,f);
      const point=(t,s,h)=>[x+Math.cos(t)*r*s,y+r*h,z+Math.sin(t)*r*s];
      for(let i=0;i<9;i++){
        const a=i*2*Math.PI/9,b=(i+1)*2*Math.PI/9;
        const l=point(a,1,.05),m=point(b,1,.05),u=point(a,.65,.57),v=point(b,.65,.57);
        detail(l,m,u,0x285e52);detail(u,m,v,i<4?0x71bf9e:0x4b9787);
        detail(u,v,point(0,0,.77),i===3||i===4?0xf1fffb:0x94d8bf);
      }
    }
  }
  function vertex(point,color){
    positions.push(point[0],point[1],point[2]);
    closed.push(...(point.length===6?point.slice(3):point));
    tint.setHex(color);colors.push(tint.r,tint.g,tint.b);
  }
  function tri(a,b,c,base,tip=base){
    vertex(a,base);vertex(b,tip);vertex(c,tip);
  }
  for(const [i,[x,z,scale]] of lilyBeds.entries()){
    if(![-.47,.47].every(dx=>[-.47,.47].every(dz=>inside(x+dx,z+dz,water.p))))continue;
    const theta=i*2.4;
    if(i===4||i===6||i===9)beds.push({x,z,scale,angle:theta,delay:beds.length*3.3,blue:i!==6});
    const at=(r,t,h)=>[x+r*scale*Math.cos(t),h,z+r*scale*Math.sin(t)];
    for(let j=0;j<4;j++){
      const angle=theta+j*1.59,r=(.136+.026*Math.cos(j*2+i))*scale;
      const [a,,c]=at(.245,angle,0),mid=[a,.017,c];
      const rim=t=>[a+Math.cos(t)*r,.026+.004*Math.sin(3*t),c+Math.sin(t)*r*.92];
      if(i===4)closePad(mid,rim,angle,j);
      for(let k=0;k<20;k++){
        const t=angle+.16+k*.298;
        tri(mid,rim(t+.298),rim(t),0x487339,[0x7da84a,0x5a9249,0x82ab56,0x6b9e45][(i+j)%4]);
        if(k%3===1)tri([a,.019,c],rim(t+.022),rim(t),0xaabb61,0x93b857);
      }
    }
    // Matched open and folded positions let the petals cup at dusk with
    // one shared morph weight, without streaming vertex data every frame.
    for(let j=0;j<18;j++){
      const inner=j>=10,t=theta+(inner?(j-9.5)/8:j/10)*Math.PI*2;
      const petal=(r,angle,h,foldRadius,foldHeight)=>[
        ...at(r,angle,.021+h*scale),...at(foldRadius,angle,.021+foldHeight*scale)
      ];
      const base=at(.013,t,.021+.012*scale),mid=petal(.068,t,inner ? .057 : .035,inner ? .039 : .059,.072);
      const tip=petal(inner ? .093 : .138,t,inner ? .121 : .079,inner ? .004 : .017,inner ? .149 : .135);
      const flank=angle=>petal(.078,angle,inner ? .074 : .049,inner ? .037 : .051,.075);
      const l=flank(t-.39),r=flank(t+.39);
      const edge=inner?0xfff1db:i%3?0xff9eae:0xffd7ba;
      tri(base,l,mid,0xc94f66,edge);tri(base,mid,r,0xc94f66,edge);
      tri(mid,l,tip,edge,0xffe4de);tri(mid,tip,r,edge,0xffe4de);
    }
    for(let j=0;j<12;j++){
      const t=j*Math.PI/6;
      const rim=angle=>[...at(.039,angle,.021+.03*scale),...at(.018,angle,.021+.043*scale)];
      tri(at(0,t,.021+.073*scale),rim(t+.53),rim(t),0xffda65,0xf18b17);
    }
  }
  if(!positions.length)return null;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.morphAttributes.position=[new T.Float32BufferAttribute(closed,3)];
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
  mesh.name='Dahu water lilies';
  if(details.length){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(details,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    const dew=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
    dew.name='Pad veins and dew';
    mesh.add(dew);
  }
  const insects=dragonflies(T,beds);
  if(insects)mesh.add(insects.mesh);
  let age=0,runoff=null,lights=null;
  return {mesh,hasCloseup:details.length>0,frame(camera,level){
    lights?.frame(camera,level,mesh.position.y);
  },update(dt,night,rain){
    age+=Math.min(.1,dt);
    insects?.update(age,dt,night,rain);
    if(night&&!rain&&beds.length&&!lights){
      lights=lakeFireflies(T,beds);
      mesh.add(lights.mesh);
    }
    lights?.update(age,dt,night&&!rain);
    mesh.position.y=.004*Math.sin(age*2.2);
    if(rain&&paths.length&&!runoff){
      runoff=padRunoff(T,paths);
      mesh.add(runoff.mesh);
    }
    runoff?.update(age,dt,night,rain,mesh.position.y);
    const weights=mesh.morphTargetInfluences;
    weights[0]+=((night?1:rain ? .26 : 0)-weights[0])*-Math.expm1(-dt*1.9);
  }};
}
