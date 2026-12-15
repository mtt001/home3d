// A bounded, view-driven tile scheduler. Data may remain cached after its
// render objects have been released. Requests outside the new view are aborted.
function distance(bounds,p){
  const [l,t,r,b]=bounds;
  return Math.hypot(Math.max(l-p.x,0,p.x-r),Math.max(t-p.z,0,p.z-b));
}
export class WorldStreamCache{
  constructor({tiles,load,build,dispose,limit=36,airLimit=48,concurrency=4,retryMs=5000,now=Date.now}){
    this.tiles=tiles;this.load=load;this.build=build;this.dispose=dispose;
    this.limit=limit;this.airLimit=airLimit;this.concurrency=concurrency;
    this.retryMs=retryMs;this.now=now;
    this.data=new Map();this.objects=new Map();this.pending=new Map();this.failed=new Map();
    this.wanted=[];this.last=null;this.closed=false;
  }
  // points are the current position followed by optional route look-ahead
  // positions. In air mode the camera also contributes a viewing region.
  update(points,air=false,route=0,view=null){
    if(this.closed||!points.length)return;
    const prev=this.last;
    if(!prev||prev.air!==air||prev.route!==route||prev.points.length!==points.length||
      !!prev.view!==!!view||(view&&Math.hypot(view.x-prev.view.x,view.z-prev.view.z)>20)||
      points.some((p,i)=>Math.hypot(p.x-prev.points[i].x,p.z-prev.points[i].z)>20)){
      this.last={air,route,view:view?{x:view.x,z:view.z}:null,points:points.map(({x,z})=>({x,z}))};
      // Keep distant scenery through most of the scene fog range.
      const radius=air?850:600,limit=air?this.airLimit:this.limit;
      this.wanted=this.tiles.map(tile=>{
        const ds=points.map(p=>distance(tile.bounds,p));
        const score=Math.min(ds[0],...ds.slice(1).map(d=>d+90));
        const dv=view?distance(tile.bounds,view):Infinity;
        return {key:tile.key,score:Math.min(score,dv+30),
          inRange:dv<=radius||ds.some((d,i)=>d<=(i?110:radius))};
      }).filter(t=>t.inRange).sort((a,b)=>a.score-b.score||a.key.localeCompare(b.key))
        .slice(0,limit).map(t=>t.key);
      const keep=new Set(this.wanted);
      for(const [key,controller] of this.pending)if(!keep.has(key)){
        controller.abort();this.pending.delete(key);
      }
      for(const [key,obj] of this.objects)if(!keep.has(key)){
        this.dispose(obj);this.objects.delete(key);
      }
      for(const key of this.wanted)if(this.data.has(key)){
        const value=this.data.get(key);this.data.delete(key);this.data.set(key,value);
      }
      this.trim(limit);
      for(const key of this.failed.keys())if(!keep.has(key))this.failed.delete(key);
    }
    this.pump();
  }
  trim(limit){
    const keep=new Set(this.wanted);
    for(const key of this.data.keys()){
      if(this.data.size<=limit)break;
      if(!keep.has(key))this.data.delete(key);
    }
  }
  pump(){
    if(this.closed)return;
    // Limit GPU construction to one tile per frame.
    for(const key of this.wanted){
      if(this.data.has(key)&&!this.objects.has(key)){
        try{this.objects.set(key,this.build(this.data.get(key),key));}
        catch(error){this.data.delete(key);this.failed.set(key,this.now()+this.retryMs);}
        break;
      }
    }
    for(const key of this.wanted){
      if(this.pending.size>=this.concurrency)break;
      if(this.data.has(key)||this.pending.has(key)||(this.failed.get(key)||0)>this.now())continue;
      const controller=new AbortController();
      this.pending.set(key,controller);
      Promise.resolve().then(()=>this.load(key,controller.signal)).then(value=>{
        if(this.closed||this.pending.get(key)!==controller)return;
        this.data.delete(key);this.data.set(key,value);this.failed.delete(key);
        this.trim(this.last?.air?this.airLimit:this.limit);
      }).catch(()=>{
        if(!this.closed&&this.pending.get(key)===controller)
          this.failed.set(key,this.now()+this.retryMs);
      }).finally(()=>{
        if(this.pending.get(key)===controller)this.pending.delete(key);
      });
    }
  }
  close(){
    this.closed=true;
    for(const controller of this.pending.values())controller.abort();
    this.pending.clear();
    for(const obj of this.objects.values())this.dispose(obj);
    this.objects.clear();this.data.clear();this.failed.clear();
  }
}
