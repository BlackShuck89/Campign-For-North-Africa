import {flight} from './air.mjs'
// Quantities stay in the whole units used by Campaign Desk 0.1.
// Rate inputs use at most two decimal places. Scale before multiplying.
export const supplies=['Fuel (L)','Water (L)','Food (kg)','Ammo (kg)']
export const vehicles=['Trucks','Tanks']
export const limit=999999999
export const fields=[
  ['km','Distance (km)',10000],
  ['ammo','Ammo (kg)',limit],
  ['water','Water (L/person)',1000,true],
  ['cooking','Cooking water (L/person)',1000,true],
  ['food','Food (kg/person)',1000,true],
  ['truck','Truck fuel (L/km)',100,true],
  ['tank','Tank fuel (L/km)',100,true],
  ['loss','Fuel evaporation (%)',100,true],
  ['wear','Breakdowns (%)',100,true],
  ['fixTrucks','Truck repair capacity',limit],
  ['fixTanks','Tank repair capacity',limit]
]
export const blank=Object.fromEntries(fields.map(([key])=>[key,0]))
export function validate(plan){
  if(!plan || typeof plan!=='object'||Array.isArray(plan))return 'Missing supply plan'
  for(const [key,label,max,decimal] of fields){
    const n=plan[key]
    if(!Number.isFinite(n)||n<0||n>max||(decimal?Math.round(n*100)/100!==n:!Number.isInteger(n)))
      return label+' must be between 0 and '+max+(decimal?' with up to two decimals':' in whole units')
  }
  if(Object.keys(plan).length!==fields.length)return 'Unexpected plan fields'
}
export function quantities(values,count){
  return Array.isArray(values)&&values.length===count&&values.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=limit)
}
export function forecast(unit){
  const {stock,workshop,plan}=unit
  const sortie=flight(unit)
  const [people,fuel,,,,trucks,tanks]=stock
  const rate=key=>Math.round(plan[key]*100)
  // BigInt keeps even the largest permitted fleet-distance product exact.
  const hundredths=BigInt(trucks)*BigInt(rate('truck'))+BigInt(tanks)*BigInt(rate('tank'))
  const driving=Number((hundredths*BigInt(plan.km)+99n)/100n)
  const evaporation=Math.ceil(fuel*rate('loss')/10000)
  const water=Math.ceil(people*(rate('water')+rate('cooking'))/100)
  const food=Math.ceil(people*rate('food')/100)
  const use=[driving+evaporation+sortie.fuel,water,food,plan.ammo+sortie.ammo]
  const after=stock.slice()
  const issues=[]
  use.forEach((n,i)=>{
    after[i+1]-=n
    if(after[i+1]<0)issues.push(supplies[i]+' short by '+(-after[i+1]).toLocaleString('en-US'))
  })
  const broken=[trucks,tanks].map(n=>Math.round(n*rate('wear')/10000))
  const fixed=workshop.map((n,i)=>Math.min(n,i?plan.fixTanks:plan.fixTrucks))
  const queued=workshop.map((n,i)=>{
    after[5+i]+=fixed[i]-broken[i]
    const next=n+broken[i]-fixed[i]
    if(after[5+i]>limit||next>limit)issues.push(vehicles[i]+' exceed inventory limit')
    return next
  })
  return {use,driving,evaporation,after,broken,fixed,queued,issues}
}
