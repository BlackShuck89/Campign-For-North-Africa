// Preloaded only by test.mjs in the server subprocess. Never start a real tunnel.
import childProcess from 'node:child_process'
import {syncBuiltinESMExports} from 'node:module'
import assert from 'node:assert/strict'
const spawn=childProcess.spawn
childProcess.spawn=(command,args,options)=>{
  assert.equal(command,'cloudflared')
  assert.deepEqual(args,['tunnel','--url','http://127.0.0.1:8787'])
  return spawn(process.execPath,['-e',`
    console.error(' | https://mock-session.trycloudflare.com | ')
    process.stderr.on('error',()=>process.exit())
    setInterval(()=>process.stderr.write('alive\\n'),1000)
  `],options)
}
syncBuiltinESMExports()
