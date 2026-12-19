import {land,tiles} from './terrain.mjs'
import {quantities} from './logistics.mjs'

export const sides=['Axis','Allies']
export const ports={Axis:49,Allies:94}
export const cargo=['Fuel','Water','Food','Ammo']
export const scenarios={
  open:{name:'Open play',hex:null,goal:0},
  coast:{name:'Coastal crossing',hex:60,goal:3},
  oasis:{name:'Oasis watch',hex:155,goal:5}
}
function check(ok,message='Invalid theater data'){
  if(!ok)throw Error(message,{cause:'input'})
}
export function setupScenario(key='open',hex,goal){
  check(typeof key==='string')
  const scenario=key==='custom'?{name:'Custom objective',hex:Number(hex),goal:Number(goal)}:
    Object.hasOwn(scenarios,key)?scenarios[key]:null
  check(scenario&&(key==='open'||(land(scenario.hex)&&Number.isInteger(scenario.goal)&&scenario.goal>0&&scenario.goal<=99)),'Choose a land objective and 1–99 points')
  const team=()=>({order:'Hold',queue:[0,0,0,0],intel:[]})
  return {key,...scenario,score:{Axis:0,Allies:0},captives:{Axis:0,Allies:0},Axis:team(),Allies:team()}
}
export const orders=['Hold','Interdict',...cargo.flatMap(n=>[n,'Escort '+n])]
export function importTheater(raw){
  if(raw===undefined)return setupScenario()
  const t=setupScenario(raw.key,raw.hex,raw.goal)
  if(raw.budget!==undefined){
    check(Number.isInteger(raw.budget)&&raw.budget>=5&&raw.budget<=99)
    t.budget=raw.budget
  }
  for(const s of sides){
    const f=raw[s]
    check(f&&orders.includes(f.order)&&quantities(f.queue,4)&&quantities([raw.score?.[s],raw.captives?.[s]],2))
    check(Array.isArray(f.intel)&&f.intel.length<=12)
    for(const i of f.intel)check(i&&land(i.hex)&&Number.isSafeInteger(i.stage)&&i.stage>0&&typeof i.note==='string'&&i.note.length<=400)
    t[s]={order:f.order,queue:f.queue,intel:f.intel.map(({stage,hex,note})=>({stage,hex,note}))}
    t.score[s]=raw.score[s]
    t.captives[s]=raw.captives[s]
  }
  return t
}
export function winner(t){
  if(!t.goal||Math.max(t.score.Axis,t.score.Allies)<t.goal)return ''
  return t.score.Axis===t.score.Allies?'Draw':t.score.Axis>t.score.Allies?'Axis':'Allies'
}
export function resolveTheater(t,units,stage,weather,air,log){
  const report=(side,name,note)=>log(side,'theater',{name,note})
  for(const side of sides){
    const f=t[side],enemy=side==='Axis'?'Allies':'Axis'
    const escort=f.order.startsWith('Escort ')
    const item=cargo.indexOf(f.order.replace('Escort ',''))
    if(item>=0){
      const sent=escort?750:1000
      const loss=t[enemy].order==='Interdict'?(escort?75:500):0
      f.queue[item]+=sent-loss
      check(quantities(f.queue,4),'Port storage full')
      report(side,'Convoy',f.order+' · '+sent+' sent · '+loss+' lost · '+(sent-loss)+' reached port')
      if(loss)report(enemy,'Interdiction','Intercepted '+loss+' cargo units')
    }
    const atPort=units.filter(u=>u.position===ports[side])
    const receiver=atPort.find(u=>u.side===side)
    const blocked=atPort.some(u=>u.side!==side&&u.stock[0])
    let capacity=weather==='Sandstorm'?250:500
    if(receiver&&!blocked){
      const before=capacity
      for(let i=0;i<4;i++){
        const amount=Math.min(capacity,f.queue[i],999999999-receiver.stock[i+1])
        receiver.stock[i+1]+=amount
        f.queue[i]-=amount
        capacity-=amount
      }
      if(before>capacity)report(side,'Port '+tiles[ports[side]].label,(before-capacity)+' unloaded to '+receiver.name)
    }else if(f.queue.some(Boolean))report(side,'Port closed',blocked?'Contested hex':'No receiving formation')
    for(const u of units.filter(u=>u.side===side)){
      const sighting=air.get(u.id)?.sighting
      if(sighting)f.intel.unshift({stage,...sighting})
    }
    f.intel=f.intel.slice(0,12)
  }
  for(const s of sides)t[s].order='Hold'
  if(t.goal&&!winner(t)){
    const holders=new Set(units.filter(u=>u.position===t.hex&&u.stock[0]>0).map(u=>u.side))
    if(holders.size===1){
      const [s]=holders
      t.score[s]++
      for(const team of sides)report(team,t.name,s+' gained 1 point at '+tiles[t.hex].label+(winner(t)?' · Victory':''))
    }
  }
}
