import { TRACKS, buildTrack, nearestPoint } from "./track.js";
import { DRIVERS, makeKart, resetGrid, drawKart } from "./kart.js";
import { driveAI } from "./ai.js";
import { updateItems, useItem, ITEM_NAMES } from "./items.js";
import { AudioFX } from "./audio.js";
import { drawHUD, formatTime } from "./hud.js";

const canvas=document.querySelector("#game"),ctx=canvas.getContext("2d");
const W=canvas.width,H=canvas.height,audio=new AudioFX();
const params=new URLSearchParams(location.search),fast=params.has("fast"),auto=params.has("auto");
const keys=new Set(),state={screen:"menu",paused:false,raceTime:0,countdown:3.5,selected:0,trackIndex:0,track:null,karts:[],player:null,camera:{x:0,y:0},events:[],particles:[],finishOrder:[],notice:"",noticeTime:0};
const bestKey=i=>`turboTikiBest-${i}`;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rand=(a,b)=>a+Math.random()*(b-a);
function rounded(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}}

function resize(){const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);canvas.style.width="100%";canvas.style.height="100%";ctx.setTransform(dpr,0,0,dpr,0,0);}
window.addEventListener("resize",resize);resize();

function startRace(index=state.selected){
  state.trackIndex=(index+TRACKS.length)%TRACKS.length;state.track=buildTrack(TRACKS[state.trackIndex]);state.track.traps=[];
  state.karts=DRIVERS.map((d,i)=>makeKart(d,i,fast));state.player=state.karts[0];resetGrid(state.karts,state.track,fast);
  state.screen="race";state.paused=false;state.raceTime=0;state.countdown=3;state.finishOrder=[];state.events=[];state.particles=[];state.lastCount=4;
  const p=state.player;state.camera.x=p.x;state.camera.y=p.y;audio.unlock();
}
window.__kart={state,startRace,get player(){return state.player;},get karts(){return state.karts;},render:()=>draw(),step:dt=>update(dt),press:key=>keys.add(key),release:key=>keys.delete(key)};

const controls={left:["ArrowLeft","a","A"],right:["ArrowRight","d","D"],up:["ArrowUp","w","W"],down:["ArrowDown","s","S"],drift:["Shift"]};
function has(names){return names.some(k=>keys.has(k));}
window.addEventListener("keydown",e=>{
  if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.preventDefault();
  keys.add(e.key);
  if(e.repeat)return;
  audio.unlock();
  if(e.key==="m"||e.key==="M"){audio.toggle();return;}
  if(e.key==="p"||e.key==="P"||e.key==="Escape"){if(state.screen==="race")state.paused=!state.paused;return;}
  if(e.key==="r"||e.key==="R"){if(state.screen==="race")startRace(state.trackIndex);return;}
  if(state.screen==="menu"){
    if(e.key>="1"&&e.key<="3")state.selected=Number(e.key)-1;
    if(e.key==="Enter"||e.key===" ")startRace(state.selected);
  } else if(state.screen==="results"&&(e.key==="Enter"||e.key===" "))startRace(state.trackIndex);
  else if(state.screen==="race"&&state.countdown<=0&&e.key===" ")useItem(state.player,state.karts,state.track,state.events);
});
window.addEventListener("keyup",e=>keys.delete(e.key));
canvas.addEventListener("pointerdown",e=>{
  audio.unlock();const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*W,y=(e.clientY-r.top)/r.height*H;
  if(state.screen==="menu"){
    const startY=330;for(let i=0;i<3;i++)if(x>355&&x<925&&y>startY+i*77&&y<startY+i*77+62){state.selected=i;startRace(i);return;}
    if(y>575)startRace(state.selected);
  }else if(state.screen==="results"){
    if(y>620&&x<640)startRace(state.trackIndex);else if(y>620)state.screen="menu";
  }
});

if(auto)startRace(Number(params.get("track")||0));

function update(dt){
  if(state.screen!=="race"||state.paused)return;
  state.raceTime+=dt;state.countdown-=dt;
  if(state.countdown>0){const c=Math.ceil(state.countdown);if(c!==state.lastCount){audio.event("count");state.lastCount=c;}return;}
  if(state.countdown>-.2&&state.lastCount!==0){audio.event("go");state.lastCount=0;}
  const player=state.player,track=state.track;
  for(const k of state.karts){
    if(k.finished)continue;
    k.shield=Math.max(0,k.shield-dt);k.magnet=Math.max(0,k.magnet-dt);k.boost=Math.max(0,k.boost-dt);k.stun=Math.max(0,k.stun-dt);
    if(k.ai){driveAI(k,track,dt,player,fast);}
    else drivePlayer(k,track,dt);
    moveKart(k,track,dt);
    const near=nearestPoint(track,k.x,k.y),old=k.progress;k.progress=near.progress;
    if(state.raceTime>5&&old>.88&&k.progress<.12){k.lap++;if(k.lap>=3){k.finished=true;k.finishTime=state.raceTime;state.finishOrder.push(k);if(k===player)audio.event("finish");}}
    if(k.coins>=10){k.coins=0;k.boost=Math.max(k.boost,1.8);k.speed=Math.min(k.maxSpeed*1.65,k.speed+90);if(k===player)state.events.push({type:"boost",x:k.x,y:k.y,life:.8});}
    if(k.ai&&!k.item&&Math.random()<dt*.018)k.item=["rocket","coconut","shield","magnet"][Math.floor(Math.random()*4)];
    if(k.ai&&k.item&&Math.random()<dt*.15)useItem(k,state.karts,track,state.events);
  }
  collisions();updateItems(track,state.karts,dt,player,state.events);updateEffects(dt);
  state.karts.sort((a,b)=>(b.lap+b.progress)-(a.lap+a.progress));state.karts.forEach((k,i)=>k.place=i+1);
  if(player.finished&&state.finishOrder.length===8||player.finished&&state.raceTime-player.finishTime>12){state.screen="results";saveBest();}
  state.camera.x+=(player.x+Math.cos(player.angle)*105-state.camera.x)*Math.min(1,dt*4.8);
  state.camera.y+=(player.y+Math.sin(player.angle)*105-state.camera.y)*Math.min(1,dt*4.8);
  audio.setSpeed(player.speed);
}
function drivePlayer(k,track,dt){
  if(k.spin>0){k.spin-=dt;k.angle+=dt*5.8;k.speed*=Math.pow(.2,dt);return;}
  const throttle=has(controls.up),brake=has(controls.down),steer=(has(controls.right)?1:0)-(has(controls.left)?1:0),drifting=has(controls.drift)&&Math.abs(steer)>.05&&k.speed>55;
  const boost=k.boost>0?1.6:1,cap=k.maxSpeed*boost;
  if(throttle)k.speed+= (drifting?235:185)*dt;
  else k.speed-= (brake?290:64)*dt;
  if(brake&&k.speed>0)k.speed-=150*dt;
  k.speed=clamp(k.speed,-105,cap);
  const grip=drifting?.53:1;const turnRate=(.8+Math.min(1,k.speed/200)*1.7)*grip;
  k.angle+=steer*turnRate*dt*Math.sign(k.speed||1);
  if(drifting){k.drift+=dt*(Math.abs(steer)+.25);k.speed*=Math.pow(.986,dt*60);}
  else if(k.drift>0){if(k.drift>.42){k.boost=Math.min(2.2,k.drift*.55);k.speed=Math.min(k.maxSpeed*1.55,k.speed+65+k.drift*28);state.events.push({type:"boost",x:k.x,y:k.y,life:.75});}k.drift=0;}
  k.steer=steer;
  if(k.shield>0&&k.spin>0)k.spin=0;
}
function moveKart(k,track,dt){
  const boost=k.boost>0?1.34:1;k.x+=Math.cos(k.angle)*k.speed*boost*dt;k.y+=Math.sin(k.angle)*k.speed*boost*dt;
  const near=nearestPoint(track,k.x,k.y);if(near.distance>track.width*.46){k.speed*=Math.pow(.47,dt);if(!k.ai)k.speed=Math.min(k.speed,115);}
}
function collisions(){
  const list=state.karts;for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
    const a=list[i],b=list[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<30&&d>0){const push=(30-d)*.52, nx=dx/d,ny=dy/d;a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;a.speed*=.985;b.speed*=.985;}
  }
}
function updateEffects(dt){
  for(const e of state.events){e.life-=dt;if(Math.random()<dt*30)state.particles.push({x:e.x+rand(-8,8),y:e.y+rand(-8,8),life:.45,color:e.type==="coin"?"#ffe65c":e.type==="spin"?"#ff6b5e":"#6cf9e7"});if(e.type==="coin"&&!e.played){audio.event("coin");e.played=true;}if(e.type==="item"&&!e.played){audio.event("item");e.played=true;}if(e.type==="spin"&&!e.played){audio.event("spin");e.played=true;}if(e.type==="boost"&&!e.played){audio.event("boost");e.played=true;}}
  state.events=state.events.filter(e=>e.life>0);state.particles.forEach(p=>p.life-=dt);state.particles=state.particles.filter(p=>p.life>0);
}
function saveBest(){const old=Number(localStorage.getItem(bestKey(state.trackIndex))||0),time=state.player.finishTime;if(time&&(!old||time<old))localStorage.setItem(bestKey(state.trackIndex),String(time));}

function draw(){
  ctx.clearRect(0,0,W,H);
  if(state.screen==="menu"){drawMenu();requestAnimationFrame(loop);return;}
  if(state.screen==="race")drawWorld();
  if(state.screen==="race")drawHUD(ctx,state,state.track,state.karts,state.player);
  if(state.screen==="race"&&state.countdown>-.8)drawCountdown();
  if(state.screen==="results")drawResults();
  requestAnimationFrame(loop);
}
function loop(now){const t=now||performance.now();if(!loop.last)loop.last=t;const dt=Math.min(.04,(t-loop.last)/1000);loop.last=t;update(dt);draw();}
requestAnimationFrame(loop);

function drawWorld(){
  const track=state.track,theme=track.def.theme;
  ctx.save();ctx.translate(W/2-state.camera.x,H/2-state.camera.y);
  ctx.fillStyle=track.def.grass;ctx.fillRect(-500,-500,2800,2600);
  drawGround(track,theme);
  traceTrack(track);ctx.strokeStyle="#202b35";ctx.lineWidth=track.width+34;ctx.stroke();
  traceTrack(track);ctx.strokeStyle=track.def.road;ctx.lineWidth=track.width;ctx.stroke();
  drawKerbs(track);
  traceTrack(track);ctx.strokeStyle=theme==="neon"?"#7c76a8":"#69747a";ctx.lineWidth=2;ctx.setLineDash([3,24]);ctx.stroke();ctx.setLineDash([]);
  drawStartLine(track);drawDecorations(track);drawPickups(track);drawEffects();
  state.karts.slice().sort((a,b)=>a.y-b.y).forEach(k=>{drawKart(ctx,k,performance.now());drawKartLabel(k);});
  drawPlayerMarker(state.player);
  ctx.restore();
}
function drawKerbs(track){
  const pts=track.line, width=track.width/2+8;
  for(let side of [-1,1])for(let i=0;i<pts.length;i++){
    const a=pts[i],b=pts[(i+1)%pts.length],an=Math.hypot(a.dx,a.dy)||1,bn=Math.hypot(b.dx,b.dy)||1;
    const ax=a.x-side*a.dy/an*width,ay=a.y+side*a.dx/an*width,bx=b.x-side*b.dy/bn*width,by=b.y+side*b.dx/bn*width;
    ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.strokeStyle=(Math.floor(i/3)%2)?"#ed3546":"#fff4e6";ctx.lineWidth=16;ctx.lineCap="butt";ctx.stroke();
  }
}
function drawKartLabel(k){
  ctx.save();ctx.translate(k.x,k.y);ctx.fillStyle="#06283ddd";ctx.beginPath();ctx.roundRect(-31,-39,62,15,6);ctx.fill();ctx.fillStyle=k.color;ctx.font="900 9px system-ui";ctx.textAlign="center";ctx.fillText(k.name,0,-28);
  ctx.fillStyle="#fff";ctx.font="800 9px system-ui";ctx.fillText(String(k.index+1),0,3);ctx.restore();
}
function drawPlayerMarker(k){
  if(!k)return;const pulse=2+Math.sin(performance.now()/130)*2;ctx.save();ctx.translate(k.x,k.y-42);ctx.fillStyle="#fff16a";ctx.strokeStyle="#173443";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-10,-13-pulse);ctx.lineTo(10,-13-pulse);ctx.lineTo(0,0);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
}
function traceTrack(track,offset=0){const pts=track.line;ctx.beginPath();pts.forEach((p,i)=>{if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);});ctx.closePath();}
function drawGround(track,theme){
  if(theme==="lagoon"){
    for(let i=0;i<18;i++){ctx.fillStyle=i%2?"#72e3dc":"#41d7d4";ctx.globalAlpha=.35;ctx.beginPath();ctx.ellipse(120+i*104,1300-(i%4)*95,62,14,Math.sin(i)*.2,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    ctx.fillStyle="#f4d688";ctx.beginPath();ctx.ellipse(1030,860,250,165,.2,0,Math.PI*2);ctx.fill();
  } else if(theme==="jungle"){
    for(let i=0;i<90;i++){ctx.fillStyle=i%2?"#238e50":"#2b9e52";ctx.globalAlpha=.17;ctx.beginPath();ctx.arc((i*197)%1900,(i*313)%1600,35+(i%4)*12,0,7);ctx.fill();}ctx.globalAlpha=1;
  } else {
    ctx.fillStyle="#1b235e";for(let i=0;i<36;i++){const x=(i*139)%1900,y=(i*237)%1600;ctx.fillRect(x,y,50+(i%4)*13,75+(i%6)*21);ctx.fillStyle=i%2?"#302e81":"#252b74";ctx.fillRect(x+6,y+9,8,8);ctx.fillRect(x+23,y+9,8,8);ctx.fillStyle="#1b235e";}
  }
}
function drawDecorations(track){
  for(const d of track.decorations){if(d.x<state.camera.x-850||d.x>state.camera.x+850||d.y<state.camera.y-550||d.y>state.camera.y+550)continue;
    const theme=track.def.theme,s=d.scale;ctx.save();ctx.translate(d.x,d.y);ctx.scale(s,s);
    if(theme==="lagoon"){
      ctx.strokeStyle="#8a5534";ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(0,15);ctx.quadraticCurveTo(-3,-15,7,-38);ctx.stroke();
      for(let i=0;i<6;i++){ctx.save();ctx.rotate(i*Math.PI/3);ctx.fillStyle=i%2?"#28a65d":"#39c878";ctx.beginPath();ctx.ellipse(8,-35,25,8,-.25,0,Math.PI*2);ctx.fill();ctx.restore();}
      if(d.type===0){ctx.fillStyle="#ffe378";ctx.beginPath();ctx.arc(2,3,9,0,7);ctx.fill();}
    }else if(theme==="jungle"){
      ctx.fillStyle="#76513b";ctx.fillRect(-5,-13,10,39);ctx.fillStyle=d.type%2?"#20a74e":"#35bd58";ctx.beginPath();ctx.arc(0,-16,25,0,7);ctx.fill();ctx.fillStyle="#a1e34a";ctx.beginPath();ctx.arc(-9,-22,11,0,7);ctx.fill();
    }else{
      ctx.fillStyle=d.type%2?"#ff43cd":"#40f2ff";ctx.globalAlpha=.6;ctx.fillRect(-3,-25,50,46);ctx.globalAlpha=1;ctx.fillStyle="#222747";ctx.fillRect(0,-22,42,40);ctx.fillStyle=d.type%2?"#f4cd55":"#4bf8fa";for(let j=0;j<4;j++)ctx.fillRect(5+(j%2)*19,-16+Math.floor(j/2)*16,8,7);
    }
    ctx.restore();
  }
}
function drawStartLine(track){const p=track.line[0],n=Math.hypot(p.dx,p.dy)||1,tx=p.dx/n,ty=p.dy/n;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(ty,tx)+Math.PI/2);for(let i=0;i<12;i++){ctx.fillStyle=i%2?"#202a35":"#fff";ctx.fillRect(-track.width/2+i*14,-7,14,7);ctx.fillStyle=i%2?"#fff":"#202a35";ctx.fillRect(-track.width/2+i*14,0,14,7);}ctx.restore();}
function drawPickups(track){
  for(const c of track.coins){if(!c.active||Math.abs(c.x-state.camera.x)>780||Math.abs(c.y-state.camera.y)>500)continue;ctx.fillStyle="#f7b92b";ctx.beginPath();ctx.ellipse(c.x,c.y,10,13,Math.sin(performance.now()/300+c.x)*.4,0,7);ctx.fill();ctx.strokeStyle="#fff29b";ctx.lineWidth=3;ctx.stroke();}
  for(const b of track.boxes){if(!b.active)continue;ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.sin(performance.now()/370+b.x)*.09);ctx.fillStyle="#ee4fc7";ctx.beginPath();ctx.roundRect(-16,-16,32,32,6);ctx.fill();ctx.strokeStyle="#fff2a1";ctx.lineWidth=3;ctx.stroke();ctx.fillStyle="#fff";ctx.font="900 24px system-ui";ctx.textAlign="center";ctx.fillText("?",0,9);ctx.textAlign="left";ctx.restore();}
}
function drawEffects(){for(const p of state.particles){ctx.globalAlpha=clamp(p.life/.45,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3+p.life*5,0,7);ctx.fill();}ctx.globalAlpha=1;}

function drawMenu(){
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,"#078ca6");g.addColorStop(.55,"#14bc9d");g.addColorStop(1,"#f8bd54");ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(let i=0;i<15;i++){ctx.fillStyle=i%2?"#fff":"#c7ffff";ctx.globalAlpha=.12;ctx.beginPath();ctx.arc((i*113+40)%W,90+(i*79)%550,18+(i%4)*7,0,7);ctx.fill();}ctx.globalAlpha=1;
  ctx.save();ctx.translate(640,140);ctx.rotate(-.04);ctx.fillStyle="#08374f";ctx.beginPath();ctx.roundRect(-345,-75,690,152,28);ctx.fill();ctx.strokeStyle="#ffdc5a";ctx.lineWidth=6;ctx.stroke();ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="1000 59px system-ui";ctx.fillText("TURBO TIKI",0,-4);ctx.fillStyle="#ffe763";ctx.font="1000 47px system-ui";ctx.fillText("KART",0,54);ctx.restore();
  ctx.fillStyle="#063a4f";ctx.textAlign="center";ctx.font="700 18px system-ui";ctx.fillText("PICK YOUR PARADISE • THEN LET IT RIP",640,251);
  const names=TRACKS;
  names.forEach((t,i)=>{const y=284+i*83,selected=state.selected===i;rounded(ctx,351,y,578,68,17,selected?"#fff4ce":"#06435ddd",selected?"#ffcc3e":"#6be6d2");ctx.fillStyle=selected?"#063d52":"#fff";ctx.textAlign="left";ctx.font="900 23px system-ui";ctx.fillText(`${i+1}. ${t.name}`,378,y+30);ctx.font="600 15px system-ui";ctx.fillStyle=selected?"#286473":"#b7f2e8";ctx.fillText(t.subtitle,380,y+53);ctx.fillStyle=t.accent;ctx.beginPath();ctx.arc(891,y+34,14,0,7);ctx.fill();});
  rounded(ctx,427,544,426,66,19,"#ffdc4c","#fff7bc");ctx.fillStyle="#073a50";ctx.textAlign="center";ctx.font="1000 28px system-ui";ctx.fillText("START RACE  ▶",640,587);
  ctx.fillStyle="#fff";ctx.font="700 15px system-ui";ctx.fillText("WASD / ARROWS drive   •   SHIFT drift   •   SPACE item   •   P pause   •   M mute",640,645);
  ctx.fillStyle="#d9fff4";ctx.font="600 13px system-ui";ctx.fillText("8 drivers • 3 laps • collect coins and unleash your tiki power!",640,674);ctx.textAlign="left";
}
function drawCountdown(){const go=state.countdown<=0,text=go?"GO!":String(Math.ceil(state.countdown));ctx.save();ctx.shadowColor="#061c30";ctx.shadowBlur=18;ctx.fillStyle=go?"#fff16a":"#fff";ctx.strokeStyle="#07324a";ctx.lineWidth=9;ctx.textAlign="center";ctx.textBaseline="middle";ctx.font=go?"1000 124px system-ui":"1000 156px system-ui";ctx.strokeText(text,640,350);ctx.fillText(text,640,350);ctx.restore();ctx.textAlign="left";ctx.textBaseline="alphabetic";}
function drawResults(){
  const theme=TRACKS[state.trackIndex].theme;
  const colors=theme==="lagoon"?["#08aeb5","#46d9ad","#ffe08a"]:theme==="jungle"?["#13684b","#39ad5e","#b8de55"]:["#241865","#7d36a8","#ee59c5"];
  const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,colors[0]);bg.addColorStop(.58,colors[1]);bg.addColorStop(1,colors[2]);ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  ctx.fillStyle="#ffffff18";for(let i=0;i<12;i++){ctx.beginPath();ctx.arc((i*137+55)%W,100+(i*71)%520,24+(i%3)*14,0,Math.PI*2);ctx.fill();}
  drawConfetti();
  const order=state.finishOrder.slice();for(const k of state.karts.slice().sort((a,b)=>b.lap+b.progress-(a.lap+a.progress)))if(!order.includes(k))order.push(k);if(!order.includes(state.player))order.push(state.player);
  const win=order[0]||state.player;
  ctx.textAlign="center";ctx.fillStyle="#fff";ctx.strokeStyle="#12394d";ctx.lineWidth=6;ctx.font="1000 43px system-ui";const title=win===state.player?"TIKI CHAMPION!":"PODIUM PARTY!";ctx.strokeText(title,640,55);ctx.fillText(title,640,55);
  ctx.fillStyle="#fff9d0";ctx.font="800 16px system-ui";ctx.fillText(`${TRACKS[state.trackIndex].name}  •  FINAL CLASSIFICATION`,640,83);
  drawPodium(order);
  rounded(340,414,600,184,20,"#07324beF","#fff0a0");
  order.forEach((k,i)=>{
    const y=438+i*20,medals=["#ffd84f","#d8e5f1","#d88a50"],medal=medals[i];
    ctx.fillStyle=i<3?medal:"#92b5bb";ctx.beginPath();ctx.arc(371,y-5,8,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=i<3?"#243448":"#fff";ctx.textAlign="center";ctx.font="900 10px system-ui";ctx.fillText(i===0?"1":i===1?"2":i===2?"3":String(i+1),371,y-1);
    ctx.textAlign="left";ctx.fillStyle=k.color;ctx.beginPath();ctx.arc(399,y-5,6,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#fff";ctx.font="800 15px system-ui";ctx.fillText(k.name,416,y);
    ctx.textAlign="right";ctx.fillStyle="#dbf7f1";ctx.font="700 14px system-ui";ctx.fillText(k.finishTime?formatTime(k.finishTime):"DNF",913,y);
  });
  const best=Number(localStorage.getItem(bestKey(state.trackIndex))||0);ctx.textAlign="center";ctx.fillStyle="#fff8c7";ctx.font="800 14px system-ui";ctx.fillText(`YOUR TIME ${formatTime(state.player.finishTime)}     •     BEST ${best?formatTime(best):"—"}`,640,617);
  rounded(346,637,274,61,18,"#ffe04f","#fff9cf");rounded(660,637,274,61,18,"#f254ba","#fff3fb");
  ctx.fillStyle="#15374a";ctx.font="1000 20px system-ui";ctx.fillText("RACE AGAIN  ↻",483,675);ctx.fillStyle="#fff";ctx.fillText("TRACK MENU  ☰",797,675);ctx.textAlign="left";
}

function drawPodium(order){
  const steps=[{x:382,y:281,w:158,h:94,color:"#c5d7e5",rank:1},{x:561,y:236,w:158,h:139,color:"#ffd84f",rank:0},{x:740,y:305,w:158,h:70,color:"#d99561",rank:2}];
  steps.forEach(s=>{ctx.fillStyle="#153c50";ctx.fillRect(s.x,s.y,s.w,s.h);ctx.fillStyle=s.color;ctx.fillRect(s.x,s.y,s.w,10);ctx.fillStyle="#ffffff22";ctx.fillRect(s.x+10,s.y+12,10,s.h-12);ctx.fillStyle=s.color;ctx.textAlign="center";ctx.font="1000 31px system-ui";ctx.fillText(String(s.rank+1),s.x+s.w/2,s.y+s.h-15);});
  [{idx:1,k:order[0]},{idx:0,k:order[1]},{idx:2,k:order[2]}].forEach(({idx,k})=>{
    if(!k)return;const s=steps[idx],cx=s.x+s.w/2,cy=s.y-28;drawKart(ctx,{...k,x:cx,y:cy,angle:-Math.PI/2},performance.now());
    ctx.fillStyle="#082d45eF";ctx.beginPath();ctx.roundRect(cx-53,cy-42,106,17,7);ctx.fill();ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="900 12px system-ui";ctx.fillText(k.name,cx,cy-30);
  });
}
function drawConfetti(){
  const palette=["#ffe34e","#ff5e7d","#61f2d0","#fff","#a46bff","#ff9a38"],time=performance.now()/1000;
  for(let i=0;i<105;i++){
    const x=(i*97+Math.sin(time*1.7+i)*24)%W,y=((i*67+time*(95+i%5*19))%(H+30))-15;
    ctx.save();ctx.translate(x,y);ctx.rotate(time*2+i);ctx.fillStyle=palette[i%palette.length];ctx.fillRect(-4,-6,8,12);ctx.restore();
  }
}
