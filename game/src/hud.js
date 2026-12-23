const rounded=(ctx,x,y,w,h,r,fill,stroke)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}};
export function drawHUD(ctx,state,track,karts,player,scale=1){
  const place=state.countdown>0?player.gridPlace:karts.slice().sort((a,b)=>b.lap*track.length+b.progress*track.length-(a.lap*track.length+a.progress*track.length)).indexOf(player)+1;
  rounded(ctx,24,22,236,92,18,"#082d45df","#66f4db");ctx.fillStyle="#fff";ctx.font="900 38px system-ui";ctx.fillText(`${place}${place===1?"st":place===2?"nd":place===3?"rd":"th"}`,42,68);ctx.font="700 17px system-ui";ctx.fillStyle="#a9f8ed";ctx.fillText("POSITION",44,96);ctx.fillStyle="#fff";ctx.font="800 22px system-ui";ctx.fillText("/ 8",135,69);
  rounded(ctx,278,22,180,92,18,"#082d45df","#ffc75b");ctx.fillStyle="#fff";ctx.font="800 18px system-ui";ctx.fillText(`LAP ${Math.min(3,player.lap+1)} / 3`,300,60);ctx.fillStyle="#a9f8ed";ctx.font="700 17px system-ui";ctx.fillText(formatTime(state.raceTime),300,91);
  rounded(ctx,24,128,175,52,15,"#082d45df","#ffdc64");ctx.fillStyle="#ffd944";ctx.font="800 22px system-ui";ctx.fillText(`● ${player.coins} / 10`,45,163);
  rounded(ctx,24,192,175,52,15,"#082d45df",player.item?"#ffcf54":"#7094a2");ctx.font="800 17px system-ui";ctx.fillStyle=player.item?"#ffe676":"#d8e7ec";ctx.fillText(player.item?`▣ ${player.item.toUpperCase()}`:"▣ EMPTY",42,225);
  rounded(ctx,1032,22,224,205,17,"#082d45df","#72e9d8");ctx.fillStyle="#91f4e3";ctx.font="800 16px system-ui";ctx.fillText("RACE ORDER",1050,50);
  const ranking=state.countdown>0?karts.slice().sort((a,b)=>a.gridPlace-b.gridPlace):karts.slice().sort((a,b)=>(b.lap+b.progress)-(a.lap+a.progress));ranking.forEach((k,i)=>{const y=78+i*18;ctx.fillStyle=k.color;ctx.beginPath();ctx.arc(1058,y-5,5,0,7);ctx.fill();ctx.fillStyle=k===player?"#fff0a3":"#e4f5f7";ctx.font="700 14px system-ui";ctx.fillText(`${i+1}. ${k.name}`,1072,y);});
  rounded(ctx,1018,575,238,116,18,"#082d45e8","#79e9dc");ctx.fillStyle="#fff";ctx.font="900 36px system-ui";ctx.fillText(`${Math.round(player.speed*.72)}`,1040,623);ctx.font="700 15px system-ui";ctx.fillStyle="#a7e5e3";ctx.fillText("KM/H",1044,648);ctx.fillStyle="#233d4c";ctx.beginPath();ctx.roundRect(1040,663,192,9,5);ctx.fill();ctx.fillStyle="#48f3d0";ctx.beginPath();ctx.roundRect(1040,663,192*Math.min(1,player.speed/player.maxSpeed),9,5);ctx.fill();
  drawMini(ctx,track,karts);
  ctx.fillStyle="#e8ffffcc";ctx.font="600 13px system-ui";ctx.fillText("WASD / ↑↓←→ drive   SHIFT drift   SPACE item   P pause   M mute",350,696);
  if(state.paused){rounded(ctx,420,275,440,160,26,"#062b3def","#6af4d5");ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="900 44px system-ui";ctx.fillText("PAUSED",640,345);ctx.font="700 18px system-ui";ctx.fillText("Press P or Esc to get back in the race",640,390);ctx.textAlign="left";}
}
function drawMini(ctx,track,karts){
  const x=1060,y=258,w=178,h=126, pts=track.line;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const p of pts){minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);}const s=Math.min(w/(maxX-minX),h/(maxY-minY));
  rounded(ctx,x-12,y-14,w+24,h+28,15,"#062b3cdd","#73d9ca");ctx.beginPath();pts.forEach((p,i)=>{const px=x+7+(p.x-minX)*s,py=y+6+(p.y-minY)*s;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});ctx.closePath();ctx.strokeStyle="#a9f2db";ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle="#4a5962";ctx.lineWidth=4;ctx.stroke();
  for(const k of karts){const px=x+7+(k.x-minX)*s,py=y+6+(k.y-minY)*s;ctx.fillStyle=k.color;ctx.beginPath();ctx.arc(px,py,k===karts[0]?4:3,0,Math.PI*2);ctx.fill();}
}
export function formatTime(t){const m=Math.floor(t/60),s=Math.floor(t%60),d=Math.floor(t*100)%100;return `${m}:${String(s).padStart(2,"0")}.${String(d).padStart(2,"0")}`;}
