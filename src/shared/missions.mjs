export const DAY = 86_400_000;
const epoch = Date.UTC(2026, 11, 2);

export const buildings = [
  { name: 'Substation', type: 'Power', cost: 2, residents: 650, detail: 'Stabilizes the water plant and the communications tower.', at: [0, 1] },
  { name: 'Water Works', type: 'Water', cost: 3, residents: 1800, detail: 'Supplies clean water to the hospital and housing.', at: [0, 3] },
  { name: 'Mercy Hospital', type: 'Medical', cost: 4, residents: 2200, detail: 'Treats critical patients. Water and radio support increase its capacity.', at: [1, 2] },
  { name: 'North Housing', type: 'Housing', cost: 2, residents: 1700, detail: 'Keeps residents safely at home when clean water is available.', at: [1, 0] },
  { name: 'Civic Shelter', type: 'Shelter', cost: 2, residents: 1400, detail: 'Protects displaced residents. Transit and supplies expand coverage.', at: [2, 3] },
  { name: 'Supply Depot', type: 'Food', cost: 2, residents: 1150, detail: 'Distributes emergency supplies when the transit interchange is running.', at: [3, 3] },
  { name: 'Fire Station', type: 'Response', cost: 2, residents: 950, detail: 'Responds faster with working communications.', at: [2, 0] },
  { name: 'Transit Hub', type: 'Transit', cost: 3, residents: 1300, detail: 'Connects the shelter and depot to evacuation routes.', at: [3, 1] },
  { name: 'Signal Tower', type: 'Signal', cost: 2, residents: 900, detail: 'Coordinates hospital, fire and data services.', at: [0, 0] },
  { name: 'Data Center', type: 'Data', cost: 2, residents: 750, detail: 'Restores dispatch records and supports the transit network.', at: [3, 0] },
];

export const links = [
  [0,1,28],[0,8,23],[1,2,34],[1,3,37],[8,2,16],[8,6,35],
  [8,9,35],[9,7,19],[7,4,30],[7,5,36],[5,4,16],[6,3,13],
];

const catalog = [
  ['The Blackout','Meridian District','clear',10,[0,1,2],'Power is down across Meridian. Restore essential services with 10 energy.'],
  ['The Great Flood','Lowbank','rain',11,[1,4,7],'Floodwater has cut the low districts off. Restore clean water and evacuation routes.'],
  ['Water Crisis','East Reservoir','dry',9,[1,2,3],'A depleted reservoir threatens housing and patient care.'],
  ['Frozen City','North Quay','snow',10,[0,3,4],'A hard freeze has knocked out heating. Keep residents warm and sheltered.'],
  ['Solar Storm','Helios Ward','dust',9,[0,8,9],'Solar interference has silenced the grid and damaged standby communications.'],
  ['The Last Train','Union Terminal','clear',8,[7,4,5],'The final evacuation train is waiting. Reconnect the shelter and supply lines.'],
  ['Supply Chain Collapse','Foundry Gate','rain',10,[5,7,4],'Ration stores are running low. Repair the links that distribute supplies.'],
  ['Desert Heatwave','Saffron Basin','dust',10,[1,2,3],'Severe heat is pushing water and healthcare services to their limits.'],
  ['Broken Power Grid','East Switchyard','clear',8,[0,1,8],'The backup grid is overloaded. Choose which services to bring back first.'],
  ['Emergency Evacuation','West Exchange','rain',11,[4,7,8],'Move residents to safety while keeping routes and radios operational.'],
  ['Mountain Isolation','Cairn Pass','snow',9,[5,4,8],'A snowbound district must rely on local supplies and emergency coordination.'],
  ['Communication Failure','Antenna Hill','clear',8,[8,9,6],'Dispatch has gone quiet. Reconnect response teams.'],
  ['Coastal Storm','Breakwater Ward','rain',10,[1,4,6],'A storm surge has isolated critical services along the shoreline.'],
  ['Underground City','Deep Junction','clear',10,[0,1,7],'A utility failure underground has cut pumps and transport.'],
  ['Mars Colony','Red Mesa','dust',9,[0,1,2],'A dust storm has strained life support. Prioritize water, power and medical care.'],
  ['Ashfall','Cinder Terrace','dust',8,[2,6,4],'Ash is settling over the district. Bring medical care and refuge online.'],
  ['Whiteout','Polar Station','snow',9,[7,8,2],'Zero visibility has stranded emergency crews. Restore navigation and radio.'],
  ['Falling Reservoir','Lower Dam','rain',9,[1,7,3],'A failing reservoir threatens housing and the routes out.'],
  ['Night Dispatch','Beacon Square','clear',8,[8,6,2],'An overnight surge in emergency calls has overloaded dispatch.'],
  ['Ice on the Lines','Glass River','snow',9,[0,8,3],'Iced cables separate residents from heating and coordination.'],
  ['Dust Corridor','Copper Flats','dust',8,[5,7,8],'Supply convoys need safe routes and convoy communications.'],
  ['Shelter at Capacity','Assembly Ward','clear',9,[4,5,3],'The shelter is full. Expand support for both sheltered and at-home residents.'],
  ['Signal in the Snow','High Ridge','snow',8,[8,0,9],'The storm has scattered crews. Restore signaling infrastructure.'],
  ['The Long Rebuild','Iron District','rain',10,[0,6,7],'Repair the routes and response capacity that the rebuild depends on.'],
  ['Bridge Closure','Estuary Point','rain',8,[7,5,4],'With the bridge closed, reconnect supply and evacuation services.'],
  ['Gridlock','Central Loop','dry',8,[7,9,6],'Traffic has trapped response crews. Restore dispatch and alternate transit.'],
  ['Second Sunrise','Dawn Station','dust',9,[0,2,4],'Reserve power is fading. Keep medical teams and refuge operational.'],
  ['Harbor Rations','South Docks','rain',9,[5,1,7],'Ration deliveries need a functioning depot, roads and treated water.'],
  ['The Silent Ward','Mercy Quarter','clear',9,[2,8,1],'The hospital needs clean water and dispatch support to treat incoming patients.'],
  ['Last Light','Meridian Perimeter','snow',9,[3,4,0],'The remaining reserve can keep only part of the district warm.'],
];

export function dayIndex(now = Date.now()) {
  return Math.floor((now - epoch) / DAY);
}

export function deadline(day) {
  return epoch + (day + 1) * DAY;
}

const hash = (value) => {
  let seed = (value ^ 0x45d9f3b) >>> 0;
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  return (seed ^ (seed >>> 16)) >>> 0;
};

export function missionFor(day) {
  if (!Number.isSafeInteger(day) || day < 0) day = 0;
  const index = day % catalog.length;
  const [title, district, weather, budget, priorities, briefing] = catalog[index];
  const seed = hash(day);
  const difficulty = index < 7 ? 'Standard' : index < 17 ? 'Hard' : 'Expert';
  const costs = buildings.map((b, i) => b.cost + Number(day > 0 && (hash(seed + i) % 9 === 0)));
  return { id: 'daily-' + day, day, seed, title, district, weather, budget, priorities, briefing, difficulty, costs, layout: day===0 ? 0 : (index+Math.floor(day/30))%3 };
}

export function customMission(spec) {
  if (!spec || !Number.isInteger(spec.crisis) || spec.crisis < 0 || spec.crisis >= 30 ||
      ![8,9,10,11,12].includes(spec.budget) || ![0,1,2].includes(spec.layout) ||
      ![0,1,2].includes(spec.difficulty) || ![0,1,2].includes(spec.network) ||
      ![0,1,2].includes(spec.objective)) throw new Error('Choose valid challenge settings.');
  const { crisis, budget, layout, difficulty, network, objective } = spec;
  const base = missionFor(crisis);
  const priorities = objective === 0 ? base.priorities : objective === 1 ? [1,2,3] : [4,5,7];
  const costs = buildings.map((b, i) => b.cost + Number(difficulty === 2 && priorities.includes(i)));
  return { ...base, id: 'c' + [crisis,budget,layout,difficulty,network,objective].map(n=>n.toString(36).padStart(2,'0')).join(''),
    title: base.title, budget, layout, costs, priorities, network, dependencyStress:difficulty*3,
    difficulty: ['Standard','Hard','Expert'][difficulty], briefing: 'Restore critical services before committing your recovery plan.' };
}

export function decodeChallenge(code) {
  if (typeof code !== 'string' || !/^c[0-9a-z]{12}$/.test(code)) throw new Error('Enter a valid challenge code.');
  const fields = ['crisis','budget','layout','difficulty','network','objective'];
  return customMission(Object.fromEntries(fields.map((key,i)=>[key,parseInt(code.slice(1+i*2,3+i*2),36)])));
}
