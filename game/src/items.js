const ITEM_NAMES={rocket:"ROCKET",coconut:"COCONUT",shield:"SHIELD",magnet:"COIN MAGNET"};
export { ITEM_NAMES };
export function rollItem(){const r=Math.random();return r<.31?"rocket":r<.57?"coconut":r<.8?"shield":"magnet";}
export function useItem(k,karts,track,events){
  const item=k.item;if(!item)return false;k.item=null;
  if(item==="rocket"){k.boost=2.5;k.speed=Math.min(k.maxSpeed*1.65,k.speed+100);events.push({type:"boost",x:k.x,y:k.y,life:1});}
  if(item==="shield")k.shield=8;
  if(item==="magnet")k.magnet=9;
  if(item==="coconut"){
    const x=k.x-Math.cos(k.angle)*45,y=k.y-Math.sin(k.angle)*45;
    track.traps.push({x,y,life:12,owner:k.index});
  }
  return true;
}
export function updateItems(track,karts,dt,player,events){
  track.boxes.forEach(b=>{if(!b.active){b.respawn-=dt;if(b.respawn<=0)b.active=true;}});
  track.boxes.forEach(b=>{if(!b.active)return;for(const k of karts){if(k.finished||Math.hypot(k.x-b.x,k.y-b.y)>32)continue;b.active=false;b.respawn=7.5;if(!k.item)k.item=rollItem();else k.coins=Math.min(10,k.coins+1);if(k===player)events.push({type:"item",x:k.x,y:k.y,life:1});break;}});
  track.coins.forEach(c=>{if(!c.active)return;for(const k of karts){if(k.finished)continue;let d=Math.hypot(k.x-c.x,k.y-c.y);if(k.magnet>0&&d<155){c.x+=(k.x-c.x)*Math.min(1,dt*3);c.y+=(k.y-c.y)*Math.min(1,dt*3);d=Math.hypot(k.x-c.x,k.y-c.y);}if(d<22){c.active=false;k.coins=Math.min(10,k.coins+1);if(k===player)events.push({type:"coin",x:k.x,y:k.y,life:.8});break;}}});
  track.traps=track.traps||[];
  for(const trap of track.traps){trap.life-=dt;for(const k of karts){if(k.index!==trap.owner&&k.shield<=0&&Math.hypot(k.x-trap.x,k.y-trap.y)<27){k.spin=1.7;k.speed*=.38;trap.life=0;events.push({type:"spin",x:k.x,y:k.y,life:1});}}}
  track.traps=track.traps.filter(t=>t.life>0);
}
