import {vehicleLenses} from './vehicle_signal.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// All parts in a prototype share one vertex-colour material. Local +Z faces the street.
export function streetPrototype(kind,painted){
  const parts=[];
  let setSignal;
  function put(g,color,x,y,z,angle=0){
    g.rotateZ(angle).translate(x,y,z);
    parts.push(painted(g,color));
  }
  const steel=0x586971,silver=0xc2cac4,white=0xfff8ea,red=0xcf3429,amber=0xf9b623,
    green=0x177257,wood=0x97633e,dark=0x26373c,orange=0xed7b13;
  const box=(c,x,y,z,w,h,d,a=0)=>put(new T.BoxGeometry(w,h,d),c,x,y,z,a);
  const pole=(c,x,z,r,h,y=0)=>put(new T.CylinderGeometry(r,r,h,8),c,x,y+h/2,z);
  const wheel=(c,x,y,z,r,t)=>put(new T.TorusGeometry(r,t,5,12),c,x,y,z);
  const ball=(c,x,y,z,r)=>put(new T.IcosahedronGeometry(r,0),c,x,y,z);
  const bar=(c,x,y,X,Y,z,r)=>box(c,(x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y),r,r,Math.atan2(Y-y,X-x));
  switch(kind){
    case 'street_lamp':
      pole(steel,0,0,.065,6.1,-.12);
      pole(dark,0,0,.145,.55,-.11);
      pole(silver,0,0,.082,.16,.55);
      box(steel,0,5.96,.59,.09,.095,1.3);
      box(steel,0,5.96,1.45,.38,.14,.72);
      box(white,0,5.88,1.45,.31,.045,.63);
      break;
    case 'fire_hydrant':
      pole(dark,0,0,.18,.09,-.03);
      pole(red,0,0,.112,.64);
      pole(red,0,0,.153,.067,.09);
      pole(amber,0,0,.155,.074,.57);
      put(new T.SphereGeometry(.137,8,4,0,Math.PI*2,0,Math.PI/2),red,0,.64,0);
      pole(amber,0,0,.049,.08,.75);
      for(const s of [-1,1]){
        put(new T.CylinderGeometry(.076,.076,.13,8),red,s*.16,.43,0,Math.PI/2);
        put(new T.CylinderGeometry(.087,.087,.043,8),amber,s*.225,.43,0,Math.PI/2);
      }
      break;
    case 'vehicle_signal':
    case 'traffic_signals':
      pole(steel,0,0,.086,4.65,-.15);
      for(let i=0;i<6;i++)pole(i%2?dark:amber,0,0,.094,.17,.17*i);
      box(steel,.69,4.4,0,1.42,.11,.11);
      box(dark,1.35,4.31,0,1.32,.55,.32);
      if(kind==='vehicle_signal')setSignal=vehicleLenses(T,put,parts);
      for(let i=0;i<3;i++){
        const x=.94+.41*i;
        if(!setSignal)put(new T.CylinderGeometry(.155,.155,.04,12).rotateX(Math.PI/2),[0xfa3b25,0x79572b,0x1b5746][i],x,4.31,.17);
        box(dark,x,4.5,.22,.34,.04,.24);
      }
      if(kind==='vehicle_signal')break;
      box(dark,0,2.23,.12,.32,.59,.19);ball(0xd62c27,0,2.36,.23,.1);
      break;
    case 'bus_stop':
      pole(steel,0,0,.05,2.88,-.13);pole(dark,0,0,.15,.15,-.06);
      box(0x13685b,0,2.55,0,.74,.54,.095);
      box(white,0,1.66,0,.5,.93,.09);
      for(let i=0;i<6;i++)box(i%2?steel:green,0,1.99-i*.126,.05,.41,.041,.015);
      break;
    case 'tree':
      pole(wood,0,0,.155,3.65,-.23);
      for(const s of [-1,1]){
        bar(wood,0,2,s*.84,3.05,0,.15);
        ball(s>0?0x4d884e:0x629347,s*.8,3.75,.05,1.4);
      }
      ball(0x54894a,0,4.86,0,1.65);
      break;
    case 'bicycle_rental':
    case 'bicycle_parking':
      for(let i=-2;i<=2;i++){
        const z=i*.72;
        box(silver,-.46,.35,z,.17,.81,.19);
        box(orange,-.46,.75,z,.19,.14,.21);
        if(i===1||kind==='bicycle_parking')continue;
        for(const s of [-1,1]){
          wheel(dark,s*.51,.32,z,.3,.033);
          wheel(silver,s*.51,.32,z,.25,.012);
          bar(orange,s*.51,.32,s*.27,.75,z,.048);
          bar(orange,s*.51,.32,0,.46,z,.052);
        }
        bar(orange,-.27,.75,.12,.49,z,.054);
        box(dark,.25,.83,z,.24,.075,.13);
        box(steel,-.34,.91,z,.05,.31,.05);
        box(dark,-.34,1.05,z,.06,.05,.46);
        box(amber,-.56,.83,z,.28,.19,.32);
      }
      break;
    case 'bench':
      for(const s of [-1,1])box(steel,s*.63,.21,0,.08,.54,.45);
      for(let i=0;i<4;i++)box(wood,0,.49,.18-i*.12,1.65,.065,.102);
      for(let i=0;i<2;i++)box(wood,0,.69+i*.17,-.22,1.65,.14,.07);
      break;
    case 'shelter':
      for(const x of [-1.35,1.35])for(const z of [-.75,.75])pole(steel,x,z,.071,2.7,-.26);
      box(green,0,2.44,0,3.25,.16,2.05);
      box(white,0,2.32,0,3.04,.09,1.9);
      break;
    case 'drinking_water':
      pole(steel,0,0,.18,.9,-.08);pole(silver,0,0,.29,.12,.82);
      pole(0x4395ae,0,0,.22,.02,.94);pole(silver,0,-.17,.032,.18,.95);
      box(silver,0,1.1,-.12,.06,.06,.17);
      break;
    case 'toilets':
      box(0xe5d9bd,0,1.21,0,3.7,3.17,2.75);
      box(0x42685b,0,2.88,0,4.13,.23,3.15);
      for(const s of [-1,1]){
        box(steel,s*.93,1.04,1.388,.96,2.14,.08);
        box(s>0?0xba505d:0x30659a,s*.93,1.55,1.44,.3,.38,.03);
      }
      // Plinth, tile courses, high louvred windows on the three blank sides and a capped roof edge.
      box(0x8f8672,0,-.08,0,3.78,.5,2.83);
      for(const y of [.62,1.22,1.82])box(0xcdbf9f,0,y,0,3.712,.022,2.762);
      for(const x of [-.9,.9]){
        box(white,x,2.12,-1.385,.9,.52,.03);box(0x567784,x,2.12,-1.4,.8,.42,.03);
        for(const y of [2.02,2.22])box(white,x,y,-1.418,.8,.035,.02);
        box(white,x*2.06,2.12,0,.03,.52,.9);box(0x567784,x*2.075,2.12,0,.03,.42,.8);
        for(const y of [2.02,2.22])box(white,x*2.092,y,0,.02,.035,.8);
      }
      box(0x2f4f44,0,3.03,0,4.2,.07,3.22);box(0x8d958c,0,3.1,0,3.5,.09,2.6);
      break;
    case 'information':
      for(const s of [-1,1])box(wood,s*.82,1,0,.115,2.55,.12);
      box(wood,0,1.53,0,1.8,1.25,.11);
      box(0x245440,0,2.24,0,2,.12,.51);
      break;
    case 'trailhead':
    case 'summit_board':
      box(0x66402a,0,1.55,0,.18,3.5,.18);
      box(wood,0,2.81,0,1.83,.51,.135);
      box(green,.13,2.22,0,1.24,.29,.12);
      box(white,0,2.22,.07,.63,.045,.02);
      for(const s of [-1,1])bar(white,.30,2.22,.17,2.22+s*.081,.07,.04);
      box(wood,0,3.28,0,.29,.11,.29);
      break;
    case 'defibrillator':
      pole(silver,0,0,.055,1.38,-.1);
      box(red,0,1.43,0,.55,.69,.25);box(white,0,1.31,.13,.42,.36,.04);
      box(red,0,1.32,.16,.21,.058,.02);box(red,0,1.32,.16,.058,.21,.02);
      break;
    case 'gate':
      for(const s of [-1,1])pole(amber,s*1.17,0,.085,1.16,-.15);
      box(red,0,.92,0,2.36,.13,.09);
      for(let i=-3;i<=3;i++)box(white,i*.33,.92,0,.16,.135,.096);
      break;
    case 'parcel_locker':
    case 'charging_station':
      box(steel,0,.92,0,1.36,1.92,.63);
      for(let i=0;i<3;i++)for(let j=0;j<4;j++)box(amber,(i-1)*.44,.28+j*.44,.32,.415,.413,.05);
      break;
    default:return null;
  }
  const geometry=mergeGeometries(parts);
  if(setSignal){
    geometry.userData.setSignal=phase=>setSignal(geometry.attributes.color,phase);
    geometry.userData.setSignal('red');
  }
  return geometry;
}

// One atlas and one mesh for shop fascia, stop names and trail signage.
function signs(scene,panels,world){
  if(!panels.length)return;
  const cv=document.createElement('canvas'),cols=8,rows=Math.ceil(panels.length/cols);
  cv.width=cols*256;cv.height=rows*64;
  const g=cv.getContext('2d'),positions=[],uv=[],index=[];
  panels.forEach(({p,y,face,width,height,text,color,map,shop},i)=>{
    const x=i%cols*256,z=Math.floor(i/cols)*64;
    g.save();g.translate(x,z);
    g.fillStyle=color;g.fillRect(0,0,256,64);
    g.fillStyle='#fffae8';g.fillRect(4,4,248,2);g.fillRect(4,58,248,2);
    if(shop){
      // Painted sun and paired wave strokes on the shared sign atlas.
      g.fillStyle='#ffe3a0';g.beginPath();g.arc(29,27,10,0,2*Math.PI);g.fill();
      g.strokeStyle='#fff7d8';g.lineWidth=2;
      for(const h of [40,46]){
        g.beginPath();g.moveTo(10,h);g.quadraticCurveTo(23,h-6,32,h);g.lineTo(46,h-2);g.stroke();
      }
    }
    if(map){
      g.fillStyle='#e5e4bc';g.fillRect(6,18,244,39);
      g.fillStyle='#8cb182';
      for(let j=0;j<8;j++){g.beginPath();g.ellipse(20+j*31,36+9*Math.sin(j),15,7,0,0,7);g.fill();}
      g.save();g.beginPath();g.rect(6,18,244,39);g.clip();
      for(const r of world.routes){
        g.beginPath();g.strokeStyle=r.color;g.lineWidth=1.6;
        r.p.forEach(([X,Z],j)=>{
          const x=128+(X-p[0])*.38,y=38+(Z-p[1])*.15;
          if(j)g.lineTo(x,y);else g.moveTo(x,y);
        });
        g.stroke();
      }
      g.fillStyle='#b83422';g.beginPath();g.arc(128,38,3,0,7);g.fill();g.restore();
    }
    g.font='bold '+(map?11:34)+'px "PingFang TC",sans-serif';
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fffcef';
    const label=Array.from(text.trim()).slice(0,12).join('');
    g.fillText(label,shop?147:128,map?12:33,shop?185:234);g.restore();
    const [nx,nz]=face;
    for(const [s,h] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      positions.push(p[0]+nz*s*width/2,y+h*height/2,p[1]-nx*s*width/2);
      uv.push((x+(s<0?2:254))/cv.width,1-(z+(h<0?62:2))/cv.height);
    }
    const k=i*4;index.push(k,k+1,k+2,k,k+2,k+3);
  });
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);
  const obj=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex}));
  obj.name='Street signs';scene.add(obj);
}

export function streetscape(world,scene,painted,ground,floorAt,beam,nearest,paintShops=false){
  const {points,lines,derived}=world.details;
  const groups=new Map(),panels=[];
  const names=new Map(points.map(o=>[o.id,o]));
  const palette=['#8b3526','#174f65','#734566','#236150','#a94726','#3c4a74'];
  for(const o of [...points,...derived]){
    const kind=o.class.split('=').at(-1),p=o.placement||o.p;
    const face=o.face;
    if(!face)continue;
    const y=floorAt(...p);
    if(kind==='storefront'){
      const ref=names.get(o.ref);
      if(!paintShops||!/^shop=|^amenity=(restaurant|cafe|fast_food|bakery)$/.test(ref?.class??'')){
        const color=ref?.class==='amenity=bank'?'#126447':palette[(ref?.osm_id??0)%palette.length];
        panels.push({p,y:y+2.8+o.level*.94,face,width:o.width,height:.78,text:o.name,color});
        continue;
      }
      // Project a striped awning and slim frame from each mapped shop face.
      const pt=(side,d,h)=>[p[0]+face[0]*d+face[1]*side,y+h,p[1]+face[1]*d-face[0]*side];
      if(!o.level){
        const w=o.width/2;
        for(let j=0;j<10;j++){
          const x=w*(j/5-.9);
          beam(pt(x,0,2.37),pt(x,.86,2.21),w/5,.08,j%2?0x28605a:0xf7e1ba);
        }
        beam(pt(-w,.84,2.21),pt(w,.84,2.21),.06,.16,0x245957);
        beam(pt(-w,.04,2.15),pt(w,.04,2.15),.06,2.1,0x36535a);
        beam(pt(-w,.08,.2),pt(w,.08,.2),.32,.64,0x766456);
        beam(pt(-w,.08,.24),pt(w,.08,.24),.42,.055,0xcabba2);
        for(const x of [-w*.5,w*.5]){
          beam(pt(x-.37,.1,1.58),pt(x+.37,.1,1.58),.055,.52,0xf1d7a3);
          for(const h of [1.44,1.31,1.18])beam(pt(x-.25,.14,h),pt(x+.25,.14,h),.04,.037,0x8f5b42);
        }
        for(const x of [-w,0,w])beam(pt(x-.045,.09,2.2),pt(x+.045,.09,2.2),.09,2.2,0xbcb196);
      }

      const slot=Math.abs(Math.round(p[0]*17+p[1]*7))%palette.length;
      const color=palette[slot];
      const title=ref.class==='shop=beauty'?'晴光髮藝':ref.class.startsWith('shop=')?'湖畔小舖':
        ['日光小館','水岸茶屋','湖畔食堂'][slot%3];
      panels.push({p,y:y+2.8+o.level*.94,face,width:o.width,height:.78,text:title,color,shop:true});
      continue;
    }

    // At the park junction the mapped vehicle signal arm points over the
    // footpath. Put the arm over the carriageway, retaining the mapped post.
    const roadFacing=paintShops&&kind==='traffic_signals'&&Math.hypot(p[0]-278.852,p[1]+500.071)<.2;
    const model=roadFacing?'vehicle_signal':kind;
    if(!groups.has(model))groups.set(model,[]);
    groups.get(model).push({p,y,face:roadFacing?[-face[0],-face[1]]:face});
    const panel=(text,dy,dz,width,height,color,map=false)=>{
      if(!text)return;
      panels.push({p:[p[0]+face[0]*dz,p[1]+face[1]*dz],y:y+dy,face,width,height,text,color,map});
    };
    if(kind==='bus_stop')panel(o.name||'公車站',2.55,.061,.72,.24,'#0e6757');
    if(kind==='trailhead'||kind==='summit_board')panel(o.name||'登山口',2.81,.103,1.78,.46,'#285436');
    if(kind==='information')panel(o.name||'步道導覽',1.53,.08,1.57,1.09,'#325340',true);
    if(kind==='defibrillator')panel('AED',1.62,.145,.49,.18,'#be3028');
    if(kind==='toilets')panel('公共廁所 WC',2.44,1.39,1.7,.43,'#254e64');
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  for(const [kind,list] of groups){
    const geo=streetPrototype(kind,painted);
    if(!geo)continue;
    const instances=new T.InstancedMesh(geo,mat,list.length);
    instances.name=kind;
    list.forEach(({p,y,face},i)=>{
      instances.setMatrixAt(i,new T.Matrix4().makeRotationY(Math.atan2(...face)).setPosition(p[0],y,p[1]));
    });
    instances.computeBoundingSphere();scene.add(instances);
  }
  signs(scene,panels,world);

  // Split barriers at the walk corridor, so mapped lines never close a trail.
  const paths=world.routes.flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
  for(const line of lines){
    for(let i=1;i<line.p.length;i++){
      const a=line.p[i-1],b=line.p[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const len=Math.hypot(dx,dz),n=Math.ceil(len/1.4);
      const at=(t,rise)=>{
        const x=a[0]+dx*t,z=a[1]+dz*t;
        return [x,ground(x,z)+rise,z];
      };
      for(let k=0;k<n;k++){
        const t=k/n,u=(k+1)/n,[x,,z]=at((t+u)/2,0);
        if(paths.some(([p,q])=>x>Math.min(p[0],q[0])-2&&x<Math.max(p[0],q[0])+2&&
          z>Math.min(p[1],q[1])-2&&z<Math.max(p[1],q[1])+2&&nearest(x,z,p,q)[0]<1.5))continue;
        if(line.class==='wall'){
          beam(at(t,1.55),at(u,1.55),.28,1.87,0xb0a99b);
          beam(at(t,1.66),at(u,1.66),.34,.12,0x787871);
        }else{
          const color=line.class==='gate'?0x9e4031:0x46605a;
          beam(at(t,1.39),at(t+.08/len,1.39),.085,1.6,color);
          for(const rise of [.34,.85,1.32])beam(at(t,rise),at(u,rise),.049,.058,color);
        }
      }
    }
  }
}
