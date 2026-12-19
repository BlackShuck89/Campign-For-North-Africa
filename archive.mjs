import {importTheater} from './theater.mjs'
import {randomBytes,randomInt} from 'node:crypto'
import {validate,quantities} from './logistics.mjs'
import {weatherTypes} from './combat.mjs'
import {land,route} from './terrain.mjs'
import {flight} from './air.mjs'

const format='campaign-desk/1'
const maxBytes=8*1024*1024
function check(ok,reason='Invalid campaign file'){
  if(!ok)throw new Error(reason,{cause:'input'})
}
const nameOK=n=>typeof n==='string'&&n.trim()&&n.length<=80
const whole=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max
export function exportCampaign(c,view){
  const {stage,weather,coordinated}=view
  const units=view.units.map(({cid,editor,revision,...unit})=>unit)
  const archive={format,theater:view.theater,name:c.name,stage,weather,coordinated,units}
  check(units.length<=5000&&Buffer.byteLength(JSON.stringify(archive))<=maxBytes,'Campaign exceeds the portable format limits')
  return archive
}

function validateUnit(u,stage){
  check(u&&Number.isSafeInteger(u.id)&&u.id>0&&['Axis','Allies'].includes(u.side)&&nameOK(u.name))
  check(quantities(u.stock,7)&&quantities(u.workshop,2)&&!validate(u.plan))
  check(whole(u.morale,100)&&whole(u.fought,stage))
  check(u.position===null||land(u.position))
  if(u.destination!==null)check(land(u.destination)&&u.destination!==u.position&&route(u.position,u.destination)?.km===u.plan.km)
  if(u.arrival!==null){
    const a=u.arrival
    check(a&&whole(a.due,stage+999)&&a.due>stage&&quantities(a.stock,7)&&a.stock.some(Boolean))
  }
  if(u.air!==null){
    const a=u.air
    check(a&&land(u.position)&&u.destination===null&&quantities(a.ready,3)&&quantities(a.service,3))
    check(whole(a.capacity,9999)&&a.ready.every((n,i)=>n+a.service[i]<=9999))
    check(a.order===null||(a.order&&typeof a.order==='object'&&!flight(u).error))
  }
}

export function importCampaign(db,user,file,copy=true){
  check(file?.format===format&&nameOK(file.name)&&whole(file.stage,999999999)&&file.stage>0)
  check(weatherTypes.includes(file.weather)&&[0,1].includes(file.coordinated))
  check(Array.isArray(file.units)&&file.units.length<=5000&&Buffer.byteLength(JSON.stringify(file))<=maxBytes)
  const theater=importTheater(file.theater)
  const ids=new Map()
  for(const u of file.units){
    validateUnit(u,file.stage)
    if(theater.budget&&u.destination!==null)check(route(u.position,u.destination).cost<=theater.budget,'Movement exceeds scenario budget')
    check(!ids.has(u.id),'Duplicate formation')
    ids.set(u.id,{id:randomInt(1,2**47),unit:u})
  }
  const code=()=>randomBytes(18).toString('hex')
  db.exec('BEGIN IMMEDIATE')
  try{
    const cid=db.prepare('INSERT INTO campaigns(name,axis,allies,stage,weather,coordinated) VALUES(?,?,?,?,?,?)')
      .run(copy?file.name.slice(0,73)+' (copy)':file.name,code(),code(),file.stage,file.weather,file.coordinated).lastInsertRowid
    db.prepare("INSERT INTO members(cid,user,side) VALUES(?,?,'GM')").run(cid,user)
    db.prepare('UPDATE campaigns SET theater=? WHERE id=?').run(JSON.stringify(theater),cid)
    const add=db.prepare(`INSERT INTO units(id,cid,side,name,stock,revision,editor,position,destination,source,
      morale,fought,arrival,air,plan,workshop) VALUES(?,?,?,?,?,1,?,?,?,?,?,?,?,?,?,?)`)
    const json=JSON.stringify
    for(const {id,unit:u} of ids.values()){
      const source=ids.get(u.source)
      if(u.source!==null)check(source&&source.id!==id&&source.unit.side===u.side&&land(source.unit.position)&&land(u.position),'Invalid supply link')
      add.run(id,cid,u.side,u.name,json(u.stock),user,u.position,u.destination,source?.id??null,
        u.morale,u.fought,json(u.arrival),json(u.air),json(u.plan),json(u.workshop))
    }
    db.exec('COMMIT')
    return cid
  }catch(e){db.exec('ROLLBACK');throw e}
}
