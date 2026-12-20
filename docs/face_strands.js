// Each ribbon runs from a buried root to a tapered tip. Both rows share the
// underlying scalp pigment (especially the silver fade). The outer row lifts
// away from the crown, the inner row fills the valleys between those tufts.
export function hairCards(T, scalp, pigment, detailed, emit) {
  const count=detailed ? 42 : 9;
  const normal=new T.Vector3();
  for(let k=0;k<count;k++){
    const outer=k<10;
    const angle=outer ? -.88+.18*k : (k-10)*Math.PI/16;
    const start=outer ? .075 : .21+.085*Math.sin(k*2.3);
    // Stop short of the silver transition. Interpolating dark and white
    // across a triangle here would leave a bright streak on the temple.
    const temple=T.MathUtils.smoothstep(Math.abs(Math.sin(angle)),.55,.83);
    const end=(outer ? .87+.06*Math.sin(5.1*k) : .70+.08*Math.sin(k*1.8))-.25*temple;
    const vertices=[], normals=[], colors=[], indices=[];
    for(let i=0;i<=5;i++){
      const t=i/5, u=start+(end-start)*t;
      const fan=i===5 ? 0 : Math.sin(Math.PI*t);
      const az=angle+(1-t)**2*(outer ? .98 : .40)+.035*fan*Math.sin(7*k);
      const halfWidth=(outer ? .139 : .118)*fan*(1.37-.75*t);
      const lift=((outer ? .055 : .042)+.005*Math.sin(k*3.9))*fan-.013-.018*(1-t)**3;
      for(const side of [-1,1]){
        const a=az+side*halfWidth;
        const [x,y,z]=scalp(a,u,lift);
        vertices.push(x,y,z);
        normal.set(x,.64*(y-.07),z-.045).normalize();
        normals.push(normal.x,normal.y,normal.z);
        colors.push(...pigment(a,u));
      }
      const q=2*i;
      // A single triangle at each collapsed end.
      if(i>0 && i<5)indices.push(q,q+2,q+1);
      if(i<4)indices.push(q+1,q+2,q+3);
    }
    const g=new T.BufferGeometry();
    g.setIndex(indices);
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    emit(g,k,outer);
  }
}
