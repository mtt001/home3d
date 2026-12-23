import {command} from './command_feedback.js';

// Power is independent of the owner's "watch TV" activity.
const controls=[
  ['power',1,'打開電視','Turn on the TV',/^(?:(?:打開|開啟|開)(?:客廳)?(?:電視機?|tv)(?:電源)?|(?:把)?(?:客廳)?(?:電視機?|tv)(?:電源)?(?:打開|開啟|開機)|(?:turn |switch |power )?on (?:the )?(?:tv|television)|(?:turn |switch |power )?(?:the )?(?:tv|television) on)$/],
  ['power',0,'關閉電視','Turn off the TV',/^(?:(?:關掉|關閉|關)(?:客廳)?(?:電視機?|tv)(?:電源)?|(?:把)?(?:客廳)?(?:電視機?|tv)(?:電源)?(?:關掉|關閉|關機|關一關|關起來)|(?:turn |switch |power )?off (?:the )?(?:tv|television)|(?:turn |switch |power )?(?:the )?(?:tv|television) off)$/],
  ['curtain',1,'拉開窗簾','Open the curtains',/^(?:(?:開|打開|拉開|掀開)窗簾|把?窗簾(?:打開|拉開|全開)|(?:open|pull back|draw back) (?:the )?(?:curtains?|drapes)|(?:pull )?(?:the )?curtains? open)$/],
  ['curtain',.5,'窗簾半開','Open the curtains halfway',/^(?:(?:半開|拉開一半)窗簾|把?窗簾(?:半開|開一半|拉開一半|拉到一半|拉上一半)|(?:open|close) (?:the )?curtains? halfway|half[- ]open (?:the )?curtains?)$/],
  ['curtain',0,'拉上窗簾','Close the curtains',/^(?:(?:關|關上|關閉|拉上|拉起|拉好|合上)窗簾|把?窗簾(?:拉上|拉起來|關上|關閉|合上|拉好|關起來)|(?:close|shut|draw) (?:the )?(?:curtains?|drapes)|(?:pull )?(?:the )?curtains? (?:shut|closed))$/],
  ['on',1,'開啟室內燈','Turn on the lights',/^(?:(?:開|開啟|打開|點亮)(?:室內|全部|所有的?|個|電)?燈(?:光)?|把?(?:室內|全部)?燈光?(?:打開|開啟|點亮)|(?:turn |switch )?(?:on (?:the )?(?:indoor )?lights?|(?:the )?(?:indoor )?lights? on))$/],
  ['off',0,'關閉室內燈','Turn off the lights',/^(?:(?:關|關閉|關掉|熄)(?:室內|全部|所有的?|個|電)?燈(?:光)?|把?(?:室內|全部|電)?燈光?(?:關掉|關閉|熄掉|關一關)|(?:turn |switch )?(?:off (?:the )?(?:indoor )?lights?|(?:the )?(?:indoor )?lights? off))$/]
];
// Only resolve a pronoun against the immediately preceding device.
function resolveSubject(raw,prior){
  if(prior==='curtain'){
    if(/^(?:把它)?(?:拉開|拉上|拉開一半|拉到一半|半開|開一半)$/.test(raw))
      return '窗簾'+raw.replace(/^把它/,'');
    return raw.replace(/^(open|close) (it|them)( halfway)?$/,'$1 the curtains$3');
  }
  if(!['power','on','off'].includes(prior))return raw;
  const tv=prior==='power';
  const verb=raw.match(/^(?:turn|switch) (?:it|them) (?:back )?(on|off)$/);
  if(verb)return (tv?'tv ':'lights ')+verb[1];
  return raw.replace(/^把它(打開|關掉|關閉|開啟)$/,tv?'電視$1':'燈$1');
}

export function homeIntent(raw,prior){
  const s=resolveSubject(raw.replace(/\s+/g,' ').replace(/^幫我/,''),prior)
    .replace(/電視的電源/,'電視電源').replace(/客廳的電視/,'客廳電視')
    .replace(/客廳的?窗簾/,'窗簾').replace(/living room curtains?/,'curtains');
  const en=!/[一-鿿]/.test(s);
  if(/^(開關電視|電視電源|tv power)$/.test(s)){
    return {error:en?'Turn the TV on or off?':'要開電視還是關電視？',options:controls.filter(c=>c[0]==='power').map(c=>c[en?3:2])};
  }
  if(/^(拉窗簾|窗簾|pull (?:the )?curtains?|curtains?)$/.test(s)){
    return {error:en?'Open, halfway or closed?':'窗簾要拉到哪裡？',options:controls.filter(c=>c[0]==='curtain').map(c=>c[en?3:2])};
  }
  const match=controls.find(c=>c[4].test(s));
  if(!match)return;
  const [kind,value,label,english]=match;
  return {kind,value,label,english};
}
export function homeHints(input){
  const q=input.trim().toLowerCase();
  return controls.map(c=>c[/[a-z]/.test(q)?3:2]).filter(s=>s.toLowerCase().includes(q));
}

// The native controls own easing, saved preferences and labels. Observe their
// actual progress, and never undo a later manual override.
export function runDevice({kind,value,label},ctx){
  const tv=kind==='power';
  const device=tv?ctx.tv:ctx.curtain;
  return command(kind+value,label,t=>{
    if(!device)return t.fail(tv?'電視尚未就緒':'窗簾尚未就緒');
    const target=()=>tv?Number(device.on):device.state.target;
    const position=()=>tv?device.level:device.state.value;
    const set=v=>tv?device.setOn(Boolean(v)):device.setPosition(v);
    const prior=target();
    const blocked=()=>tv?['tv','sleep'].includes(ctx.fpv?.ownerActivity?.id):ctx.windowBusy?.();
    if(blocked())return t.fail(tv?'生活模式正在控制電視':'請等窗邊動作結束');
    if(!tv&&!device.mesh?.parent?.visible)return t.fail('請先顯示客廳窗簾');
    if(prior!==value)set(value);
    let timer;
    t.stop=()=>{clearTimeout(timer);if(target()===value&&!blocked())set(prior);};
    const deadline=Date.now()+12000;
    function check(){
      if(t.state!=='running')return;
      if(blocked()||target()!==value)return t.fail('其他操作已接手');
      if(position()===value)return t.done();
      if(Date.now()>deadline)return t.fail('等待動畫逾時');
      t.progress(tv?'電視電源切換中':'窗簾移動中');
      timer=setTimeout(check,80);
    }
    check();
  },'home-'+kind);
}
