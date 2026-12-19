import {createHash} from 'node:crypto'

// Only host-provisioned webhooks are accepted. The browser never receives a token.
export function notifications(db,env=process.env,send=fetch){
  const hooks=new Map()
  for(const [key,url] of Object.entries(env)){
    if(!key.startsWith('DESK_DISCORD_')||!url)continue
    if(!/^DESK_DISCORD_[1-9]\d*$/.test(key)||!/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w.-]{20,}$/.test(url))
      throw Error('Invalid Discord setting. Use DESK_DISCORD_<campaign number> with a Discord webhook URL.')
    hooks.set(Number(key.slice('DESK_DISCORD_'.length)),{url,tag:createHash('sha256').update(url).digest('hex')})
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS alerts(cid INTEGER PRIMARY KEY, tag TEXT, status TEXT);
    CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,cid INTEGER,tag TEXT,message TEXT,tries INTEGER DEFAULT 0,due INTEGER DEFAULT 0);
  `)
  const sql=q=>db.prepare(q)
  function status(cid){
    const hook=hooks.get(cid)
    if(!hook)return 'Not configured'
    const row=sql('SELECT status FROM alerts WHERE cid=? AND tag=?').get(cid,hook.tag)
    return row?.status||'Off'
  }
  function toggle(cid,enabled){
    if(!hooks.has(cid))throw Error('Webhook unavailable')
    db.exec('BEGIN IMMEDIATE')
    try{
      sql('DELETE FROM outbox WHERE cid=?').run(cid)
      sql('DELETE FROM alerts WHERE cid=?').run(cid)
      if(enabled)sql('INSERT INTO alerts VALUES(?,?,?)').run(cid,hooks.get(cid).tag,'On')
      db.exec('COMMIT')
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  function enqueue(cid,event){
    const hook=hooks.get(cid)
    if(!hook||status(cid)==='Off')return
    const {stage}=sql('SELECT stage FROM campaigns WHERE id=?').get(cid)
    const message='Campaign Desk · Campaign #'+cid+' · Stage '+stage+' · '+event
    sql('INSERT INTO outbox(cid,tag,message) VALUES(?,?,?)').run(cid,hook.tag,message)
    sql("UPDATE alerts SET status='Queued' WHERE cid=?").run(cid)
  }
  let busy=false
  async function flush(){
    if(busy)return
    busy=true
    try{
      const row=sql('SELECT * FROM outbox ORDER BY id LIMIT 1').get()
      if(!row)return
      const {id,cid,tag,message,tries,due}=row
      const hook=hooks.get(cid)
      const discard=()=>sql('DELETE FROM outbox WHERE id=?').run(id)
      if(hook?.tag!==tag||status(cid)==='Off'){discard();return}
      if(Date.now()<due)return
      let success=false,retry=true,delay=2000*2**tries
      try{
        const response=await send(hook.url+'?wait=true',{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})
        })
        success=response.ok
        retry=response.status>=500||response.status===429
        if(response.status===429){
          const seconds=Number((await response.json()).retry_after)
          if(Number.isFinite(seconds))delay=Math.max(delay,seconds*1000)
        }else await response.body?.cancel()
      }catch{/* No error details: request URLs contain credentials. */}
      if(!sql('SELECT id FROM outbox WHERE id=?').get(id))return
      if(!success&&retry&&tries<4){
        sql('UPDATE outbox SET tries=tries+1,due=? WHERE id=?').run(Date.now()+delay,id)
        return
      }
      discard()
      sql('UPDATE alerts SET status=? WHERE cid=? AND tag=?').run(success?'Delivered':'Delivery failed',cid,tag)
    }finally{busy=false}
  }
  return {status,toggle,enqueue,flush,configured:hooks.size>0}
}
