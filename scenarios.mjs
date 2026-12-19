import {setupScenario,ports,sides} from './theater.mjs'
import {blank,quantities} from './logistics.mjs'
import {land} from './terrain.mjs'
import {weatherTypes} from './combat.mjs'

export function preset(key){
  const t=setupScenario(key)
  const fronts=key==='oasis'?[104,110]:[103,136]
  return {format:'desk-scenario/1',name:t.name,hex:t.hex,goal:t.goal,budget:6,weather:'Clear',
    units:sides.flatMap((side,i)=>[
      {side,name:side+' Harbor',position:ports[side],stock:[0,3000,2000,2000,1000,20,0],morale:75},
      {side,name:side+' Column',position:fronts[i],stock:[200,3000,2500,1500,800,12,6],morale:75}
    ])}
}
export function scenarioFile(d,key='custom'){
  const check=(ok,msg)=>{if(!ok)throw Error(msg,{cause:'input'})}
  const named=s=>typeof s==='string'&&s.trim()&&s.length<=80
  check(d?.format==='desk-scenario/1'&&named(d.name),'Provide a scenario title of 1–80 characters.')
  check(land(d.hex)&&Number.isInteger(d.goal)&&d.goal>0&&d.goal<=99,'Choose a land objective and 1–99 points.')
  check(weatherTypes.includes(d.weather)&&Number.isInteger(d.budget)&&d.budget>=5&&d.budget<=99,'Choose weather and a movement budget of 5–99.')
  check(Array.isArray(d.units)&&d.units.length>=2&&d.units.length<=30,'Use 2–30 formations.')
  const theater=setupScenario(key,d.hex,d.goal)
  theater.budget=d.budget
  const units=d.units.map((u,i)=>{
    check(u&&named(u.name)&&sides.includes(u.side)&&land(u.position),'Check the name, team and land hex for formation '+(i+1))
    check(quantities(u.stock,7)&&Number.isInteger(u.morale)&&u.morale>=0&&u.morale<=100,'Invalid strength or morale for formation '+(i+1))
    const mobile=u.stock[0]>0
    const plan=mobile?{...blank,water:3,food:1,truck:0.35,tank:2}:blank
    return {id:i+1,name:u.name.trim(),side:u.side,stock:u.stock,position:u.position,morale:u.morale,
      plan,air:null,workshop:[0,0],arrival:null,source:null,destination:null,fought:0}
  })
  for(const side of sides)check(units.some(u=>u.side===side&&u.stock[0]),'Both sides need a staffed formation.')
  return {format:'campaign-desk/1',name:d.name.trim(),weather:d.weather,stage:1,coordinated:0,theater,units}
}
