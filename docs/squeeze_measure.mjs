// Offline projection of the composed fetch take. Coordinates are plan centimetres.
import {readFileSync} from 'node:fs';
import {createPartitions} from './camera_occlusion.js';
import {createOperator} from './life_camera.js';
import {createFetchCamera} from './fetch_camera.js';
import {ballOnCouplet,squeezeBall} from './squeeze_frame.js';
import {TREE} from './christmas_tree.js';
import {COUPLET} from './wall_couplet.js';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const cx=435,cy=308,between=createPartitions(model,cx,cy);
function inRoom(x,y,r){
  let inside=false;const p=r.points;
  for(let i=0,j=p.length-1;i<p.length;j=i++)
    if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])inside=!inside;
  return inside;
}
const inside=(x,z)=>model.rooms.some(r=>inRoom(x+cx,z+cy,r));
const furniture=model.furniture.map(f=>{
  const c=Math.abs(Math.cos(f.angle||0)),s=Math.abs(Math.sin(f.angle||0));
  const x=f.x-cx,z=f.y-cy,dx=(f.w*c+f.d*s)/2,dz=(f.w*s+f.d*c)/2,y=f.elev||0;
  return {min:{x:x-dx,y,z:z-dz},max:{x:x+dx,y:y+f.h,z:z+dz}};
});
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const unit=a=>{const n=Math.hypot(a.x,a.y,a.z)||1;return {x:a.x/n,y:a.y/n,z:a.z/n};};
const tan=Math.tan(73*Math.PI/360),aspect=4/3;
export function project(view,p){
  const f=unit(sub(view.aim,view.eye)),r=unit(cross(f,{x:0,y:1,z:0})),u=cross(r,f),d=sub(p,view.eye),depth=dot(d,f);
  const t=view.tan??tan;
  return {x:dot(d,r)/(depth*t*aspect),y:dot(d,u)/(depth*t),depth};
}
// Project the four corners of the paper and test the ball centre against
// that quadrilateral. The ray test also checks that the paper is behind it.
function projectedCouplet(view,ball){
  if(!ballOnCouplet(view.eye,ball,cx,cy))return false;
  const c=COUPLET,x=c.x-cx,z=c.y-cy;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
    project(view,{x,y:c.mid+b*c.h/2,z:z+a*c.w/2}));
  const p=project(view,ball);let inside=false;
  for(let i=0,j=3;i<4;j=i++){
    const a=corners[i],b=corners[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
// The shirt is approximated by an ellipse in the chest plane. For the
// background, intersect the extended sightline with the living-room boundary.
function lightBackground(eye,ball,x,z,yaw){
  const fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw);
  const denom=(ball.x-eye.x)*fx+(ball.z-eye.z)*fz;
  const t=((x+fx*5-eye.x)*fx+(z+fz*5-eye.z)*fz)/denom;
  if(t>1){
    const px=eye.x+t*(ball.x-eye.x),py=eye.y+t*(ball.y-eye.y),pz=eye.z+t*(ball.z-eye.z);
    const side=(px-x)*rx+(pz-z)*rz;
    if((side/19)**2+((py-137)/25)**2<=1)return true;
  }
  const room=model.rooms.find(r=>r.name.includes('客廳')).points;
  const dx=ball.x-eye.x,dz=ball.z-eye.z;
  let nearest=Infinity;
  for(let i=0;i<room.length;i++){
    const a=room[i],b=room[(i+1)%room.length],sx=b[0]-a[0],sz=b[1]-a[1];
    const det=dx*sz-dz*sx;if(Math.abs(det)<1e-9)continue;
    const ax=a[0]-cx-eye.x,az=a[1]-cy-eye.z;
    const t=(ax*sz-az*sx)/det,u=(ax*dz-az*dx)/det;
    if(t>1&&u>=0&&u<=1)nearest=Math.min(nearest,t);
  }
  if(!Number.isFinite(nearest))return false;
  const hit={x:eye.x+nearest*dx,y:eye.y+nearest*(ball.y-eye.y),z:eye.z+nearest*dz};
  return hit.y>30&&hit.y<280&&!ballOnCouplet(eye,ball,cx,cy);
}
export function measure(){
  const out={starts:0,frames:0,clearBall:0,lightBall:0,headAir:0,bothDogs:0,unsafe:0,minLight:1};
  const tree={min:{x:TREE.x-cx-30,y:0,z:TREE.y-cy-30},max:{x:TREE.x-cx+30,y:TREE.h,z:TREE.y-cy+30}};
  const op=createOperator({boxes:()=>furniture,standing:()=>[tree],between,inside});
  // Forty points sampled over the living room, with both lateral dog arrangements.
  const starts=[];
  const room=model.rooms.find(r=>r.name.includes('客廳'));
  const floorFree=(x,z)=>inRoom(x,z,room)&&
    [[20,0],[-20,0],[0,20],[0,-20]].every(([a,b])=>inRoom(x+a,z+b,room))&&
    [-1,1].every(side=>{
      const ball=squeezeBall(x-cx,z-cy,side*1.05,{});
      return inRoom(ball.x+cx,ball.z+cy,room)&&!between.near?.(ball.x,ball.y,ball.z,5);
    })&&!between.near?.(x-cx,90,z-cy,20)&&!furniture.some(b=>
    x-cx>=b.min.x-15&&x-cx<=b.max.x+15&&z-cy>=b.min.z-15&&z-cy<=b.max.z+15&&b.min.y<100)&&
    !(Math.abs(x-TREE.x)<40&&Math.abs(z-TREE.y)<40);
  for(let iz=0;iz<5;iz++)for(let ix=0;ix<8;ix++){
    const x0=680+ix*35,z0=85+iz*68;
    let found=null;
    for(const radius of [0,20,40,60,80]){
      for(let n=0;n<(radius?8:1);n++){
        const a=n*Math.PI/4,x=x0+radius*Math.cos(a),z=z0+radius*Math.sin(a);
        if(!floorFree(x,z)||starts.some(([u,v])=>Math.hypot(x-u,z-v)<10))continue;
        const valid=[-1,1].every(side=>{
          const yaw=side*1.05,ox=x-cx,oz=z-cy;
          const dogs=[0,1].map(i=>({x:x+Math.sin(yaw)*(85+i*30)+Math.cos(yaw)*(i?25:-25),y:z-Math.cos(yaw)*(85+i*30)+Math.sin(yaw)*(i?25:-25),heading:Math.PI/2}));
          return !!op.fetchShot({x:ox,z:oz,yaw,dogs,eye:{x:ox,y:180,z:oz+180},cx,cy,tan,aspect});
        });
        if(valid){found=[x,z];break;}
      }
      if(found)break;
    }
    if(found)starts.push(found);
  }
  // Fill remaining cells with free floor samples where a wall or furniture
  // occupied the original grid point.
  for(let z=70;z<=370&&starts.length<40;z+=20)for(let x=670;x<=935&&starts.length<40;x+=20){
    if(!floorFree(x,z)||starts.some(([u,v])=>Math.hypot(x-u,z-v)<15))continue;
    const valid=[-1,1].every(side=>{
      const yaw=side*1.05,ox=x-cx,oz=z-cy;
      const dogs=[0,1].map(i=>({x:x+Math.sin(yaw)*(85+i*30)+Math.cos(yaw)*(i?25:-25),y:z-Math.cos(yaw)*(85+i*30)+Math.sin(yaw)*(i?25:-25),heading:Math.PI/2}));
      return !!op.fetchShot({x:ox,z:oz,yaw,dogs,eye:{x:ox,y:180,z:oz+180},cx,cy,tan,aspect});
    });
    if(valid)starts.push([x,z]);
  }
  for(const [x,z] of starts)for(const side of [-1,1]){
    const yaw=side*1.05,ox=x-cx,oz=z-cy;
    const dogs=[0,1].map(i=>({x:x+Math.sin(yaw)*(85+i*30)+Math.cos(yaw)*(i?25:-25),y:z-Math.cos(yaw)*(85+i*30)+Math.sin(yaw)*(i?25:-25),heading:Math.PI/2}));
    const cam=createFetchCamera(),view={eye:{x:ox,y:180,z:oz+180},aim:{x:ox,y:110,z:oz}};
    const setup=op.fetchShot({x:ox,z:oz,yaw,dogs,eye:view.eye,cx,cy,tan,aspect});
    if(!setup)continue;
    out.starts++;
    let lit=0;
    for(let i=0;i<360;i++){
      cam.tick(1/60,view,setup,{x:ox,z:oz,yaw,cx,cy},dogs,tan,aspect,op);
      view.tan=Math.tan((73+cam.extraFov)*Math.PI/360);
      if(i<170||i>345)continue;
      out.frames++;
      const ball=squeezeBall(ox,oz,yaw,{}),head={x:ox,y:185,z:oz};
      if(!projectedCouplet(view,ball))out.clearBall++;
      // Sample the centre and four edges of the projected ball.
      const dx=ball.x-view.eye.x,dz=ball.z-view.eye.z,n=Math.hypot(dx,dz)||1;
      const samples=[ball,
        {...ball,x:ball.x+4*dz/n,z:ball.z-4*dx/n},
        {...ball,x:ball.x-4*dz/n,z:ball.z+4*dx/n},
        {...ball,y:ball.y+4},{...ball,y:ball.y-4}];
      if(samples.every(b=>lightBackground(view.eye,b,ox,oz,yaw))){out.lightBall++;lit++;}
      const h=project(view,head);if(h.depth>0&&h.y<=.84)out.headAir++;
      if(dogs.every(d=>[[0,3],[0,20],[27,32],[-27,29]].every(([along,y])=>{
        const p=project(view,{x:d.x-cx+Math.cos(d.heading)*along,y,z:d.y-cy+Math.sin(d.heading)*along});
        return p.depth>0&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1;
      })))out.bothDogs++;
      if(!op.fetchClear(view.eye.x,view.eye.y,view.eye.z))out.unsafe++;
    }
    out.minLight=Math.min(out.minLight,lit/176);
  }
  return out;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1])console.log(JSON.stringify(measure()));
