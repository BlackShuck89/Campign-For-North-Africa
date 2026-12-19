import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setup,dedicatedConfig} from './hosting.mjs'
import {notifications} from './discord.mjs'
import {ledger} from './ledger.mjs'
import {parseEnv} from 'node:util'

const dir=mkdtempSync(join(tmpdir(),'campaign-config-'))
const cwd=process.cwd()
try{
  process.chdir(dir)
  assert.throws(()=>setup('http://wrong'))
  setup('Desk.Example.org')
  assert.throws(()=>setup('desk.example.org'),/Keeping/)
  const settings=dedicatedConfig(parseEnv(readFileSync('.env','utf8')))
  assert.equal(settings.origin,'https://desk.example.org')
  assert.match(settings.access,/^[0-9a-f]{36}$/)
}finally{
  process.chdir(cwd)
  rmSync(dir,{recursive:true,force:true})
}

const db=new DatabaseSync(':memory:')
db.exec(`
CREATE TABLE campaigns(id INTEGER PRIMARY KEY,axis TEXT,allies TEXT);
CREATE TABLE members(cid INTEGER,user TEXT,side TEXT);
CREATE TABLE units(id INTEGER PRIMARY KEY,cid INTEGER,side TEXT,name TEXT,stock TEXT,revision INTEGER,editor TEXT);
INSERT INTO campaigns(id) VALUES(1),(2);
INSERT INTO members VALUES(1,'secret-player','Axis');
`)
const env={DESK_DISCORD_1:'https://discord.com/api/webhooks/123456789/'+('x'.repeat(32))}
const sent=[]
let response=429
async function receiver(url,options){
  sent.push({url,body:JSON.parse(options.body)})
  return new Response('{"retry_after":1}',{status:response})
}
assert.throws(()=>notifications(db,{DESK_DISCORD_1:'https://other.invalid/secret'},receiver))
const alerts=notifications(db,env,receiver)
const c={id:1,side:'GM'}
const orders=ledger(db,alerts.enqueue)
const run=(action,data={})=>orders.write(c,'host',{review:orders.read(c).review,action,...data})
const pending=()=>db.prepare('SELECT * FROM outbox').all()
run('mode',{enabled:true})
run('lock',{locked:true,override:true})
assert.equal(pending().length,0)
alerts.toggle(1,true)
assert.throws(()=>alerts.toggle(2,true))
run('lock',{locked:false})
assert.throws(()=>run('lock',{locked:true}),/Waiting/)
assert.equal(pending().length,1)
await alerts.flush()
assert.equal(pending()[0].tries,1)
assert.ok(pending()[0].due>Date.now())
assert.deepEqual(sent[0].body,{content:'Campaign Desk · Campaign #1 · Stage 1 · Orders reopened',allowed_mentions:{parse:[]}})
assert.ok(!JSON.stringify(pending()).includes('secret-player'))
const restarted=notifications(db,env,receiver)
db.exec('UPDATE outbox SET due=0')
response=200
await restarted.flush()
assert.equal(restarted.status(1),'Delivered')
const player={side:'Axis',id:1}
orders.write(player,'secret-player',{action:'ready',version:orders.read(player).version,ready:true})
assert.match(pending()[0].message,/All active players ready/)
response=404
await restarted.flush()
assert.equal(restarted.status(1),'Delivery failed')
run('lock',{locked:true})
assert.equal(pending().length,1)
restarted.toggle(1,false)
assert.equal(pending().length,0)
assert.equal(restarted.status(1),'Off')
db.close()
console.log('Passed configuration, event isolation, simulated Discord delivery, retry and recovery checks')
