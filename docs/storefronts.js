// Street-facing 1F retail reconstruction. All dimensions use surveyed plan cm.
export function buildStorefronts(THREE, parent, cx, cy) {
  const root = new THREE.Group();
  root.name = '1F street storefronts';
  parent.add(root);
  const batches = new Map();
  const mats = new Set();
  const mat = (color, extra = {}) => {
    const m = new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false, ...extra });
    mats.add(m); return m;
  };
  const stone = mat('#b9aaa4'), stoneLight = mat('#c7b8b1'), brown = mat('#55433d');
  const deepBrown = mat('#382f2d'), metal = mat('#adb4b5'), darkMetal = mat('#55585a');
  const glass = mat('#a6b7b5'), glassDark = mat('#465454'), shutter = mat('#626166');
  const whiteTile = mat('#eeeae2'), planterRed = mat('#a83f32');
  const green = mat('#405d3f'), leafDark = mat('#1e5035'), leafMid = mat('#4d793c'), leafLight = mat('#94a849');
  const blue = mat('#17649a'), clinicBlue = mat('#1e78ad'), funDark = mat('#49382f'), shopGreen = mat('#39804b');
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
      box(34,h+14,w+16,metal, -28,y0+h/2,mid);
      plane(w,h,label(text,bg,fg,sub),-46,y0+h/2,mid,-Math.PI/2);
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
  // West-side CHT Realty horizontal fascia, spelled in normal reading order.
  panel(410,1275,-724,-652,-42,'west','#cf352f','#fff','中信房屋','CHINATRUST REAL ESTATE');
  box(10,13,825,green,-49,-713,842);
  panel(1290,1695,-724,-652,-42,'west','#f4f1e9','#354b49','京舞門','舞蹈工作室');
  // Deep glazing frames and an understated interior desk / chair rhythm.
  for(const z of [505,690,875,1060,1245,1430,1615]){
    box(7,242,5,deepBrown,-34,-891,z);
    box(4,4,134,metal,-37,-891,z);
  }
  for(const z of [560,825,1090,1355,1580]){
    box(110,8,60,warmInterior,40,-922,z);
    box(7,58,7,warmInterior,15,-954,z-20); box(7,58,7,warmInterior,65,-954,z-20);
    for(const dz of [-28,28]){
      box(36,6,34,chairMat,-4,-956,z+dz);
      box(5,38,5,deepBrown,-18,-976,z+dz); box(5,38,5,deepBrown,18,-976,z+dz);
    }
  }

  // White tiled raised planter, a continuous red trough row, and dense variegated sansevieria.
  box(78,35,1328,whiteTile,-48,-1047.5,1057);
  for(let z=407;z<1710;z+=92){
    box(32,21,83,planterRed,-45,-1007,z+41.5);
    for(let k=0;k<7;k++){
      const zz=z+8+k*10, hh=54+(k%3)*13;
      box(3,hh,5,k%3===0?leafLight:(k%2?leafMid:leafDark),-45,-996+hh/2,zz,[0,(k-3)*0.09,(k%2?0.13:-0.12)]);
      if(k%2===0) box(2,hh-8,2,leafLight,-47,-996+hh/2,zz,[0,(k-3)*0.09,(k%2?0.13:-0.12)]);
    }
  }
  // Corner white round pots and taller, layered foliage at the turn.
  const potMat=mat('#f1eee7');
  const potParts=[];
  const cylinders=new THREE.CylinderGeometry(18,22,48,12);
  for(let i=0;i<5;i++){
    const z=1688+i*36; const p=new THREE.Mesh(cylinders,potMat); p.position.set(-88-cx,-996,(z)-cy); root.add(p);
    for(let k=0;k<11;k++){
      const hh=100+(k%4)*18, angle=k*2.399;
      box(5,hh,8,k%4===0?leafLight:(k%3===0?leafMid:leafDark),-88+Math.cos(angle)*13,-972+hh/2,z+Math.sin(angle)*13,[0,angle,Math.cos(angle)*0.17]);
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
    {a:0,b:668,door:150,glass:'#82918b'},
    {a:668,b:1291,door:142,glass:'#92aeb9'},
    {a:1291,b:1971,door:150,glass:'#a8b8b5'},
    {a:1971,b:2536,door:142,glass:'#98aea1'},
  ];
  for(const s of shopSpecs){
    const mid=(s.a+s.b)/2,dw=s.door;
    box(s.b-s.a-20,238,6,mat(s.glass),mid,-894,1740);
    const doorX=s.a+(s.b-s.a)*0.68;
    box(dw,218,8,glass,doorX,-903,1748);
    box(10,228,18,metal,doorX-dw/2,-903,1750); box(10,228,18,metal,doorX+dw/2,-903,1750);
    box(5,218,8,metal,doorX,-903,1754);
    box(s.b-s.a-18,16,22,metal,mid,-770,1742);
    // interior counter and small tables are visible through the storefront glazing.
    box(Math.min(180,s.b-s.a-100),10,64,warmInterior,mid,-944,1694);
    for(const x of [mid-95,mid+95]) if(x>s.a+28&&x<s.b-28){box(4,72,4,deepBrown,x,-980,1687);box(46,6,42,chairMat,x,-943,1687);}
  }
  // Shop sign band follows each measured frontage bay.
  panel(22,648,-700,-632,1774,'south','#c93632','#fff','中信房屋','CHINATRUST REAL ESTATE');
  panel(685,1274,-700,-632,1774,'south','#17669b','#fff','麗康診所','LE KANG CLINIC');
  panel(1308,1954,-700,-632,1774,'south','#eee8dc','#45382f','Fun','','');
  panel(1988,2518,-700,-632,1774,'south','#3c874c','#fff','綠色生活','','');
  // Blue clinic projecting vertical sign at its west bay edge, clear of the 2F window band.
  box(56,128,28,clinicBlue,660,-684,1784);
  plane(54,122,verticalLabel('麗康','#1e78ad','#fff'),660,-684,1800,0);

  // One-piece canopy-like roller covers and fine pilaster belt course; no fixtures cross into 2F.
  for(const [a,b] of [[10,657],[676,1283],[1299,1963],[1979,2526]]){
    box(b-a,45,42,shutter,(a+b)/2,-752,1749);
    for(let yy=-770;yy<-731;yy+=6) box(b-a,2,45,darkMetal,(a+b)/2,yy,1772);
  }
  // Fun's circular emblem faces the south street.
  const badgeMat=label('Fun','#6c4539','#fff');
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
  // South-facing upper lattice panels and continuous granite frame over the four shop bays.
  for(const x of [170,330,500,820,1000,1170,1430,1620,1815,2110,2310,2470]){
    for(let yy=-506;yy<=-374;yy+=22) box(3,3,148,metal,x,yy,1736);
    for(let dx=-66;dx<=66;dx+=22){
      box(3,142,3,metal,x+dx,-441,1737,[0,0,Math.PI/4]);
      box(3,142,3,metal,x+dx,-441,1737,[0,0,-Math.PI/4]);
    }
  }
  // Small pale granite joints continue the upper facade without crossing window glass.
  for(const x of [668,1291,1971]) box(28,298,30,stone,x,-451,1732);

  for(const [material,parts] of batches){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,parts.length);
    const dummy=new THREE.Object3D();
    parts.forEach(([w,h,d,x,y,z,a],i)=>{dummy.position.set(x,y,z);dummy.rotation.set(...a);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true; mesh.renderOrder=1; root.add(mesh);
  }
  let transparentState=true;
  const setTransparent=enabled=>{
    transparentState=!!enabled;
    for(const m of mats){m.transparent=transparentState;m.opacity=transparentState?0.4:1;m.depthWrite=!transparentState;m.needsUpdate=true;}
  };
  root.userData.setTransparent=setTransparent;
  root.userData.setExterior=enabled=>setTransparent(!enabled);
  return root;
}
