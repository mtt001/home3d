const ga=(x,w)=>Math.exp(-x*x/(w*w));
const sm=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
const B={width:[[-.45,.90],[-.32,.875],[-.15,.915],[.05,.95],[.3,.95],[.6,.96]],eyeX:.176,eyeY:.127,eyeW:.12,eyeH:.24,tilt:.004,nose:.13,chinDown:.018,chinOut:.022,under:.03,hollow:.010,bone:.008,crown:.035,back:.03,smile:.18,brow:.6,grey:.8,ears:.02};
const C={...B,width:[[-.45,.95],[-.36,.90],[-.24,.885],[-.10,.90],[.05,.935],[.3,.935],[.6,.95]],eyeW:.15,eyeH:.30,tilt:.006,nose:.18,chinDown:.035,chinOut:.040,under:.05,hollow:.022,bone:.014,crown:.075,back:.05,smile:.24,brow:.8,grey:1,ears:.035};

export function createSculpt(choice='B'){
const P={B,C}[choice];
if(!P)throw Error('Choose B or C');
const curve=y=>{const width=P.width;if(y<=width[0][0])return width[0][1];for(let i=1;i<width.length;i++)if(y<=width[i][0]){
  const [a,p]=width[i-1],[b,q]=width[i];return p+(q-p)*sm(a,b,y);
}return width.at(-1)[1]};
// Coordinates and operation order match heads/lab.js.
return function sculptPoint(X,Y,Z){
  let x=X*curve(Y),y=Y,z=Z;
  const a=Math.abs(X),front=sm(0,.25,Z);
  for(const s of [-1,1]){
    const dx=X-s*P.eyeX,dy=Y-P.eyeY,k=Math.exp(-dx*dx/(.115*.115)-dy*dy/(.075*.075))*front;
    x+=dx*k*P.eyeW;y+=dy*k*P.eyeH;y+=k*P.tilt*(s*dx)/.1;
  }
  x-=X*P.nose*ga(X,.12)*ga(Y+.05,.13)*sm(.22,.38,Z);
  const chin=sm(-.24,-.42,Y);
  y-=P.chinDown*chin*sm(-.3,.2,Z);z+=P.chinOut*chin*ga(X,.2)*front;
  y+=P.under*sm(-.30,-.42,Y)*(1-sm(.05,.3,Z))*sm(-.45,-.1,Z);
  const side=ga(a-.27,.09)*sm(-.05,.2,Z);
  z-=P.hollow*side*ga(Y+.17,.10);x-=Math.sign(X)*P.hollow*.5*side*ga(Y+.17,.10);
  z+=P.bone*ga(a-.25,.08)*ga(Y,.07)*front;
  x-=Math.sign(X)*P.ears*sm(.40,.50,a)*sm(.30,.05,Z);
  y+=P.crown*sm(.28,.62,Y);z-=P.back*sm(0,-.35,Z)*sm(-.2,.2,Y);
  return [x,y,z];
}
}
