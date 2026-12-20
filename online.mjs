import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'

export function openTunnel(key,onReady,port=8787){
  const bundled=fileURLToPath(new URL(process.platform==='win32'?'runtime/cloudflared.exe':'runtime/cloudflared',import.meta.url))
  const child=spawn(existsSync(bundled)?bundled:'cloudflared',['tunnel','--url','http://127.0.0.1:'+port],{stdio:['ignore','pipe','pipe'],windowsHide:true})
  let ready=false
  const timeout=setTimeout(()=>{
    console.error('No tunnel URL after 60 seconds. Check cloudflared and network connectivity.')
    child.kill()
  },60000)
  child.on('error',err=>{
    console.error('Cannot launch cloudflared. Install it and restart the terminal.',err.message)
    process.exit(1)
  })
  child.on('exit',()=>{
    console.error('Tunnel closed. Restart online mode for a new link.')
    process.exit(1)
  })
  process.once('exit',()=>child.kill())
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>process.exit(0))
  for(const input of [child.stdout,child.stderr]){
    createInterface({input}).on('line',line=>{
      const url=line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=[\s/|]|$)/i)?.[0]
      if(url&&!ready){
        ready=true
        clearTimeout(timeout)
        onReady(url)
        console.log('Private session link (share only with players):\n'+url+'/#'+key+'\nKeep this window open. Ctrl+C to stop.')
      }else if(/\bERR\b/.test(line))console.error(line)
    })
  }
}
