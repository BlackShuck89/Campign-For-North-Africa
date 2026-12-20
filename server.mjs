import {preset,scenarioFile} from './scenarios.mjs'
import {setupScenario} from './theater.mjs'
import {exportCampaign,importCampaign} from './archive.mjs'
import {notifications} from './discord.mjs'
import {dedicatedConfig} from './hosting.mjs'
import {ledger} from './ledger.mjs'
const mapFiles=new Map(['/studio.mjs','/scenarios.mjs','/theater.mjs','/command.mjs','/symbols.mjs','/air.mjs','/combat.mjs','/terrain.mjs','/board.mjs'].map(path=>[path,readFileSync(new URL('.'+path,import.meta.url))]))
const engine=readFileSync(new URL('./logistics.mjs',import.meta.url))
import {openTunnel} from './online.mjs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomInt,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const html=readFileSync(new URL('./index.html',import.meta.url))
const db=new DatabaseSync(process.env.CAMPAIGN_DB || 'campaign.sqlite')
db.exec(`
CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,hash BLOB);
CREATE TABLE IF NOT EXISTS campaigns(id INTEGER PRIMARY KEY,name TEXT,axis TEXT UNIQUE,allies TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS members(cid INTEGER,user TEXT,side TEXT,PRIMARY KEY(cid,user));
CREATE TABLE IF NOT EXISTS units(id INTEGER PRIMARY KEY,cid INTEGER,side TEXT,name TEXT,stock TEXT,revision INTEGER,editor TEXT);
`)
const alerts=notifications(db)
const inventory=ledger(db,alerts.enqueue)
if(alerts.configured)setInterval(()=>alerts.flush().catch(()=>console.error('Discord queue unavailable')),1500).unref()
const sql=q=>db.prepare(q)
const token=()=>randomBytes(18).toString('hex')
const port=Number(process.env.DESK_PORT||8787)
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid DESK_PORT')
const online=process.argv.includes('--online')
const dedicated=process.argv.includes('--dedicated')?dedicatedConfig(process.env):null
const remote=online||!!dedicated
const access=dedicated?.access??(online?token():null)
let origin=dedicated?.origin??null
const attempts=new Map()
const sessions=new Map()
let registration=process.env.DESK_REGISTRATION!=='closed'
function hostStats(){
  if(process.connected)process.send({stats:{registration,sessions:sessions.size,campaigns:sql('SELECT COUNT(*) AS n FROM campaigns').get().n}})
}
setInterval(()=>{
  attempts.clear()
  for(const [id,s] of sessions)if(s.until<Date.now())sessions.delete(id)
},60000).unref()
const key=promisify(scrypt)
function check(valid,message='Invalid request'){
  if(!valid) throw new Error(message,{cause:'input'})
}
function label(value){
  check(typeof value==='string' && value.trim().length && value.length<=80,'Enter a name of 1–80 characters')
  return value.trim()
}
async function handle(p,req,res){
  if(process.env.DESK_SELF_TEST==='1'&&process.send&&p.action==='state')process.send({gameReady:true})
  const sid=req.headers.cookie?.match(/(?:^|; *)session=([a-f0-9]+)/)?.[1]
  const session=sessions.get(sid)
  if(p.action==='register'||p.action==='login'){
    if(remote){
      const ip=(dedicated?req.headers['x-forwarded-for']?.split(',').at(-1):req.headers['cf-connecting-ip'])||'unknown'
      const count=(attempts.get(ip)||0)+1
      attempts.set(ip,count)
      check(count<=20,'Too many attempts. Wait a minute.')
    }
    const name=label(p.name).toLowerCase()
    check(/^[a-z0-9_-]{2,32}$/.test(name),'Use 2–32 letters, numbers, underscores or hyphens')
    check(typeof p.password==='string' && p.password.length>=10 && p.password.length<=128,'Use 10–128 password characters')
    const record=sql('SELECT * FROM users WHERE name=?').get(name)
    const salt=record?.salt||token()
    const hash=await key(p.password,salt,64)
    if(p.action==='register'){
      check(registration,'Registration paused by host. Existing players can sign in.')
      check(sql('INSERT OR IGNORE INTO users VALUES(?,?,?)').run(name,salt,hash).changes,'Name taken')
    }else check(record && timingSafeEqual(record.hash,hash),'Check username and password')
    const id=token()
    sessions.delete(sid)
    sessions.set(id,{name,until:Date.now()+86400000})
    res.setHeader('Set-Cookie','session='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400'+(remote?'; Secure':''))
    return {user:name}
  }
  if(p.action==='logout') sessions.delete(sid)
  if(!sessions.has(sid)||session.until<Date.now()){
    check(['state','logout'].includes(p.action),'Session expired. Sign in again.')
    return {user:null}
  }
  const user=session.name
  if(p.action==='import')return {user,cid:importCampaign(db,user,p.archive)}
  if(p.action==='design')return {user,cid:importCampaign(db,user,scenarioFile(p.design),false)}
  if(p.action==='create'){
    if(['coast','oasis'].includes(p.scenario)){
      const file=scenarioFile({...preset(p.scenario),name:label(p.name)},p.scenario)
      return {user,cid:importCampaign(db,user,file,false)}
    }
    db.exec('BEGIN')
    try{
      const cid=sql('INSERT INTO campaigns(name,axis,allies) VALUES(?,?,?)').run(label(p.name),token(),token()).lastInsertRowid
      sql("INSERT INTO members(cid,user,side) VALUES(?,?,'GM')").run(cid,user)
      const t=setupScenario(p.scenario,p.objective,p.goal)
      sql('UPDATE campaigns SET theater=? WHERE id=?').run(JSON.stringify(t),cid)
      if(t.goal){
        const add=sql('INSERT INTO units(id,cid,side,name,position,stock,revision,editor) VALUES(?,?,?,?,?,?,1,?)')
        for(const [team,port,front] of [['Axis',49,82],['Allies',94,86]]){
          add.run(randomInt(1,2**47),cid,team,team+' Harbor',port,'[0,3000,2000,2000,1000,20,0]',user)
          add.run(randomInt(1,2**47),cid,team,team+' Column',front,'[200,3000,2500,1500,800,12,6]',user)
        }
      }
      db.exec('COMMIT')
      return {user,cid}
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  if(p.action==='join'){
    const code=label(p.code)
    const c=sql('SELECT * FROM campaigns WHERE axis=? OR allies=?').get(code,code)
    check(c,'Unknown invitation')
    check(!c.closed,'The GM has paused new players')
    check(!c.locked,'Join after the GM reopens orders')
    check(sql('INSERT OR IGNORE INTO members(cid,user,side) VALUES(?,?,?)').run(c.id,user,c.axis===code?'Axis':'Allies').changes,'Already a member')
    return {user,cid:c.id}
  }
  const campaigns=sql('SELECT id,name,side,role FROM campaigns JOIN members ON id=cid WHERE user=? ORDER BY id DESC').all(user)
  const c=campaigns.find(x=>x.id===p.cid)
  if(p.action==='state'){
    if(!c)return {user,campaigns}
    const invites=c.side==='GM'?sql('SELECT axis,allies,closed FROM campaigns WHERE id=?').get(c.id):null
    const discord=c.side==='GM'?alerts.status(c.id):undefined
    return {user,campaigns,c,invites,discord,...inventory.read(c)}
  }
  check(c,'Access denied')
  if(['rotate','admission','dismiss'].includes(p.action)){
    check(c.side==='GM','GM only')
    const view=inventory.read(c)
    check(view.review===p.review,'Roster changed. Review access again.')
    db.exec('BEGIN IMMEDIATE')
    try{
      if(p.action==='admission'){
        check(typeof p.closed==='boolean')
        sql('UPDATE campaigns SET closed=? WHERE id=?').run(+p.closed,c.id)
      }else{
        const side=p.action==='rotate'?p.side:sql('SELECT side FROM members WHERE cid=? AND user=?').get(c.id,p.member)?.side
        check(['Axis','Allies'].includes(side),'Select a team member')
        if(p.action==='dismiss'){
          check(!view.locked,'Reopen orders first')
          sql('DELETE FROM members WHERE cid=? AND user=?').run(c.id,p.member)
          sql('UPDATE members SET ready=0 WHERE cid=? AND side=?').run(c.id,side)
        }
        sql('UPDATE campaigns SET '+(side==='Axis'?'axis':'allies')+'=? WHERE id=?').run(token(),c.id)
      }
      db.exec('COMMIT')
      return {user}
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  if(p.action==='export'){
    check(c.side==='GM','GM only')
    return {archive:exportCampaign(c,inventory.read(c))}
  }
  if(p.action==='alerts'){
    check(c.side==='GM'&&typeof p.enabled==='boolean','GM only')
    check(alerts.status(c.id)!=='Not configured','Configure a webhook on the host first.')
    alerts.toggle(c.id,p.enabled)
    return {user}
  }
  if(p.action==='history')return {user,events:inventory.history(c,p.side,p.before??Number.MAX_SAFE_INTEGER)}
  return {user,...inventory.write(c,user,p)}
}

createServer(async(req,res)=>{
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  if(req.url==='/healthz'&&req.method==='GET'){
    sql('SELECT 1 FROM campaigns LIMIT 1').get()
    return res.end('ok')
  }
  if((req.url==='/logistics.mjs'||mapFiles.has(req.url))&&req.method==='GET'){
    res.setHeader('Content-Type','text/javascript; charset=utf-8')
    return res.end(mapFiles.get(req.url)??engine)
  }
  if(req.url==='/'&&req.method==='GET'){
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end(html)
  }
  res.setHeader('Content-Type','application/json')
  try{
    check(req.url==='/api'&&req.method==='POST'&&req.headers['content-type']==='application/json')
    if(remote){
      if(dedicated)check(req.headers['x-forwarded-proto']==='https','HTTPS proxy required')
      check(origin && req.headers.origin===origin && req.headers['x-desk-key']===access,
        'Open the complete private session link from your host.')
    }
    const sid=req.headers.cookie?.match(/(?:^|; *)session=([a-f0-9]+)/)?.[1]
    const limit=sessions.get(sid)?.until>Date.now()&&req.headers['x-desk-import']==='1'?8*1024*1024+1024:65536
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req){body+=chunk;check(body.length<=limit,'Request too large')}
    res.end(JSON.stringify(await handle(JSON.parse(body),req,res)))
  }catch(e){
    res.statusCode=400
    res.end(JSON.stringify({error:e.cause==='input'?e.message:'Request failed'}))
  }
}).listen(port,((!remote&&process.argv.includes('--lan'))||(dedicated&&process.env.DESK_CONTAINER==='1'))?'0.0.0.0':'127.0.0.1',()=>{
  if(online)openTunnel(access,url=>{origin=url;process.send?.({url:url+'/#'+access})},port)
  else if(dedicated)console.log('Dedicated host ready for '+origin)
  else console.log('Open http://127.0.0.1:'+port+' • Ctrl+C to stop')
  if(!online)process.send?.({url:dedicated?origin+'/#'+access:'http://127.0.0.1:'+port})

})
if(process.send){
  setInterval(hostStats,3000).unref()
  process.on('message',message=>{
    if(message==='stop')process.exit(0)
    if(typeof message?.registration==='boolean'){registration=message.registration;hostStats()}
  })
  process.once('disconnect',()=>process.exit(0))
}
