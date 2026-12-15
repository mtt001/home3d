// The home page can show its own standing person (the 顯示人物 checkbox, drawn at the front door by fpv.js). During the journey the
// journey's own avatar is the owner, so a second person in the room is a bug: switch the page's person off for the whole journey
// and put the owner's choice back afterwards.
export function createDisplayAvatarGuard(getCheckbox,makeEvent=()=>new Event('change',{bubbles:true})){
  let held=null;
  const fire=box=>box.dispatchEvent(makeEvent());
  return {
    hide(){
      if(held)return;
      const box=getCheckbox();if(!box)return;
      held={box,was:!!box.checked};
      if(box.checked){box.checked=false;fire(box);}
    },
    restore(){
      if(!held)return;
      const {box,was}=held;held=null;
      if(was&&!box.checked){box.checked=true;fire(box);}
    },
    get active(){return held!==null;}
  };
}
