import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'

export function dedicatedConfig(env){
  const domain=env.DESK_DOMAIN||''
  if(domain.length>253||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))
    throw Error('Set DESK_DOMAIN to a DNS hostname such as desk.example.org (no scheme or path).')
  if(!/^[0-9a-f]{36}$/.test(env.DESK_KEY||''))throw Error('Missing or invalid DESK_KEY. Run node start.mjs --setup YOUR_HOSTNAME')
  return {origin:'https://'+domain,access:env.DESK_KEY}
}
export function setup(domain){
  const env={DESK_DOMAIN:domain?.trim().toLowerCase(),DESK_KEY:randomBytes(18).toString('hex')}
  dedicatedConfig(env)
  const content=Object.entries(env).map(([k,v])=>k+'='+v).join('\n')
  try{
    writeFileSync('.env',content+'\n# Optional Discord webhook per campaign\n# DESK_DISCORD_1=\n',{mode:0o600,flag:'wx'})
  }catch(e){
    if(e.code==='EEXIST')throw Error('Keeping the existing .env. Use node start.mjs --link to display the link.')
    throw e
  }
  console.log('Created private .env. Run node start.mjs --link to display the invitation.')
}
