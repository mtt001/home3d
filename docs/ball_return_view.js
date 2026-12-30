import {BALL_RADIUS} from './dog_jaw.js';
import {createBallReturn} from './ball_return.js';

const FLIGHT=.62*.94;   // seconds to the first bounce (dog_play.js)
export function createBallView({T,ball,game,fpv,groups,cx,cy,ramp,GIVE_TIME,GIVE_LATER}){
  const socket=new T.Vector3(),release=new T.Vector3(),grip=new T.Vector3();
  const velocity=new T.Vector3(),end=new T.Vector3(),previous=new T.Vector3(),ballReturn=createBallReturn();
  let releaseReady=false,lastBallPhase='',lastBallAge=0,lastBallWeight=0,lastSqueeze=0;
  let lastBallTarget=null,lastBallBend=0,looseReady=false;
  function stop(){
    if(!lastBallPhase)return;
    ballReturn.begin(lastBallPhase,lastBallAge,lastBallWeight,lastSqueeze,lastBallTarget,lastBallBend);
    looseReady=ballReturn.mode==='loose';lastBallPhase='';
  }
  function tick(dt){
    if(lastBallPhase&&!game.phase)stop();
    ballReturn.tick(dt);
  }
  function clear(){ballReturn.clear();looseReady=false;}
  function track(phase,age,gesture){
    if(phase==='tease'||phase==='ready'||phase==='throw'||phase==='lift'){
      clear();lastBallPhase=phase;lastBallAge=age;lastBallWeight=gesture?.weight??0;
      lastSqueeze=game.squeeze;lastBallTarget=gesture?.target??null;lastBallBend=gesture?.bend??0;
    }else if(phase)lastBallPhase='';
  }
  function palmBall(hand){
    // Palm.R is the wrist, the fingers extend along its local Y axis.
    hand.localToWorld(grip.set(0,.24,0));
    grip.y+=BALL_RADIUS*(1-.25*(ballReturn.gesture?.squeeze??game.squeeze))+1.2;
    return grip;
  }
  function render(dt){
    const b=game.ball(),anchor=groups.get(game.lead)?.userData.ballSocket;
    const hand=fpv.playHand,{phase,age}=game;
    if(ballReturn.mode==='held'&&hand){
      ball.visible=true;ball.position.copy(palmBall(hand));
      ball.scale.set(1,1-.25*ballReturn.gesture.squeeze,1);return;
    }
    if(looseReady&&ballReturn.mode==='loose'){
      ball.visible=true;ball.scale.set(1,1,1);
      ball.position.addScaledVector(velocity,dt);velocity.y-=980*dt;
      if(ball.position.y<BALL_RADIUS){
        ball.position.y=BALL_RADIUS;velocity.y=Math.abs(velocity.y)*.28;
        velocity.x*=Math.exp(-dt*2);velocity.z*=Math.exp(-dt*2);
        if(velocity.y<18)velocity.y=0;
      }
      // Broken off in the air it still comes to rest where it was thrown, not behind the wall.
      const speed=Math.hypot(velocity.x,velocity.z),ahead=(end.x-ball.position.x)*velocity.x+(end.z-ball.position.z)*velocity.z;
      if(speed>0){
        const most=Math.max(0,ahead/speed)*4;
        if(speed>most){velocity.x*=most/speed;velocity.z*=most/speed;}
      }
      if(Math.hypot(velocity.x,velocity.z)<1&&ball.position.y<=BALL_RADIUS+.01)velocity.x=velocity.z=0;
      ball.rotation.x+=dt*Math.hypot(velocity.x,velocity.z)/BALL_RADIUS;
      return;
    }
    if(phase!=='throw'&&phase!=='ready'&&phase!=='tease')releaseReady=false;
    ball.visible=!!(anchor&&(b||hand&&(phase==='ready'||phase==='tease'||phase==='lift')));if(!ball.visible)return;
    previous.copy(ball.position);
    if(phase==='ready'||phase==='tease'||phase==='lift'){
      release.copy(palmBall(hand));releaseReady=true;ball.position.copy(release);
    }else{
      ball.position.set(b.x-cx,b.height,b.y-cy);
      if(b.weight)ball.position.lerp(anchor.getWorldPosition(socket),b.weight);
      if(hand&&releaseReady&&phase==='throw'&&age<FLIGHT){
        // Tossed: from the hand to the first bounce under gravity alone.
        const t=age/FLIGHT;
        end.set((game.landing??b.bounce).x-cx,0,(game.landing??b.bounce).y-cy);
        ball.position.set(b.bounce.x-cx,BALL_RADIUS,b.bounce.y-cy).lerp(release,1-t);
        ball.position.y+=490*FLIGHT*FLIGHT*t*(1-t);
      }
      if(hand&&phase==='give')ball.position.lerp(palmBall(hand),ramp((age-GIVE_LATER-.32)/.26)*ramp((GIVE_TIME-age)/.4));
    }
    if(dt>0&&phase==='throw')velocity.copy(ball.position).sub(previous).multiplyScalar(1/dt);
    ball.scale.set(1+game.squeeze*.08,1-game.squeeze*.25,1+game.squeeze*.08);
    if(phase==='tease'||phase==='ready'||phase==='lift')ball.rotation.set(0,0,0);
    else {ball.rotation.y+=dt*(b?.weight?1:7);ball.rotation.x+=dt*2;}
  }
  return {stop,tick,track,clear,render,get gesture(){return ballReturn.gesture;}};
}
