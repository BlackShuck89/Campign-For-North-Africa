import {tiles,land} from './terrain.mjs'

export const aircraft=['Scouts','Bombers','Fighters']
export const missions=['Reconnaissance','Bombing','Interception']
const radii=[180,140,100]
export function distance(a,b){
  const origin=tiles[a],target=tiles[b]
  return Math.round(Math.hypot(origin.cx-target.cx,origin.cy-target.cy)*10/44)
}
export function flight(u,order=u.air?.order){
  if(!order)return {fuel:0,ammo:0}
  const {type,hex,count}=order
  if(!u.air||!land(u.position)||!land(hex)||!Number.isInteger(type)||!missions[type])
    return {error:'Choose a mission and a land hex'}
  if(!Number.isInteger(count)||count<1||count>u.air.ready[type])
    return {error:'Choose a positive number of available '+aircraft[type].toLowerCase()}
  const km=distance(u.position,hex)
  if(km>radii[type])return {error:'Outside the '+radii[type]+' km mission radius'}
  const fuel=count*(20+2*km*[1,3,2][type])
  const ammo=count*[0,100,15][type]
  const note=missions[type]+' · '+tiles[hex].label+' · '+count+' aircraft · '+km+' km radius · '+fuel+' L fuel · '+ammo+' kg ammo'
  return {fuel,ammo,note}
}

// Compute from opening positions. Never change the GM's reviewed snapshot.
export function resolveAir(units,weather){
  const results=new Map(units.map(u=>[u.id,{air:structuredClone(u.air),notes:[],damage:0}]))
  const sorties=[]
  for(const u of units){
    if(!u.air)continue
    const {air,notes}=results.get(u.id)
    const order=air.order
    air.order=null
    for(let i=0;i<3;i++){
      const repaired=Math.min(air.service[i],air.capacity)
      air.ready[i]+=repaired
      air.service[i]-=repaired
      if(repaired)notes.push(aircraft[i]+' repaired '+repaired)
    }
    if(order)sorties.push({u,...order,lost:0,remaining:order.count})
  }
  // Each patrolling fighter can engage one aircraft over its assigned hex.
  for(const raid of sorties.filter(s=>s.type!==2)){
    for(const patrol of sorties){
      if(patrol.type!==2||patrol.u.side===raid.u.side||patrol.hex!==raid.hex)continue
      const engaged=Math.min(patrol.remaining,raid.remaining)
      if(!engaged)continue
      patrol.remaining-=engaged
      raid.remaining-=engaged
      raid.lost+=Math.floor(engaged/3)
      patrol.lost+=Math.floor(engaged/5)
    }
  }
  for(const s of sorties){
    const {u,hex,count,type,lost,remaining}=s
    const {air,notes}=results.get(u.id)
    const service=Math.ceil((count-lost)/4)
    air.ready[type]-=lost+service
    air.service[type]+=service
    notes.push(flight(u).note+' · '+lost+' lost · '+service+' sent for service')
    if(type===2){
      notes.push((count-remaining)+' intercepted')
      continue
    }
    if(!remaining){notes.push('Flight turned back');continue}
    const contacts=units.filter(v=>v.side!==u.side&&v.position===hex)
    if(type===0){
      results.get(u.id).sighting={hex,note:contacts.length?contacts.length+' contact(s)'+(weather==='Haze'?' · Haze':' · '+contacts.reduce((n,v)=>n+v.stock[0],0)+' personnel · '+contacts.reduce((n,v)=>n+v.stock[6],0)+' tanks'):'Clear of contacts'}
      notes.push(contacts.length?contacts.map(v=>weather==='Haze'?'Unidentified formation':
        v.name+' ('+v.stock[0]+' personnel, '+v.stock[6]+' tanks)').join(' / '):'No contacts')
    }else{
      let hits=remaining*(weather==='Haze'?1:2)
      let total=0
      for(const v of contacts){
        const result=results.get(v.id)
        const casualties=Math.min(hits,v.stock[0]-result.damage)
        result.damage+=casualties
        total+=casualties
        hits-=casualties
      }
      notes.push(total+' personnel casualties inflicted')
    }
  }
  for(const r of results.values())if(r.damage)r.notes.push('Air raid · '+r.damage+' personnel casualties')
  return results
}
