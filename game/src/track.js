export const TRACKS = [
  { name: "Lagoon Loop", subtitle: "Salt air • sandy shortcuts", theme: "lagoon", sky: "#26c6d1", grass: "#23b96c", road: "#394450", accent: "#ff6d5d",
    points: [[350,620],[420,300],[700,210],[930,330],[1270,250],[1560,390],[1680,690],[1450,950],[1550,1240],[1190,1420],[850,1290],[590,1450],[300,1210],[180,920],[250,780]] },
  { name: "Jungle Twist", subtitle: "Canopy bends • watch the vines", theme: "jungle", sky: "#a8db50", grass: "#167c4e", road: "#394642", accent: "#ffb12f",
    points: [[330,610],[380,350],[620,190],[890,300],[1050,540],[1370,240],[1600,380],[1630,700],[1400,860],[1100,720],[900,1030],[1150,1290],[900,1460],[610,1290],[370,1430],[180,1190],[270,930],[520,820]] },
  { name: "Neon Bay City", subtitle: "Midnight lights • maximum drift", theme: "neon", sky: "#161d59", grass: "#223279", road: "#34364d", accent: "#ff55df",
    points: [[330,600],[400,300],[680,190],[1000,290],[1300,210],[1580,370],[1690,670],[1500,950],[1640,1220],[1300,1440],[1000,1280],[760,1470],[480,1290],[260,1390],[130,1110],[300,900],[550,970],[700,740],[540,540]] }
];

const lerp = (a,b,t) => a+(b-a)*t;
export function buildTrack(def) {
  const pts = def.points, line = [], samples = 18;
  for (let i=0;i<pts.length;i++) {
    const p0=pts[(i-1+pts.length)%pts.length], p1=pts[i], p2=pts[(i+1)%pts.length], p3=pts[(i+2)%pts.length];
    for (let j=0;j<samples;j++) {
      const t=j/samples, t2=t*t, t3=t2*t;
      const cat=(a,b,c,d)=>0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
      line.push({x:cat(p0[0],p1[0],p2[0],p3[0]),y:cat(p0[1],p1[1],p2[1],p3[1])});
    }
  }
  let length=0;
  for(let i=0;i<line.length;i++){const a=line[i],b=line[(i+1)%line.length];a.dx=b.x-a.x;a.dy=b.y-a.y;a.seg=Math.hypot(a.dx,a.dy);a.distance=length;length+=a.seg;}
  const decorations=[];
  let seed=def.name.length*727+13;
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<270;i++){
    const p=line[Math.floor(rnd()*line.length)], side=rnd()<.5?-1:1, off=205+rnd()*260;
    const n=Math.hypot(p.dx,p.dy)||1;
    decorations.push({x:p.x+side*(-p.dy/n)*off,y:p.y+side*(p.dx/n)*off,type:Math.floor(rnd()*4),scale:.65+rnd()*1.1});
  }
  const coins=[];
  for(let i=0;i<48;i++){const p=line[Math.floor((i+.35)*line.length/48)];coins.push({x:p.x,y:p.y,active:true});}
  const boxes=[];
  for(let i=0;i<9;i++){const p=line[Math.floor((i+.5)*line.length/9)];boxes.push({x:p.x,y:p.y,active:true,respawn:0});}
  return {def,line,length,decorations,coins,boxes,width:174};
}

export function nearestPoint(track,x,y) {
  const line=track.line; let best=Infinity, index=0, fraction=0, near=null;
  for(let i=0;i<line.length;i++){
    const a=line[i],b=line[(i+1)%line.length], vx=b.x-a.x,vy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((x-a.x)*vx+(y-a.y)*vy)/(vx*vx+vy*vy||1)));
    const px=a.x+vx*t,py=a.y+vy*t,d=(x-px)**2+(y-py)**2;
    if(d<best){best=d;index=i;fraction=t;near={x:px,y:py,dx:vx,dy:vy};}
  }
  const a=line[index], b=line[(index+1)%line.length];
  return {distance:Math.sqrt(best),index,progress:(a.distance+(b.distance-a.distance)*fraction)/track.length,point:near};
}
