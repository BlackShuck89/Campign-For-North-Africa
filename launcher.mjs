import {fileURLToPath} from 'node:url'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {fork,spawn} from 'node:child_process'
import {networkInterfaces} from 'node:os'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {setup,dedicatedConfig} from './hosting.mjs'

const native=process.env.DESK_NATIVE==='1'
const asset=name=>fileURLToPath(new URL(name,import.meta.url))
const testing=native&&process.env.DESK_SELF_TEST==='1'
let verified=false
const html=readFileSync(asset('launcher.html'))
const secret=randomBytes(24).toString('hex')
const version=JSON.parse(readFileSync(asset('version.json'))).version
const settings='launcher-settings.json'
let config={mode:'local',port:8787,auto:false}
function validate(value){
  const {mode,port,auto}=value
  if(!['local','lan','online','dedicated'].includes(mode)||!Number.isInteger(port)||port<1024||port>65535||typeof auto!=='boolean')
    throw Error('Choose a mode and a port between 1024 and 65535.')
  return {mode,port,auto}
}
if(existsSync(settings)){
  try{config=validate(JSON.parse(readFileSync(settings)))}catch{console.warn('Using default launcher settings.')}
}
let stats=null,child,origin,url='',status='Stopped',update='Not checked',checking=false
const bundled=existsSync(asset(process.platform==='win32'?'runtime/cloudflared.exe':'runtime/cloudflared'))
async function checkUpdate(){
  if(checking)return
  checking=true
  update='Checking…'
  try{
    const r=await fetch('https://raw.githubusercontent.com/BlackShuck89/Campign-For-North-Africa/desktop/version.json',{signal:AbortSignal.timeout(7000),redirect:'error'})
    const latest=(await r.json()).version
    if(!r.ok||!/^\d+\.\d+\.\d+$/.test(latest))throw Error()
    const diff=latest.split('.').map((v,i)=>Number(v)-Number(version.split('.')[i])).find(Boolean)
    update=diff>0?'Version '+latest+' available':'Up to date'
  }catch{update='Update check unavailable'}
  finally{checking=false}
}
if(config.auto)checkUpdate()
function launch(){
  url=''
  const proc=fork(asset('start.mjs'),['--'+config.mode],{
    env:{...process.env,DESK_PORT:String(config.port),DESK_CONTAINER:'0'},
    silent:true,windowsHide:true
  })
  child=proc
  status='Starting'
  proc.stdout.resume()
  let issue=''
  proc.stderr.on('data',b=>{
    if(b.toString().includes('EADDRINUSE'))issue='Port in use. Choose another port.'
    if(b.toString().includes('Cannot launch cloudflared'))issue='Install cloudflared or use the portable build.'
  })
  proc.on('message',data=>{
    if(testing&&proc===child&&data.gameReady){
      verified=true
      stop()
      return
    }
    if(proc===child&&data.stats){stats=data.stats;return}
    if(proc===child&&status==='Starting'&&data.url){url=data.url;status='Running';if(testing)console.log('PLAY '+url)}
  })
  proc.on('error',()=>{issue='Could not start host.'})
  proc.on('close',()=>{
    if(proc!==child)return
    stats=null
    if(testing&&verified){
      writeFileSync('desktop-ready','ready',{flag:'wx'})
      console.log('EXIT')
    }
    child=null
    url=''
    status=status==='Stopping'?'Stopped':issue||'Host exited. Check the configuration or run the console launcher for diagnostics.'
  })
}
function stop(){
  if(!child)return
  status='Stopping'
  url=''
  const proc=child
  if(proc.connected)proc.send('stop',()=>{})
  setTimeout(()=>{if(child===proc)proc.kill()},3000).unref()
}
for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>{stop();server.close()})
function snapshot(){
  const links=[]
  if(config.mode==='lan'&&url)for(const group of Object.values(networkInterfaces()))
    for(const nic of group||[])if(nic.family==='IPv4'&&!nic.internal)links.push('http://'+nic.address+':'+config.port)
  return {native,home:native?process.cwd():undefined,stats,config,status,url,links,active:!!child,version,update,bundled,domain:process.env.DESK_DOMAIN||''}
}
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  if('http://'+req.headers.host!==origin){res.writeHead(403);return res.end()}
  if(req.method==='GET'&&req.url==='/'){
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end(html)
  }
  if(req.method!=='POST'||req.url!=='/control'||req.headers.origin!==origin||req.headers['x-launch']!==secret){
    res.writeHead(403);return res.end()
  }
  res.setHeader('Content-Type','application/json')
  try{
    let body=''
    for await(const chunk of req){body+=chunk;if(body.length>2048)throw Error('Request too large')}
    const p=JSON.parse(body)
    if(testing&&p.action==='state'&&!child&&!verified){
      config={mode:'local',port:18796,auto:false}
      launch()
    }
    if(native&&p.action==='play'){
      let link
      try{link=new URL(p.link)}catch{throw Error('Paste a valid player link.')}
      if(!['http:','https:'].includes(link.protocol)||link.username||link.password||link.href.length>2048||
        (link.hash&&!/^#[a-f0-9]{36}$/.test(link.hash))||link.pathname!=='/'||link.search||
        (link.hash&&link.protocol!=='https:')||link.origin===origin)
        throw Error('Use the complete Campaign Desk player address. Keep the host panel link private.')
      console.log('PLAY '+link.href)
    }else if(native&&p.action==='quit'){
      console.log('EXIT')
    }else if(p.action==='start'||p.action==='save'){
      if(child)throw Error('Stop the host before editing settings.')
      const next=validate(p)
      if(next.mode==='dedicated'){
        if(!process.env.DESK_DOMAIN&&!existsSync('.env')&&p.domain){
          setup(p.domain)
          process.loadEnvFile('.env')
        }
        dedicatedConfig(process.env)
      }
      writeFileSync(settings,JSON.stringify(next))
      config=next
      if(p.action==='start')launch()
    }else if(p.action==='registration'){
      if(!child?.connected||typeof p.enabled!=='boolean')throw Error('Start the server first.')
      child.send({registration:p.enabled})
    }else if(p.action==='stop')stop()
    else if(p.action==='update')checkUpdate()
    else if(p.action!=='state')throw Error('Unknown command')
    res.end(JSON.stringify(snapshot()))
  }catch(e){res.end(JSON.stringify({error:e.message}))}
})
server.listen(0,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port
  const link=origin+'/#'+secret
  console.log('Private host panel · Keep this window open\n'+link)
  if(process.env.DESK_NO_BROWSER==='1')return
  const [exe,...args]=process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler']:process.platform==='darwin'?['open']:['xdg-open']
  const browser=spawn(exe,[...args,link],{stdio:'ignore',detached:true})
  browser.on('error',()=>console.log('Open the link above in your browser.'))
  browser.unref()
})
