import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {DINING_APPROACH_RAIL} from '../docs/dog_dining_frame.js';
import {makeDogRig,DOG_SCULPT} from '../docs/dog_rig.js';
export function sculpt(T,url){
  const buf=readFileSync(new URL('../docs/'+url,import.meta.url)),n=buf.readUInt32LE(12);
  const json=JSON.parse(buf.subarray(20,20+n)),bin=buf.subarray(28+n);
  const array=i=>{
    const a=json.accessors[i],v=json.bufferViews[a.bufferView],size={SCALAR:1,VEC3:3,VEC2:2,VEC4:4}[a.type];
    const Type={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType];
    const at=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
    return new T.BufferAttribute(new Type(bin.buffer.slice(at,at+a.count*size*Type.BYTES_PER_ELEMENT)),size);
  };
  const scene=new T.Group();
  for(const node of json.nodes){
    const prim=json.meshes[node.mesh].primitives[0],g=new T.BufferGeometry();
    g.setAttribute('position',array(prim.attributes.POSITION));g.setIndex(array(prim.indices));
    const part=new T.Group();part.name=node.name;part.add(new T.Mesh(g,new T.MeshStandardMaterial()));
    scene.add(part);
  }
  return {scene};
}
export async function measureDining(modulePath){
  const T=await import(pathToFileURL(modulePath).href),out=[];
  for(const [index,id] of ['狗-1','狗-2'].entries()){
    const rig=makeDogRig(T,{id});
    rig.root.userData.mountSculpt(sculpt(T,DOG_SCULPT[index?'sara':'maji'].url));
    const x=(index?14:-13)+(index?6:-6),y=12-Math.sqrt(29**2-6**2),heading=Math.atan2(12-y,(index?14:-13)-x);
    const clearance={};
    for(const y of [23,16,15.5,DINING_APPROACH_RAIL,14.5]){
      clearance[y]={head:Infinity,body:Infinity,neck:Infinity};
    }
    const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
    const head=rig.root.getObjectByName('head'),inv=new T.Matrix4(),local=new T.Vector3();
    for(let i=0;i<900;i++){
      const t=i/60;
      rig.update(1/60,{state:'eat',x,y,heading,
        mealBite:{pitch:-.4+.07*Math.sin(t*5+index*2),drop:2+Math.sin(t*10+index*2)*.8}});
      rig.root.updateMatrixWorld(true);
      inv.copy(head.matrixWorld).invert();
      rig.root.traverse(o=>{
        const name=o.parent?.name==='sculpt-head'?'head':o.parent?.name==='sculpt-body'?'body':null;
        if(!name||!o.isMesh||!o.layers.test(new T.Layers())||!o.visible)return;
        const pos=o.geometry.attributes.position,idx=o.geometry.index;
        for(let j=0;j<(idx?idx.count:pos.count);j+=3){
          a.fromBufferAttribute(pos,idx?idx.getX(j):j).applyMatrix4(o.matrixWorld);
          b.fromBufferAttribute(pos,idx?idx.getX(j+1):j+1).applyMatrix4(o.matrixWorld);
          c.fromBufferAttribute(pos,idx?idx.getX(j+2):j+2).applyMatrix4(o.matrixWorld);
          if(Math.min(a.z,b.z,c.z)>.4||Math.max(a.z,b.z,c.z)<-.4)continue;
          for(const z of [-.4,0,.4])for(const [p,q] of [[a,b],[b,c],[c,a]]){
            if((p.z-z)*(q.z-z)>0||p.z===q.z)continue;
            v.copy(p).lerp(q,(z-p.z)/(q.z-p.z));
            if(v.x< -27||v.x>27)continue;
            for(const [height,values] of Object.entries(clearance)){
              const gap=Math.max(0,Math.abs(v.y-Number(height))-.5);
              values[name]=Math.min(values[name],gap);
              if(name==='body'){
                local.copy(v).applyMatrix4(inv);
                if(local.x>=-8&&local.x<=5)values.neck=Math.min(values.neck,gap);
              }
            }
          }
        }
      });
    }
    out.push({id,clearance});
  }
  return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await measureDining(process.env.HOME3D_THREE_MODULE),null,2));
