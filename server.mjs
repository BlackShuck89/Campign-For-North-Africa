import {openTunnel} from './online.mjs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const html=readFileSync(new URL('./index.html',import.meta.url))
const db=new DatabaseSync(process.env.CAMPAIGN_DB || 'campaign.sqlite')
db.exec(`
CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,hash BLOB);
CREATE TABLE IF NOT EXISTS campaigns(id INTEGER PRIMARY KEY,name TEXT,axis TEXT UNIQUE,allies TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS members(cid INTEGER,user TEXT,side TEXT,PRIMARY KEY(cid,user));
CREATE TABLE IF NOT EXISTS units(id INTEGER PRIMARY KEY,cid INTEGER,side TEXT,name TEXT,stock TEXT,revision INTEGER,editor TEXT);
`)
const sql=q=>db.prepare(q)
const token=()=>randomBytes(18).toString('hex')
const online=process.argv.includes('--online')
const access=online?token():null
let origin=null
const attempts=new Map()
const sessions=new Map()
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
  const sid=req.headers.cookie?.match(/(?:^|; *)session=([a-f0-9]+)/)?.[1]
  const session=sessions.get(sid)
  if(p.action==='register'||p.action==='login'){
    if(online){
      const ip=req.headers['cf-connecting-ip']||'unknown'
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
      check(sql('INSERT OR IGNORE INTO users VALUES(?,?,?)').run(name,salt,hash).changes,'Name taken')
    }else check(record && timingSafeEqual(record.hash,hash),'Check username and password')
    const id=token()
    sessions.delete(sid)
    sessions.set(id,{name,until:Date.now()+86400000})
    res.setHeader('Set-Cookie','session='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400'+(online?'; Secure':''))
    return {user:name}
  }
  if(p.action==='logout') sessions.delete(sid)
  if(!sessions.has(sid)||session.until<Date.now()) return {user:null}
  const user=session.name
  if(p.action==='create'){
    db.exec('BEGIN')
    try{
      const cid=sql('INSERT INTO campaigns(name,axis,allies) VALUES(?,?,?)').run(label(p.name),token(),token()).lastInsertRowid
      sql("INSERT INTO members VALUES(?,?,'GM')").run(cid,user)
      db.exec('COMMIT')
      return {user,cid}
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  if(p.action==='join'){
    const code=label(p.code)
    const c=sql('SELECT * FROM campaigns WHERE axis=? OR allies=?').get(code,code)
    check(c,'Unknown invitation')
    check(sql('INSERT OR IGNORE INTO members VALUES(?,?,?)').run(c.id,user,c.axis===code?'Axis':'Allies').changes,'Already a member')
    return {user,cid:c.id}
  }
  const campaigns=sql('SELECT id,name,side FROM campaigns JOIN members ON id=cid WHERE user=? ORDER BY id DESC').all(user)
  const c=campaigns.find(x=>x.id===p.cid)
  if(p.action==='state'){
    if(!c)return {user,campaigns}
    const filter=" WHERE cid=? AND (side=? OR ?='GM')"
    const args=[c.id,c.side,c.side]
    const units=sql('SELECT * FROM units'+filter+' ORDER BY name').all(...args)
    for(const u of units)u.stock=JSON.parse(u.stock)
    const roster=sql('SELECT user,side FROM members'+filter).all(...args)
    const invites=c.side==='GM'?sql('SELECT axis,allies FROM campaigns WHERE id=?').get(c.id):null
    return {user,campaigns,c,units,roster,invites}
  }
  check(c && ['Axis','Allies'].includes(p.side) && (c.side==='GM'||p.side===c.side),'Access denied')
  if(p.action==='save'){
    check(Array.isArray(p.stock)&&p.stock.length===7&&p.stock.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=999999999),'Use whole quantities from 0 to 999999999')
    const values=[label(p.name),JSON.stringify(p.stock),user,c.id,p.side]
    if(!p.id){
      sql('INSERT INTO units(name,stock,editor,cid,side,revision) VALUES(?,?,?,?,?,1)').run(...values)
      return {user}
    }
    check(sql('UPDATE units SET name=?,stock=?,editor=?,revision=revision+1 WHERE cid=? AND side=? AND id=? AND revision=?').run(...values,p.id,p.revision).changes,'Record changed. Close and reopen to review the latest values.')
  }else{
    check(p.action==='remove'&&c.side==='GM','GM only')
    check(sql('DELETE FROM units WHERE cid=? AND side=? AND id=? AND revision=?').run(c.id,p.side,p.id,p.revision).changes,'Record changed. Refresh and retry.')
  }
  return {user}
}

createServer(async(req,res)=>{
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  if(req.url==='/'&&req.method==='GET'){
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end(html)
  }
  res.setHeader('Content-Type','application/json')
  try{
    check(req.url==='/api'&&req.method==='POST'&&req.headers['content-type']==='application/json')
    if(online){
      check(origin && req.headers.origin===origin && req.headers['x-desk-key']===access,
        'Open the complete private session link from your host.')
    }
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req){body+=chunk;check(body.length<=8192)}
    res.end(JSON.stringify(await handle(JSON.parse(body),req,res)))
  }catch(e){
    res.statusCode=400
    res.end(JSON.stringify({error:e.cause==='input'?e.message:'Request failed'}))
  }
}).listen(8787,!online&&process.argv.includes('--lan')?'0.0.0.0':'127.0.0.1',()=>{
  if(online)openTunnel(access,url=>{origin=url})
  else console.log('Open http://127.0.0.1:8787 • Ctrl+C to stop')
})
