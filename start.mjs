import {existsSync} from 'node:fs'
import {setup,dedicatedConfig} from './hosting.mjs'
import {createInterface} from 'node:readline/promises'
import {fileURLToPath} from 'node:url'

// Keep the same save file even when launched from another working directory.
process.chdir(process.env.DESK_HOME||fileURLToPath(new URL('.',import.meta.url)))
if(process.env.DESK_MANAGED==='1'&&!process.send&&!['--setup','--link'].includes(process.argv[2])){
  process.stdin.once('end',()=>{if(!process.emit('SIGTERM'))process.exit(0)})
  process.stdin.resume()
}
if(Number(process.versions.node.split('.')[0])<24){
  console.error('Please install Node.js 24 LTS or newer from https://nodejs.org/')
  process.exit(1)
}
if(process.argv[2]==='--setup'){
  setup(process.argv[3])
  process.exit(0)
}
if(existsSync('.env'))process.loadEnvFile('.env')
if(process.argv[2]==='--link'){
  const {origin,access}=dedicatedConfig(process.env)
  console.log(origin+'/#'+access)
  process.exit(0)
}
if(process.argv[2]==='--gui'){
  await import('./launcher.mjs')
}else{
  const modes=new Map([['l','--local'],['t','--lan'],['o','--online'],['d','--dedicated']])
  let mode=process.argv[2]
  if(!mode){
    const prompt=createInterface({input:process.stdin,output:process.stdout})
    console.log('North Africa • Campaign Desk 1.0.0')
    const answer=await prompt.question('[L] Local   [T] Trusted LAN   [O] Online via Cloudflare\n[D] Dedicated HTTPS host\nChoose L, T, O or D and press Enter: ')
    prompt.close()
    mode=modes.get(answer.trim().toLowerCase())
  }
  if(![...modes.values()].includes(mode)||process.argv.length>3){
    console.error('Use node start.mjs [--local | --lan | --online | --dedicated]')
    process.exit(1)
  }
  process.argv[2]=mode
  await import('./server.mjs')
}
