// Bedroom 1-7 wardrobe details, kept separate from the shared furniture builders.
export function makeR1WoodWardrobe(THREE, f, finish) {
  const g=new THREE.Group(), w=f.w, d=f.d, h=f.h;
  const mat=(color,opts={})=>new THREE.MeshLambertMaterial({color,...opts});
  const wood=mat('#b98243'), edge=mat('#d19a55'), silver=mat('#aeb4b8');
  const box=(sx,sy,sz,x,y,z,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;};
  box(w-4,h-8,2,0,5+(h-8)/2,d/2-1,wood); box(w,3,d,0,h-1.5,0,edge); box(w,5,d,0,2.5,0,silver);
  for(const x of [-w/2+1,w/2-1]) box(2,h-8,d,x,5+(h-8)/2,0,edge);
  box(2,h-8,d-2,-w/2+w*.45,5+(h-8)/2,-1,edge);   // divider stops at the back panel
  const shelfX=-w*.275,shelfW=w*.43;
  for(const y of [34,68,101,134,166]) box(shelfW,2,d-6,shelfX,y,0,edge);
  const linen=['#eee9df','#d9d4ca','#f5f2ec','#c9c3b8'];
  for(let i=0;i<4;i++){box(shelfW*.74,7,d*.64,shelfX,39+i*33,-2,mat(linen[i]));box(shelfW*.69,1,d*.58,shelfX,43+i*33,-2,mat('#b9b2a7'));}
  const openW=w*.55,openX=w*.225,rail=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,openW*.82,12),silver);
  rail.rotation.z=Math.PI/2;rail.position.set(openX,h-25,-d*.12);g.add(rail);
  const colors=['#202c43','#45515e','#e6e2d7','#9bb2c1','#d7dbe0','#f5f1e8','#313946','#b5c1c8','#657383','#ebe6dc','#263447'];
  for(let i=0;i<colors.length;i++){
    const x=openX-openW*.39+i*openW*.078,top=h-38-(i%3)*3, shirtH=90+(i%4)*11, hangerZ=-d*.12;
    const hook=new THREE.Mesh(new THREE.TorusGeometry(3.2,.65,6,12,Math.PI),silver);hook.position.set(x,top+8,hangerZ);g.add(hook);
    box(9,1.2,8,x,top+5,hangerZ,silver);box(7.2,shirtH,39,x,top-shirtH/2,hangerZ-2,i%3===0&&finish?finish?.('linen',colors[i]):mat(colors[i]));
    box(2,18,18,x-2.5,top-8,hangerZ-3,mat(i%2?'#c5ccd1':'#1c2636'));box(6.2,1,18,x,top-shirtH+2,hangerZ-3,mat(i%3?'#536172':'#d5d9da'));
  }
  const panelW=w*.43,px=-w*.285,pz=-d/2-2.4,panelH=h-8,third=panelH/3;
  const panel=finish?.('wood','#bf8241')??edge;
  box(panelW-.6,third,2,px,4+third/2,pz,panel);
  const glass=new THREE.Mesh(new THREE.BoxGeometry(panelW,third,1.3),finish?.('glass','#a1b8b5')??mat('#bed1cf',{transparent:true,opacity:.82}));glass.position.set(px,4+third*1.5,pz);g.add(glass);
  box(panelW-.6,third,2,px,4+third*2.5,pz,panel);
  for(const x of [px-panelW/2+1.5,px+panelW/2-1.5]) box(3,panelH,3.2,x,panelH/2+4,pz,silver);
  for(const y of [4+third,4+third*2]) box(panelW-.6,1.5,2.4,px,y,pz,silver);
  box(34,25,39,-w*.14,h+13,1,mat('#c5c9ca'));box(28,2,31,-w*.14,h+26,1,silver);
  for(const x of [-w*.14-10,-w*.14+10]) box(1.2,18,1.2,x,h+13,-19,mat('#e3e4e3'));
  box(63,15,34,w*.19,h+9,1,mat('#17191c'));box(38,8,28,w*.31,h+20,0,mat('#25282c'));
  // Storage on the open wardrobe's lower floor, resting on the base at y=5.
  box(27,25,25,15,17.5,-d*.12,mat('#b9a77e'));
  box(27,2,25,15,31,-d*.12,mat('#9d8962'));
  box(27,1.5,25,58,5.75,-d*.12,mat('#527da8'));
  box(27,23.5,24,58,18.25,-d*.12,mat('#527da8'));
  // A side mounted hook holds the towel clear of the wardrobe interior.
  box(3,2,8,w/2+1,133,-d*.18,silver);
  box(2,3,8,w/2+3.5,133,-d*.18,silver);
  box(2,30,15,w/2+4.5,116,-d*.18,mat('#eee9df'));
  for(let i=0;i<3;i++){const x=w/2-13+i*4,t=box(8,61-(i%2)*7,2,x,117,-d/2-4-i*.35,mat(['#e5dfd1','#f2eee4','#d6d0c5'][i]));t.rotation.z=(i-1)*.055;box(8,2,2,x,85,-d/2-5-i*.35,mat('#b8b2a9'));}
  g.name='bedroom-1-7-detailed-sliding-wardrobe';return g;
}
