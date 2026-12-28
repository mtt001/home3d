const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

// Keep the exact last hand pose while its IK weight falls away. A released ball is no longer attached.
export function createBallReturn(){
  const gesture={phase:'tease',age:0,weight:0,bend:0,squeeze:0,releasing:true,ballReturning:true};
  let mode='',time=0,weight=0,squeeze=0,depth=0;
  return {
    begin(phase,age,w,s,target=null,bend=0){
      time=0;weight=w;squeeze=s;depth=bend;
      mode=phase==='throw'&&age>=.12?'loose':'held';
      gesture.phase=phase;gesture.age=age;gesture.weight=w;gesture.squeeze=s;gesture.target=target;gesture.bend=bend;
    },
    tick(dt){
      if(mode!=='held')return;
      time+=dt;
      const k=1-smooth(time/.5);
      gesture.weight=weight*k;gesture.squeeze=squeeze*k;gesture.bend=depth*k;
      if(time>=.5)mode='';
    },
    clear(){mode='';},
    get mode(){return mode;},
    get gesture(){return mode==='held'?gesture:null;}
  };
}
