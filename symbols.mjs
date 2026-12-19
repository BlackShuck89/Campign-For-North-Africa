// Small, labelled SVG symbols shared by the map, ledger and command panel.
const paths={
  People:'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M1 21v-2a7 6 0 0 1 14 0v2M15 4a4 4 0 0 1 0 8M17 14q6 1 6 7',
  Fuel:'M3 21h12M5 21V3h9v18M5 10h9M14 13h2q1 0 1 2v2a2 2 0 0 0 4 0V8l-4-4M21 10h-2V7',
  Water:'M12 2Q5 11 5 15a7 7 0 0 0 14 0Q19 11 12 2ZM8 15q0 3 3 3',
  Food:'M12 22V7M12 8Q8 5 12 1q4 4 0 7ZM12 13Q5 13 5 6q7 1 7 7ZM12 13q7 0 7-7-7 1-7 7ZM12 20q-7 0-7-6 7 1 7 6ZM12 20q7 0 7-6-7 1-7 6Z',
  Ammo:'M4 21V9l3-6 3 6v12ZM4 10h6M4 18h6M14 21V9l3-6 3 6v12ZM14 10h6M14 18h6',
  Trucks:'M2 17V6h12v11H9M14 9h5l3 4v4h-2M14 17h2M8 18a2 2 0 1 0-4 0 2 2 0 0 0 4 0M20 18a2 2 0 1 0-4 0 2 2 0 0 0 4 0',
  Tanks:'M5 13h14a3 3 0 0 1 0 6H5a3 3 0 0 1 0-6ZM5 12l3-6h6l3 6M15 8l8-3M6 16h.1M12 16h.1M18 16h.1',
  Airfield:'M12 1l2 3v5l8 5v2l-8-2v5l3 2v2l-5-1-5 1v-2l3-2v-5l-8 2v-2l8-5V4Z',
  Depot:'M2 21V9l10-6 10 6v12ZM7 21V11h10v10M7 15h10M7 18h10',
  Clear:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2',
  Haze:'M5 11a7 7 0 1 1 14 0M2 12h20M5 16h14M2 20h20',
  Sandstorm:'M2 8h12a3 3 0 1 0-3-3M4 12h15a2 2 0 1 0-2-2M2 16h12a3 3 0 1 1-3 3M19 18h1M5 20h1',
  Lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  Check:'M3 12l6 6L21 5',
  Orders:'M5 5h14v17H5ZM9 3h6v4H9ZM9 12h6M9 17h6',
  History:'M2 11a10 10 0 1 1 2 7M2 4v7h7M12 6v7l4 2',
  Dunes:'M1 16Q6 5 12 14T23 13M7 17q4-3 8 1',
  Desert:'M5 14h1M12 10h1M18 15h1',
  Road:'M1 9h22M1 15h22M3 12h3M11 12h3M19 12h3',
  Ridge:'M1 19L9 5l9 14ZM13 11l4-4 6 12h-5M6 11l3 1 2-2',
  Sea:'M1 8q3 4 7 0 4 4 8 0 4 4 7 0M1 15q3 4 7 0 4 4 8 0 4 4 7 0',
  Oasis:'M12 21q-2-7 1-13M3 10Q6 3 13 8q5-5 9 2M5 15q2-7 8-7 5 1 6 7M5 21h14'
}
export function icon(name,size=20,x=0,y=0){
  return `<svg aria-hidden="true" x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`
}
export const resources=['People','Fuel','Water','Food','Ammo','Trucks','Tanks']
export function unitType(u){
  return u.air?'Airfield':u.stock[6]?'Tanks':u.stock[0]?'People':u.stock[5]?'Trucks':'Depot'
}
export function counter(unit,stack,active,xy){
  const team=unit.side==='Allies'?'AL':'AX'
  const mixed=stack.some(v=>v.side!==unit.side)
  const color=mixed?'#503756':team==='AL'?'#164f68':'#813a26'
  return `<g transform="translate(${xy})" color="white">
    <rect x="-20" y="-10" width="40" height="23" rx="4" stroke="${active?'white':'#473824'}" stroke-width="${active?3:1}" fill="${color}"/>
    ${icon(unitType(unit),18,-18,-8)}
    <text x="9" y="5" fill="white" font-weight="bold" font-size="11">${mixed?'±':team}</text>
    ${stack.length>1?'<circle cx="16" cy="-10" r="8" fill="#18362f"/><text x="16" y="-7" fill="white" font-size="10">'+stack.length+'</text>':''}
  </g>`
}
