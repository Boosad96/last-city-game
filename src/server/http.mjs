import { createService, failure, verifiedChallenge } from './service.mjs';

async function body(req) {
  if (req.headers['content-type']?.split(';')[0]!=='application/json') throw failure(415,'Send a JSON payload.');
  let raw='';
  for await(const chunk of req) {
    raw+=chunk;
    if (raw.length>2048) throw failure(413,'Request is too large.');
  }
  try { return JSON.parse(raw); } catch { throw failure(400,'Invalid JSON.'); }
}

function send(res,status,value) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(value));
}

export function router(store, platform, clock) {
  const service=createService(store,clock);
  return async (req,res) => {
    try {
      const url=new URL(req.url,'http://localhost');
      const path=url.pathname;
      const user=platform.user();
      const username=platform.username?.();
      const cap={'/api/submit':16,'/api/challenge':20,'/api/event':45,'/api/vote':8}[path];
      if(user && req.method==='POST' && cap && !await store.limit(`limit:${user}:${path}:${Math.floor(Date.now()/60000)}`,cap)) {
        throw failure(429,'Too many requests. Try again in one minute.');
      }
      let value;
      if (path==='/api/state' && req.method==='GET') {
        value=await service.state(user);
        const pinned=await platform.pinnedDay?.();
        value.pinnedArchive=value.archive.findIndex(mission=>mission.day===pinned);
      }
      else if (path==='/api/leaderboard' && req.method==='GET') value=await service.leaderboard(user,url.searchParams.has('day')?Number(url.searchParams.get('day')):undefined,username);
      else if (path==='/api/submit' && req.method==='POST') value=await service.submit(user,await body(req),username);
      else if (path==='/api/event' && req.method==='POST') { await service.event(user,(await body(req))?.name); value={ok:true}; }
      else if (path==='/api/challenge' && req.method==='POST') value=await service.challenge(user,(await body(req))?.code);
      else if (path==='/api/vote' && req.method==='POST') value=await service.vote(user,(await body(req))?.theme);
      else if (path==='/api/admin' && ['GET','POST'].includes(req.method)) {
        if(!user || !await platform.isModerator()) throw failure(403,'Moderator permission is required.');
        let config=JSON.parse((await store.read('config'))||'{}');
        if(req.method==='POST') {
          const input=await body(req);
          if(input?.action==='recover') await service.maintain();
          else if(['maintenance','dailyPosts','featured'].includes(input?.action)) {
            const key=input.action;
            let setting=input.enabled;
            if(key==='dailyPosts' && !platform.internal) throw failure(400,'Automatic posting is available on Reddit.');
            if(key==='featured') setting=input.code===null?null:verifiedChallenge(input.code).id;
            else if(typeof setting!=='boolean')throw failure(400,'Choose whether to enable this setting.');
            config=await store.atomic(['config'],async tx=>{
              const current=JSON.parse((await tx.read('config'))||'{}');
              const next={...current,[key]:setting};
              tx.write('config',JSON.stringify(next),730*86400);
              return next;
            });
          } else throw failure(400,'Unknown moderator action.');
        }
        value={metrics:await service.metrics(), maintenance:config.maintenance===true, dailyPosts:config.dailyPosts===true, reddit:!!platform.internal, featured:config.featured||null};
      } else if(path==='/internal/daily' && req.method==='POST' && platform.internal && !user) {
        value=await service.maintain();
        const config=JSON.parse((await store.read('config'))||'{}');
        if(config.dailyPosts&&!config.maintenance) await platform.publish(true,value.day);
      }
      else if(path==='/internal/publish' && req.method==='POST' && platform.internal) {
        if(!user || !await platform.isModerator()) throw failure(403,'Moderator permission is required.');
        value=await platform.publish(false);
      } else throw failure(404,'That route is unavailable.');
      send(res,200,value);
    } catch(error) {
      if(!error.status) console.error('Last City request failed',error.name);
      send(res,error.status||503,{error:error.status?error.message:'The grid is temporarily unavailable. Try again.'});
    }
  };
}
