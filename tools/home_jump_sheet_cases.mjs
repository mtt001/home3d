import {runHomeJumps} from './home_jumps.mjs';
import {makeSideSheet} from './home_jump_sheet.mjs';

// Eight matched side views per item. The page runner saves the returned PNG.
export async function homeJumpSheet(D,kind,version) {
  const options={
    1:{props:['house-wash','house-laundry','house-takein']},
    2:{furniture:['和室-4','客廳-2'],props:['house-quilt']},
    3:{furniture:['狗-1','狗-2']},
    4:{props:['house-vacuum']},
    5:{furniture:['和室-4'],props:['house-quilt']},
    6:{furniture:['客廳-2'],props:['life-blanket']}
  };
  const sheet=makeSideSheet(D,options[kind]);
  let start=-1,last=-100,segments=0,was=false;
  const first=({1:'收衣服',2:'整理床鋪',3:'蹲下',4:'吸地',5:'整理床鋪',6:'睡覺'})[kind];
  await runHomeJumps(D,{commands:kind===2?[first,'看電視']:kind===3?[first,'抱莎拉']:[first],
    frames:2800,drawDogs:kind===3,onFrame:({i,cur,next})=>{
      let take=false;
      if(kind===1&&cur.activity==='takein'&&cur.t>=11.95&&cur.t<=12.5)take=i-last>=1;
      if(kind===5&&cur.activity==='bed'&&cur.t>=10.08&&cur.t<=10.45)take=i-last>=3;
      if(kind===2){
        if(start<0&&cur.activity==='bed'&&cur.t>2){
          start=i;sheet.capture(cur,version+' before TV request');next();return;
        }
        if(start>=0&&[1,3,8,20,60,180,400].includes(i-start))take=true;
      }
      if(kind===3){
        if(i===120){sheet.setSide(cur.side);sheet.capture(cur,version+' before request');next();}
        if(cur.phase==='face'&&start<0)start=i;
        if(start>=0&&[0,2,8,16,32,48,64].includes(i-start))take=true;
      }
      if(kind===4){
        const walking=cur.activity==='vacuum'&&!!D.fpv.walkPath;
        if(walking&&!was)segments++;
        was=walking;
        if(segments===2&&walking&&start<0)start=i;
        if(start>=0&&[0,1,2,3,4,5,8,12].includes(i-start))take=true;
      }
      if(kind===6){
        if(start<0&&cur.activity==='sleep'&&cur.t>=12){start=i;D.fpv.stopOwner();}
        if(start>=0&&[0,1,2,4,6,10,16,24].includes(i-start))take=true;
      }
      if(take&&sheet.capture(cur,version+' '+kind+' '+cur.t.toFixed(2)+'s f'+i))last=i;
    },stop:()=>sheet.count>=8});
  return {png:sheet.png(),count:sheet.count};
}
