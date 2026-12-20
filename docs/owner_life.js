// Home3D · Taipei household routine. Plan positions and distances are centimetres.
import {findPath} from './fpv_path.js';
import {seatPose} from './fpv_seats.js';
import {wallFraction} from './fpv_orbit.js';

export const day = [
  [6,'coffee','沖咖啡 Making coffee'], [8,'read','讀早報 Morning news'],
  [10,'desk','打字 Desk work'], [14,'water','澆花 Watering plants'],
  [16,'stretch','伸展 Stretching'], [17,'cook','下廚 Cooking'],
  [19,'eat','晚餐 Dinner'], [20,'tv','看電視 Watching TV'], [23,'sleep','熄燈 Lights out']
];
export function scheduled(ms=Date.now()){
  const hour=new Date(ms+8*3600000).getUTCHours();
  return day.findLast(([start])=>start<=hour) ?? day.at(-1);
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ease=t=>t*t*(3-2*t);
const offset=(p,s,f,yaw=p.yaw)=>({x:p.x+s*Math.cos(yaw)+f*Math.sin(yaw),y:p.y+s*Math.sin(yaw)-f*Math.cos(yaw)});
const toward=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);

// Bind to the edited layout on each departure. The scan has neither a dining
// table nor a plant, so use a folding tray and a pot on the living-room table.
export function station(id,items,nav,start){
  const visible=items.filter(i=>!i.hidden&&i.visible!==false);
  const byId=name=>visible.find(i=>i.id===name);
  const plant=visible.find(i=>i.category==='plant');
  const table=visible.find(i=>i.category==='table'&&/餐桌/.test(i.name));
  const item=({coffee:byId('廚房-13'),cook:byId('廚房-6'),desk:byId('書桌-1'),
    water:plant||byId('客廳-4'),stretch:byId('客廳-4'),eat:table||byId('客廳掃描-5')})[id]
    || (['read','tv','sleep'].includes(id)&&byId('客廳-2'));
  if(!item)return null;
  const local=(x,y)=>offset(item,x,-y,item.angle||0);
  let goals,seat,focus=item,extra;
  switch(id){
    case 'coffee': goals=[local(0,item.d/2+24)];break;
    case 'cook': goals=[local(0,-item.d/2-23)];break;
    case 'desk':
      goals=[local(item.w/2+16,-item.d/2-15)];
      focus=local(item.w/2-12,-item.d/2+10);extra='stool';break;
    case 'water':
      goals=[local(0,item.d/2+25)];
      if(!plant){focus=local(0,item.d/2-12);extra='plant';}break;
    case 'stretch':goals=[local(-186,65)];break;
    case 'eat':
      if(table){goals=[local(0,item.d/2+27),local(0,-item.d/2-27)];extra='stool';}
      else {goals=[local(56,0),local(0,-55)];seat=seatPose(item);extra='tray';}
      break;
    default:
      goals=[local(-32,item.d/2+22),local(-item.w/2-23,0)];
      seat=seatPose(item,0,0,goals[0]);
  }
  for(const goal of goals){
    if(!nav.free(goal.x,goal.y))continue;
    const path=distance(start,goal)<5?[]:findPath(nav,start,goal);
    const end=path.at(-1)||start;
    if(distance(end,goal)>7)continue;
    const yaw=seat?.yaw??toward(end,focus);
    if(extra==='stool')seat={...end,yaw,seatOffset:5};
    return {id,itemId:item.id,path,seat,extra,yaw,end,focus,height:item.h};
  }
  return null;
}

export function createLife({host,begin,stop,clock=Date.now}){
  let current=null,idle=0,elapsed=0,check=0,fade=0,last=null;
  const chip=document.createElement('div');
  chip.style.cssText='position:absolute;bottom:24%;left:50%;transform:translateX(-50%);pointer-events:none;z-index:71;background:#211d19b8;color:#fff6e5;border-radius:24px;padding:7px 16px;font:500 15px system-ui;white-space:nowrap';
  chip.hidden=true;host.append(chip);
  function cancel(){
    idle=0;
    if(!current)return;
    current=null;chip.hidden=true;host.dataset.fpvLife='';stop();
  }
  function start(){
    idle=0;
    const [,id,label]=scheduled(clock());
    current=begin(id);
    if(!current)return;
    elapsed=check=0;host.dataset.fpvLife='1';
    chip.textContent=label;chip.hidden=false;
  }
  function input(e){
    if(e?.target?.closest?.('[data-action="life"]')){idle=0;return;}
    cancel();
  }
  for(const name of ['pointerdown','pointermove','wheel','keydown','touchstart'])
    window.addEventListener(name,input,{capture:true,passive:true});
  return {
    toggle(){if(current)cancel();else start();},cancel,
    reset(){cancel();fade=0;last=null;},
    get active(){return !!current;},
    get pose(){return fade>0?last:null;},
    get activity(){return current&&elapsed>0?current:null;},
    tick(dt,available,walking){
      if(!current){
        idle=available?idle+dt:0;
        if(idle>=60)start();
      }else if((check+=dt)>=1){
        check=0;
        if(scheduled(clock())[1]!==current.id){cancel();idle=59;}
      }
      if(current&&!walking){
        elapsed+=dt;last={...current,t:elapsed};
      }
      fade=Math.max(0,Math.min(1,fade+(current&&elapsed>0?1:-1)*dt*1.6));
      if(last)last.weight=ease(fade);
    }
  };
}
