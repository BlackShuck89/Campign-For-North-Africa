export const roles={
  Commander:['naval','save','place','move','plan','transfer','supply','sortie'],
  Ground:['place','move'],
  Logistics:['naval','plan','transfer','supply'],
  Air:['sortie'],
  Observer:[]
}
export const duties={
  Commander:'All team orders and inventory edits',
  Ground:'Placement and movement',
  Logistics:'Naval orders, supply plans, links and transfers',
  Air:'Flight orders',
  Observer:'View team information only'
}
export function permitted(role,action){
  return Object.hasOwn(roles,role)&&roles[role].includes(action)
}
