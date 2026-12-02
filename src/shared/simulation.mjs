import { buildings, links } from './missions.mjs';

export function gridLinks(mission) {
  let network=links;
  if (mission.network === 1) network=links.filter(([from,to]) => from !== 9 && to !== 9).concat([[0,9,32],[9,2,23]]);
  if (mission.network === 2) network=links.filter(([from,to]) => from !== 7 || to !== 5).concat([[0,5,33]]);
  return mission.dependencyStress ? network.map(([from,to,weight])=>[from,to,weight+mission.dependencyStress]) : network;
}

export function simulate(mission, choices) {
  if (!Array.isArray(choices) || choices.length > buildings.length ||
      choices.some(i => !Number.isInteger(i) || i < 0 || i >= buildings.length) ||
      new Set(choices).size !== choices.length) throw new Error('Choose unique city services.');
  const on = new Set(choices);
  const used = choices.reduce((sum,i)=>sum + mission.costs[i],0);
  if (used > mission.budget) throw new Error('This plan exceeds the energy budget.');
  const rates = Array(buildings.length).fill(0);
  const edges = gridLinks(mission);
  // The service graph is acyclic. Resolve upstream capacity before downstream capacity.
  for (const i of [0,8,9,1,2,6,3,7,5,4]) {
    if (!on.has(i)) continue;
    const incoming = edges.filter(([,to])=>to === i);
    const capacity = incoming.reduce((value,[from,,weight])=>value - weight + Math.round(rates[from]*weight/100),100);
    rates[i] = Math.min(100,capacity);
  }
  const population = rates.reduce((sum,rate,i)=>sum + Math.floor(rate * buildings[i].residents / 100),0);
  const priority = mission.priorities.reduce((sum,i)=>sum + rates[i],0);
  const connections = edges.filter(([a,b])=>on.has(a) && on.has(b)).length;
  const bonus = Math.min(10, connections * 2);
  const efficiency = used ? Math.round(population / used) : 0;
  const merit = population * 10 + priority * 110 + bonus * 390 + (used ? (mission.budget-used)*430 : 0);
  return { used, rates, population, priority, connections, bonus, efficiency, merit, restored: on.size };
}

export function solve(mission) {
  let best = 0;
  let feasible = 0;
  const strong = [];
  for (let mask=1; mask < 1<<buildings.length; mask++) {
    const picks = buildings.flatMap((_,i)=> mask & (1<<i) ? [i] : []);
    if (picks.reduce((n,i)=>n+mission.costs[i],0)>mission.budget) continue;
    feasible++;
    const { merit } = simulate(mission,picks);
    best = Math.max(best,merit);
    strong.push(merit);
  }
  return { best, feasible, viable: strong.filter(value=>value>=best*.78).length };
}

export function validatedMission(mission) {
  const balance = solve(mission);
  if (balance.feasible < 20 || balance.viable < 2 || balance.best <= 0) throw new Error('This configuration needs more viable plans.');
  return { ...mission, ceiling: balance.best };
}

export function resultFor(mission, choices) {
  const result = simulate(mission,choices);
  return { ...result, score: Math.min(100,Math.floor(result.merit * 100 / mission.ceiling)) };
}
