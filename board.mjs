import {ports,sides} from './theater.mjs'
import {icon,counter} from './symbols.mjs'
import {permitted} from './command.mjs'
import {distance} from './air.mjs'
import {tiles,types,land,route} from './terrain.mjs'
import {forecast} from './logistics.mjs'

const $=id=>document.getElementById(id)
const hex=id=>tiles[id]?.label??'Off map'
const coords=id=>tiles[id].cx+','+tiles[id].cy
const ref=u=>({id:u.id,side:u.side,revision:u.revision})
const info=r=>r.km+' km · '+r.cost+' terrain points'
const line=(r,color,dash='')=>r?'<polyline fill="none" points="'+r.path.map(coords).join(' ')+'" stroke="'+color+'" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="'+dash+'"/>':''
// Trace the edges that actually touch water.
const shore=tiles.filter(t=>t.cost).map(t=>{
  const odd=t.y%2
  const edges=[[-1,0,'M-22 12.7V-12.7'],[odd-1,-1,'M-22 -12.7L0 -25.4'],
    [odd,-1,'M0 -25.4L22 -12.7'],[1,0,'M22 -12.7V12.7'],
    [odd,1,'M22 12.7L0 25.4'],[odd-1,1,'M0 25.4L-22 12.7']]
  const d=edges.filter(([x,y])=>t.x+x>=0&&t.x+x<24&&tiles[t.id+x+24*y]?.type==='Sea').map(e=>e[2]).join('')
  return d?`<path transform="translate(${coords(t.id)})" d="${d}" fill="none" stroke="#fff4cf" stroke-width="3.5"/>`:''
}).join('')
function relief(t){
  if(t.type==='Ridge')return '<path d="M-20 10l6-10 5 8m18 1 5-11 6 10M-17 10l3-5m25 5 3-6" stroke="#885231" fill="none"/>'
  if(t.type==='Dunes')return '<path d="M-20 1q5-8 11-1M8 11q6-8 11-2M-19 5q4-6 9-1" fill="none" stroke="#ac7336"/>'
  if(t.type==='Oasis')return '<ellipse cy="10" rx="12" ry="5" fill="#80c4c5" stroke="#527e67"/>'
  if(t.type==='Sea')return '<path d="M-19 12q4 3 8 0M9 1q5 3 10 0" stroke="#cae2db" fill="none"/>'
  return ''
}
const coastalRoute=route(48,95)
const details=`<g pointer-events="none">${shore}
  <g transform="translate(0 12)" opacity=".8">${line(coastalRoute,'#986132')}${line(coastalRoute,'#ffe5ac','6 5')}</g>
  <g font-size="11" letter-spacing="2" font-weight="bold" fill="#f9f5dc">
  ${[[240,'WESTERN BAY'],[540,'CENTRAL SOUND'],[836,'EASTERN REACH']].map(([x,name])=>
    '<g transform="translate('+x+' 35)"><rect x="-86" y="-13" width="172" height="26" rx="13" fill="#174e59"/><text y="4">'+name+'</text></g>').join('')}
  </g>
</g>`
const defs=`<defs>
<linearGradient id="wash" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#753b16" stop-opacity=".08"/></linearGradient>
<linearGradient id="bay" x2="0" y2="1"><stop stop-color="#659fae"/><stop offset="1" stop-color="#a5d6ce"/></linearGradient>
</defs>`
export const background=defs+tiles.map(t=>{
  const {cx,cy,type,id,label,color}=t
  return `<g data-hex="${id}" transform="translate(${cx} ${cy})"><title>${label} · ${type}</title>
    <path d="M0 -25.4 L22 -12.7 V12.7 L0 25.4 -22 12.7 V-12.7Z" fill="${type==='Sea'?'url(#bay)':color}" stroke="#634522" stroke-opacity=".3"/>
    <path d="M0 -25.4 L22 -12.7 V12.7 L0 25.4 -22 12.7 V-12.7Z" fill="url(#wash)"/>
    ${relief(t)}<text y="-7" font-size="10">${label}</text><g color="${type==='Sea'?'#235d66':'#71471e'}">${icon(type,17,-8.5,-4)}</g></g>`
}).join('')+details

export function initBoard({run,api,planTask,transferTask,flightTask}){
  let state,selected,target=null,zoom=1
  const choose=$('whichUnit'),source=$('source'),board=$('board')
  const lookup=id=>state.units.find(u=>u.id===id)
  $('keyMap').innerHTML=Object.entries(types).map(([name,[color,cost]])=>
    '<span>'+icon(name,17)+'<i style="background:'+color+'"></i>'+name+' '+(cost||'×')+'</span>').join('')
  function render(){
    const u=lookup(selected)
    const here=u?.position,placed=land(here)
    const chosen=land(target),travel=u?.air?null:route(here,target)
    const depot=lookup(u?.source)
    const supply=route(depot?.position,here)
    const pending=route(here,u?.destination)
    const groups=new Map()
    for(const unit of state.units){
      if(!land(unit.position))continue
      if(!groups.has(unit.position))groups.set(unit.position,[])
      groups.get(unit.position).push(unit)
    }
    const budget=state.theater.budget
    const over=budget&&travel&&travel.cost>budget
    let overlay=''
    if(placed&&!u?.air&&budget&&$('reach').checked){
      overlay=tiles.filter(tile=>tile.cost&&route(here,tile.id).cost<=budget).map(tile=>
        '<path transform="translate('+coords(tile.id)+')" d="M0 -22L19 -11V11L0 22 -19 11V-11Z" fill="#117e55" fill-opacity=".13" stroke="#136443" stroke-width="2"/>').join('')
    }
    for(const v of state.units){
      if(v!==u&&$('allLines').checked){
        overlay+=line(route(v.position,v.destination),'#8a462d','5 5')
        overlay+=line(route(lookup(v.source)?.position,v.position),'#246c78','2 8')
      }
    }
    overlay+=line(supply,'#006377','3 7')+line(pending,'#a43213','8 6')+line(travel,over?'#c03c27':'#fff9db')
    for(const v of state.units){
      if(v.air?.order&&(v===u||$('allLines').checked))
        overlay+=line({path:[v.position,v.air.order.hex]},'#5c3480','9 4')
    }
    for(const [id,stack] of groups){
      const active=here===id
      const v=active?u:stack[0]
      overlay+='<g class="token">'+counter(v,stack,active,coords(id))+'</g>'
    }
    const t=state.theater
    for(const team of sides){
      const {cx,cy}=tiles[ports[team]]
      const fill=team==='Axis'?'#843c26':'#174f67'
      overlay+=`<g transform="translate(${cx} ${cy-29})" fill="${fill}"><circle r="12" stroke="white"/><path d="M0 -4V7M-7 0Q0 13 7 0M-4 -2H4" stroke="white" fill="none" stroke-width="1.8"/><circle cy="-6" r="2" stroke="white"/></g>`
      if(t[team]&&!['Hold','Interdict'].includes(t[team].order)){
        overlay+=`<g transform="translate(${cx} ${cy-64})" fill="${fill}" stroke="white"><path d="M-16 -2H16L10 6H-10Z M-10 -2V-9H6V-2 M-5 -9V-13H1V-9"/><path d="M0 7v13" stroke-dasharray="2 2"/></g>`
      }
      for(const i of t[team]?.intel||[])if(i.stage===state.stage-1){
        overlay+=`<g transform="translate(${coords(i.hex)})"><path d="M-9 15Q0 5 9 15Q0 25 -9 15" fill="white" stroke="#373050"/><circle cy="15" r="3" fill="#373050"/></g>`
      }
    }
    if(t.goal)overlay+=`<g transform="translate(${coords(t.hex)})"><path d="M-20 12V-24h14l-3 5 3 5h-14" stroke="#553712" stroke-width="2" fill="#ffdb50"/></g>`
    if(chosen)overlay+='<circle cx="'+tiles[target].cx+'" cy="'+tiles[target].cy+'" r="20" fill="none" stroke="#1e352c" stroke-width="3"/>'
    $('overlay').innerHTML=overlay
    $('mapFlight').hidden=!u?.air
    $('move').hidden=!!u?.air
    $('reachBox').hidden=!budget
    $('move').disabled=!travel||!travel.km||!!over
    $('place').disabled=!chosen||!u||(placed&&!state.invites)||target===here
    $('place').textContent=placed?'Correct position':'Place unit'
    $('place').hidden=!!u?.air||(placed&&!state.invites)
    $('cancelMove').hidden=!pending
    $('rates').disabled=!u
    $('sendFrom').disabled=!supply
    source.disabled=!placed
    $('routeInfo').textContent=!u?'Add a formation below to start.':
      !placed?'Select a land hex, then place the formation.':
      u.air?'Airfield '+hex(here)+' · Choose a target or open the flight plan.':
      pending?'Ordered to '+hex(u.destination)+' · '+info(pending):'At '+hex(here)+' · Choose a destination to preview a move.'
    $('supplyInfo').textContent=supply?'From '+depot.name+' · '+info(supply):'Link a placed friendly formation to trace its supply route.'
    let note=chosen?hex(target)+' · '+tiles[target].type:''
    if(chosen&&groups.has(target))note+=' · '+groups.get(target).map(v=>v.name).join(', ')
    if(u?.air&&chosen)note+=' · '+distance(here,target)+' km by air'
    if(travel&&travel.km){
      const result=forecast({...u,plan:{...u.plan,km:travel.km}})
      note+=' · '+info(travel)+' · '+result.driving+' L driving fuel'
      if(result.issues.length)note+=' · '+result.issues.join(', ')
    }
    if(over)note+=' · Over budget. Choose a closer stop.'
    $('previewMove').className=over?'short':''
    $('previewMove').textContent=note
    for(const [id,action] of Object.entries({source:'supply',rates:'plan',sendFrom:'transfer',move:'move',cancelMove:'move',place:'place',mapFlight:'sortie'})){
      const el=$(id)
      if(id==='mapFlight'||id==='cancelMove')el.disabled=false
      if(state.locked||(!state.invites&&!permitted(state.c.role,action)))el.disabled=true
    }
  }
  function select(id){
    selected=id
    target=null
    const u=lookup(id)
    source.replaceChildren(new Option('No supply link',''))
    for(const v of state.units){
      if(v.id!==id&&v.side===u?.side&&land(v.position))source.add(new Option(v.name+' · '+hex(v.position),v.id))
    }
    source.value=u?.source??''
    render()
  }
  function command(action,data){
    const u=lookup(selected)
    if(!u)return
    run(async()=>{
      try{await api(action,{...ref(u),...data})}
      finally{select(selected)}
    })
  }
  choose.onchange=()=>select(Number(choose.value))
  source.onchange=()=>{
    const v=lookup(Number(source.value))
    command('supply',{source:v?.id??null,sourceRevision:v?.revision})
  }
  $('rates').onclick=()=>planTask(lookup(selected))
  $('sendFrom').onclick=()=>transferTask(lookup(lookup(selected).source),selected)
  $('allLines').onchange=render
  $('reach').onchange=render
  $('place').onclick=()=>{
    if(land(lookup(selected).position)&&!confirm('Correct this position immediately and clear its mapped order?'))return
    command('place',{hex:target})
  }
  $('mapFlight').onclick=()=>flightTask(lookup(selected),target)
  $('move').onclick=()=>command('move',{hex:target})
  $('cancelMove').onclick=()=>command('move',{hex:lookup(selected).position})
  $('terrain').innerHTML=background
  board.onclick=e=>{
    const cell=e.target.closest('[data-hex]')
    if(!cell)return
    const id=Number(cell.dataset.hex)
    target=land(id)?id:null
    render()
    if(target===null)$('previewMove').textContent=hex(id)+' · Sea is impassable.'
  }
  for(const sign of [-1,1])$(sign===1?'zoomIn':'zoomOut').onclick=()=>{
    zoom=Math.min(2.5,Math.max(.75,zoom+sign*.25))
    board.style.width=(100*zoom)+'%'
    board.style.minWidth=(780*zoom)+'px'
  }
  return next=>{
    const u=next.units.find(v=>v.id===selected)
    const preserve=u&&state?.c.id===next.c.id&&lookup(selected)?.revision===u.revision
    state=next
    choose.replaceChildren()
    for(const v of state.units)choose.add(new Option(v.side+' · '+v.name+' · '+hex(v.position),v.id))
    if(u)choose.value=u.id
    const previous=target
    select(Number(choose.value))
    if(preserve){target=previous;render()}
  }
}
