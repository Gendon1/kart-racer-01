import { nearestPoint } from "./track.js";
export function driveAI(k,track,dt,player,fast=false){
  const near=nearestPoint(track,k.x,k.y),line=track.line;
  const target=line[(near.index+Math.floor(18+Math.min(18,k.speed/16)))%line.length];
  let wanted=Math.atan2(target.y-k.y,target.x-k.x), diff=Math.atan2(Math.sin(wanted-k.angle),Math.cos(wanted-k.angle));
  if(k.spin>0){k.spin=Math.max(0,k.spin-dt);k.angle+=dt*5.5;k.speed*=Math.pow(.35,dt);return;}
  const steer=Math.max(-1,Math.min(1,diff*2.1));k.angle+=steer*dt*(1.5+k.speed/160);
  const ahead=line[(near.index+70)%line.length], turn=Math.abs(Math.atan2(Math.sin(Math.atan2(ahead.dy,ahead.dx)-k.angle),Math.cos(Math.atan2(ahead.dy,ahead.dx)-k.angle)));
  const rubber=player&&player.progress>k.progress?Math.min(1.12,1+(player.progress-k.progress)*.25):1;
  const wantedSpeed=k.maxSpeed*k.skill*rubber*(turn>1?.69:turn>.55?.84:1);
  k.speed+=(wantedSpeed-k.speed)*Math.min(1,dt*1.3);
  if(near.distance>track.width*.49)k.speed*=Math.pow(.55,dt);
  k.steer=steer;
}
