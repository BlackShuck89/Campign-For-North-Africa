import {setupScenario,resolveTheater,orders} from './theater.mjs'
import {roles,permitted} from './command.mjs'
import {flight,resolveAir} from './air.mjs'
import {weatherTypes,adjacent,readiness,battle} from './combat.mjs'
import {land,route,tiles} from './terrain.mjs'
import {createHash,randomInt} from 'node:crypto'
import {blank,forecast,quantities,validate} from './logistics.mjs'

const sides=['Axis','Allies']
const stale='Record changed. Close and reopen to review the latest values.'
function check(ok,message){
  if(!ok)throw new Error(message,{cause:'input'})
}
export function ledger(db,notify=()=>{}){
  const sql=q=>db.prepare(q)
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE')
    try{
      const value=fn()
      db.exec('COMMIT')
      return value
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  transaction(()=>{
    db.exec('CREATE TABLE IF NOT EXISTS checkpoints(id INTEGER PRIMARY KEY AUTOINCREMENT,cid INTEGER,stage INTEGER,weather TEXT,units TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP)')
    // Additive migration of existing v0.1 saves. No rows are rewritten.
    for(const [table,key,type] of [
      ['campaigns','closed','INTEGER NOT NULL DEFAULT 0'],
      ['campaigns','theater','TEXT'],
      ['checkpoints','theater','TEXT'],
      ['members','role',"TEXT NOT NULL DEFAULT 'Commander'"],
      ['members','ready','INTEGER NOT NULL DEFAULT 0'],
      ['campaigns','coordinated','INTEGER NOT NULL DEFAULT 0'],
      ['campaigns','locked','INTEGER NOT NULL DEFAULT 0'],
      ['units','air','TEXT'],
      ['units','morale','INTEGER NOT NULL DEFAULT 75'],
      ['units','fought','INTEGER NOT NULL DEFAULT 0'],
      ['units','arrival','TEXT'],
      ['campaigns','weather',"TEXT NOT NULL DEFAULT 'Clear'"],
      ['units','position','INTEGER'],
      ['units','destination','INTEGER'],
      ['units','source','INTEGER'],
      ['units','plan',"TEXT NOT NULL DEFAULT '{}'"],
      ['units','workshop',"TEXT NOT NULL DEFAULT '[0,0]'"],
      ['campaigns','stage','INTEGER NOT NULL DEFAULT 1']
    ]){
      if(!sql('PRAGMA table_info('+table+')').all().some(col=>col.name===key))
        db.exec('ALTER TABLE '+table+' ADD COLUMN '+key+' '+type)
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS events(
        id INTEGER PRIMARY KEY, cid INTEGER, side TEXT, stage INTEGER, actor TEXT,
        kind TEXT, detail TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS event_lookup ON events(cid,side,id);
      CREATE INDEX IF NOT EXISTS team_units ON units(cid,side);
    `)
  })
  function unpack(row){
    return {...row,air:JSON.parse(row.air),arrival:JSON.parse(row.arrival),stock:JSON.parse(row.stock),workshop:JSON.parse(row.workshop),plan:{...blank,...JSON.parse(row.plan)}}
  }
  function read(c){
    const {stage,weather}=sql('SELECT stage,weather FROM campaigns WHERE id=?').get(c.id)
    const units=sql("SELECT * FROM units WHERE cid=? AND (side=? OR ?='GM') ORDER BY name,id")
      .all(c.id,c.side,c.side).map(unpack)
    const {coordinated,locked}=sql('SELECT coordinated,locked FROM campaigns WHERE id=?').get(c.id)
    const roster=sql("SELECT user,side,role,ready FROM members WHERE cid=? AND (side=? OR ?='GM') ORDER BY user").all(c.id,c.side,c.side)
    const points=c.side==='GM'?sql('SELECT id,stage,weather,created FROM checkpoints WHERE cid=? ORDER BY id DESC').all(c.id):[]
    const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
    const theater=JSON.parse(sql('SELECT theater FROM campaigns WHERE id=?').get(c.id).theater)??setupScenario()
    if(c.side!=='GM')delete theater[c.side==='Axis'?'Allies':'Axis']
    const version=hash([c.id,stage,weather,theater,units,coordinated,locked,roster.map(m=>[m.user,m.role])])
    const review=c.side==='GM'?hash([version,roster,points,sql('SELECT axis,allies,closed FROM campaigns WHERE id=?').get(c.id)]):null
    return {stage,weather,theater,units,review,version,roster,coordinated,locked,points}
  }
  function history(c,side,before){
    check(sides.includes(side)&&(side===c.side||c.side==='GM'),'Access denied')
    check(Number.isSafeInteger(before)&&before>0,'Invalid cursor')
    return sql('SELECT * FROM events WHERE cid=? AND side=? AND id<? ORDER BY id DESC LIMIT 25')
      .all(c.id,side,before).map(e=>({...e,detail:JSON.parse(e.detail)}))
  }
  function write(c,user,p){
    return transaction(()=>{
      const {side,action}=p
      const {stage,weather}=sql('SELECT stage,weather FROM campaigns WHERE id=?').get(c.id)
      function log(team,kind,detail){
        sql('INSERT INTO events(cid,side,stage,actor,kind,detail) VALUES(?,?,?,?,?,?)')
          .run(c.id,team,stage,user,kind,JSON.stringify(detail))
      }
      function find(id,revision){
        const row=sql('SELECT * FROM units WHERE cid=? AND side=? AND id=? AND revision=?')
          .get(c.id,side,id,revision)
        check(row,stale)
        return unpack(row)
      }
      function update(u){
        sql('UPDATE units SET air=?,morale=?,fought=?,arrival=?,position=?,destination=?,source=?,name=?,stock=?,plan=?,workshop=?,editor=?,revision=revision+1 WHERE id=? AND cid=? AND side=?')
          .run(JSON.stringify(u.air),u.morale,u.fought,JSON.stringify(u.arrival),u.position,u.destination,u.source,u.name,JSON.stringify(u.stock),JSON.stringify(u.plan),JSON.stringify(u.workshop),user,u.id,c.id,u.side)
      }
      if(action==='ready'){
        check(c.side!=='GM'&&c.role!=='Observer','Only active players can submit orders')
        const view=read(c)
        check(view.coordinated&&!view.locked,'Orders are not open')
        check(p.version===view.version&&typeof p.ready==='boolean','Orders changed. Refresh and review first.')
        const wasReady=view.roster.find(m=>m.user===user)?.ready
        sql('UPDATE members SET ready=? WHERE cid=? AND user=?').run(+p.ready,c.id,user)
        if(p.ready&&!wasReady&&!sql("SELECT 1 FROM members WHERE cid=? AND side!='GM' AND role!='Observer' AND ready=0").get(c.id))
          notify(c.id,'All active players ready')
        return
      }
      if(['mode','role','lock','restore'].includes(action)){
        check(c.side==='GM','GM only')
        const view=read(c)
        check(p.review===view.review,'Campaign changed. Refresh and review again.')
        if(action==='lock'){
          check(view.coordinated&&typeof p.locked==='boolean','Enable coordinated orders first')
          check(!p.locked||view.roster.every(m=>m.side==='GM'||m.role==='Observer'||m.ready)||p.override===true,'Waiting for players')
          if(view.locked!==Number(p.locked))notify(c.id,p.locked?'Orders locked':'Orders reopened')
          sql('UPDATE campaigns SET locked=? WHERE id=?').run(+p.locked,c.id)
          for(const team of sides)log(team,'orders',{name:'Command',note:p.locked?(p.override?'GM locked early':'Orders locked'):'Orders reopened'})
          return
        }
        check(!view.locked,'Reopen orders first')
        if(action==='mode'){
          check(typeof p.enabled==='boolean','Choose an order mode')
          sql('UPDATE campaigns SET coordinated=? WHERE id=?').run(+p.enabled,c.id)
        }else if(action==='role'){
          check(Object.hasOwn(roles,p.role),'Invalid role')
          check(sql("UPDATE members SET role=? WHERE cid=? AND user=? AND side!='GM'").run(p.role,c.id,p.member).changes,'Unknown player')
        }else{
          const point=sql('SELECT * FROM checkpoints WHERE cid=? AND id=?').get(c.id,p.point)
          check(point,'Checkpoint unavailable')
          const rows=JSON.parse(point.units)
          sql('DELETE FROM units WHERE cid=?').run(c.id)
          for(const row of rows){
            row.revision=randomInt(1,2**46)
            const names=Object.keys(row)
            sql('INSERT INTO units('+names.join(',')+') VALUES('+names.map(()=>'?').join(',')+')').run(...Object.values(row))
          }
          sql('UPDATE campaigns SET stage=?,weather=?,theater=? WHERE id=?').run(point.stage,point.weather,point.theater,c.id)
          notify(c.id,'Checkpoint restored')
          for(const team of sides)log(team,'restore',{name:'Checkpoint',note:'Restored opening of stage '+point.stage+' resolution'})
        }
        sql('UPDATE members SET ready=0 WHERE cid=?').run(c.id)
        return
      }
      const policy=sql('SELECT coordinated,locked FROM campaigns WHERE id=?').get(c.id)
      if(action!=='advance'){
        check(!policy.locked,'Orders locked. The GM must reopen them.')
        if(c.side!=='GM'&&roles.Commander.includes(action))check(permitted(c.role,action),'Role does not allow this order')
        // Failed writes roll back these resets in the same transaction.
        if(policy.coordinated){
          if(['combat','weather','pow'].includes(action))sql('UPDATE members SET ready=0 WHERE cid=?').run(c.id)
          else{
            const affected=action==='reinforce'?sql('SELECT side FROM units WHERE cid=? AND id=?').get(c.id,p.id)?.side:side
            sql('UPDATE members SET ready=0 WHERE cid=? AND side=?').run(c.id,affected??'')
          }
        }
      }
      if(action==='naval'||action==='pow'){
        const view=read(c)
        check(view.version===p.version,'Orders changed. Refresh first.')
        const t=JSON.parse(sql('SELECT theater FROM campaigns WHERE id=?').get(c.id).theater)??setupScenario()
        if(action==='naval'){
          check(sides.includes(side)&&(c.side==='GM'||c.side===side),'Access denied')
          check(orders.includes(p.order),'Unknown order')
          t[side].order=p.order
          log(side,'naval',{name:'Fleet order',note:p.order})
        }else{
          check(c.side==='GM','GM only')
          const u=view.units.find(v=>v.id===p.id)
          check(u&&Number.isSafeInteger(p.count)&&p.count>0,'Choose personnel and quantity')
          const holder=u.side==='Axis'?'Allies':'Axis'
          if(p.release===true){
            check(t.captives[holder]>=p.count&&u.stock[0]+p.count<=999999999,'Check prisoner count and capacity')
            t.captives[holder]-=p.count
            u.stock[0]+=p.count
          }else{
            check(u.stock[0]>=p.count&&t.captives[holder]+p.count<=999999999,'Check personnel count')
            check(view.units.some(v=>v.side===holder&&v.stock[0]&&adjacent(u.position,v.position)),'Capture requires opposing troops within one hex')
            t.captives[holder]+=p.count
            u.stock[0]-=p.count
          }
          update(u)
          for(const team of sides)log(team,'pow',{name:'Prisoners',note:holder+(p.release===true?' released ':' captured ')+p.count+' personnel'})
        }
        sql('UPDATE campaigns SET theater=? WHERE id=?').run(JSON.stringify(t),c.id)
        return
      }
      if(['weather','combat','reinforce'].includes(action)){
        check(c.side==='GM','GM only')
        const current=read(c)
        check(p.review===current.review,'Orders changed. Reopen the operations panel.')
        if(action==='weather'){
          check(weatherTypes.includes(p.weather),'Unknown weather')
          sql('UPDATE campaigns SET weather=? WHERE id=?').run(p.weather,c.id)
          for(const team of sides)log(team,'weather',{name:'Conditions',note:p.weather})
          return
        }
        const unit=current.units.find(u=>u.id===p.id)
        check(unit,'Choose a formation')
        if(action==='reinforce'){
          if(p.arrival===null){
            unit.arrival=null
          }else{
            const {due,stock}=p.arrival||{}
            check(Number.isSafeInteger(due)&&due>stage&&due<=stage+999,'Choose a future stage')
            check(quantities(stock,7)&&stock.some(Boolean),'Enter at least one positive quantity')
            unit.arrival={due,stock}
          }
          update(unit)
          log(unit.side,action,{name:unit.name,note:unit.arrival?'Scheduled for stage '+unit.arrival.due:'Cancelled'})
          return
        }
        const enemy=current.units.find(u=>u.id===p.enemy)
        check(enemy&&enemy.side!==unit.side&&adjacent(unit.position,enemy.position),'Choose opposing formations in the same or adjacent hexes')
        for(const v of [unit,enemy]){
          const reason=readiness(v,stage,v===unit)
          check(!reason,reason)
        }
        const results=battle(unit,enemy,weather,[randomInt(1,7),randomInt(1,7)])
        const reports=[unit,enemy].map((v,i)=>{
          const {stock,morale,note}=results[i]
          update({...v,stock,morale,fought:stage})
          const detail={name:v.name,note}
          log(v.side,action,detail)
          return detail
        })
        return {reports}
      }
      if(action==='advance'){
        check(c.side==='GM','GM only')
        const current=read(c)
        check(current.units.length,'Add at least one formation')
        check(p.review===current.review,'Stage or inventory changed. Reopen the review.')
        check(weather!=='Sandstorm'||!current.units.some(u=>u.air?.order),'Cancel flights before advancing in a sandstorm')
        check(!policy.coordinated||policy.locked,'Lock orders before advancing')
        const snapshot=sql('SELECT * FROM units WHERE cid=?').all(c.id)
        sql('INSERT INTO checkpoints(cid,stage,weather,units,theater) VALUES(?,?,?,?,?)').run(c.id,stage,weather,JSON.stringify(snapshot),JSON.stringify(current.theater))
        sql('DELETE FROM checkpoints WHERE cid=? AND id NOT IN (SELECT id FROM checkpoints WHERE cid=? ORDER BY id DESC LIMIT 5)').run(c.id,c.id)
        sql('UPDATE members SET ready=0 WHERE cid=?').run(c.id)
        const next=[]
        const airResults=resolveAir(current.units,weather)
        for(const u of current.units){
          const {air,damage,notes}=airResults.get(u.id)
          if(notes.length)log(u.side,'air',{name:u.name,note:notes.join(' · ')})
          const result=forecast(u)
          check(!result.issues.length,u.name+' · '+result.issues.join(', '))
          log(u.side,'stage',{unit:u,result})
          const due=u.arrival?.due===stage+1
          const stock=result.after.map((n,i)=>n-(i===0?damage:0)+(due?u.arrival.stock[i]:0))
          check(quantities(stock,7),u.name+' exceeds capacity after reinforcements')
          if(due)log(u.side,'arrival',{name:u.name,note:'Arrived for stage '+(stage+1),stock:u.arrival.stock})
          const morale=u.fought===stage?u.morale:Math.min(100,u.morale+5)
          next.push({...u,air,morale,arrival:due?null:u.arrival,position:u.destination??u.position,destination:null,stock,workshop:result.queued,plan:{...u.plan,km:0,ammo:0}})
        }
        resolveTheater(current.theater,next,stage,weather,airResults,log)
        for(const u of next)update(u)
        sql('UPDATE campaigns SET theater=? WHERE id=?').run(JSON.stringify(current.theater),c.id)
        const nextWeather=weatherTypes[[0,0,0,1,1,2][randomInt(6)]]
        sql('UPDATE campaigns SET locked=0,stage=stage+1,weather=? WHERE id=?').run(nextWeather,c.id)
        notify(c.id,'New stage open')
        return
      }
      check(sides.includes(side)&&(side===c.side||c.side==='GM'),'Access denied')
      if(action==='airfield'||action==='sortie'){
        const u=find(p.id,p.revision)
        check(land(u.position)&&u.destination===null,'Place the formation and cancel movement first')
        let note
        if(action==='airfield'){
          check(c.side==='GM','GM only')
          check(!u.air?.order,'Cancel the flight first')
          if(p.air===null){
            u.air=null
            note='Airfield closed'
          }else{
            const {ready,service,capacity}=p.air||{}
            check(quantities(ready,3)&&quantities(service,3)&&quantities([capacity],1)&&
              ready.every((n,i)=>n+service[i]<=9999)&&capacity<=9999,'Use whole counts up to 9999 per type')
            u.air={ready,service,capacity,order:null}
            note='Aircraft inventory updated'
          }
        }else{
          check(u.air,'Choose an airfield')
          if(p.order===null){
            u.air.order=null
            note='Flight cancelled'
          }else{
            check(weather!=='Sandstorm','Sandstorm grounds all aircraft')
            const {type,hex,count}=p.order||{}
            u.air.order={type,hex,count}
            const f=flight(u)
            check(!f.error,f.error)
            note=f.note
          }
        }
        update(u)
        log(side,action,{name:u.name,note})
      }else if(action==='save'){
        check(quantities(p.stock,7),'Use whole quantities from 0 to 999999999')
        check(typeof p.name==='string'&&p.name.trim()&&p.name.length<=80,'Enter a name of 1–80 characters')
        const name=p.name.trim()
        const old=p.id==null?null:find(p.id,p.revision)
        const workshop=p.workshop??old?.workshop??[0,0]
        check(quantities(workshop,2),'Invalid workshop counts')
        if(old){
          update({...old,name,stock:p.stock,workshop})
        }else{
          // Avoid reusing a deleted row ID while another player has a stale form.
          sql('INSERT INTO units(id,name,stock,editor,cid,side,revision,workshop) VALUES(?,?,?,?,?,?,1,?)')
            .run(randomInt(1,2**47),name,JSON.stringify(p.stock),user,c.id,side,JSON.stringify(workshop))
        }
        log(side,old?'edit':'create',{name,stock:p.stock,workshop,old})
      }else if(action==='remove'){
        check(c.side==='GM','GM only')
        const u=find(p.id,p.revision)
        sql('DELETE FROM units WHERE id=?').run(u.id)
        sql('UPDATE units SET source=NULL,revision=revision+1 WHERE cid=? AND side=? AND source=?').run(c.id,side,u.id)
        log(side,'delete',u)
      }else if(['place','move','supply'].includes(action)){
        const u=find(p.id,p.revision)
        check(action==='supply'||!u.air,'Close the airfield before moving this formation')
        let note
        if(action==='place'){
          check(u.position===null||c.side==='GM','Only the GM may correct an existing position')
          check(land(p.hex),'Choose a land hex')
          u.position=p.hex
          if(u.destination!==null)u.plan.km=0
          u.destination=null
          note='Placed at '+tiles[p.hex].label
        }else if(action==='move'){
          const travel=route(u.position,p.hex)
          check(travel,'Choose a reachable land hex')
          const budget=JSON.parse(sql('SELECT theater FROM campaigns WHERE id=?').get(c.id).theater)?.budget
          check(!budget||travel.cost<=budget,'Move exceeds the stage terrain budget')
          u.destination=p.hex===u.position?null:p.hex
          u.plan.km=travel.km
          note=travel.km?tiles[u.position].label+' → '+tiles[p.hex].label+' · '+travel.km+' km':'Movement cancelled'
        }else{
          if(p.source===null){
            u.source=null
            note='Supply link removed'
          }else{
            const src=find(p.source,p.sourceRevision)
            check(src.id!==u.id&&route(src.position,u.position),'Choose a placed friendly source')
            u.source=src.id
            note='Supplied by '+src.name
          }
        }
        update(u)
        log(side,action,{name:u.name,note})
      }else if(action==='plan'){
        const u=find(p.id,p.revision)
        const error=validate(p.plan)
        check(!error,error)
        check(u.destination===null||p.plan.km===u.plan.km,'Cancel the mapped move before editing distance')
        update({...u,plan:p.plan})
        log(side,'plan',{name:u.name,plan:p.plan})
      }else if(action==='transfer'){
        const a=find(p.id,p.revision)
        const b=find(p.to,p.toRevision)
        check(a.id!==b.id,'Select a different destination')
        check(quantities(p.amounts,4)&&p.amounts.some(Boolean),'Enter at least one positive whole quantity')
        p.amounts.forEach((n,i)=>{
          a.stock[i+1]-=n
          b.stock[i+1]+=n
        })
        check(quantities(a.stock,7)&&quantities(b.stock,7),'Insufficient stock or receiving capacity')
        update(a)
        update(b)
        log(side,'transfer',{from:a.name,to:b.name,amounts:p.amounts})
      }else check(false,'Unknown command')
    })
  }
  return {read,write,history}
}
