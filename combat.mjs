import {flight} from './air.mjs'
import {tiles,land} from './terrain.mjs'
export const weatherTypes=['Clear','Haze','Sandstorm']
export const penalties=[0,10,30]
export function adjacent(a,b){
  if(!land(a)||!land(b))return false
  return Math.hypot(tiles[a].cx-tiles[b].cx,tiles[a].cy-tiles[b].cy)<45
}
export function readiness(u,stage,attack){
  if(!land(u.position))return 'Off map'
  if(!u.stock[0])return 'No personnel'
  if(u.fought===stage)return 'Already engaged'
  if(attack&&u.morale<25)return 'Morale below 25'
  if(attack&&u.stock[4]<=(u.plan.ammo+flight(u).ammo))return 'No unreserved ammo'
  return ''
}
export function profile(u,weather,attack){
  const [people,,,,ammo,,tanks]=u.stock
  const need=Math.ceil(people/100)+tanks
  const cost=Math.max(0,Math.min(need,ammo-(u.plan.ammo+flight(u).ammo)))
  const cover=attack?0:({Ridge:30,Dunes:15,Oasis:10}[tiles[u.position].type]||0)
  const modifier=attack?-penalties[weatherTypes.indexOf(weather)]:cover
  const power=(people+40*tanks)*(.5+u.morale/200)*(.35+.65*cost/need)*(1+modifier/100)
  return {cost,need,modifier,power}
}
export function battle(a,b,weather,dice){
  const stats=[profile(a,weather,true),profile(b,weather,false)]
  const scores=stats.map((s,i)=>Math.round(s.power*(.8+.06*dice[i])*100)/100)
  return [a,b].map((u,i)=>{
    const ratio=scores[1-i]/(scores[0]+scores[1])
    const outcome=scores[i]===scores[1-i]?'Draw':ratio<.5?'Won':'Lost'
    const casualties=Math.max(1,Math.round(u.stock[0]*ratio*.15))
    const tanks=Math.round(u.stock[6]*ratio*.2)
    const morale=Math.max(0,Math.min(100,u.morale+({Won:4,Draw:-5,Lost:-15})[outcome]))
    const ammo=stats[i].cost
    const stock=u.stock.slice()
    stock[0]-=casualties
    stock[4]-=ammo
    stock[6]-=tanks
    const note=[outcome,weather,tiles[u.position].label,'Roll '+dice[i],'Score '+scores[i],
      casualties+' casualties',tanks+' tanks lost',ammo+' kg ammo used','Morale '+u.morale+' → '+morale].join(' · ')
    return {stock,morale,note}
  })
}
