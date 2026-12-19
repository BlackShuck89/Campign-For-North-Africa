// Original schematic coastal sector. Odd rows are shifted half a hex east.
export const width=24
const coast=[2,2,2,3,3,3,4,4,4,3,3,2,2,2,2,2,3,3,3,4,4,3,3,3]
export const types={
  Sea:['#83b9bd',0],Road:['#edd296',1],Desert:['#dfbc80',2],
  Ridge:['#b88157',5],Dunes:['#d2a265',3],Oasis:['#99b184',2]
}
export const tiles=Array.from({length:width*10},(_,id)=>{
  const x=id%width,y=Math.floor(id/width)
  const type=y<coast[x]?'Sea':y===coast[x]?'Road':
    [125,155,188,203].includes(id)?'Oasis':
    (y===6&&x>6&&x<16)||(x===19&&y>6)?'Ridge':
    (x*13+y*7)%11<4?'Dunes':'Desert'
  const [color,cost]=types[type]
  return {id,x,y,type,color,cost,label:String.fromCharCode(65+x)+(y+1),
    cx:26+x*44+(y%2)*22,cy:28+y*38.105}
})
export const land=id=>Number.isInteger(id)&&!!tiles[id]?.cost
function neighbors(id){
  const {x,y}=tiles[id]
  const shift=y%2
  return [[x-1,y],[x+1,y],[x+shift-1,y-1],[x+shift,y-1],[x+shift-1,y+1],[x+shift,y+1]]
    .filter(([col,row])=>col>=0&&col<width&&land(row*width+col))
    .map(([col,row])=>row*width+col)
}
export function route(start,end){
  if(!land(start)||!land(end))return null
  const distance=tiles.map(()=>Infinity),prior=[],pending=new Set([start])
  distance[start]=0
  while(pending.size){
    let u
    for(const i of pending)if(u===undefined||distance[i]<distance[u])u=i
    if(u===end){
      const path=[u]
      while(u!==start){u=prior[u];path.push(u)}
      return {path:path.reverse(),km:(path.length-1)*10,cost:distance[end]}
    }
    pending.delete(u)
    for(const v of neighbors(u)){
      const d=distance[u]+tiles[v].cost
      if(d<distance[v]){
        distance[v]=d
        prior[v]=u
        pending.add(v)
      }
    }
  }
  return null
}
