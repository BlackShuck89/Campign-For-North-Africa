import {preset,scenarioFile} from './scenarios.mjs'
import {background} from './board.mjs'
import {land,tiles,route} from './terrain.mjs'
import {weatherTypes} from './combat.mjs'
import {forecast} from './logistics.mjs'
import {counter} from './symbols.mjs'

const $=id=>document.getElementById(id)
function overview(){
  return '<div class="scroll"><svg id="draftMap" viewBox="0 0 1086 400" text-anchor="middle" aria-label="Scenario layout">'+
    background.replaceAll('id="wash"','id="miniWash"').replaceAll('#wash','#miniWash')
      .replaceAll('id="bay"','id="miniBay"').replaceAll('#bay','#miniBay').replaceAll('data-hex','data-site')+
    '<g id="markers" pointer-events="none"></g></svg></div>'
}
function markers(d,focus,travel){
  const xy=id=>tiles[id].cx+','+tiles[id].cy
  $('markers').innerHTML=(travel?'<polyline points="'+travel.path.map(xy).join(' ')+'" stroke="#fffbe0" stroke-width="6" fill="none"/>':'')+
    d.units.map((u,i)=>counter({...u,air:null},[u],i===focus,xy(u.position))).join('')+
    '<g transform="translate('+xy(d.hex)+')"><path d="M-20 12V-24h14l-3 5 3 5h-14" stroke="#553712" stroke-width="2" fill="#ffdb50"/></g>'
}
function choices(el,values){
  el.replaceChildren(...values.map(([label,value])=>new Option(label,value)))
}
const sites=tiles.filter(t=>t.cost).map(t=>[t.label+' · '+t.type,t.id])
export function studio({openTask,create,labels}){
  let draft=preset('coast'),selected=1
  const error=msg=>$('taskError').textContent=msg
  const numeric=(label,id,max,min=0)=>'<label>'+label+'<input required type="number" min="'+min+'" max="'+max+'" id="'+id+'"></label>'
  $('designer').onclick=()=>{
    openTask('Scenario editor',`
      <div class="tools"><button type="button" class="alt" id="coastPreset">Coastal preset</button>
      <button type="button" class="alt" id="oasisPreset">Oasis preset</button>
      <button type="button" id="saveDesign">Save template</button>
      <button type="button" class="alt" id="loadDesign">Load template</button><input hidden type="file" id="template" accept=".json"></div>
      <div class="designFields"><label>Campaign title<input id="dName" required maxlength="80"></label>
      <label>Weather<select id="dWeather"></select></label><label>Objective<select id="dHex"></select></label>
      ${numeric('Points to win','dGoal',99,1)}${numeric('Terrain budget','dBudget',99,5)}</div>
      <div class="tools"><label>Map click sets <select id="tool"><option>Formation position</option><option>Objective</option></select></label><span id="distance"></span></div>
      ${overview()}
      <div class="row"><label>Editing<select id="selected"></select></label>
      <button type="button" id="addRow" class="alt">Add formation</button>
      <button type="button" id="deleteRow" class="alt">Remove formation</button></div>
      <div class="designFields">
      <label>Name<input id="dUnit" maxlength="80" required></label><label>Side<select id="dSide"><option>Axis</option><option>Allies</option></select></label>
      <label>Position<select id="dPosition"></select></label>${numeric('Morale','dMorale',100)}
      ${labels.map((l,i)=>numeric(l,'stock'+i,999999999)).join('')}</div>
      <p class="muted">A template contains starting units and rules. Starting a campaign creates a separate save. Save a template to keep editing it after you leave.</p>`,
      'Start scenario',async()=>{scenarioFile(draft);await create(draft)})
    choices($('dWeather'),weatherTypes.map(w=>[w,w]))
    choices($('dHex'),sites)
    choices($('dPosition'),sites)
    function draw(){
      const u=draft.units[selected]
      markers(draft,selected)
      const path=route(u.position,draft.hex)
      $('distance').textContent=tiles[u.position].label+' → '+tiles[draft.hex].label+' · '+path.km+' km · '+path.cost+' terrain points'
      choices($('selected'),draft.units.map((v,i)=>[v.side+' · '+v.name,i]))
      $('selected').value=selected
      $('deleteRow').disabled=draft.units.length<=2
      $('addRow').disabled=draft.units.length>=30
    }
    function load(){
      const u=draft.units[selected]
      for(const [id,value] of Object.entries({dName:draft.name,dWeather:draft.weather,dHex:draft.hex,dGoal:draft.goal,dBudget:draft.budget,dUnit:u.name,dSide:u.side,dPosition:u.position,dMorale:u.morale}))$(id).value=value
      labels.forEach((_,i)=>$('stock'+i).value=u.stock[i])
      draw()
    }
    $('taskBody').oninput=e=>{
      if(['template','tool','selected'].includes(e.target.id))return
      Object.assign(draft,{name:$('dName').value,weather:$('dWeather').value,hex:Number($('dHex').value),
        goal:$('dGoal').valueAsNumber,budget:$('dBudget').valueAsNumber})
      draft.units[selected]={name:$('dUnit').value,side:$('dSide').value,position:Number($('dPosition').value),
        morale:$('dMorale').valueAsNumber,stock:labels.map((_,i)=>$('stock'+i).valueAsNumber)}
      draw()
    }
    $('selected').onchange=()=>{selected=Number($('selected').value);load()}
    $('draftMap').onclick=e=>{
      const id=Number(e.target.closest('[data-site]')?.dataset.site)
      if(!land(id))return error('Choose a land hex.')
      error('')
      if($('tool').selectedIndex)draft.hex=id
      else draft.units[selected].position=id
      load()
    }
    $('addRow').onclick=()=>{
      const u=structuredClone(draft.units[selected])
      u.name='Formation '+(draft.units.length+1)
      selected=draft.units.push(u)-1
      load()
    }
    $('deleteRow').onclick=()=>{draft.units.splice(selected,1);selected=0;load()}
    for(const key of ['coast','oasis'])$(key+'Preset').onclick=()=>{
      if(confirm('Replace this draft with the preset?')){draft=preset(key);selected=1;load()}
    }
    $('saveDesign').onclick=()=>{
      try{
        scenarioFile(draft)
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([JSON.stringify(draft)],{type:'application/json'}))
        a.download='scenario.json'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      }catch(e){error(e.message)}
    }
    $('loadDesign').onclick=()=>$('template').click()
    $('template').onchange=async e=>{
      try{
        const file=e.target.files[0]
        if(!file||file.size>50000)throw Error('Choose a scenario template up to 50 KB.')
        const value=JSON.parse(await file.text())
        scenarioFile(value)
        draft=value
        selected=0
        error('')
        load()
      }catch(e){error(e.message)}
    }
    load()
  }
  $('practice').onclick=()=>{
    const d=preset('coast'),u=scenarioFile(d).units[1]
    openTask('Practice · First supply stage',`<p class="muted">Local exercise · No campaign changes</p>
      <h3 id="lesson"></h3><p id="tip"></p>${overview()}
      <div class="row"><p role="status" id="feedback"></p><button type="button" id="step" hidden></button></div>`)
    let phase=0,travel
    const lesson=(heading,tip,button='')=>{
      $('lesson').textContent=heading
      $('tip').textContent=tip
      $('step').hidden=!button
      $('step').textContent=button
    }
    function reset(){
      phase=0
      d.units[1].position=u.position
      $('feedback').textContent=''
      markers(d,1)
      lesson('1 / 3 · Inspect the objective','Your column starts at H5. Click the flag at M3 to check whether it can get there in one stage.')
    }
    $('draftMap').onclick=e=>{
      if(phase>=2)return
      const hex=Number(e.target.closest('[data-site]')?.dataset.site)
      if(!land(hex))return
      travel=route(u.position,hex)
      markers(d,1,travel)
      $('feedback').textContent=travel.km+' km · '+travel.cost+' of 6 terrain points'
      if(phase===0&&hex===d.hex){
        phase=1
        lesson('2 / 3 · Choose a shorter move','M3 costs eight terrain points. Click I5, one road hex east of H5, to stay within the six-point budget.')
      }else if(phase===1&&hex===104){
        phase=2
        const result=forecast({...u,plan:{...u.plan,km:travel.km}})
        lesson('3 / 3 · Check supplies','The trucks and tanks need '+result.driving+' L of fuel. The column also uses '+result.use[1]+' L of water and '+result.use[2]+' kg of food. Apply the stage to move.','Apply practice stage')
      }
    }
    $('step').onclick=()=>{
      if(phase===3)return reset()
      d.units[1].position=104
      phase=3
      markers(d,1)
      lesson('Stage complete','Your column reached I5. In a campaign, save your move, then let the GM review and advance the stage. Hold the flag without opposing troops to score.','Practice again')
      $('feedback').textContent='I5 · Move resolved'
    }
    reset()
  }
}
