import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Script} from 'node:vm'

new Script(readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0])
import {writeFileSync} from 'node:fs'
const dir=mkdtempSync(join(tmpdir(),'desk-'))
let server
const online=process.argv.includes('--mock-online')
let headers={}
if(online){
  assert.notEqual(process.platform,'win32','Mock tunnel requires a POSIX shell')
  writeFileSync(join(dir,'cloudflared'),'#!/bin/sh\necho " | https://mock-session.trycloudflare.com | " >&2\nexec sleep 60\n',{mode:0o700})
  process.env.PATH=dir+':'+process.env.PATH
}
async function start(){
  server=spawn(process.execPath,['server.mjs',...(online?['--online']:[])],{env:{...process.env,CAMPAIGN_DB:join(dir,'db')},stdio:['ignore','pipe','inherit']})
  const output=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})])
  if(online){
    const [,origin,key]=String(output).match(/(https:\/\/[a-z0-9-]+\.trycloudflare\.com)\/#([a-f0-9]{36})/)
    headers={origin,'x-desk-key':key}
    for(const bad of [{origin},{...headers,origin:'https://wrong.example'}]){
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
  await again('logout')
  assert.equal((await again('state')).user,null)
  console.log('Passed access, inventory, concurrent edit, restart and session checks')
}finally{
  await stop()
  rmSync(dir,{recursive:true,force:true})
}
