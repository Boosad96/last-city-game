import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import { router } from './http.mjs';
import { dayIndex } from '../shared/missions.mjs';
import { redisStore } from './storage.mjs';
import { daily, failure } from './service.mjs';

const store=redisStore(redis);
const handler=router(store,{
  user:()=>context.userId,
  username:()=>context.username,
  internal:true,
  async pinnedDay() {
    const postId=context.postId;
    if(!postId)return undefined;
    try { return (await reddit.getPostData(postId))?.pinnedDay; }
    catch { return undefined; }
  },
  async isModerator() {
    const [sub,user]=await Promise.all([reddit.getCurrentSubreddit(),reddit.getCurrentUser()]);
    if(!user) return false;
    const match=await sub.getModerators({username:user.username,limit:1}).all();
    return match.some(mod=>mod.username.toLowerCase()===user.username.toLowerCase());
  },
  async publish(automatic,day=dayIndex()) {
    const subredditName=context.subredditName ?? (await reddit.getCurrentSubreddit()).name;
    const key='publish:'+day;
    // Keep the claim after an ambiguous Reddit response to avoid creating duplicate public posts.
    if(!await redis.set(key,'pending',{nx:true,expiration:new Date(Date.now()+86400000)})) {
      if(automatic)return;
      throw failure(409,'A launch post has already been requested today.');
    }
    const post=await reddit.submitCustomPost({ subredditName, title:automatic?'LAST CITY · '+daily(day).title:'LAST CITY · Daily Crisis', entry:'default', postData:automatic?{ pinnedDay:day }:undefined,
      textFallback:{ text:'Play LAST CITY on a supported Reddit client.' } });
    return { navigateTo:post.permalink };
  },
});
createServer(handler).listen(getServerPort());
