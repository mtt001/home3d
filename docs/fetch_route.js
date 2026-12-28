// A camera can start across a partition from the owner. Search through the
// doorway in bounded slices so a new take cannot stall the animation.
export function createFetchRoute(){
  const N=90,STEP=18,SIZE=N*N,BUDGET=120;
  const seen=new Int32Array(SIZE),parent=new Int32Array(SIZE);
  const queue=new Int32Array(SIZE),path=new Int32Array(SIZE);
  let serial=0,count=0,index=0,x0=0,z0=0,nx=0,nz=0,gx=0,gz=0,check=0;
  let head=0,tail=0,start=0,searching=false,cells=0,failed=false,deadline=0;
  const a={x:0,z:0},b={x:0,z:0};
  function clear(space,a,b,y){
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/8));
    for(let i=1;i<=n;i++){
      if(!space.fetchClear(a.x+dx*i/n,y,a.z+dz*i/n,20))return false;
    }
    return true;
  }
  function coord(p,k){p.x=x0+(k%nx)*STEP;p.z=z0+Math.floor(k/nx)*STEP;}
  function begin(eye,goal){
    // The way found before stays in use until the new one is ready.
    head=tail=0;failed=false;
    gx=goal.x;gz=goal.z;
    x0=eye.x-Math.ceil((eye.x-Math.min(eye.x,goal.x)+200)/STEP)*STEP;
    z0=eye.z-Math.ceil((eye.z-Math.min(eye.z,goal.z)+200)/STEP)*STEP;
    nx=Math.ceil((Math.max(eye.x,goal.x)+200-x0)/STEP)+1;
    nz=Math.ceil((Math.max(eye.z,goal.z)+200-z0)/STEP)+1;
    if(nx>N||nz>N){failed=true;searching=false;count=index=0;return;}
    start=Math.round((eye.z-z0)/STEP)*nx+Math.round((eye.x-x0)/STEP);
    const mark=++serial;queue[tail++]=start;seen[start]=mark;parent[start]=-1;searching=true;
  }
  function advance(space,eye,goal){
    cells=0;
    while(head<tail&&cells<BUDGET&&performance.now()<deadline){
      const k=queue[head++];cells++;coord(a,k);
      if(Math.hypot(a.x-goal.x,a.z-goal.z)<STEP*1.5&&clear(space,a,goal,eye.y)){
        count=index=0;
        for(let j=k;j!==start&&j>=0;j=parent[j])path[count++]=j;
        for(let i=0;i<count/2;i++){const v=path[i];path[i]=path[count-1-i];path[count-1-i]=v;}
        searching=false;return;
      }
      const x=k%nx,z=Math.floor(k/nx);
      for(let d=0;d<4;d++){
        const xx=x+(d===0?1:d===1?-1:0),zz=z+(d===2?1:d===3?-1:0);
        if(xx<0||xx>=nx||zz<0||zz>=nz)continue;
        const j=zz*nx+xx;if(seen[j]===serial)continue;
        seen[j]=serial;coord(b,j);
        if(!space.fetchClear(b.x,eye.y,b.z,20))continue;
        parent[j]=k;queue[tail++]=j;
      }
    }
    if(head===tail){searching=false;failed=true;count=index=0;}
  }
  return {
    get cells(){return cells;},
    reset(){count=index=check=cells=0;searching=failed=false;},
    steer(space,eye,goal,out,dt){
      // Leave time for the rest of the frame, including visibility checks.
      deadline=performance.now()+.7;
      cells=0;check-=dt;
      const changed=Math.hypot(goal.x-gx,goal.z-gz)>80;
      if(check<=0){
        check=.5;
        if(clear(space,eye,goal,eye.y)){count=index=0;searching=failed=false;}
        else if(changed||(!count&&!searching&&!failed))begin(eye,goal);
        else if(failed)begin(eye,goal);
      }
      if(searching)advance(space,eye,goal);
      if(searching&&index>=count){out.x=eye.x;out.y=eye.y;out.z=eye.z;return true;}
      while(index<count){
        coord(a,path[index]);
        if(Math.hypot(a.x-eye.x,a.z-eye.z)>12)break;
        index++;
      }
      if(index>=count)return false;
      // Limit visibility probes too. Never scan the entire path each frame.
      let k=index;
      for(let j=Math.min(count-1,index+6);j>index;j--){
        coord(b,path[j]);
        if(performance.now()>=deadline)break;
        if(clear(space,eye,b,eye.y)){k=j;break;}
      }
      index=k;coord(out,path[index]);out.y=eye.y;
      return true;
    }
  };
}
