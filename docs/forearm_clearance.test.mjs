import test from 'node:test';
import assert from 'node:assert/strict';
import {loadFigure} from '../tools/figure_fixture.mjs';
import {loadDogMeal} from './kitchen_coffee.js';
import {prepareJuice} from './life_kitchen.js';
import {makePose} from './avatar_exercise.js';
import {extra} from '../tools/rhsite_activities.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// Run through the movement, including the frames either side of contact.
// Set ARM_SWEEP=1 for all the scheduled station windows at 60 Hz.
const windows={coffee:7.6,fridge:9,water:9,sleep:5,drink:14.3,phone:10,brush:12,eat:2,wake:3,music:2,tidy:2};
for(const figure of ['real','B'])test(figure+' forearms clear the shirt without elbow jumps',{skip},async()=>{
  if(process.env.ARM_SWEEP)await Promise.all([prepareJuice(),loadDogMeal()]);
  const real=figure==='real',fps=60;
  const {avatar:a,THREE:T,bone}=await loadFigure(figure);
  const root=a.root,m=root.getObjectByName('outfit-baked');
  assert.equal(m.userData.figure==='real',real);
  const part=n=>m.userData.parts.find(p=>p.name==='outfit-'+n);
  const shirt=part('smooth-shirt-torso').vertexStart;
  const arms=['l','r'].map(s=>part('continuous-sleeve-'+s).vertexStart);
  const V=()=>new T.Vector3(),v=V(),torso=bone('torso'),frame=new T.Matrix4();
  const sample=i=>m.getVertexPosition(i,v).applyMatrix4(frame);
  const update=(arg,time,dt)=>{a.update({x:0,z:0,yaw:0,visible:true,dt,time,...arg});root.updateMatrixWorld(true)};
  const reset=(pre={})=>{
    a.hide();a.setGear({cap:false,pack:false,shoes:true});a.setOutfit('day');
    for(let i=0;i<fps*2;i++)update(pre,(i+1)/fps,1/fps);
  };
  // Use the sculpted hand that is drawn, not the old hidden fingers.
  const hand=root.getObjectByName('owner-hands'),pads=[[],[],[],[],[]];
  const {skinIndex:si,skinWeight:sw}=hand.geometry.attributes;
  for(let i=0;i<si.count;i++){
    let b=0;
    for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
    const name=hand.skeleton.bones[si.getComponent(i,b)].name;
    const digit=/fseg-r-([0-3])/.exec(name);
    if(digit)pads[+digit[1]].push(i);
    if(/thumb-r-/.test(name))pads[4].push(i);
  }
  const local=new T.Matrix4(),tip=V();
  function holdGlass(t){
    const glass=root.getObjectByName('daily-glass');
    local.copy(glass.matrixWorld).invert().multiply(hand.matrixWorld);
    for(const [n,vertices] of pads.entries()){
      let gap=Infinity;
      for(const i of vertices){
        hand.getVertexPosition(i,tip).applyMatrix4(local);
        const {x,y,z}=tip;
        gap=Math.min(gap,Math.max(Math.hypot(x,z)-4.2-.04*y,Math.abs(y)-5));
      }
      // Include the sagitta of the 24-sided glass in the upper bound.
      assert.ok(gap>=-.55&&gap+.038<=(n===4?1.5:.8),'glass pad '+n+' at '+t+': '+gap);
    }
  }
  const fore=root.getObjectByName('real-forearms');
  const inv=new T.Matrix4(),toFore=new T.Matrix4(),forePos=fore?.geometry.attributes.position;
  // Cut a horizontal polygon through the 24 torso meridians at each skinned
  // forearm vertex. Only measure an enclosed point, to its nearest edge.
  const columns=Array.from({length:24},()=>Array.from({length:12},V));
  function intrusion(){
    let worst=0,minX=Infinity,maxX=-Infinity;
    for(let j=0;j<24;j++)for(let k=0;k<12;k++){
      const p=columns[j][k].copy(sample(shirt+j*21+k+2));
      minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
    }
    const point=V();
    for(let k=0;k<(real&&fore.visible?forePos.count:216);k++){
      if(real&&fore.visible)fore.getVertexPosition(k,point).applyMatrix4(toFore);
      else point.copy(sample(arms[Math.floor(k/108)]+20*18+k%108));
      const {x,y,z}=point;
      if(x<minX||x>maxX)continue;
      let n=0,depth=Infinity,x0,z0;
      for(let j=0;j<=24;j++){
        const col=columns[j%24];
        for(let r=1;r<12;r++){
          const a=col[r-1],b=col[r];
          if((a.y>y)===(b.y>y))continue;
          const f=(y-a.y)/(b.y-a.y),u=a.x+f*(b.x-a.x),w=a.z+f*(b.z-a.z);
          if(j&&x0!==undefined){
            if((x0>x)!==(u>x)&&z<z0+(w-z0)*(x-x0)/(u-x0))n++;
            const dx=u-x0,dz=w-z0;
            const t=Math.min(1,Math.max(0,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1)));
            depth=Math.min(depth,(x-x0-dx*t)**2+(z-z0-dz*t)**2);
          }
          x0=u;z0=w;break;
        }
        if(y<col[0].y||y>col[11].y){depth=0;break}
      }
      if(n%2&&Number.isFinite(depth)&&Math.sqrt(depth)*scale>worst){worst=Math.sqrt(depth)*scale}
    }
    return worst;
  }
  const scale=new T.Vector3().setFromMatrixScale(torso.matrixWorld).y;

  for(const [name,seconds,args,pre,setup] of extra({T,pose:makePose()})){
    if(!name.startsWith('auto/'))break;
    const id=name.slice(5);
    if(!process.env.ARM_SWEEP&&!windows[id])continue;
    reset(pre);setup?.(a);
    if(['bed','laundry','takein'].includes(id)){
      update(args(0,a),0,1/fps);
      await import('./life_chores_rig.js');
      await new Promise(resolve=>setImmediate(resolve));
    }
    let depth=0,peak=0,prev,jump=0,at=0,bend=0;
    const end=process.env.ARM_SWEEP?seconds:windows[id];
    for(let i=0;i<=end*fps;i++){
      const t=i/fps;update(args(t,a),t,1/fps);
      inv.copy(torso.matrixWorld).invert();frame.multiplyMatrices(inv,m.matrixWorld);
      if(real)toFore.multiplyMatrices(inv,fore.matrixWorld);
      const elbows=['lowerarml','lowerarmr'].map(k=>bone(k).getWorldPosition(V()));
      if(i)for(const k of [0,1]){
        const d=elbows[k].distanceTo(prev[k]);
        if(d>jump){jump=d;at=t}
      }
      prev=elbows;
      if(id==='phone'&&t>=3.8&&t<=6){
        const upper=bone('upperarml').getWorldPosition(V());
        const delta=elbows[0].clone().sub(upper);
        assert.ok(delta.y < -18 && Math.hypot(delta.x,delta.z)<19,'phone left elbow at '+t);
      }
      // Compare both cut edges after skinning, including the contact fold.
      if(i%6===0&&['phone','brush','coffee'].includes(id)){
        const body=Array.from({length:525},(_,j)=>sample(shirt+j).clone());
        for(const start of arms)for(let j=0;j<18;j++){
          const edge=sample(start+j);
          assert.ok(body.some(p=>p.distanceToSquared(edge)<1e-8),id+' open armhole at '+t);
        }
      }
      if(id==='coffee'||id==='drink'){
        for(const k of [0,1]){
          const palm=bone(k?'palmr':'palml'),axis=V().set(0,1,0).transformDirection(palm.matrixWorld);
          bend=Math.max(bend,axis.angleTo(palm.getWorldPosition(V()).sub(elbows[k]))*180/Math.PI);
        }
      }
      if(id==='drink'&&t>=1.4&&t<=14.2)holdGlass(t);
      const z=intrusion();
      if(z>depth){depth=z;peak=t}
    }
    if(process.env.ARM_SWEEP)console.log(figure,id,depth,peak,jump,at,bend);
    assert.ok(depth<=(id==='sleep'?3:1.5),id+' penetration '+depth+' cm at '+peak);
    assert.ok(jump<=2.5,id+' elbow '+jump+' cm at '+at);
    assert.ok(bend<60,id+' wrist '+bend+' degrees');
  }
});
