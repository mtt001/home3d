const KEY='home3d.dog.memory.v1';
const ids=['狗-1','狗-2'];
const emptyDog=()=>({favoriteToy:null,favoriteRestingPlace:null,latestInteractions:[]});
const cleanLabel=value=>typeof value==='string'?value.slice(0,48):null;

function deviceStorage(){try{return globalThis.localStorage}catch{return null}}
export function createDogMemory(storage=deviceStorage()){
  function read(){
    try{
      const raw=JSON.parse(storage?.getItem(KEY)||'null');
      const dogs={};
      for(const id of ids){
        const d=raw?.dogs?.[id]||{};
        dogs[id]={favoriteToy:cleanLabel(d.favoriteToy),favoriteRestingPlace:cleanLabel(d.favoriteRestingPlace),
          latestInteractions:Array.isArray(d.latestInteractions)?d.latestInteractions.filter(x=>x&&typeof x==='object').slice(0,5).map(x=>({action:cleanLabel(x.action),toy:cleanLabel(x.toy),place:cleanLabel(x.place),at:Number(x.at)||0})):[]};
      }
      return {dogs};
    }catch{return {dogs:{'狗-1':emptyDog(),'狗-2':emptyDog()}};}
  }
  let state=read();
  const save=()=>{try{storage?.setItem(KEY,JSON.stringify(state));}catch{}};
  function record(id,action,{toy=null,place=null,at=Date.now()}={}){
    if(!ids.includes(id))return false;
    const dog=state.dogs[id];
    dog.latestInteractions=[{action:cleanLabel(action),toy:cleanLabel(toy),place:cleanLabel(place),at:Number(at)||0},...dog.latestInteractions].slice(0,5);
    // Most frequent in the bounded history, newest wins ties.
    for(const [field,key] of [['toy','favoriteToy'],['place','favoriteRestingPlace']]){
      const counts=new Map();
      for(const event of dog.latestInteractions){
        const value=event[field];
        if(value)counts.set(value,(counts.get(value)||0)+1);
      }
      let best=0;
      for(const [value,count] of counts)if(count>best){dog[key]=value;best=count;}
    }
    save();return true;
  }
  return {get(id){return ids.includes(id)?structuredClone(state.dogs[id]):null;},
    record,
    clear(){state={dogs:{'狗-1':emptyDog(),'狗-2':emptyDog()}};try{storage?.removeItem(KEY);return true;}catch{return false;}},
    key:KEY};
}
