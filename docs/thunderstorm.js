// A thunderstorm seen from indoors: when the lightning flashes, when its thunder arrives, and the
// soft light it throws at the windows. Nothing is built or drawn until there is a storm.
export const GAP=9;                  // seconds at least between two lightnings: never a strobe
const AGAIN=.18;                     // some strikes flicker once more
export const thunderQuiet=hour=>hour>=21||hour<6;
const taipeiHour=()=>(new Date().getUTCHours()+8)%24;

export function createStorm({random=Math.random,reduced=()=>false,audible=()=>false,hour=taipeiHour,rumble}={}){
  let next=2,since=Infinity,delay=null,twice=false,level=0,count=0;
  return {
    get level(){return level},get count(){return count},
    // He asked for it: the next one comes at once, still never closer than GAP.
    soon(){next=Math.min(next,Math.max(.3,GAP-since))},
    tick(dt,on){
      if(!on){next=2;since=Infinity;delay=null;level=0;count=0;return}
      since+=dt;
      if((next-=dt)<=0){
        next=Math.max(GAP,20+random()*12);since=0;
        twice=random()<.35;delay=1.5+random()*3.5;   // about 0.5 to 1.7 km away
      }
      if(delay!=null&&since>=delay){
        delay=null;count++;          // the dogs hear it, whether or not the page plays it
        if(audible()&&!thunderQuiet(hour()))rumble?.();
      }
      level=reduced()||since>.7?0:Math.max(Math.exp(-since/.09),twice&&since>=AGAIN?.7*Math.exp(-(since-AGAIN)/.12):0);
    },
  };
}

function glow(T,stops,linear){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const g=canvas.getContext('2d');
  const fill=linear?g.createLinearGradient(0,0,0,64):g.createRadialGradient(32,32,0,32,32,32);
  for(const [at,a] of stops)fill.addColorStop(at,'rgba(205,220,255,'+a+')');
  g.fillStyle=fill;g.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}
// Which windows, and which way is indoors from each (the bay's two side panes are left out).
export function flashWindows(openings=[]){
  return openings.filter(o=>o.type==='window'&&!o.name?.includes('側窗')).map(o=>{
    const across=Math.abs(o.x1-o.x0)>=Math.abs(o.y1-o.y0);
    return {x:(o.x0+o.x1)/2,y:(o.y0+o.y1)/2,width:Math.hypot(o.x1-o.x0,o.y1-o.y0),sill:o.sill??90,top:o.top??220,
      t:o.t??15,nx:across?0:Math.sign(450-o.x0),ny:across?1:0};
  });
}
export function flashLights({T,scene,openings,cx,cy}){
  let group=null;
  function build(){
    group=new T.Group();group.userData.excludeFromAR=true;scene.add(group);
    const wall=glow(T,[[0,1],[.45,.55],[1,0]]),floor=glow(T,[[0,.8],[1,0]],true);
    const material=map=>new T.MeshBasicMaterial({map,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false});
    const paint={wall:material(wall),floor:material(floor)};
    for(const w of flashWindows(openings)){
      const face=w.t/2+1.5,x=w.x-cx+w.nx*face,z=w.y-cy+w.ny*face,turn=Math.atan2(w.nx,w.ny);
      const sheet=new T.Mesh(new T.PlaneGeometry(w.width+90,w.top+25),paint.wall);
      sheet.position.set(x,(w.top+25)/2,z);sheet.rotation.y=turn;group.add(sheet);
      const spill=new T.Mesh(new T.PlaneGeometry(w.width+40,130),paint.floor);
      spill.position.set(x+w.nx*65,1.2,z+w.ny*65);spill.rotation.set(-Math.PI/2,0,turn);group.add(spill);
    }
    group.userData.paint=paint;
  }
  return level=>{
    if(level<=.01){if(group)group.visible=false;return}
    if(!group)build();
    group.visible=true;
    group.userData.paint.wall.opacity=.42*level;
    group.userData.paint.floor.opacity=.22*level;
  };
}
