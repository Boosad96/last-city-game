import { createHash } from 'node:crypto';
import { DAY, dayIndex, deadline, decodeChallenge, missionFor } from '../shared/missions.mjs';
import { resultFor, validatedMission } from '../shared/simulation.mjs';

const defaultProfile = { best: 0, streak: 0, count: 0, last: -2, week: -1, weekly: 0, badges: [] };
const cache = new Map();
export function daily(day) {
  if (!cache.has(day)) {
    if (cache.size >= 40) cache.delete(cache.keys().next().value);
    let mission = missionFor(day);
    try { mission = validatedMission(mission); }
    catch {
      const safe = validatedMission(missionFor(0));
      mission = { ...safe, day, id: mission.id, seed: mission.seed };
    }
    cache.set(day,mission);
  }
  return cache.get(day);
}
export const plannerAlias = (id) => 'Planner ' + createHash('sha256').update(String(id)).digest('hex').slice(0,16).toUpperCase();
export function cleanUsername(name) {
  if (typeof name !== 'string') return '';
  const value = name.trim().replace(/^u\//i, '');
  return /^[A-Za-z0-9_-]{3,32}$/.test(value) ? value : '';
}
function rowName(member, stored) {
  if (stored) return stored;
  if (typeof member === 'string' && member.startsWith('t2_')) return plannerAlias(member);
  return member;
}
async function claim(store, key, user, username) {
  if (!user) return;
  const name = cleanUsername(username);
  if (name) await store.write('nm:'+user, name, 365*86400);
  await store.rekey(key, plannerAlias(user), user);
}
const json = (value,fallback) => value ? JSON.parse(value) : fallback;
const statsKey = (day,event) => `stats:${day}:${event}`;
const eventNames = new Set(['open','first-interaction','tutorial','start','challenge','share','error','load-fast','load-slow','session-short','session-long']);
const maxAge = 35*86400;

export function advance(profile, result, day) {
  const streak = profile.last===day-1 ? profile.streak+1 : 1;
  const week = Math.floor(day/7);
  const weekly = week===profile.week ? profile.weekly+1 : 1;
  const badges = [...profile.badges];
  for (const [label,condition] of [
    ['First Response',true],['Grid Architect',result.connections>=3],
    ['Master Planner',result.score>=95],['On Call',streak>=3],['Weekly Service',weekly>=3],
  ]) if (condition && !badges.includes(label)) badges.push(label);
  return { best: Math.max(profile.best,result.score), streak, count: profile.count+1, last:day, week, weekly, badges };
}

export function createService(store, clock=Date.now) {
  return {
    async state(user) {
      const now = clock(), day = Math.max(0,dayIndex(now));
      const mission = daily(day);
      const [saved, completed, config, weekly] = await Promise.all([
        user ? store.read('p:'+user) : null,
        user ? store.read(`r:${day}:${user}`) : null,
        store.read('config'),
        store.read('weekly'),
      ]);
      const profile = json(saved,defaultProfile);
      return { mission, deadline:deadline(day), profile:{...profile, streak:profile.last>=day-1?profile.streak:0},
        completed:json(completed,null), signedIn:!!user, maintenance:json(config,{}).maintenance===true,
        weekly:json(weekly,null), featured:json(config,{}).featured||null, archive:Array.from({length:Math.min(day,30)},(_,i)=>daily(day-i-1)) };
    },
    async submit(user, input, username) {
      if (!user) throw failure(401,'Sign in to Reddit for ranked play.');
      const now=clock(), day=dayIndex(now);
      if (!input || input.id !== 'daily-'+day || input.seed !== daily(day).seed) throw failure(409,'The daily crisis has rotated.');
      let result;
      try {
        if (!Array.isArray(input.actions) || !input.actions.length) throw new Error('Restore at least one service.');
        result=resultFor(daily(day),input.actions);
      } catch(error) { throw failure(400,error.message); }
      const resultKey=`r:${day}:${user}`, profileKey='p:'+user, boardKey='board:'+day;
      const ttl=Math.max(1,Math.ceil((deadline(day)+30*DAY-now)/1000));
      const name=cleanUsername(username);
      await claim(store, boardKey, user, username);
      return store.atomic([resultKey,profileKey,'config'],async tx=>{
        const existing=await tx.read(resultKey);
        if (name) tx.write('nm:'+user, name, 365*86400);
        if (existing) return json(existing,null);
        if (json(await tx.read('config'),{}).maintenance) throw failure(503,'Ranked operations are paused.');
        const profile=advance(json(await tx.read(profileKey),defaultProfile),result,day);
        const entry={ result, actions:input.actions, profile };
        tx.write(resultKey,JSON.stringify(entry),ttl);
        tx.write(profileKey,JSON.stringify(profile),365*86400);
        tx.add(boardKey,-result.merit,user,ttl);
        tx.increment(statsKey(day,'complete'),maxAge);
        return entry;
      });
    },
    async leaderboard(user, requested, username) {
      const today=dayIndex(clock());
      const day=requested===undefined?today:requested;
      if (!Number.isInteger(day)||day<0||day>today||day<today-30) throw failure(400,'That scoreboard is unavailable.');
      const key='board:'+day;
      await claim(store, key, user, username);
      const [rows,total,rank]=await Promise.all([store.range(key,20),store.count(key),user?store.rank(key,user):null]);
      const names=await Promise.all(rows.map(row=>store.read('nm:'+row.member)));
      const viewer=cleanUsername(username);
      return { rows:rows.map(({member,score},i)=>({ name:rowName(member,names[i]||''), score:Math.floor(-score*100/daily(day).ceiling), rank:i+1, you:user!=null&&member===user })),
        total, rank:rank==null?null:rank+1, percentile:total>=20&&rank!=null?Math.round(100*(total-rank-1)/(total-1)):null,
        name:viewer||(user?rowName(user,''):null) };
    },
    async event(user, name) {
      if (!eventNames.has(name)) throw failure(400,'Unknown event.');
      const day=dayIndex(clock());
      if (!user) return;
      const seen=`seen:${day}:${user}:${name}`;
      const openKey=`cohort:${user}`;
      await store.atomic([seen,openKey],async tx=>{
        if (await tx.read(seen)) return;
        tx.write(seen,'1',2*86400);
        tx.increment(statsKey(day,name),maxAge);
        if (name!=='open') return;
        const firstRaw=await tx.read(openKey);
        const first=firstRaw===undefined||firstRaw===null?day:Number(firstRaw);
        if (firstRaw!=null && day>first) tx.increment(statsKey(day,'returning'),maxAge);
        if (day-first===1 || day-first===7) tx.increment(statsKey(day,'retention-'+(day-first)),maxAge);
        if (firstRaw==null) {
          tx.write(openKey,String(day),365*86400);
          tx.increment(statsKey(day,'new'),maxAge);
        }
      });
    },
    async challenge(user,code) {
      const mission=verifiedChallenge(code);
      if(user) {
        const day=dayIndex(clock()), key=`challenges:${day}:${user}`;
        await store.atomic([key],async tx=>{
          const created=json(await tx.read(key),[]);
          if(created.includes(code))return;
          if(created.length>=8)throw failure(429,'You can share up to eight new challenges per UTC day.');
          tx.write(key,JSON.stringify([...created,code]),2*86400);
        });
      }
      return { id:mission.id };
    },
    async vote(user,theme) {
      if (!user) throw failure(401,'Sign in to Reddit to vote.');
      if (!['flood','freeze','blackout'].includes(theme)) throw failure(400,'Choose a crisis theme.');
      const week=Math.floor(dayIndex(clock())/7);
      return store.atomic([`vote:${week}:${user}`],async tx=>{
        const key=`vote:${week}:${user}`;
        if (await tx.read(key)) throw failure(409,'You already voted this week.');
        tx.write(key,theme,8*86400);
        tx.increment(`poll:${week}:${theme}`,14*86400);
        return { theme };
      });
    },
    async maintain() {
      const day=dayIndex(clock());
      if(day<0) return { day };
      daily(day+1);
      const week=Math.floor(day/7)-1;
      if (week>=0 && json(await store.read('weekly'),{}).week!==week) {
        const counts=await Promise.all(Array.from({length:7},(_,i)=>store.read(statsKey(week*7+i,'complete'))));
        const votes=await Promise.all(['flood','freeze','blackout'].map(async theme=>[theme,Number(await store.read(`poll:${week}:${theme}`))||0]));
        await store.write('weekly',JSON.stringify({ week, completions:counts.reduce((n,v)=>n+(Number(v)||0),0), votes }),8*86400);
      }
      return { day };
    },
    async metrics() {
      const day=dayIndex(clock());
      const days=Array.from({length:8},(_,i)=>day-i);
      return Promise.all(days.map(async date=>({day:date,...Object.fromEntries(await Promise.all(
        [...eventNames,'new','returning','retention-1','retention-7','complete'].map(async event=>[event,Number(await store.read(statsKey(date,event)))||0])
      ))})));
    },
  };
}

export function verifiedChallenge(code) {
  try { return validatedMission(decodeChallenge(code)); }
  catch (error) { throw failure(400,error.message); }
}

export const failure = (status,message) => Object.assign(new Error(message),{status});
