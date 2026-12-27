import {runHomeJumps} from '../tools/home_jumps.mjs';
import {drawnFeet} from '../tools/home_jump_fixture.mjs';

export async function checkVacuumSoles(D) {
  let soles,low=Infinity,walk=0;
  await runHomeJumps(D,{commands:['吸地'],frames:1600,onFrame:({cur})=>{
    if(!soles)soles=drawnFeet(D.THREE,{root:D.fpv.avatarRoot},[cur.bones.footl,cur.bones.footr]);
    if(cur.activity==='vacuum'&&D.fpv.walkPath){
      walk++;low=Math.min(low,...soles());
    }
  }});
  const result={walk,low};
  if(walk<300||low< -4.5)throw Error('Vacuum soles: '+JSON.stringify(result));
  return result;
}
