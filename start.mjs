import {createInterface} from 'node:readline/promises'
import {fileURLToPath} from 'node:url'

// Keep the same save file even when launched from another working directory.
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
if(Number(process.versions.node.split('.')[0])<24){
  console.error('Please install Node.js 24 LTS or newer from https://nodejs.org/')
  process.exit(1)
}
const modes=new Map([['l','--local'],['t','--lan'],['o','--online']])
let mode=process.argv[2]
if(!mode){
  const prompt=createInterface({input:process.stdin,output:process.stdout})
  console.log('North Africa • Campaign Desk 0.5.0')
  const answer=await prompt.question('[L] Local   [T] Trusted LAN   [O] Online via Cloudflare\nChoose L, T or O and press Enter: ')
  prompt.close()
  mode=modes.get(answer.trim().toLowerCase())
}
if(![...modes.values()].includes(mode)||process.argv.length>3){
  console.error('Use node start.mjs [--local | --lan | --online]')
  process.exit(1)
}
process.argv[2]=mode
await import('./server.mjs')
