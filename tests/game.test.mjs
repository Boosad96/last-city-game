import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY, dayIndex, deadline, missionFor, customMission, decodeChallenge } from '../src/shared/missions.mjs';
import { simulate, solve, resultFor, validatedMission } from '../src/shared/simulation.mjs';
import { createService, daily, plannerAlias } from '../src/server/service.mjs';
import { memoryStore, redisStore } from '../src/server/storage.mjs';
import { router } from '../src/server/http.mjs';
import { parseAppConfig } from '../node_modules/@devvit/shared-types/schemas/config-file.v1.js';
import { readFileSync } from 'node:fs';

const epoch=Date.UTC(2026,11,2);
const plan=(day,actions=[0,1,2])=>({id:'daily-'+day,seed:daily(day).seed,actions});
const errorStatus=status=>error=>error.status===status;
const custom={crisis:1,budget:10,layout:1,difficulty:1,network:1,objective:0};

test('configuration matches the installed Devvit schema',()=>{
  const config=parseAppConfig(readFileSync(new URL('../devvit.json',import.meta.url),'utf8'));
  assert.equal(config.post.entrypoints.game.entry,'index.html');
  assert.equal(config.permissions.redis,true);
  assert.equal(config.permissions.payments,false);
});

test('UTC resets and archive boundaries are deterministic',()=>{
  assert.equal(dayIndex(epoch),0);
  assert.equal(dayIndex(epoch+DAY-1),0);
  assert.equal(dayIndex(epoch+DAY),1);
  assert.equal(deadline(2),epoch+3*DAY);
  assert.deepEqual(missionFor(310),missionFor(310));
});

test('all 30 launch missions and generated rotations have playable alternatives or a validated fallback',()=>{
  assert.equal(new Set(Array.from({length:30},(_,i)=>missionFor(i).title)).size,30);
  for(let i=0;i<365;i++) {
    const mission=daily(i);
    const balance=solve(mission);
    assert.equal(mission.day,i);
    assert.equal(mission.ceiling,balance.best);
    assert.ok(balance.viable>=2);
    assert.ok(balance.feasible>=20);
    if(i<30)assert.equal(mission.title,missionFor(i).title);
  }
});

test('resource costs, dependencies and cascade update deterministically',()=>{
  const mission=daily(0);
  const isolated=simulate(mission,[2]);
  const upstream=simulate(mission,[1,2]);
  const resilient=simulate(mission,[0,1,2]);
  assert.equal(resilient.used,9);
  assert.ok(isolated.rates[2]<upstream.rates[2]);
  assert.ok(upstream.rates[2]<resilient.rates[2]);
  assert.equal(resilient.connections,2);
  assert.deepEqual(resilient,simulate(mission,[2,1,0]));
  assert.throws(()=>simulate(mission,[0,1,2,3]),/budget/);
  assert.throws(()=>simulate(mission,[0,0]),/unique/);
  assert.throws(()=>simulate(mission,['0']),/unique/);
  assert.ok(resultFor(mission,[0,1,2]).score<=100);
});

test('ranked submission verifies identity, mission, seed and budget',async()=>{
  const service=createService(memoryStore(),()=>epoch);
  await assert.rejects(service.submit(null,plan(0)),errorStatus(401));
  await assert.rejects(service.submit('user',plan(1)),errorStatus(409));
  await assert.rejects(service.submit('user',{...plan(0),seed:9}),errorStatus(409));
  await assert.rejects(service.submit('user',plan(0,[0,0])),errorStatus(400));
  await assert.rejects(service.submit('user',plan(0,[0,1,2,3])),errorStatus(400));
  await assert.rejects(service.submit('user',plan(0,[])),errorStatus(400));
  const entry=await service.submit('user',{...plan(0,[0]),score:100});
  assert.equal(entry.result.score,resultFor(daily(0),[0]).score);
});

test('concurrent submissions record only one ranked plan and one reward',async()=>{
  const service=createService(memoryStore(),()=>epoch);
  const entries=await Promise.all([service.submit('user',plan(0,[0])),service.submit('user',plan(0,[1]))]);
  assert.deepEqual(entries[0],entries[1]);
  assert.equal(entries[0].profile.count,1);
  assert.equal((await service.leaderboard('user')).total,1);
  assert.equal((await service.metrics())[0].complete,1);
});

test('leaderboard sorts by merit, shows actual ranks and withholds small-sample percentiles',async()=>{
  const service=createService(memoryStore(),()=>epoch);
  await service.submit('second',plan(0,[0]));
  await service.submit('first',plan(0));
  const board=await service.leaderboard('first');
  assert.equal(board.rank,1);
  assert.equal(board.rows[0].score,resultFor(daily(0),[0,1,2]).score);
  assert.equal(board.percentile,null);
  assert.equal(board.rows[1].rank,2);
});

test('profile progression awards achievements once and gaps reset streaks',async()=>{
  let now=epoch;
  const service=createService(memoryStore(),()=>now);
  const first=await service.submit('user',plan(0));
  now+=DAY;
  const second=await service.submit('user',plan(1,[0]));
  assert.equal(second.profile.streak,2);
  assert.equal(second.profile.best,first.profile.best);
  assert.equal(second.profile.badges.filter(x=>x==='First Response').length,1);
  now+=2*DAY;
  assert.equal((await service.state('user')).profile.streak,0);
  assert.equal((await service.submit('user',plan(3,[0]))).profile.streak,1);
});

test('scheduler catches up a delayed weekly rollup without duplicating counts',async()=>{
  let now=epoch;
  const service=createService(memoryStore(),()=>now);
  await service.submit('one',plan(0));
  await service.vote('one','freeze');
  await assert.rejects(service.vote('one','flood'),errorStatus(409));
  now+=9*DAY;
  await Promise.all([service.maintain(),service.maintain()]);
  const {weekly}=await service.state('one');
  assert.equal(weekly.week,0);
  assert.equal(weekly.completions,1);
  assert.deepEqual(weekly.votes,[['flood',0],['freeze',1],['blackout',0]]);
});

test('challenge specs round-trip and unbalanced or malformed codes are rejected',async()=>{
  const mission=validatedMission(customMission(custom));
  assert.deepEqual(validatedMission(decodeChallenge(mission.id)),mission);
  assert.throws(()=>customMission({...custom,budget:99}));
  assert.throws(()=>decodeChallenge('javascript:123'));
  assert.throws(()=>validatedMission({...mission,budget:1}),/viable/);
  const service=createService(memoryStore(),()=>epoch);
  assert.deepEqual(await service.challenge('user',mission.id),{id:mission.id});
  await assert.rejects(service.challenge('user','czzzzzzzzzzzz'),errorStatus(400));
});

test('writes recover after a rejected ranked submission',async()=>{
  const store=memoryStore();
  const service=createService(store,()=>epoch);
  await store.write('config','{"maintenance":true}');
  await assert.rejects(service.submit('pilot',plan(0)),errorStatus(503));
  assert.equal((await service.leaderboard('pilot')).total,0);
  await store.write('config','{"maintenance":false}');
  assert.equal((await service.submit('pilot',plan(0))).profile.count,1);
});

test('Redis adapter retries watched conflicts and reads via the normal SDK client',async()=>{
  let attempt=0, read=0, unwatched=0;
  const redis={
    get:async()=>{read++;return 'old';},
    watch:async()=>({
      multi:async()=>{},
      set:async()=>{},
      exec:async()=> ++attempt===1?[]:['OK'],
      unwatch:async()=>{unwatched++;},
    }),
  };
  const store=redisStore(redis);
  const result=await store.atomic(['a'],async tx=>{
    const current=await tx.read('a');
    tx.write('a','new',10);
    return current;
  });
  assert.equal(result,'old');
  assert.equal(read,2);
  assert.equal(attempt,2);
  assert.equal(await store.atomic(['a'],tx=>tx.read('a')),'old');
  assert.equal(unwatched,1);
});

async function call(handler, method, path, payload) {
  const req={method,url:path,headers:{'content-type':'application/json'},async*[Symbol.asyncIterator](){if(payload!==undefined)yield JSON.stringify(payload);}};
  let status,body;
  await handler(req,{writeHead(code){status=code;},end(value){body=JSON.parse(value);}});
  return {status,body};
}

test('a submitted score is listed under the Reddit username, including for other viewers',async()=>{
  const store=memoryStore();
  const handler=router(store,{user:()=>'t2_drmabry',username:()=>'drmabry',isModerator:async()=>false},()=>epoch);
  const mission=daily(0);
  const posted=await call(handler,'POST','/api/submit',{id:mission.id,seed:mission.seed,actions:[0,1,2]});
  assert.equal(posted.status,200);
  const board=await call(handler,'GET','/api/leaderboard');
  assert.equal(board.status,200);
  assert.equal(board.body.rows.length,1);
  assert.equal(board.body.rows[0].name,'drmabry');
  assert.equal(board.body.rows[0].you,true);
  assert.equal(board.body.rows[0].score,posted.body.result.score);
  const outsider=router(store,{user:()=>'t2_other',username:()=>'other',isModerator:async()=>false},()=>epoch);
  const seen=await call(outsider,'GET','/api/leaderboard');
  assert.equal(seen.body.rows[0].name,'drmabry');
  assert.equal(seen.body.rows[0].you,false);
  assert.equal(seen.body.rows[0].score,posted.body.result.score);
});

test('a legacy pseudonym row is claimed when that player opens the leaderboard',async()=>{
  const store=memoryStore();
  const mission=daily(0);
  const merit=resultFor(mission,[0,1,2]).merit;
  await store.atomic(['seed'],async tx=>{tx.add('board:0',-merit,plannerAlias('t2_drmabry'));});
  const service=createService(store,()=>epoch);
  const board=await service.leaderboard('t2_drmabry',undefined,'drmabry');
  assert.equal(board.rows.length,1);
  assert.equal(board.rows[0].name,'drmabry');
  assert.equal(board.rows[0].you,true);
  assert.equal(board.rows[0].score,resultFor(mission,[0,1,2]).score);
  assert.equal(await store.rank('board:0',plannerAlias('t2_drmabry')),null);
});

test('deduplicated analytics distinguish new, returning and D1 cohorts',async()=>{
  let now=epoch;
  const service=createService(memoryStore(),()=>now);
  await Promise.all([service.event('one','open'),service.event('one','open')]);
  assert.equal((await service.metrics())[0].open,1);
  assert.equal((await service.metrics())[0].new,1);
  now+=DAY;
  await service.event('one','open');
  assert.equal((await service.metrics())[0].returning,1);
  assert.equal((await service.metrics())[0]['retention-1'],1);
});
