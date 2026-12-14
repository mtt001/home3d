// Street-facing 1F retail reconstruction. All dimensions use surveyed plan cm.
export function buildStorefronts(THREE, parent, cx, cy) {
  const root = new THREE.Group();
  root.name = '1F street storefronts';
  parent.add(root);
  const batches = new Map();
  const mats = new Set();
  const foliage = new Map();
  const mat = (color, extra = {}) => {
    const m = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false, ...extra });
    m.userData.baseOpacity=extra.opacity ?? 0.4; mats.add(m); return m;
  };
  const stone = mat('#b9aaa4'), stoneLight = mat('#c7b8b1'), brown = mat('#55433d');
  const deepBrown = mat('#382f2d'), metal = mat('#adb4b5'), darkMetal = mat('#55585a');
  const glass = mat('#263b3d', { opacity: 0.24 }), glassDark = mat('#27302f', { opacity: 1 }), shutter = mat('#626166');
  const whiteTile = mat('#eeeae2'), planterRed = mat('#a83f32');
  const green = mat('#405d3f'), leafDark = mat('#1e5035'), leafMid = mat('#4d793c'), leafLight = mat('#94a849');
  const blue = mat('#17649a'), clinicBlue = mat('#1e78ad'), funDark = mat('#49382f');
  const cream = mat('#eee8da'), warmInterior = mat('#9d8064'), chairMat = mat('#e5e2d9');
  const box = (w,h,d,m,x,y,z,rotation=0) => {
    if (!(w>0&&h>0&&d>0)) return;
    const list=batches.get(m)||[]; const a=Array.isArray(rotation)?rotation:[0,0,rotation];
    list.push([w,h,d,x-cx,y,z-cy,a]); batches.set(m,list);
  };
  const plane = (w,h,m,x,y,z,ry=0) => {
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);
    mesh.position.set(x-cx,y,z-cy); mesh.rotation.y=ry; root.add(mesh); return mesh;
  };
  const leaf = (x,y,z,h,r,m,rotation=[0,0,0]) => {
    const items=foliage.get(m)||[]; items.push([x-cx,y,z-cy,h,r,rotation]); foliage.set(m,items);
  };
  const label = (text, bg, fg='#fff', sub='') => {
    const c=document.createElement('canvas'); c.width=1024; c.height=256;
    const g=c.getContext('2d'); g.fillStyle=bg; g.fillRect(0,0,c.width,c.height);
    g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
    g.font='bold 116px "Noto Sans CJK TC", "PingFang TC", sans-serif'; g.fillText(text,512,sub?104:130,960);
    if(sub){g.font='bold 38px sans-serif';g.fillText(sub,512,204,960);}
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4;
    return mat('#ffffff',{map:tex, side:THREE.DoubleSide});
  };
  const verticalLabel = (text, bg, fg='#fff') => {
    const c=document.createElement('canvas'); c.width=256; c.height=1024;
    const g=c.getContext('2d'); g.fillStyle=bg; g.fillRect(0,0,c.width,c.height);
    g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle'; g.font='bold 142px "Noto Sans CJK TC", "PingFang TC", sans-serif';
    [...text].forEach((ch,i)=>g.fillText(ch,128,190+i*300));
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4;
    return mat('#ffffff',{map:tex,side:THREE.DoubleSide});
  };
  const panel = (x1,x2,y0,y1,z,face,bg,fg,text,sub='') => {
    const w=x2-x1,h=y1-y0,mid=(x1+x2)/2;
    if(face==='west'){
      box(34,h+14,w+16,metal, -40,y0+h/2,mid);
      plane(w,h,label(text,bg,fg,sub),-58,y0+h/2,mid,-Math.PI/2);
    } else {
      box(w+16,h+14,34,metal,mid,y0+h/2,z-10);
      plane(w,h,label(text,bg,fg,sub),mid,y0+h/2,z+8,0);
    }
  };

  // Pale pink-grey granite slabs, dark-brown belt and deep pilaster bases.
  const westZ=[360,400,610,820,1030,1240,1450,1660,1745];
  for(let i=0;i<westZ.length-1;i++){
    const a=westZ[i],b=westZ[i+1];
    if(i%2===0) box(18,58,b-a-4,stoneLight,-12,-755,(a+b)/2);
  }
  for(const z of [400,625,850,1075,1300,1525,1714]){
    box(42,420,38,stone,-24,-810,z);
    box(48,104,48,brown,-28,-968,z);
    box(48,16,46,brown,-27,-715,z);
  }
  // Long ground-floor glazing with silver mullions and three recessed grey roller boxes.
  box(16,248,1300,glass,-18,-894,1057);
  for(const z of [430,610,790,970,1150,1330,1510,1690]) box(11,254,9,metal,-27,-891,z);
  box(30,16,1310,metal,-28,-768,1057);
  for(const [a,b] of [[400,850],[875,1325],[1350,1714]]){
    box(46,54,b-a,shutter,-28,-754,(a+b)/2);
    for(let yy=-778;yy<-733;yy+=7) box(48,2,b-a,darkMetal,-31,yy,(a+b)/2);
  }
  // One continuous west fascia: teal franchise panel, CHT mark, then open red field.
  {
    const c=document.createElement('canvas'); c.width=2048; c.height=128;
    const g=c.getContext('2d'); g.scale(1,.5); g.fillStyle='#cf352f'; g.fillRect(0,0,2048,256);
    g.fillStyle='#167f83'; g.fillRect(0,0,590,256);
    g.fillStyle='#fff'; g.textAlign='center'; g.textBaseline='middle';
    g.font='bold 54px "Noto Sans CJK TC", "PingFang TC", sans-serif';
    g.fillText('內湖麗湖加盟店',295,76); g.font='bold 48px sans-serif'; g.fillText('2633-5858',295,174);
    g.fillStyle='#fff'; g.fillRect(640,24,120,208);
    g.fillStyle='#168b8c'; g.beginPath(); g.arc(700,128,38,0,Math.PI*2); g.fill();
    g.strokeStyle='#fff'; g.lineWidth=8; g.beginPath(); g.arc(700,128,25,0,Math.PI*2); g.stroke();
    g.beginPath(); g.moveTo(675,128);g.lineTo(725,128);g.moveTo(700,103);g.lineTo(700,153);g.stroke();
    g.fillStyle='#fff';g.font='bold 56px "Noto Sans CJK TC", "PingFang TC", sans-serif';g.textAlign='left';g.fillText('中信房屋',787,128);
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4;
    const fascia=mat('#fff',{map:tex,side:THREE.DoubleSide});
    box(34,86,1330,metal,-40,-686,1057);
    plane(1320,72,fascia,-58,-686,1057,-Math.PI/2);
  }
  // The dance studio projects above the fascia, matching the high sign in the reference.
  panel(1450,1714,-458,-405,-42,'west','#f4f1e9','#354b49','京舞門','舞蹈工作室');
  // Deep glazing frames and an understated interior desk / chair rhythm.
  for(const z of [505,690,875,1060,1245,1430,1615]){
    box(7,242,5,deepBrown,-34,-891,z);
    box(4,4,134,metal,-37,-891,z);
  }
  for(const z of [560,825,1090,1355,1580]){
    box(110,5,60,warmInterior,40,-947.5,z);
    box(7,75,7,warmInterior,15,-982.5,z-20); box(7,75,7,warmInterior,65,-982.5,z-20);
    for(const dz of [-28,28]){
      box(36,5,34,chairMat,-4,-977.5,z+dz);
      for(const sx of [-15,7]) for(const sz of [-12,12]) box(4,45,4,deepBrown,-4+sx,-997.5,z+dz+sz);
      box(36,48,5,chairMat,-4,-953.5,z+dz+(dz>0?18:-18));
    }
  }
  box(12,214,1310,glassDark,116,-913,1057);
  box(180,4,1310,mat('#77766d'),60,-1018,1057);

  // White tiled raised planter, a continuous red trough row, and dense variegated sansevieria.
  box(78,35,1328,whiteTile,-48,-1047.5,1057);
  for(let z=397;z<=1718;z+=38) box(79,2,1.5,deepBrown,-48,-1047,z);
  for(let x=-82;x<=-14;x+=24) box(1.5,2,1328,deepBrown,x,-1047,1057);
  for(let z=407;z<1419;z+=92){
    box(32,21,83,planterRed,-45,-1019.5,z+41.5);
    for(let k=0;k<7;k++){
      const zz=z+8+k*10, hh=54+(k%3)*13;
      const rotation=[0,(k-3)*0.16,(k%2?0.16:-0.16)];
      leaf(-45,-1008+hh/2,zz,hh,7,k%3===0?leafLight:(k%2?leafMid:leafDark),rotation);
      if(k%2===0) leaf(-48,-1008+hh*.48,zz,hh*.82,2.2,leafLight,rotation);
    }
  }
  // Corner white round pots and taller, layered foliage at the turn.
  const potMat=mat('#f1eee7');
  const potParts=[];
  const cylinders=new THREE.CylinderGeometry(18,22,48,12);
  for(let i=0;i<4;i++){
    const z=1460+i*68; const p=new THREE.Mesh(cylinders,potMat); p.position.set(-57-cx,-1006,(z)-cy); root.add(p);
    for(let k=0;k<11;k++){
      const hh=100+(k%4)*18, angle=k*2.399;
      leaf(-57+Math.cos(angle)*13,-982+hh/2,z+Math.sin(angle)*13,hh,12,k%4===0?leafLight:(k%3===0?leafMid:leafDark),[.12,angle,Math.cos(angle)*.14]);
    }
  }

  // South elevation: retain the 0/668/1291/1971 bay divisions and visible door openings.
  const bays=[0,668,1291,1971,2536];
  for(const x of [0,668,1291,1971,2536]){
    box(42,420,38,stone,x,-810,1724);
    box(48,110,48,brown,x,-965,1730);
    box(38,420,24,stoneLight,x,-810,1744);
  }
  box(2536,30,48,stone,1268,-742,1727);
  box(2536,18,50,brown,1268,-718,1727);
  const shopSpecs=[
    {a:0,b:668,door:150,glass:'#344849'},
    {a:668,b:1291,door:142,glass:'#92aeb9'},
    {a:1291,b:1971,door:150,glass:'#a8b8b5'},
    {a:1971,b:2536,door:142,glass:'#98aea1'},
  ];
  for(const s of shopSpecs){
    const mid=(s.a+s.b)/2,dw=s.door;
    box(s.b-s.a-20,238,6,mat(s.glass,{opacity:.22}),mid,-894,1740);
    // Recess the interior floor and rear wall well behind the glazing and street-side planters.
    box(s.b-s.a-52,4,188,mat('#77766d'),mid,-1018,1638);
    box(s.b-s.a-58,214,8,glassDark,mid,-913,1540);
    // Warm ceiling strips and suspended fixtures read through the glazing without crossing it.
    box(s.b-s.a-42,5,188,mat('#77766d'),mid,-803.5,1638);
    box(s.b-s.a-42,3,4,mat('#d8dfcf'),mid,-799,1727);
    box(s.b-s.a-48,2,5,mat('#728381'),mid-18,-850,1726);
    for(const lampX of [mid-48,mid+48]){
      box(2,34,2,darkMetal,lampX,-817,1638);
      box(42,6,12,mat('#f1e5bb'),lampX,-838,1638);
    }
    const doorX=s.a+(s.b-s.a)*0.68;
    box(dw,218,8,glass,doorX,-903,1748);
    box(10,228,18,metal,doorX-dw/2,-903,1750); box(10,228,18,metal,doorX+dw/2,-903,1750);
    box(5,218,8,metal,doorX,-903,1754);
    box(s.b-s.a-18,16,22,metal,mid,-770,1742);
    // Tables and chairs stand on the interior floor, clear of the shop glass and door.
    const tableZ=1648, tableW=Math.min(150,s.b-s.a-120);
    box(tableW,5,58,warmInterior,mid,-947.5,tableZ);
    for(const x of [mid-tableW/2+12,mid+tableW/2-12]) for(const z of [tableZ-20,tableZ+20])
      box(5,75,5,deepBrown,x,-982.5,z);
    for(const z of [1603,1693]) for(const x of [mid-54,mid+54]){
      for(const dx of [-16,16]) for(const dz of [-14,14]) box(4,45,4,deepBrown,x+dx,-997.5,z+dz);
      box(42,5,40,chairMat,x,-977.5,z);
      box(42,52,5,chairMat,x,-951.5,z+(z>tableZ?21:-21));
    }
  }
  // Shop sign band follows each measured frontage bay.
  panel(22,648,-700,-632,1774,'south','#c93632','#fff','中信房屋','CHINATRUST REAL ESTATE');
  panel(685,1274,-700,-632,1774,'south','#17669b','#fff','麗康診所','LE KANG CLINIC');
  panel(1990,2518,-700,-632,1774,'south','#405d3f','#fff','');
  // The Fun identity is a round dark-brown plaque; the adjacent fascia is intentionally blank.
  box(646,68,34,mat('#eee8dc'),1631,-666,1754);
  // Blue clinic projecting vertical sign at its west bay edge, clear of the 2F window band.
  box(56,128,28,clinicBlue,660,-684,1784);
  plane(54,122,verticalLabel('麗康','#1e78ad','#fff'),660,-684,1800,0);

  // One-piece canopy-like roller covers and fine pilaster belt course; no fixtures cross into 2F.
  for(const [a,b] of [[10,657],[676,1283],[1299,1963],[1979,2526]]){
    box(b-a,45,42,shutter,(a+b)/2,-752,1749);
    for(let yy=-770;yy<-731;yy+=6) box(b-a,2,45,darkMetal,(a+b)/2,yy,1772);
  }
  // Fun's circular emblem faces the south street.
  const badgeMat=label('Fun','#49382f','#fff');
  const badge=new THREE.Mesh(new THREE.CircleGeometry(44,32),badgeMat); badge.position.set(1630-cx,-670,1801-cy); root.add(badge);
  box(102,8,20,cream,1630,-720,1782);

  // 2F security diamond grille at each west-facing window; retain the glazing behind it.
  for(const zc of [300,700,1110,1510]){
    const centerY=-441;
    for(let yy=-508;yy<=-374;yy+=22) box(3,3,148,metal,-19,yy,zc);
    for(let zz=-66;zz<=66;zz+=22){
      box(3,3,188,metal,-20,centerY,zc+zz,[Math.PI/4,0,0]);
      box(3,3,188,metal,-20,centerY,zc+zz,[-Math.PI/4,0,0]);
    }
  }
  // South window security mesh is inset and clipped to each actual glazing opening.
  for(const [a,b] of [[115,305],[465,655],[805,995],[1185,1375],[1565,1755],[1955,2145],[2255,2445]]){
    const center=(a+b)/2;
    for(let yy=-493;yy<=-389;yy+=20) box(2,2,b-a-18,metal,center,yy,1732);
    for(let xx=a+12;xx<b-12;xx+=20){box(2,112,2,metal,xx,-441,1732,[0,0,Math.PI/4]);box(2,112,2,metal,xx,-441,1732,[0,0,-Math.PI/4]);}
  }
  // Small pale granite joints continue the upper facade without crossing window glass.
  for(const x of [668,1291,1971]) box(28,298,30,stone,x,-451,1732);

  for(const [material,parts] of foliage){
    const mesh=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,3),material,parts.length);
    const dummy=new THREE.Object3D();
    parts.forEach(([x,y,z,h,r,a],i)=>{dummy.position.set(x,y,z);dummy.rotation.set(...a);dummy.scale.set(r,h,r);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true; root.add(mesh);
  }
  for(const [material,parts] of batches){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,parts.length);
    const dummy=new THREE.Object3D();
    parts.forEach(([w,h,d,x,y,z,a],i)=>{dummy.position.set(x,y,z);dummy.rotation.set(...a);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true; mesh.renderOrder=1; root.add(mesh);
  }
  let transparentState=true;
  const setTransparent=enabled=>{
    transparentState=!!enabled;
    for(const m of mats){
      const glazing=m.userData.baseOpacity<=0.24;
      const translucent=transparentState||glazing;
      m.transparent=translucent;
      m.opacity=transparentState||glazing?m.userData.baseOpacity:1;
      m.depthWrite=!translucent;
      m.needsUpdate=true;
    }
  };
  root.userData.setTransparent=setTransparent;
  root.userData.setExterior=enabled=>setTransparent(!enabled);
  return root;
}
