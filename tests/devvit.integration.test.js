import { redis } from '@devvit/web/server';
import { createDevvitTest } from '@devvit/test/server/vitest';
import { expect } from 'vitest';
import { createService, daily } from '../src/server/service.mjs';
import { redisStore } from '../src/server/storage.mjs';

const test=createDevvitTest();
const now=Date.UTC(2026,11,2,12);

test('writes and reads ranked results through the Devvit Redis SDK',async ()=>{
  const service=createService(redisStore(redis),()=>now);
  const mission=daily(0);
  const input={id:mission.id,seed:mission.seed,actions:[0,1,2]};
  const entry=await service.submit('t2_test',input,'testuser');
  const retry=await service.submit('t2_test',{...input,actions:[1]},'testuser');

  expect(retry).toEqual(entry);
  expect((await service.state('t2_test')).completed).toEqual(entry);
  expect(await service.leaderboard('t2_test',undefined,'testuser')).toMatchObject({total:1,rank:1,name:'testuser',rows:[{name:'testuser',score:entry.result.score,you:true,rank:1}]});
  expect(await redis.get('stats:0:complete')).toBe('1');
});

test('applies per-account request caps through the Devvit Redis SDK',async ()=>{
  const store=redisStore(redis);
  expect(await store.limit('rate:example',2)).toBe(true);
  expect(await store.limit('rate:example',2)).toBe(true);
  expect(await store.limit('rate:example',2)).toBe(false);
});
