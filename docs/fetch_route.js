// A camera can start across a partition from the owner. Find a floor route
// through the doorway before easing the lens along it. Storage is reused.
export function createFetchRoute(){
  const N=90,STEP=18,SIZE=N*N,seen=new Int32Array(SIZE),parent=new Int32Array(SIZE);
  const queue=new Int32Array(SIZE),path=new Int32Array(SIZE);
  let serial=0,count=0,index=0,x0=0,z0=0,nx=0,nz=0,gx=0,gz=0,check=0;
  function clear(space,a,b,y){
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/8));
    for(let i=1;i<=n;i++)if(!space.fetchClear(a.x+dx*i/n,y,a.z+dz*i/n,20))return false;
    return true;
  }
  const a={x:0,z:0},b={x:0,z:0};
  function coord(p,k){p.x=x0+(k%nx)*STEP;p.z=z0+Math.floor(k/nx)*STEP;}
  function plan(space,eye,goal){
    count=index=0;
    x0=eye.x-Math.ceil((eye.x-Math.min(eye.x,goal.x)+200)/STEP)*STEP;
    z0=eye.z-Math.ceil((eye.z-Math.min(eye.z,goal.z)+200)/STEP)*STEP;
    nx=Math.ceil((Math.max(eye.x,goal.x)+200-x0)/STEP)+1;
    nz=Math.ceil((Math.max(eye.z,goal.z)+200-z0)/STEP)+1;
    if(nx>N||nz>N)return;
    const sx=Math.round((eye.x-x0)/STEP),sz=Math.round((eye.z-z0)/STEP),start=sz*nx+sx;
    const mark=++serial;
    let head=0,tail=0,end=-1;
    queue[tail++]=start;seen[start]=mark;parent[start]=-1;
    while(head<tail){
      const k=queue[head++];coord(a,k);
      if(Math.hypot(a.x-goal.x,a.z-goal.z)<STEP*1.5&&clear(space,a,goal,eye.y)){end=k;break;}
      const x=k%nx,z=Math.floor(k/nx);
      for(let d=0;d<4;d++){
        const xx=x+(d===0?1:d===1?-1:0),zz=z+(d===2?1:d===3?-1:0);
        if(xx<0||xx>=nx||zz<0||zz>=nz)continue;
        const j=zz*nx+xx;if(seen[j]===mark)continue;
        seen[j]=mark;coord(b,j);
        // Adjacent samples overlap the 15 cm clearance margin.
        if(!space.fetchClear(b.x,eye.y,b.z,20))continue;
        parent[j]=k;queue[tail++]=j;
      }
    }
    if(end<0)return;
    for(let k=end;k!==start&&k>=0;k=parent[k])path[count++]=k;
    for(let i=0;i<count/2;i++){const k=path[i];path[i]=path[count-1-i];path[count-1-i]=k;}
  }
  return {
    reset(){count=index=check=0;},
    // Return a waypoint at the current height. The caller still sweeps every
    // step and eases velocity, including on the final approach.
    steer(space,eye,goal,out,dt){
      check-=dt;
      const changed=Math.hypot(goal.x-gx,goal.z-gz)>80;
      if(check<=0){
        check=.5;
        if(clear(space,eye,goal,eye.y)){count=index=0;}
        else if(!count||changed){plan(space,eye,goal);gx=goal.x;gz=goal.z;}
      }
      while(index<count){
        coord(a,path[index]);
        if(Math.hypot(a.x-eye.x,a.z-eye.z)>12)break;
        index++;
      }
      if(index>=count)return false;
      // Skip as many corners as the lens can see from its present position.
      let k=index;
      for(let j=count-1;j>index;j--){
        coord(b,path[j]);
        if(clear(space,eye,b,eye.y)){k=j;break;}
      }
      index=k;coord(out,path[index]);out.y=eye.y;
      return true;
    }
  };
}
