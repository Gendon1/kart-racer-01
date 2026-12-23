export const DRIVERS = [
  {name:"YOU",color:"#ffef45",accent:"#a72b3d"},{name:"Mako",color:"#ff4d64",accent:"#fff0d1"},
  {name:"Bamboo",color:"#59ee8e",accent:"#203d70"},{name:"Zip",color:"#55ceff",accent:"#f8f8ff"},
  {name:"Coco",color:"#ff9c44",accent:"#652675"},{name:"Pixel",color:"#e67eff",accent:"#224b7c"},
  {name:"Tiki",color:"#f3f4f7",accent:"#ed5939"},{name:"BOLT",color:"#a5ff35",accent:"#28404a"}
];
export function makeKart(driver,index,fast=false){return {index,name:driver.name,color:driver.color,accent:driver.accent,x:0,y:0,angle:0,speed:0,progress:0,lap:0,coins:0,item:null,drift:0,boost:0,spin:0,shield:0,magnet:0,place:8-index,gridPlace:8-index,finished:false,finishTime:0,ai:index>0,skill:.89+index*.013+(index%3)*.02,maxSpeed:(fast?520:310)*(index?(.88+((index*7)%9)*.025):1),steer:0,stun:0};}
export function resetGrid(karts,track,fast=false){
  const line=track.line, start=line[0], n=Math.hypot(start.dx,start.dy)||1, tx=start.dx/n,ty=start.dy/n;
  const forward=Math.atan2(ty,tx);
  karts.forEach((k,i)=>{const row=Math.floor((7-i)/2),side=(i%2?1:-1),back=30+row*39;k.x=start.x-tx*back-ty*side*27;k.y=start.y-ty*back+tx*side*27;k.angle=forward;k.speed=0;k.progress=0;k.lap=0;k.coins=0;k.item=null;k.drift=0;k.boost=0;k.spin=0;k.shield=0;k.magnet=0;k.finished=false;k.finishTime=0;k.gridPlace=8-i;k.place=k.gridPlace;k.maxSpeed=(fast?520:310)*(i?(.88+((i*7)%9)*.025):1);});
  return forward;
}
export function drawKart(ctx,k,now=0){
  ctx.save();ctx.translate(k.x,k.y);ctx.rotate(k.angle);const s=k.index===0?1.28:1.16;
  if(k.shield>0){ctx.strokeStyle="#73eaffaa";ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,31,0,Math.PI*2);ctx.stroke();}
  if(k.boost>0){ctx.fillStyle=`rgba(255,${120+Math.sin(now/25)*70|0},30,.8)`;ctx.beginPath();ctx.moveTo(-20,-9);ctx.lineTo(-40-Math.random()*10,0);ctx.lineTo(-20,9);ctx.fill();}
  ctx.scale(s,1);ctx.fillStyle="#111923";
  for(const yy of [-15,15]){ctx.beginPath();ctx.roundRect(-15,yy-5,14,10,4);ctx.fill();ctx.beginPath();ctx.roundRect(9,yy-5,14,10,4);ctx.fill();ctx.fillStyle="#9fb3bc";ctx.fillRect(-12,yy-2,7,2);ctx.fillRect(12,yy-2,7,2);ctx.fillStyle="#111923";}
  ctx.fillStyle="#101d2b";ctx.beginPath();ctx.roundRect(-21,-13,47,26,9);ctx.fill();
  ctx.fillStyle=k.color;ctx.beginPath();ctx.roundRect(-20,-12,44,24,8);ctx.fill();
  ctx.fillStyle="#ffffff55";ctx.beginPath();ctx.roundRect(-16,-10,25,4,2);ctx.fill();
  ctx.fillStyle=k.accent;ctx.beginPath();ctx.roundRect(-4,-9,15,18,5);ctx.fill();
  ctx.fillStyle="#ffde70";ctx.beginPath();ctx.ellipse(4,0,8,8,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#1c3543";ctx.beginPath();ctx.ellipse(5,0,6,6,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#d7faff";ctx.fillRect(18,-8,5,6);ctx.fillRect(18,2,5,6);
  ctx.fillStyle="#fff4c1";ctx.fillRect(20,-7,2,3);ctx.fillRect(20,3,2,3);
  ctx.fillStyle="#293b4c";ctx.beginPath();ctx.roundRect(-19,-9,7,18,4);ctx.fill();
  ctx.restore();
}
