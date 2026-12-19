// House layouts and door finding. Pure data and maths, no DOM or WebGL.

export const HOUSES=[
  {id:'willow',name:'Willow Lane Cottage',blurb:'Creaky floors and a jungle for a garden',ext:'#c9b28f',roof:'#9c5b4a',rooms:[
    {id:'living',name:'Living room',x0:-6,x1:0,z0:-5,z1:1},
    {id:'kitchen',name:'Kitchen',x0:0,x1:6,z0:-5,z1:0},
    {id:'bedroom',name:'Bedroom',x0:-6,x1:0,z0:1,z1:5},
    {id:'bath',name:'Bathroom',x0:0,x1:6,z0:0,z1:5}]},
  {id:'seaside',name:'Seaside Bungalow',blurb:'Sandy, salty and very, very dusty',ext:'#a9c3c8',roof:'#4f7c8a',rooms:[
    {id:'living',name:'Living room',x0:-7,x1:0,z0:-4,z1:4},
    {id:'kitchen',name:'Kitchen',x0:0,x1:7,z0:-4,z1:0},
    {id:'bedroom',name:'Bedroom',x0:0,x1:4,z0:0,z1:4},
    {id:'bath',name:'Bathroom',x0:4,x1:7,z0:0,z1:4}]},
  {id:'farm',name:'Old Farmhouse',blurb:'Five big rooms nobody has loved in years',ext:'#c7a08a',roof:'#7a4a3a',rooms:[
    {id:'living',name:'Living room',x0:-7,x1:-1,z0:-5,z1:1},
    {id:'kitchen',name:'Kitchen',x0:-1,x1:7,z0:-5,z1:0},
    {id:'bedroom',name:'Bedroom',x0:-7,x1:-1,z0:1,z1:5},
    {id:'kids',name:'Kids room',x0:-1,x1:3,z0:0,z1:5},
    {id:'bath',name:'Bathroom',x0:3,x1:7,z0:0,z1:5}]}
];
export const houseById=id=>HOUSES.find(h=>h.id===id);
export const rect=h=>({x0:Math.min(...h.rooms.map(r=>r.x0)),x1:Math.max(...h.rooms.map(r=>r.x1)),z0:Math.min(...h.rooms.map(r=>r.z0)),z1:Math.max(...h.rooms.map(r=>r.z1))});
export const DW = 0.9, DH = 1.2;     // doorway width and height
export const WALL_H = 1.5;           // room wall height
export const GROUND_Y = -0.15;       // garden ground level

// A door wherever two rooms share at least 1.4 of wall. v: the shared wall runs along z (x = at).
export function findDoors(h) {
  const out = [], rs = h.rooms;
  for (const A of rs) for (const B of rs) {
    if (A === B) continue;
    if (A.x1 === B.x0) { const a = Math.max(A.z0, B.z0), b = Math.min(A.z1, B.z1); if (b - a >= 1.4) out.push({ v: true, at: A.x1, c: (a + b) / 2, A: A.id, B: B.id }); }
    if (A.z1 === B.z0) { const a = Math.max(A.x0, B.x0), b = Math.min(A.x1, B.x1); if (b - a >= 1.4) out.push({ v: false, at: A.z1, c: (a + b) / 2, A: A.id, B: B.id }); }
  }
  return out;
}
