import {preset,scenarioFile} from './scenarios.mjs'
import {battle} from './combat.mjs'
import {tiles,route,land} from './terrain.mjs'
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {blank,forecast,validate} from './logistics.mjs'
import {DatabaseSync} from 'node:sqlite'

const browser=readFileSync('index.html','utf8').split('<script type="module">')[1].split('</script>')[0]
const syntax=spawnSync(process.execPath,['--input-type=module','--check'],{input:browser})
assert.equal(syntax.status,0,String(syntax.stderr))
const dir=mkdtempSync(join(tmpdir(),'desk-'))
let server
const dedicated=process.argv.includes('--dedicated')
const online=dedicated||process.argv.includes('--mock-online')
let headers={}
const mode=dedicated?'--dedicated':online?'--online':process.argv.includes('--lan')?'--lan':'--local'
async function start(){
  const args=online&&!dedicated?['--import','./mock-tunnel.mjs']:[]
  server=spawn(process.execPath,[...args,'start.mjs',mode],{env:{...process.env,DESK_DOMAIN:'desk.example.org',DESK_KEY:'a'.repeat(36),DESK_CONTAINER:'0',CAMPAIGN_DB:join(dir,'db')},stdio:['ignore','pipe','inherit']})
  const output=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})])
  const page=await fetch('http://127.0.0.1:8787/')
  assert.match(await page.text(),/Campaign desk/i)
  if(online){
    const [,origin,key]=dedicated?['','https://desk.example.org','a'.repeat(36)]:String(output).match(/(https:\/\/[a-z0-9-]+\.trycloudflare\.com)\/#([a-f0-9]{36})/)
    headers={origin,'x-desk-key':key}
    if(dedicated){
      assert.ok(!String(output).includes(key))
      const denied=await fetch('http://127.0.0.1:8787/api',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'})
      assert.equal(denied.status,400)
      headers['x-forwarded-proto']='https'
    }
    for(const bad of [{...headers,'x-desk-key':''},{...headers,origin:'https://wrong.example'}]){
      const r=await fetch('http://127.0.0.1:8787/api',{method:'POST',headers:{...bad,'Content-Type':'application/json'},body:'{}'})
      assert.match((await r.json()).error,/private session link/)
    }
  }
}
async function stop(){
  if(server.exitCode===null && !server.signalCode){
    server.kill()
    await once(server,'exit')
  }
}
let cid
async function player(name,action='register'){
  let cookie=''
  async function call(action,data={}){
    const r=await fetch('http://127.0.0.1:8787/api',{method:'POST',headers:{...headers,cookie,'Content-Type':'application/json'},body:JSON.stringify({action,cid,...data})})
    if(online && r.headers.has('set-cookie'))assert.match(r.headers.get('set-cookie'),/; Secure/)
    cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
    return r.json()
  }
  assert.equal((await call(action,{name,password:'test-password'})).user,name)
  return call
}
try{
  assert.equal(route(48,0),null)
  assert.deepEqual(route(48,50),{path:[48,49,50],cost:2,km:20})
  for(const t of tiles.filter(t=>land(t.id))){
    const r=route(48,t.id)
    assert.equal(r.path.at(-1),t.id)
    assert.ok(r.path.every(land))
    assert.equal(r.cost,r.path.slice(1).reduce((n,i)=>n+tiles[i].cost,0))
  }
  assert.ok(validate({...blank,food:0.001}))
  assert.ok(validate({...blank,km:-1}))
  assert.equal(validate({...blank,truck:0.29}),undefined)
  assert.deepEqual(forecast({stock:[100,100,100,100,0,1,0],workshop:[0,0],
    plan:{...blank,km:100,truck:0.29,water:0.29,food:0.07}}).use,[29,29,7,0])
  const db=new DatabaseSync(join(dir,'db'))
  db.exec(`
    CREATE TABLE campaigns(id INTEGER PRIMARY KEY,name TEXT,axis TEXT UNIQUE,allies TEXT UNIQUE);
    CREATE TABLE members(cid INTEGER,user TEXT,side TEXT,PRIMARY KEY(cid,user));
    CREATE TABLE units(id INTEGER PRIMARY KEY,cid INTEGER,side TEXT,name TEXT,stock TEXT,revision INTEGER,editor TEXT);
    INSERT INTO campaigns VALUES(1,'Old save','red','blue');
    INSERT INTO members VALUES(1,'host','GM');
    INSERT INTO units VALUES(1,1,'Axis','Legacy','[1,2,3,4,5,6,7]',4,'host');
  `)
  db.close()
  await start()
  const [gm,a,b]=await Promise.all(['host','axis','allies'].map(n=>player(n)))
  cid=(await gm('create',{name:'Test'})).cid
  const codes=(await gm('state')).invites
  await a('join',{code:codes.axis})
  await b('join',{code:codes.allies})
  const unit={name:'Recon',stock:Array(7).fill(10),side:'Axis'}
  assert.equal((await b('save',unit)).error,'Access denied')
  assert.ok((await a('save',{...unit,stock:Array(7).fill(-1)})).error)
  assert.equal((await a('save',unit)).user,'axis')
  const enemy=await b('state')
  assert.deepEqual(enemy.units,[])
  assert.equal(enemy.invites,null)
  const saved=(await gm('state')).units[0]
  assert.equal((await a('remove',saved)).error,'GM only')
  const results=await Promise.all([gm('save',saved),a('save',saved)])
  assert.equal(results.filter(x=>x.error?.includes('Record changed')).length,1)
  await stop()
  await start()
  const again=await player('host','login')
  const restored=(await again('state')).units[0]
  assert.equal(restored.revision,2)
  assert.deepEqual(restored.stock,unit.stock)
  await again('remove',restored)
  assert.deepEqual((await again('state')).units,[])
  // Keep a real 0.1-style row across startup, upgrades and restarts.
  const legacy=(await again('state',{cid:1})).units[0]
  assert.deepEqual(legacy.stock,[1,2,3,4,5,6,7])
  assert.deepEqual(legacy.workshop,[0,0])
  assert.deepEqual(legacy.plan,blank)
  assert.equal(legacy.revision,4)
  const team=await player('axis','login')
  const opponent=await player('allies','login')
  const side='Axis'
  const recon={side,name:'A Recon',stock:[10,100,80,20,10,10,2],workshop:[3,2]}
  const depot={side,name:'Base',stock:[0,200,300,100,20,0,0]}
  const far={side:'Allies',name:'Z Brigade',stock:[20,1,1,1,0,0,0]}
  for(const row of [recon,depot,far])assert.equal((await again('save',row)).user,'host')
  const [first,base,enemyUnit]=(await again('state')).units
  const plan={...blank,water:5,cooking:1.5,food:1.25,truck:0.25,tank:1.5,km:20,
    ammo:3,loss:5,wear:25,fixTrucks:1,fixTanks:5}
  const ref=u=>({id:u.id,revision:u.revision,side:u.side})
  const move=(from,to,amounts)=>({...ref(from),to:to.id,toRevision:to.revision,amounts})
  const oldReview=(await again('state')).review
  assert.ok((await team('plan',{...ref(first),plan:{...plan,wear:101}})).error)
  assert.ok((await opponent('plan',{...ref(first),plan})).error)
  assert.equal((await team('plan',{...ref(first),plan})).user,'axis')
  assert.ok((await team('transfer',move(base,first,[20,0,0,0]))).error)
  assert.ok((await team('transfer',move(base,enemyUnit,[1,0,0,0]))).error)
  assert.ok((await team('transfer',move(base,legacy,[1,0,0,0]))).error)
  assert.ok((await team('transfer',move(base,base,[1,0,0,0]))).error)
  const current=(await team('state')).units[0]
  for(const amounts of [[201,0,0,0],[0,0,0,0],[0,-1,0,0],[1.5,0,0,0]]){
    assert.ok((await team('transfer',move(base,current,amounts))).error)
  }
  const order=move(base,current,[40,10,2,5])
  assert.equal((await team('transfer',order)).user,'axis')
  assert.ok((await team('transfer',order)).error)
  assert.deepEqual((await team('state')).units.map(u=>u.stock),[
    [10,140,90,22,15,10,2],[0,160,290,98,15,0,0]])
  assert.equal((await team('history',{side})).events[0].kind,'transfer')
  assert.ok((await opponent('history',{side})).error)
  assert.equal((await opponent('state')).review,null)
  assert.ok((await again('advance',{review:oldReview})).error)
  await opponent('plan',{...ref(enemyUnit),plan:{...blank,water:1}})
  const before=await again('state')
  assert.ok((await team('advance',{review:before.review})).error)
  assert.match((await again('advance',{review:before.review})).error,/short by 19/)
  assert.deepEqual(await again('state'),before)
  assert.equal((await team('history',{side})).events[0].kind,'transfer')
  const last=before.units.at(-1)
  await opponent('save',{...last,stock:[20,1,20,1,0,0,0]})
  const review=(await again('state')).review
  const attempts=await Promise.all([again('advance',{review}),again('advance',{review})])
  assert.equal(attempts.filter(r=>r.user==='host').length,1)
  const stageTwo=await again('state')
  assert.equal(stageTwo.stage,2)
  const ready=stageTwo.units[0]
  assert.deepEqual(ready.stock,[10,23,25,9,12,8,3])
  assert.deepEqual(ready.workshop,[5,1])
  assert.deepEqual(ready.plan,{...plan,km:0,ammo:0})
  assert.equal(stageTwo.units[2].stock[2],0)
  assert.ok((await opponent('history',{side:'Allies'})).events.every(e=>e.side==='Allies'))
  await stop()
  await start()
  const restoredGM=await player('host','login')
  assert.deepEqual(await restoredGM('state'),stageTwo)
  const events=(await restoredGM('history',{side})).events
  assert.equal(events[0].kind,'stage')
  assert.deepEqual(events.find(e=>e.kind==='stage'&&e.detail.unit.id===first.id).detail.result.use,[117,65,13,3])
  assert.equal((await restoredGM('history',{side,before:events[0].id})).events[0].id,events[1].id)
  const team2=await player('axis','login')
  const enemy2=await player('allies','login')
  const positions=async()=> (await team2('state')).units
  const [unitA,unitB]=await positions()
  assert.equal(unitA.position,null)
  assert.ok((await enemy2('place',{...ref(unitA),hex:48})).error)
  for(const hex of [0,-1,1.5,240,'48'])assert.ok((await team2('place',{...ref(unitA),hex})).error)
  await team2('place',{...ref(unitA),hex:48})
  await team2('place',{...ref(unitB),hex:50})
  const [placed,source]=await positions()
  assert.equal(placed.position,48)
  assert.ok((await team2('place',{...ref(placed),hex:49})).error)
  assert.ok((await team2('move',{...ref(placed),hex:0})).error)
  const link={...ref(placed),source:source.id,sourceRevision:source.revision}
  assert.ok((await team2('supply',{...link,source:enemyUnit.id})).error)
  assert.equal((await team2('supply',link)).user,'axis')
  const linked=(await positions())[0]
  assert.equal(linked.source,source.id)
  assert.equal((await team2('move',{...ref(linked),hex:49,km:0})).user,'axis')
  assert.ok((await team2('move',{...ref(linked),hex:50})).error)
  const moving=(await positions())[0]
  assert.equal(moving.plan.km,10)
  assert.ok((await team2('plan',{...ref(moving),plan:blank})).error)
  assert.equal((await enemy2('state')).units.length,1)
  assert.ok((await restoredGM('advance',{review:stageTwo.review})).error)
  assert.ok((await restoredGM('advance',{review:(await restoredGM('state')).review})).error)
  assert.deepEqual((await positions())[0],moving)
  await team2('plan',{...ref(moving),plan:{...blank,km:10,truck:0.1}})
  const other=(await enemy2('state')).units[0]
  await enemy2('plan',{...ref(other),plan:blank})
  const approved=(await restoredGM('state')).review
  assert.equal((await restoredGM('advance',{review:approved})).user,'host')
  const arrived=(await positions())[0]
  assert.equal(arrived.position,49)
  assert.equal(arrived.destination,null)
  assert.equal(arrived.plan.km,0)
  assert.equal(arrived.stock[1],moving.stock[1]-8)
  assert.equal(arrived.source,source.id)
  await restoredGM('remove',ref((await positions())[1]))
  assert.equal((await positions())[0].source,null)
  const admin=async(action,data={})=>restoredGM(action,{review:(await restoredGM('state')).review,...data})
  const firstUnit=(await positions())[0]
  const foe=(await enemy2('state')).units[0]
  const duel={id:firstUnit.id,enemy:foe.id}
  for(const action of ['combat','reinforce','weather']){
    assert.equal((await team2(action,duel)).error,'GM only')
  }
  assert.ok((await admin('combat',duel)).error)
  await enemy2('place',{...ref(foe),hex:50})
  assert.ok((await admin('weather',{weather:'Invalid'})).error)
  assert.equal((await admin('weather',{weather:'Sandstorm'})).user,'host')
  assert.equal((await team2('state')).weather,'Sandstorm')
  const due=(await team2('state')).stage+1
  const delivery={id:firstUnit.id,arrival:{due,stock:[12,0,0,0,10,1,0]}}
  assert.ok((await admin('reinforce',{...delivery,arrival:{...delivery.arrival,due:due-1}})).error)
  await admin('reinforce',delivery)
  assert.deepEqual((await positions())[0].arrival,delivery.arrival)
  assert.equal((await enemy2('state')).units[0].arrival,null)
  const engagement={...duel,review:(await restoredGM('state')).review}
  const fight=await restoredGM('combat',engagement)
  assert.equal(fight.reports.length,2)
  assert.ok((await restoredGM('combat',engagement)).error)
  assert.ok((await admin('combat',duel)).error)
  const hurt=(await positions())[0]
  assert.ok(hurt.stock[0]<firstUnit.stock[0]&&hurt.stock[4]<firstUnit.stock[4])
  assert.notEqual(hurt.morale,firstUnit.morale)
  const report=(await team2('history',{side})).events[0]
  assert.equal(report.kind,'combat')
  assert.ok(!JSON.stringify(report).includes(foe.name))
  assert.equal((await admin('advance')).user,'host')
  const supplied=(await positions())[0]
  assert.equal(supplied.arrival,null)
  assert.equal(supplied.stock[0],hurt.stock[0]+12)
  assert.equal(supplied.morale,hurt.morale)
  await admin('advance')
  assert.equal((await positions())[0].stock[0],supplied.stock[0])
  assert.equal((await positions())[0].morale,Math.min(100,hurt.morale+5))
  const air={ready:[4,6,4],service:[2,1,0],capacity:1}
  const wing=async who=>(await who('state')).units[0]
  const dispatch=async(who,order)=>who('sortie',{...ref(await wing(who)),order})
  for(const who of [team2,enemy2]){
    const base=await wing(who)
    assert.equal(base.air,null)
    assert.ok((await who('airfield',{...ref(base),air})).error)
    await who('save',{...base,stock:[100,5000,200,100,2000,0,0]})
    assert.equal((await restoredGM('airfield',{...ref(await wing(who)),air})).user,'host')
  }
  await admin('weather',{weather:'Clear'})
  const raid={type:1,hex:50,count:5}
  assert.ok((await dispatch(team2,{...raid,count:7})).error)
  assert.ok((await dispatch(team2,{...raid,hex:0})).error)
  assert.ok((await dispatch(team2,{...raid,hex:239})).error)
  assert.ok((await team2('move',{...ref(await wing(team2)),hex:50})).error)
  assert.ok((await enemy2('sortie',{...ref(await wing(team2)),order:raid})).error)
  const prior=await wing(team2)
  await dispatch(team2,raid)
  assert.ok((await team2('sortie',{...ref(prior),order:null})).error)
  assert.equal((await wing(enemy2)).air.order,null)
  await dispatch(enemy2,{type:2,hex:50,count:3})
  await admin('weather',{weather:'Sandstorm'})
  assert.ok((await admin('advance')).error)
  assert.deepEqual((await wing(team2)).air.order,raid)
  await admin('weather',{weather:'Clear'})
  const poor=await wing(enemy2)
  await enemy2('save',{...poor,stock:[100,0,200,100,2000,0,0]})
  const beforeRaid=await restoredGM('state')
  assert.ok((await admin('advance')).error)
  assert.deepEqual(await restoredGM('state'),beforeRaid)
  await enemy2('save',{...await wing(enemy2),stock:poor.stock})
  assert.equal((await admin('advance')).user,'host')
  const flown=await wing(team2)
  assert.equal(flown.stock[1],4600)
  assert.equal(flown.stock[4],1500)
  assert.equal(flown.air.order,null)
  assert.deepEqual(flown.air.ready,[5,5,4])
  assert.deepEqual(flown.air.service,[1,1,0])
  assert.equal((await wing(enemy2)).stock[0],96)
  await admin('weather',{weather:'Clear'})
  await dispatch(team2,{type:0,hex:50,count:1})
  await admin('advance')
  const intel=(await team2('history',{side})).events.find(e=>e.kind==='air')
  assert.ok(intel.detail.note.includes(foe.name))
  assert.equal((await wing(team2)).air.service[1],0)
  const acting=await team2('state')
  assert.equal(acting.c.role,'Commander')
  assert.deepEqual(acting.points,[])
  const priorPoints=(await restoredGM('state')).points
  assert.equal(priorPoints.length,5)
  assert.ok((await team2('restore',{point:priorPoints[0].id})).error)
  assert.ok((await team2('role',{member:acting.user,role:'Observer'})).error)
  const change=role=>admin('role',{member:acting.user,role})
  await change('Air')
  assert.ok((await team2('save',acting.units[0])).error)
  assert.ok((await team2('plan',{...ref(acting.units[0]),plan:blank})).error)
  assert.equal((await dispatch(team2,null)).user,acting.user)
  await change('Logistics')
  assert.ok((await dispatch(team2,null)).error)
  await change('Observer')
  await admin('mode',{enabled:true})
  const vote=async who=>who('ready',{version:(await who('state')).version,ready:true})
  assert.ok((await vote(team2)).error)
  await change('Commander')
  assert.ok((await admin('advance')).error)
  assert.ok((await admin('lock',{locked:true})).error)
  assert.equal((await vote(team2)).user,acting.user)
  const signed=await team2('state')
  assert.equal(signed.roster[0].ready,1)
  await team2('save',signed.units[0])
  assert.equal((await team2('state')).roster[0].ready,0)
  assert.ok((await team2('ready',{version:signed.version,ready:true})).error)
  await vote(team2)
  await vote(enemy2)
  const approvedOrders=await restoredGM('state')
  assert.equal((await admin('lock',{locked:true})).user,'host')
  assert.ok((await team2('save',approvedOrders.units[0])).error)
  assert.ok((await admin('weather',{weather:'Clear'})).error)
  assert.ok((await vote(team2)).error)
  assert.ok((await restoredGM('advance',{review:approvedOrders.review})).error)
  assert.equal((await admin('advance')).user,'host')
  const advanced=await restoredGM('state')
  assert.equal(advanced.locked,0)
  assert.ok(advanced.roster.every(m=>!m.ready))
  assert.equal((await admin('restore',{point:advanced.points[0].id})).user,'host')
  const rewind=await restoredGM('state')
  assert.equal(rewind.stage,approvedOrders.stage)
  assert.equal(rewind.weather,approvedOrders.weather)
  const content=rows=>rows.map(({revision,...u})=>u)
  assert.deepEqual(content(rewind.units),content(approvedOrders.units))
  assert.ok((await team2('save',signed.units[0])).error)
  assert.equal((await admin('lock',{locked:true,override:true})).user,'host')
  assert.equal((await admin('lock',{locked:false})).user,'host')
  const exported=(await restoredGM('export')).archive
  assert.equal(exported.units.length,rewind.units.length)
  assert.ok((await team2('export')).error)
  assert.ok(exported.units.every(u=>!('editor' in u)&&!('cid' in u)))
  assert.ok(!JSON.stringify(exported).includes(codes.axis))
  const invalid=structuredClone(exported)
  invalid.units.at(-1).source=invalid.units.at(-1).id
  const campaignsBefore=(await restoredGM('state')).campaigns
  assert.ok((await restoredGM('import',{archive:invalid})).error)
  assert.deepEqual((await restoredGM('state')).campaigns,campaignsBefore)
  const imported=await restoredGM('import',{archive:exported})
  assert.ok(imported.cid&&imported.cid!==cid)
  const copy=await restoredGM('state',{cid:imported.cid})
  assert.equal(copy.stage,rewind.stage)
  assert.equal(copy.roster.length,1)
  assert.equal(copy.points.length,0)
  assert.notEqual(copy.invites.axis,codes.axis)
  assert.deepEqual(copy.units.map(u=>u.stock),rewind.units.map(u=>u.stock))
  assert.deepEqual(copy.units.map(u=>u.air),rewind.units.map(u=>u.air))
  assert.ok(copy.units.every(u=>!exported.units.some(v=>v.id===u.id)))
  assert.deepEqual(copy.theater,rewind.theater)
  assert.ok(copy.theater.Axis.intel.length)
  assert.ok((await restoredGM('create',{name:'Bad map',scenario:'custom',objective:0,goal:2})).error)
  for(const scenario of ['coast','oasis','custom']){
    cid=(await restoredGM('create',{name:'Fleet',scenario,objective:60,goal:1})).cid
    const map=await restoredGM('state')
    assert.equal(map.units.length,4)
    assert.ok(map.units.every(u=>land(u.position)))
    assert.ok(land(map.theater.hex))
  }
  const fleet=await restoredGM('state')
  await team2('join',{code:fleet.invites.axis})
  await enemy2('join',{code:fleet.invites.allies})
  const setOrder=async(who,side,order)=>who('naval',{side,order,version:(await who('state')).version})
  assert.ok((await setOrder(team2,'Allies','Fuel')).error)
  assert.equal((await setOrder(team2,'Axis','Escort Fuel')).user,'axis')
  assert.equal((await enemy2('state')).theater.Axis,undefined)
  await setOrder(enemy2,'Allies','Interdict')
  const column=team=>fleet.units.find(u=>u.side===team&&u.stock[0])
  const prisoner=async(release,count)=>restoredGM('pow',{version:(await restoredGM('state')).version,id:column('Allies').id,release,count})
  assert.ok((await prisoner(false,1)).error)
  await restoredGM('place',{...ref(column('Axis')),hex:60})
  await restoredGM('place',{...ref(column('Allies')),hex:61})
  assert.equal((await prisoner(false,10)).user,'host')
  assert.ok((await prisoner(true,11)).error)
  await prisoner(true,4)
  const beforeFleet=await restoredGM('state')
  assert.equal(beforeFleet.theater.captives.Axis,6)
  assert.equal(beforeFleet.units.find(u=>u.id===column('Allies').id).stock[0],194)
  assert.equal((await admin('advance')).user,'host')
  const settled=await restoredGM('state')
  assert.equal(settled.theater.Axis.queue[0],175)
  assert.equal(settled.units.find(u=>u.position===49).stock[1],3500)
  assert.equal(settled.theater.score.Axis,1)
  assert.equal(settled.theater.Axis.order,'Hold')
  await admin('advance')
  const drained=await restoredGM('state')
  assert.equal(drained.theater.Axis.queue[0],0)
  assert.equal(drained.theater.score.Axis,1)
  await admin('restore',{point:settled.points[0].id})
  assert.deepEqual((await restoredGM('state')).theater,beforeFleet.theater)
  const member=team2
  const roster=await restoredGM('state')
  assert.ok((await member('admission',{review:roster.review,closed:true})).error)
  assert.ok((await member('rotate',{review:roster.review,side:'Axis'})).error)
  assert.ok((await member('dismiss',{review:roster.review,member:'allies'})).error)
  await admin('admission',{closed:true})
  await admin('dismiss',{member:'axis'})
  assert.equal((await member('state')).c,undefined)
  const changed=(await restoredGM('state')).invites
  assert.notEqual(changed.axis,roster.invites.axis)
  assert.equal(changed.allies,roster.invites.allies)
  assert.ok((await member('join',{code:changed.axis})).error)
  await admin('admission',{closed:false})
  assert.ok((await member('join',{code:roster.invites.axis})).error)
  assert.equal((await member('join',{code:changed.axis})).cid,cid)
  await admin('rotate',{side:'Allies'})
  assert.notEqual((await restoredGM('state')).invites.allies,changed.allies)
  const design=preset('coast')
  design.weather='Haze'
  design.units[1].name='Test mobile'
  assert.ok((await restoredGM('design',{design:{...design,budget:1}})).error)
  assert.ok((await restoredGM('design',{design:{...design,units:design.units.slice(0,2)}})).error)
  cid=(await restoredGM('design',{design})).cid
  const startMap=await restoredGM('state')
  assert.equal(startMap.weather,'Haze')
  assert.equal(startMap.theater.budget,6)
  const mobile=startMap.units.find(u=>u.name==='Test mobile')
  assert.match((await restoredGM('move',{...ref(mobile),hex:60})).error,/budget/)
  assert.equal((await restoredGM('move',{...ref(mobile),hex:104})).user,'host')
  await admin('advance')
  const moved=(await restoredGM('state')).units.find(u=>u.name==='Test mobile')
  assert.equal(moved.position,104)
  assert.deepEqual(moved.stock,[200,2838,1900,1300,800,12,6])
  for(const name of ['coast','oasis']){
    const file=scenarioFile(preset(name),name)
    const [a,b]=file.units.filter(u=>u.stock[0])
    const opening=[a,b].map(u=>{
      const {cost,km,path}=route(u.position,file.theater.hex)
      assert.ok(cost>6&&path.some(stop=>route(u.position,stop).cost<=6&&route(stop,file.theater.hex).cost<=6))
      const projected=forecast({...u,plan:{...u.plan,km}})
      assert.deepEqual(projected.issues,[])
      return {cost,km,use:projected.use}
    })
    assert.deepEqual(opening[0],opening[1])
    for(const weather of ['Clear','Haze','Sandstorm']){
      const results=[]
      for(let i=1;i<=6;i++)for(let j=1;j<=6;j++){
        const left={...a,position:60},right={...b,position:60}
        const duel=battle(left,right,weather,[i,j])
        assert.deepEqual(duel,battle(right,left,weather,[i,j]))
        results.push(duel[0].note.startsWith('Won'))
      }
      if(weather==='Clear')assert.equal(results.filter(Boolean).length,15)
      else assert.ok(results.filter(Boolean).length<15)
    }
  }
  await restoredGM('logout')
  assert.equal((await restoredGM('state')).user,null)
  console.log('Passed v0.1 migration, inventory, transfers, forecasts, rollback, stage, access, concurrency and restart checks')
}finally{
  await stop()
  rmSync(dir,{recursive:true,force:true})
}
