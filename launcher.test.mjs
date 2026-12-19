import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,cpSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
const cwd=mkdtempSync(join(tmpdir(),'Desk test '))
const source=process.argv[2]||process.cwd()
cpSync(source,cwd,{recursive:true,filter:p=>p===source||!/(\.env|\.sqlite|launcher-settings|[/\\](?:dist|\.git)$)/.test(p)})
const windows=process.platform==='win32'
const portable=!!process.argv[2]
const args=portable?(windows?['cmd.exe','/c','Start.cmd']:['sh',process.platform==='darwin'?'Start.command':'Start.sh']):[process.execPath,'start.mjs','--gui']
const app=spawn(args[0],args.slice(1),{cwd,env:{...process.env,DESK_NO_BROWSER:'1',CAMPAIGN_DB:join(cwd,'test.sqlite')},stdio:['ignore','pipe','inherit']})
try{
  let output=''
  app.stdout.on('data',d=>{output+=d})
  for(let i=0;i<120&&!output.includes('/#');i++)await wait(100)
  const [origin,secret]=output.match(/http:\/\/127\.0\.0\.1:\d+\/#\w+/)[0].split('/#')
  const request=(action,token=secret,port=18787)=>fetch(origin+'/control',{
    method:'POST',headers:{Origin:origin,'X-Launch':token,'Content-Type':'application/json'},
    body:JSON.stringify({action,mode:'local',port,auto:false})
  })
  assert.equal((await request('state','bad')).status,403)
  assert.match((await (await request('start',secret,0)).json()).error,/port/)
  assert.equal((await (await request('start')).json()).active,true)
  async function until(status){
    for(let i=0;i<80;i++){
      const data=await (await request('state')).json()
      if(data.status===status)return data
      await wait(100)
    }
    assert.fail('Did not reach '+status)
  }
  const live=await until('Running')
  assert.equal(live.url,'http://127.0.0.1:18787')
  assert.equal(await (await fetch(live.url+'/healthz')).text(),'ok')
  assert.equal(JSON.parse(readFileSync(join(cwd,'launcher-settings.json'))).port,18787)
  await request('stop')
  await until('Stopped')
  console.log('Launcher and host checks passed')
}finally{
  if(windows&&portable){
    const kill=spawn('taskkill',['/pid',String(app.pid),'/T','/F'])
    await once(kill,'exit')
  }else app.kill()
  if(app.exitCode===null&&!app.signalCode)await once(app,'exit')
  rmSync(cwd,{recursive:true,force:true,maxRetries:5})
}
