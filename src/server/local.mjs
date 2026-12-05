import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { router } from './http.mjs';
import { memoryStore } from './storage.mjs';

const previewClock=process.env.LAST_CITY_FIXTURE_CLOCK==='true'?()=>Date.UTC(2026,11,2,16):Date.now;
const serve=router(memoryStore(),{user:()=>'local-preview',username:()=>'local-preview',isModerator:async()=>true},previewClock);
const root=new URL('../',import.meta.url);
const types={html:'text/html',mjs:'text/javascript',css:'text/css',svg:'image/svg+xml'};
createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/')) return serve(req,res);
  const name=url.pathname.slice(1);
  const path=name.includes('/')?name:'client/'+(name||'index.html');
  if(!/^(client|shared)\/[a-z.-]+\.(html|mjs|css|svg)$/.test(path)) { res.writeHead(404).end(); return; }
  try {
    const value=await readFile(new URL(path,root));
    res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]}).end(value);
  } catch { res.writeHead(404).end(); }
}).listen(Number(process.env.PORT||3000),'0.0.0.0');
