import * as clock from './world/layers/night_clock.js';
import * as dusk from './world/layers/dusk.js';
import * as cornerTex from './storefront_tex.js';
// Clip v = slope*u + intercept in the plane of each window (cm).
export function diamondBars(width,height,pitch=22){
  const bars=[];
  if(!(pitch>0 && width>0 && height>0 && Number.isFinite(width+height)))return bars;
  const limit=(width+height)/2;
  for(const slope of [-1,1])for(let b=Math.ceil(-limit/pitch)*pitch;b<limit;b+=pitch){
    const left=Math.max(-width/2,-height/2-slope*b);
    const right=Math.min(width/2,height/2-slope*b);
    if(right-left<1)continue;
    const u=(left+right)/2;
    bars.push([u,slope*u+b,(right-left)*Math.SQRT2,slope*Math.PI/4]);
  }
  return bars;
}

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
  // Keep frames and glazing unlit. Only the coloured faces and recessed
  // shop backings respond to the same closing schedule as adjoining shops.
  const lightboxes=new Map();
  const lightbox=(color,base=0)=>{
    const m=mat(color,{emissive:color,emissiveIntensity:base});
    lightboxes.set(m,[base,Math.min(1.55,.68/Math.max(.1,m.color.r,m.color.g,m.color.b))]);
    return m;
  };
  const stone = mat('#b9aaa4'), stoneLight = mat('#c7b8b1'), brown = mat('#55433d');
  const deepBrown = mat('#382f2d'), metal = mat('#adb4b5'), darkMetal = mat('#55585a');
  const texKit = cornerTex.createCornerTextures?.(THREE);
  const glass = cornerTex.patchGlass?.(mat('#263b3d', { opacity: 0.24 })) ?? mat('#263b3d', { opacity: 0.24 }), glassDark = mat('#27302f'), shutter = mat('#626166');
  const shutterSlat = mat('#8d8880');
  const whiteTile = cornerTex.patchTiled?.(mat('#eeeae2'), texKit, 60) ?? mat('#eeeae2'), planterRed = mat('#a83f32');
  const leafDark = mat('#1e5035'), leafMid = mat('#4d793c'), leafLight = mat('#94a849');
  // Arcade columns: square tile / stone pattern (shared lazy texture), own materials so the 2F belts stay untouched.
  const colStone = cornerTex.patchTiled?.(mat('#b9aaa4'), texKit, 96) ?? stone, colBase = cornerTex.patchTiled?.(mat('#55433d'), texKit, 60) ?? brown;
  const blue = mat('#17649a'), clinicBlue = lightbox('#1e78ad'), funDark = mat('#49382f');
  // Fit-out lighting seen through the glass (HOME3D-NIGHT-EYE-2): shared warm fixtures and a softly lit ceiling.
  const lampWarm = lightbox('#f1e5bb',0), ceilWarm = lightbox('#8a7d62',0), floorGrey = mat('#77766d');
  lightboxes.set(lampWarm,[0,1.1]); lightboxes.set(ceilWarm,[0,.34]);
  for(const [m,o] of [[lampWarm,.95],[ceilWarm,.6]]){m.userData.baseOpacity=o;m.opacity=o;}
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
  // Every shop gets one full-width lightbox fascia of the same height with a thin frame and slight depth;
  // the face glows a little so it reads as internally lit at dusk.
  const FASCIA_Y0=-702, FASCIA_Y1=-634;
  const frameMat=mat('#3a3633');
  const fascia = (a,b,face,at,bg) => {
    const lit=lightbox(bg,.22);
    const h=FASCIA_Y1-FASCIA_Y0, mid=(FASCIA_Y0+FASCIA_Y1)/2, w=b-a, c=(a+b)/2;
    if(face==='west'){
      box(26,h,w,lit,at,mid,c);
      box(30,3,w+4,frameMat,at,FASCIA_Y0-1.5,c); box(30,3,w+4,frameMat,at,FASCIA_Y1+1.5,c);
      for(const e of [a-2,b+2]) box(30,h+6,3,frameMat,at,mid,e);
    } else {
      box(w,h,26,lit,c,mid,at);
      box(w+4,3,30,frameMat,c,FASCIA_Y0-1.5,at); box(w+4,3,30,frameMat,c,FASCIA_Y1+1.5,at);
      for(const e of [a-2,b+2]) box(3,h+6,30,frameMat,e,mid,at);
    }
  };

  // ---- Shop-sign lettering (restored, owner photos). One small transparent canvas per sign, drawn
  // in plan centimetres at an undistorted scale; the canvas is also the emissive map so the
  // lettering stays readable and glows after dark. Canvases are built once per sign and shared.
  const FONT='"Noto Sans CJK TC", "PingFang TC", sans-serif';
  const signTexts=[]; let signCanvases=0, signBytes=0;
  const signMat=(tex,opaque)=>{
    const m=mat('#ffffff',{opacity:1,map:tex,emissive:'#ffffff',emissiveMap:tex,emissiveIntensity:.18,side:THREE.DoubleSide});
    if(!opaque) m.alphaTest=.02;
    return m;
  };
  // draw(g) works in plan cm with the origin at the sign's top-left corner.
  const sign = (w,h,ppc,texts,draw,place,opaque=false,panels=null) => {
    signTexts.push(...texts);
    if(typeof document==='undefined') return null;
    const c=document.createElement('canvas'); c.width=Math.round(w*ppc); c.height=Math.round(h*ppc);
    const g=c.getContext('2d'); if(!g) return null;
    g.scale(ppc,ppc); g.textAlign='center'; g.textBaseline='middle';
    // Panels with a face colour are baked opaque (alpha overlays turn solid when the shell goes opaque in exterior mode).
    const baked=panels?.filter(p=>p[2]);
    for(const [a,b,bg] of baked||[]){g.fillStyle=bg;g.fillRect(a,0,b-a,h);}
    if(baked?.length) cornerTex.lightboxFinish?.(g,baked,h,signCanvases+1);
    draw(g);
    if(panels&&!baked.length) cornerTex.lightboxFinish?.(g,panels,h,signCanvases+1);
    signCanvases++; signBytes+=Math.round(c.width*c.height*4*4/3);
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=globalThis.navigator?.maxTouchPoints>1?4:8;
    tex.minFilter=THREE.LinearMipmapLinearFilter;
    const m=signMat(tex,opaque), mesh=plane(w,h,m,...place);
    mesh.renderOrder=2;
    dusk.duskDrive?.(mesh,e=>{m.emissiveIntensity=.18+.62*e*(clock.signPower?.value??1);});
    return mesh;
  };
  const WHITE='#ffffff';
  // Lettering with a thin dark keyline (reads on any face colour) and optional letter spacing.
  const ink=(g,text,x,y,maxW,line='rgba(30,22,18,.45)',track=0)=>{
    const prev=g.textAlign;
    if(track&&g.fillText){
      const chars=[...text],size=parseFloat(String(g.font).match(/(\d+(?:\.\d+)?)px/)?.[1])||20,step=size*(1+track);
      const start=prev==='left'?x:x-step*(chars.length-1)/2;
      g.textAlign='center';
      chars.forEach((ch,i)=>{g.lineWidth=2;g.strokeStyle=line;g.strokeText?.(ch,start+i*step,y);g.fillText(ch,start+i*step,y);});
    }else{g.lineWidth=2;g.strokeStyle=line;g.strokeText?.(text,x,y,maxW);g.fillText(text,x,y,maxW);}
    g.textAlign=prev;
  };
  // Diffuser sheen for opaque faces only (a translucent overlay would glow through the emissive map).
  const sheen=(g,w,h)=>{
    const a=g.createLinearGradient?.(0,0,0,h); if(!a||!a.addColorStop) return;
    a.addColorStop(0,'rgba(255,255,255,.16)'); a.addColorStop(.35,'rgba(255,255,255,0)');
    a.addColorStop(.8,'rgba(0,0,0,0)'); a.addColorStop(1,'rgba(0,0,0,.16)');
    g.fillStyle=a; g.fillRect(0,0,w,h);
  };

  // Pale pink-grey granite slabs, dark-brown belt and deep pilaster bases.
  const westZ=[360,400,610,820,1030,1240,1450,1660,1745];
  for(let i=0;i<westZ.length-1;i++){
    const a=westZ[i],b=westZ[i+1];
    if(i%2===0) box(18,58,b-a-4,stoneLight,-12,-755,(a+b)/2);
  }
  for(const z of [400,625,850,1075,1300,1525,1714]){
    box(42,420,38,colStone,-24,-810,z);
    box(48,104,48,colBase,-28,-968,z);
    box(48,16,46,colBase,-27,-715,z);
  }
  // Long ground-floor glazing with silver mullions and three recessed grey roller boxes.
  box(16,248,1300,glass,-18,-894,1057);
  for(const z of [430,610,790,970,1150,1330,1510,1690]) box(11,254,9,metal,-27,-891,z);
  box(30,16,1310,metal,-28,-768,1057);
  for(const [a,b] of [[400,850],[875,1325],[1350,1714]]){
    box(46,54,b-a,shutter,-28,-754,(a+b)/2);
    for(let yy=-778;yy<-733;yy+=7) box(48,2,b-a,darkMetal,-31,yy,(a+b)/2);
  }
  // Colours from the owner's photos (old model): teal franchise bay, then the brand red.
  fascia(397,777,'west',-52,'#167f83');
  fascia(777,1717,'west',-52,'#cf352f');
  // West fascia lettering (z 397..1717 left to right): teal franchise bay, CHT mark, then 中信房屋.
  sign(1320,68,1.5,['內湖麗湖加盟店','2633-5858','中信房屋'],g=>{
    const X=z=>z-397;
    g.fillStyle=WHITE; g.font='bold 30px '+FONT; ink(g,'內湖麗湖加盟店',X(587),25,360,undefined,.06);
    g.font='bold 21px sans-serif'; ink(g,'2633-5858',X(587),52,360,undefined,.08);
    g.fillStyle=WHITE; g.fillRect(X(810),9,77,50);
    g.fillStyle='#168b8c'; g.beginPath(); g.arc(X(848),34,17,0,Math.PI*2); g.fill();
    g.strokeStyle=WHITE; g.lineWidth=3; g.beginPath(); g.arc(X(848),34,11,0,Math.PI*2); g.stroke();
    g.beginPath(); g.moveTo(X(837),34); g.lineTo(X(859),34); g.moveTo(X(848),23); g.lineTo(X(848),45); g.stroke();
    g.fillStyle=WHITE; g.font='bold 38px '+FONT; g.textAlign='left'; ink(g,'中信房屋',X(904),35,200,undefined,.08);
  },[-66.5,-668,1057,-Math.PI/2],false,[[0,380,'#167f83'],[380,1320,'#cf352f']]);
  // High cream sign above the fascia: 京舞門 舞蹈工作室.
  box(34,67,280,metal,-40,-431.5,1582);
  sign(264,53,3,['京舞門','舞蹈工作室'],g=>{
    g.fillStyle='#f4f1e9'; g.fillRect(0,0,264,53);
    sheen(g,264,53);
    g.strokeStyle='#354b49'; g.lineWidth=1.2; g.strokeRect(3,3,258,47);
    g.fillStyle='#354b49'; g.font='bold 27px '+FONT; ink(g,'京舞門',132,20,250,'rgba(244,241,233,0)',.2);
    g.font='bold 11px sans-serif'; ink(g,'舞蹈工作室',132,42,250,'rgba(244,241,233,0)',.4);
  },[-58,-431.5,1582,-Math.PI/2],true,[[0,264]]);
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
  box(180,4,1310,floorGrey,60,-1018,1057);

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
    box(42,420,38,colStone,x,-810,1724);
    box(48,110,48,colBase,x,-965,1730);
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
    box(s.b-s.a-52,4,188,floorGrey,mid,-1018,1638);
    box(s.b-s.a-58,214,8,glassDark,mid,-913,1540);
    // Warm ceiling strips and suspended fixtures read through the glazing without crossing it.
    box(s.b-s.a-42,5,188,ceilWarm,mid,-803.5,1638);
    box(s.b-s.a-42,3,4,mat('#d8dfcf'),mid,-799,1727);
    box(s.b-s.a-48,2,5,mat('#728381'),mid-18,-850,1726);
    for(const lampX of [mid-48,mid+48]){
      box(2,34,2,darkMetal,lampX,-817,1638);
      box(42,6,12,lampWarm,lampX,-838,1638);
      box(40,1.5,10,lampWarm,lampX,-834.5,1638);
    }
    // Back-wall shelving and a counter so the lit rear wall reads as a fitted shop, not a flat board.
    const shelfW=s.b-s.a-150;
    box(shelfW,160,22,warmInterior,mid,-938,1552);
    for(const sy of [-985,-945,-905,-865]){
      box(shelfW,3,26,cream,mid,sy,1550);
      for(let k=0;k<Math.floor(shelfW/46);k++)box(30,sy>-900?16:22,16,k%3===0?blue:k%3===1?planterRed:deepBrown,mid-shelfW/2+23+k*46,sy-(sy>-900?9:12),1548);
    }
    box(shelfW*.6,66,34,warmInterior,mid-shelfW*.18,-985,1598);
    box(shelfW*.6,3,38,cream,mid-shelfW*.18,-951,1598);
    const doorX=s.a+(s.b-s.a)*0.68;
    box(dw,218,8,glass,doorX,-903,1748);
    // Slim dark aluminium frame flush with the glass door (a 10 x 18 cm pale slab read as a floating post).
    box(5,226,9,darkMetal,doorX-dw/2,-903,1748); box(5,226,9,darkMetal,doorX+dw/2,-903,1748);
    box(dw,5,9,darkMetal,doorX,-796,1748);
    box(3,62,2.4,metal,doorX+dw/2-14,-890,1753.2);
    // Door furniture and plain stickers / posters (no lettering) on the inside face of the shop glass.
    box(9,24,2,darkMetal,doorX+dw/2-14,-846,1753.6); box(18,24,1,cream,doorX,-868,1752.7);
    for(const [f,pm,pw,ph,py] of [[.14,blue,38,54,-876],[.27,planterRed,26,36,-868],[.40,cream,30,44,-884]])
      box(pw,ph,1,pm,s.a+(s.b-s.a)*f,py,1735.5);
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
  // Soffit under the roller housings: recessed downlight plates (shared warm lamp material, no extra draw call).
  for(const [a,b] of [[10,657],[676,1283],[1299,1963],[1979,2526]]) for(let x=a+50;x<b-30;x+=90) box(14,1.2,14,lampWarm,x,-775.2,1749);
  for(const [a,b] of [[400,850],[875,1325],[1350,1714]]) for(let z=a+45;z<b-30;z+=90) box(14,1.2,14,lampWarm,-28,-781.8,z);
  // One closed bay under the last roll housing. Retain the glazing behind.
  // Roller shutter (HOME3D-FRONT-EYE-2): ribbed slats (light lip over a dark shadow line), a bottom rail with a
  // lock plate and handle, side guide channels and a little grime. One extra shared material (the slat face); the rest reuse existing ones.
  box(260,239,5,shutter,2122,-896,1760);
  for(let y=-1010,n=0;y<-777;y+=9,n++){
    box(260,3.2,2.4,n%7===3?metal:shutterSlat,2122,y+2,1763.2);
    box(260,1.6,1.2,darkMetal,2122,y-.6,1762.9);
  }
  box(264,7,9,darkMetal,2122,-1011.5,1765.2);
  box(22,3,3,metal,2122,-1011.5,1770.2);
  box(6,2,3,metal,2122-32,-1006.5,1771);
  for(const side of [-1,1]){
    const gx=2122+side*(130+4.5);
    box(9,239,10,darkMetal,gx,-896,1763);
    box(3,239,12,metal,gx-side*4.5+side*3,-896,1763.2);
  }
  // Grime: soot at the foot, drip streaks below the head box and beside the guides.
  box(258,14,.6,darkMetal,2122,-1007,1764.8);
  box(258,5,.6,darkMetal,2122,-996.5,1764.8);
  for(const [dx,h,w] of [[-112,46,3],[-64,78,2],[-16,34,4],[36,62,3],[86,40,3],[120,70,2]])
    box(w,h,.6,darkMetal,2122+dx,-777-h/2,1764.8);
  // Shop sign band: one continuous, aligned fascia per bay (same height, same frame).
  fascia(14,654,'south',1774,'#c93632');
  fascia(682,1285,'south',1774,'#17669b');
  fascia(1305,1957,'south',1774,'#eee8dc');
  // Estimated split of the east bay. Share one lettering plane across both lightboxes.
  fascia(1985,2250,'south',1774,'#f6f4ef');
  fascia(2257,2522,'south',1774,'#167f83');
  sign(530,68,3,['오늘뭐먹지','MAURA'],g=>{
    g.fillStyle='#2d2830';g.font='bold 34px sans-serif';
    ink(g,'오늘뭐먹지',129,35,228,'#302832');
    g.fillStyle=WHITE;g.font='32px serif';
    ink(g,'MAURA',401,35,230,undefined,.16);
  },[2253.5,-668,1788.5,0],false,[[0,261.5,'#f6f4ef'],[268.5,530,'#167f83']]);
  // South fascia lettering.
  sign(640,68,2,['中信房屋','CHINATRUST REAL ESTATE'],g=>{
    g.fillStyle=WHITE; g.font='bold 40px '+FONT; ink(g,'中信房屋',320,27,600,undefined,.18);
    g.font='bold 12px sans-serif'; ink(g,'CHINATRUST REAL ESTATE',320,57,600,undefined,.12);
  },[334,-668,1788.5,0],false,[[0,640,'#c93632']]);
  sign(603,68,2,['麗康診所','LE KANG CLINIC'],g=>{
    g.fillStyle=WHITE; g.font='bold 40px '+FONT; ink(g,'麗康診所',301,27,560,undefined,.18);
    g.font='bold 12px sans-serif'; ink(g,'LE KANG CLINIC',301,57,560,undefined,.12);
  },[983.5,-668,1788.5,0],false,[[0,603,'#17669b']]);
  // Vertical projecting signs at two bay edges, clear of the 2F window band.
  box(56,128,28,clinicBlue,660,-684,1784);
  sign(54,122,4,['麗康'],g=>{
    g.fillStyle=WHITE; g.font='bold 46px '+FONT; ink(g,'麗',27,35); ink(g,'康',27,87);
  },[660,-684,1798.5,0],false,[[0,54,'#1e78ad']]);

  // One-piece canopy-like roller covers and fine pilaster belt course; no fixtures cross into 2F.
  for(const [a,b] of [[10,657],[676,1283],[1299,1963],[1979,2526]]){
    box(b-a,45,42,shutter,(a+b)/2,-752,1749);
    for(let yy=-770;yy<-731;yy+=6) box(b-a,2,45,darkMetal,(a+b)/2,yy,1772);
  }
  // Fun: round dark-brown plaque on the cream bay.
  sign(60,60,4,['Fun'],g=>{
    g.fillStyle='#49382f'; g.beginPath(); g.arc(30,30,30,0,Math.PI*2); g.fill();
    g.strokeStyle='#d9cdb8'; g.lineWidth=1.6; g.beginPath(); g.arc(30,30,27,0,Math.PI*2); g.stroke();
    g.fillStyle=WHITE; g.font='bold 25px sans-serif'; ink(g,'Fun',30,31,46,'rgba(0,0,0,0)');
  },[1630,-668,1788.5,0]);
  // Fun plaque bracket (cream arm) as on the old photo-based model.
  box(102,8,20,cream,1630,-720,1782);
  // 2F aluminium transoms and diamond mesh. Local horizontal is +Z on the west.
  const west=diamondBars(308,152),south=diamondBars(188,162);
  for(const z of [300,700,1110,1510]){
    for(const [u,v,length,angle] of west)
      box(1.2,1.2,length,metal,-28,-441+v,z+u,[-angle,0,0]);
    for(const u of [-78,78])box(10,154,5,metal,-20,-441,z+u);
    box(9,5,310,metal,-20,-394,z);
  }
  const southCenters=[210,560,900,1280,1660,2050,2350];
  for(const x of southCenters){
    for(const [u,v,length,angle] of south)
      box(length,1.2,1.2,metal,x+u,-441+v,1741,angle);
    box(190,5,10,metal,x,-391,1734);
  }
  // Pink granite with ~1 cm joints. Cut the three middle courses back
  // to the jambs, keeping narrow offcuts free of relief studs.
  const studs=[];
  const pitch=2536/42;
  for(let row=0;row<5;row++){
    const y=-570+60*row;
    for(let i=0;i<42;i++){
      let a=i*pitch+.5,b=(i+1)*pitch-.5;
      if(row>0&&row<4)for(const x of southCenters){
        if(a>=x+106||b<=x-106)continue;
        if(a<x-106)b=x-106;
        else a=x+106;
      }
      if(b-a<1)continue;
      const x=(a+b)/2;
      box(b-a,59,14,stoneLight,x,y,1729);
      if(b-a>35)studs.push([x,y]);
    }
  }
  const relief=new THREE.InstancedMesh(
    new THREE.ConeGeometry(8,3,4,1,true,Math.PI/4),stone,studs.length);
  const matrix=new THREE.Matrix4().makeRotationX(Math.PI/2);
  studs.forEach(([x,y],i)=>relief.setMatrixAt(i,matrix.setPosition(x-cx,y,1737.5-cy)));
  root.add(relief);
  for(const y of [-608,-307]){
    box(2548,13,22,brown,1262,y,1736);
    box(22,13,1747,brown,-12,y,873.5);
  }
  // Narrow stone return and paired lightbox brackets, clear of the printed faces.
  box(31,296,4,stoneLight,-10,-450,1726,[0,-Math.PI/4,0]);
  for(const x of [84,421,756,1122,1460,1828,2174,2475]){
    box(5,5,53,darkMetal,x,-622,1746);
    box(5,24,5,darkMetal,x,-633,1770);
  }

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
    if(material===glassDark){
      material.emissive.setHex(0xffc783);
      lightboxes.set(material,[0,.42]);
    }
    if(lightboxes.has(material)){
      const [base,gain]=lightboxes.get(material);
      dusk.duskDrive?.(mesh,e=>{
        material.emissiveIntensity=base+gain*e*(clock.signPower?.value??1);
      });
    }
    mesh.instanceMatrix.needsUpdate=true; mesh.renderOrder=1; root.add(mesh);
  }
  // Arcade floor wear decal over the pavement strip (ambient occlusion at the column feet, scuffs). One draw call;
  // its 1024 x 128 texture is only painted when the strip is first drawn.
  if(texKit){
    const wm=new THREE.MeshLambertMaterial({color:'#ffffff',transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const wear=new THREE.Mesh(new THREE.PlaneGeometry(2536,61),wm);
    wear.rotation.x=-Math.PI/2; wear.position.set(1268-cx,-1032.4,1774.5-cy); wear.renderOrder=1; wear.name='arcade floor wear';
    let ready=false;
    wear.onBeforeRender=()=>{if(ready)return;ready=true;const t=texKit.floorWear?.();if(t){wm.map=t;wm.needsUpdate=true;}};
    root.add(wear);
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
  root.userData.cornerTex=texKit?.stats; root.userData.signTextureBytes=signBytes; root.userData.signTexts=signTexts; root.userData.signCanvases=signCanvases;
  root.userData.setTransparent=setTransparent;
  root.userData.setExterior=enabled=>setTransparent(!enabled);
  return root;
}
