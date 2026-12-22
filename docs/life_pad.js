// Browsing the iPad on the sofa. The left hand holds one edge; the right index finger scrolls,
// then rests on the other edge. Centimetres; the tablet hangs on the left palm like the book.
import {smooth} from './life_story.js';
import {downwardGaze} from './life_feed_gaze.js';

const X=15,TILT=-.5;
// Two scrolls in every nine seconds, reading in between.
export function browsing(t){
  const b=t%9,swipe=(from)=>({on:smooth((b-from)/.55)*smooth((from+1.75-b)/.55),up:smooth((b-from-.55)/.6)});
  const a=swipe(2),c=swipe(5.4);
  return {touch:Math.max(a.on,c.on),slide:b<4.5?a.up:c.up,page:Math.floor(t/9)*2+a.up+c.up};
}
function picture(T){
  const w=96,h=72,data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const row=y%24,photo=x>6&&x<34&&row>4&&row<21,line=x>40&&x<(row>15?84:row>9?88:70)&&(row>16&&row<20||row>10&&row<13||row>5&&row<8);
    const rgb=photo?[0x6fa3c7,0xc98f5a,0x7fae72][Math.floor(y/24)]:line?0x5b6672:0xf4f6f8,i=(y*w+x)*4;
    data[i]=rgb>>16;data[i+1]=rgb>>8&255;data[i+2]=rgb&255;data[i+3]=255;
  }
  const map=new T.DataTexture(data,w,h);
  map.colorSpace=T.SRGBColorSpace;map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}
export function makePad(T,left,box){
  const pad=new T.Group();pad.name='life-pad';left.add(pad);
  pad.position.x=X;pad.rotation.x=TILT;
  box(pad,0x9aa0a6,0,0,0,28,21.5,.6);
  box(pad,0x111418,0,0,.32,27.4,20.9,.1);
  const map=picture(T);
  const screen=new T.Mesh(new T.PlaneGeometry(25.6,19.2),new T.MeshBasicMaterial({map}));
  screen.position.z=.4;pad.add(screen);
  const goal=new T.Vector3();
  return (t,target)=>{
    const {touch,slide,page}=browsing(t);
    map.offset.y=-(page/3)%1;
    // The palm stays a finger's length below the fingertip on the glass.
    goal.set(7,-13+5*slide,4.5);
    pad.localToWorld(goal);
    target.lerp(goal,touch);
  };
}
export function padGaze(T,root,head,left){
  const pad=left.getObjectByName('life-pad'),track=downwardGaze(T,root,head),point=new T.Vector3();
  return ({t,weight},arms)=>{
    pad.localToWorld(point.set(0,2-4*smooth((t%9-2.4)/2),.4));
    root.worldToLocal(point);
    track(arms,weight*smooth((t-.72)/1.1),.5,0,point.x,point.y+root.position.y,point.z,true);
  };
}
