export function memoryStore() {
  const values=new Map(), boards=new Map();
  let pending=Promise.resolve();
  const read=async key=>{
    const value=values.get(key);
    if (!value || value.expires<=Date.now()) {
      values.delete(key);
      return undefined;
    }
    return value.text;
  };
  const write=(key,text,ttl=Infinity)=>values.set(key,{text,expires:Date.now()+ttl*1000});
  const rows=key=>[...(boards.get(key)||new Map()).entries()].map(([member,score])=>({member,score}))
    .sort((a,b)=>a.score-b.score || (a.member<b.member?-1:a.member>b.member?1:0));
  return {
    read,write,
    async limit(key,maximum) {
      const value=Number(await read(key))||0;
      if(value>=maximum)return false;
      write(key,String(value+1),120);
      return true;
    },
    range:async(key,limit)=>rows(key).slice(0,limit),count:async key=>rows(key).length,
    rank:async(key,member)=>rows(key).findIndex(row=>row.member===member) < 0 ? null : rows(key).findIndex(row=>row.member===member),
    async rekey(key, from, to) {
      if (!from || !to || from===to) return false;
      const board=boards.get(key);
      if (!board || !board.has(from)) return false;
      if (board.has(to)) { board.delete(from); return false; }
      board.set(to, board.get(from));
      board.delete(from);
      return true;
    },
    atomic(keys,fn) {
      const run=pending.then(async()=>{
        const operations=[];
        const result=await fn({
          read,write:(...args)=>operations.push(()=>write(...args)),
          add:(key,score,member)=>operations.push(()=>{
            if(!boards.has(key))boards.set(key,new Map());
            boards.get(key).set(member,score);
          }),
          increment:(key,ttl)=>operations.push(()=>write(key,String((Number(values.get(key)?.text)||0)+1),ttl)),
        });
        operations.forEach(operation=>operation());
        return result;
      });
      pending=run.catch(()=>{});
      return run;
    },
  };
}

export function redisStore(redis) {
  return {
    read:key=>redis.get(key),
    write:(key,value,ttl)=>redis.set(key,value,ttl?{expiration:new Date(Date.now()+ttl*1000)}:undefined),
    async limit(key,maximum) {
      await redis.set(key,'0',{nx:true,expiration:new Date(Date.now()+120000)});
      return await redis.incrBy(key,1)<=maximum;
    },
    range:(key,limit)=>redis.zRange(key,0,limit-1,{by:'rank'}),
    count:key=>redis.zCard(key),
    rank:(key,member)=>redis.zRank(key,member),
    async rekey(key, from, to) {
      if (!from || !to || from===to) return false;
      if ((await redis.zRank(key, to)) != null) {
        if ((await redis.zRank(key, from)) != null) await redis.zRem(key, [from]);
        return false;
      }
      const score=await redis.zScore(key, from);
      if (score==null) return false;
      await redis.zAdd(key, {score, member:to});
      await redis.zRem(key, [from]);
      return true;
    },
    async atomic(keys,fn) {
      for(let attempt=0;attempt<4;attempt++) {
        const txn=await redis.watch(...keys);
        const commands=[];
        let stage='watch';
        try {
          const result=await fn({
            read:key=>redis.get(key),
            write:(key,value,ttl)=>commands.push(()=>txn.set(key,value,{expiration:new Date(Date.now()+ttl*1000)})),
            add:(key,score,member,ttl)=>commands.push(()=>txn.zAdd(key,{score,member}),()=>txn.expire(key,ttl)),
            increment:(key,ttl)=>commands.push(()=>txn.incrBy(key,1),()=>txn.expire(key,ttl)),
          });
          if(!commands.length) return result;
          await txn.multi();
          stage='multi';
          for(const command of commands) await command();
          const receipt=await txn.exec();
          stage='done';
          if (receipt?.length===commands.length) return result;
        } finally {
          if(stage==='watch') await txn.unwatch().catch(()=>{});
          if(stage==='multi') await txn.discard().catch(()=>{});
        }
      }
      throw Object.assign(new Error('The grid is busy. Try submitting again.'),{status:503});
    },
  };
}
