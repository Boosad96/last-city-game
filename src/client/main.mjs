import { buildings, missionFor, customMission, decodeChallenge } from '../shared/missions.mjs';
import { gridLinks, resultFor, validatedMission } from '../shared/simulation.mjs';
import { cityMap } from './map.mjs';
import { share, shareData } from './bridge-local.mjs';

const $=id=>document.getElementById(id);
const icon=(shape)=>`<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
const icons={
  bolt:icon('<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>'),
  city:icon('<path d="M3 21V9h6v12m0 0V3h6v18m0 0V7h6v14M1 21h22m-11-5h.01m0-4h.01m0-4h.01"/>'),
  archive:icon('<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9m-9 4h4"/>'),
  trophy:icon('<path d="M7 4h10v7a5 5 0 1 1-10 0zm10 2h4v2a4 4 0 0 1-4 4M7 6H3v2a4 4 0 0 0 4 4m5 4v4m-4 0h8"/>'),
  challenge:icon('<path d="M4 17 17 4m-5 0h5v5M4 7v13h13m-7-6 3 3 7-7"/>'),
  audioOff:icon('<path d="M4 9h4l5-4v14l-5-4H4zm13 1 5 5m0-5-5 5"/>'),
  audioOn:icon('<path d="M4 9h4l5-4v14l-5-4H4zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/>'),
  arrow:icon('<path d="M4 12h15m-6-6 6 6-6 6"/>'),
  link:icon('<path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2"/>'),
};
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat('en-US').format(n);
const initial=validatedMission(missionFor(0));
const state={ mission:initial, daily:initial, profile:{best:0,streak:0,badges:[]}, deadline:0, archive:[], current:0, picks:[], mode:'daily', ready:false, muted:true, completed:null };
const dialog=$('dialog');
const themes=[['standard','Midnight Standard',0],['aurora','Aurora Grid',3],['amber','Amber Dispatch',7]];
function appearance() {
  const count=state.profile.count||0;
  const current=document.documentElement.dataset.theme||'standard';
  show('City appearance',`<p>Complete daily crises to unlock cosmetic themes.</p><div class="archive theme-list">${themes.map(([key,label,threshold])=>`<button class="secondary" data-theme="${key}" ${count<threshold?'disabled':''}>${label}<small>${current===key?'ACTIVE':count>=threshold?'AVAILABLE':threshold+' DAILY PLANS'}</small></button>`).join('')}</div>`,'COSMETICS');
}
$('appearance').addEventListener('click',appearance);
function applyTheme() {
  try {
    const saved=localStorage.getItem('last-city-theme');
    if(themes.some(([key,,minimum])=>saved===key&&(state.profile.count||0)>=minimum))document.documentElement.dataset.theme=saved;
  } catch {}
}
let audio;
let noticeTimer;
let sessionStart=Date.now();
let interacted=false;
let resetRequested=false;
let submitting=false;

async function api(url, data) {
  const response=await fetch('/api/'+url,data===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const output=await response.json();
  if(!response.ok)throw new Error(output.error||'The grid is unavailable.');
  return output;
}
const event=name=>api('event',{name}).catch(()=>{});
function notice(message) {
  const status=dialog.open?dialog.querySelector('.dialog-notice'):$('notice');
  if(!status)return;
  status.textContent=message;
  status.classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>status.classList.remove('visible'),3800);
}
function sound(restored=false) {
  if(state.muted)return;
  try {
    audio ||= new AudioContext();
    if(audio.state==='suspended') audio.resume().catch(()=>{});
    const osc=audio.createOscillator(), volume=audio.createGain();
    const now=audio.currentTime;
    osc.type='sine';
    osc.frequency.setValueAtTime(restored?435:265,now);
    osc.frequency.exponentialRampToValueAtTime(restored?680:180,now+.16);
    volume.gain.setValueAtTime(.09,now);
    volume.gain.exponentialRampToValueAtTime(.001,now+.21);
    osc.connect(volume).connect(audio.destination);
    osc.start(now);osc.stop(now+.22);
  } catch { return; }
}
function muteButton() {
  $('mute').innerHTML=(state.muted?icons.audioOff:icons.audioOn)+`<span>Sound ${state.muted?'off':'on'}</span>`;
  $('mute').setAttribute('aria-pressed',String(!state.muted));
}
$('mute').addEventListener('click',()=>{state.muted=!state.muted;muteButton();sound();});
muteButton();

const tabs=[['daily','Daily Crisis','bolt'],['practice','Practice','city'],['archive','Archive','archive'],['leaderboard','Leaderboard','trophy'],['challenge','Challenges','challenge']];
function renderTabs() {
  $('modes').innerHTML=tabs.map(([id,name,image])=>`<button data-mode="${id}" ${state.mode===id?'aria-current="page"':''}>${icons[image]}<span>${name}</span></button>`).join('');
}
function render() {
  const mission=state.mission, id=state.current, building=buildings[id], picks=state.picks;
  const result=resultFor(mission,picks);
  const selected=picks.includes(id), cost=mission.costs[id];
  const canToggle=selected||result.used+cost<=mission.budget;
  const preview=canToggle?resultFor(mission,selected?picks.filter(i=>i!==id):[...picks,id]):null;
  const completed=state.mode==='daily'&&state.completed;
  renderTabs();
  $('brief-meta').innerHTML=`<span class="signal"></span> ${state.mode==='daily'?'DAILY CRISIS / '+String(mission.day+1).padStart(3,'0'):state.mode==='archive'?'MISSION ARCHIVE':state.mode==='challenge'?'COMMUNITY CHALLENGE':'PRACTICE SIMULATION'} <i></i> ${esc(mission.difficulty.toUpperCase())}`;
  $('title').textContent=mission.title;
  $('brief').textContent=mission.briefing;
  $('district').textContent=mission.district;
  $('weather').textContent=({clear:'CLEAR NIGHT',rain:'HEAVY RAIN',snow:'SNOWFALL',dust:'DUST FRONT',dry:'DRY AIR'})[mission.weather];
  $('map').innerHTML=cityMap(mission,picks,id);
  $('service-legend').innerHTML=`<span class="priority-mark"></span> Mission priority <span class="restored-stat">${result.restored}/10 restored</span>`;
  $('sites').innerHTML=buildings.map((site,i)=>`<button class="site ${i===id?'selected':''} ${picks.includes(i)?'on':''}" data-site="${i}" aria-pressed="${i===id}"><small>${String(i+1).padStart(2,'0')} ${mission.priorities.includes(i)?'<i class="priority-mark"></i>':''}</small><strong>${site.name}</strong><span>${icons.bolt} ${mission.costs[i]}</span></button>`).join('');
  const relations=gridLinks(mission).filter(([a,b])=>a===id||b===id);
  const related=relations.map(([a,b,weight])=>`<span class="${picks.includes(a)&&picks.includes(b)?'linked':''}" title="${a===id?'Supplies':'Depends on'} ${weight}% capacity">${a===id?'→':'←'} ${buildings[a===id?b:a].name}</span>`).join('');
  const delta=preview?preview.population-result.population:0;
  const affected=preview?preview.rates.flatMap((rate,i)=>i!==id&&rate!==result.rates[i]?[{i,rate,change:rate-result.rates[i]}]:[]):[];
  const consequence=affected.length
    ? affected.map(({i,change})=>`<li><span>${buildings[i].name}</span><b>${change>0?'+':''}${change} capacity pts</b></li>`).join('')
    : '<li><span>Connect related services to improve capacity.</span></li>';
  $('side').innerHTML=`
    <div class="energy"><div class="section-head"><h2>${icons.bolt} Energy reserve</h2><strong>${mission.budget-result.used}<small> / ${mission.budget}</small></strong></div><div class="meter" aria-label="${mission.budget-result.used} energy remaining">${Array.from({length:mission.budget},(_,i)=>`<i class="${i<mission.budget-result.used?'filled':''}"></i>`).join('')}</div></div>
    <div class="inspect"><div class="inspect-kicker"><span>SERVICE ${String(id+1).padStart(2,'0')} / ${building.type.toUpperCase()}</span><span class="${selected?'operational':'offline'}">${selected?'ONLINE':'OFFLINE'}</span></div><h2>${building.name}</h2><p>${building.detail}</p><div class="relations" aria-label="Butterfly Grid connections">${related}</div>
    <div class="outlook"><span>RECOVERY OUTLOOK</span><strong>${fmt(result.population)} <small>residents protected</small></strong><ul>${consequence}</ul></div>
    <div class="impact"><span>${completed?'Final service capacity':selected?'Current service capacity':'Projected population gain'}</span><strong>${selected||completed?result.rates[id]+'%':preview?'+'+fmt(delta):'—'}</strong></div>
    <button id="toggle" class="primary" ${!canToggle||completed?'disabled':''}>${icons.bolt} ${selected?'Take offline':canToggle?'Restore for '+cost+' energy':'Insufficient energy'}</button></div>
    <button id="finish" class="finish" ${(!picks.length||submitting||!state.ready)?'disabled':''}><span>${completed?'View results':submitting?'Submitting…':'Commit recovery plan'}</span>${icons.arrow}</button>`;
  $('toggle').addEventListener('click',()=>{
    state.picks=selected?picks.filter(i=>i!==id):[...picks,id];
    sound(!selected);
    if(!selected&&picks.length===0){event('start');event('tutorial');}
    render();
    $('toggle').focus();
  });
  $('finish').addEventListener('click',finish);
}
function inspect(id,source) {
  if(!interacted){event('first-interaction');interacted=true;}
  state.current=id;
  sound();
  render();
  document.querySelector(`${source} [data-site="${id}"]`)?.focus({preventScroll:true});
}
for(const container of ['map','sites']) {
  $(container).addEventListener('click',e=>{const site=e.target.closest('[data-site]');if(site)inspect(Number(site.dataset.site),'#'+container);});
}
$('map').addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target.dataset.site){e.preventDefault();inspect(Number(e.target.dataset.site),'#map');}
});

function show(title,body,label='OPERATIONS') {
  dialog.innerHTML=`<div class="dialog-top"><div><span class="eyebrow">${label}</span><h2 id="dialog-title">${title}</h2></div><button class="close" aria-label="Close" data-close>×</button></div>${body}<div class="dialog-notice" role="status" aria-live="polite"></div>`;
  if(!dialog.open)dialog.showModal();
}
let introOpen=false;
function maybeIntro() {
  let seen=false;
  try { seen=localStorage.getItem('last-city-intro')==='1'; } catch { return; }
  if(seen||introOpen)return;
  introOpen=true;
  show('How to play',`<ol class="howto"><li>Bring essential services back online without exceeding the energy reserve.</li><li>Select a building on the map or the list, then restore it or take it offline.</li><li>The survival score is how close your plan is to the best legal recovery. Commit one ranked plan per UTC day.</li></ol><div class="dialog-actions"><button class="primary" data-close>Skip</button></div>`,'HOW TO PLAY');
}
function rememberIntro() {
  if(!introOpen)return;
  introOpen=false;
  try { localStorage.setItem('last-city-intro','1'); } catch {}
  event('tutorial');
}
dialog.addEventListener('close',rememberIntro);
function setMission(mission,mode) {
  state.mode=mode;
  state.mission=mission;
  state.current=0;
  state.picks=mode==='daily'&&state.completed?state.completed.actions:[];
  render();
  dialog.close();
}
async function finish() {
  if(submitting||!state.picks.length)return;
  if(state.mode==='daily'&&state.signedIn&&!state.completed) {
    if(state.maintenance){notice('Ranked play is paused. Practice is available.');return;}
    show('Commit recovery plan?',`<p>Your plan uses ${resultFor(state.mission,state.picks).used} of ${state.mission.budget} energy. You can submit one ranked plan per UTC day.</p><div class="dialog-actions"><button class="secondary" data-close>Keep planning</button><button class="primary" data-confirm>Submit daily result</button></div>`,'DAILY CRISIS');
    return;
  }
  await resultDialog(state.completed&&state.mode==='daily'?state.completed:{result:resultFor(state.mission,state.picks),profile:state.profile});
}
async function submit() {
  if(submitting)return;
  submitting=true;
  dialog.querySelector('[data-confirm]').disabled=true;
  try {
    const mission=state.mission;
    const entry=await api('submit',{id:mission.id,seed:mission.seed,actions:state.picks});
    state.completed=entry;state.profile=entry.profile;state.picks=entry.actions;applyTheme();
    sound(true);
    await resultDialog(entry);
  } catch(error) {notice(error.message);dialog.querySelector('[data-confirm]')?.removeAttribute('disabled');}
  finally {submitting=false;render();}
}
async function resultDialog(entry) {
  const {result,profile}=entry;
  const daily=state.mode==='daily'&&state.signedIn&&!!state.completed;
  const board=daily?await api('leaderboard?day='+state.mission.day).catch(()=>null):null;
  const rank=result.score>=95?'Master Planner':result.score>=80?'Grid Architect':result.score>=60?'City Coordinator':'First Responder';
  const listed=board?.rank&&board.name?` · ${esc(board.name)}`:'';
  const stats=[['Population protected',fmt(result.population)],['Services restored',result.restored+'/10'],['Energy used',result.used+'/'+state.mission.budget],['Residents per energy',fmt(result.efficiency)],['Grid bonus','+'+result.bonus],['Personal best',profile.best?profile.best+'%':'—'],['Daily streak',profile.streak+' days'],['Daily rank',board?.rank?'#'+board.rank+listed:'—']];
  if(board?.percentile!=null)stats.push(['Percentile',board.percentile+'th']);
  show('Mission complete',`<div class="result-card"><span>${esc(state.mission.title.toUpperCase())}</span><strong>${result.score}<small>%</small></strong><div>CITY SURVIVAL SCORE · ${rank.toUpperCase()}</div></div><div class="result-stats">${stats.map(([name,value])=>`<div><span>${name}</span><b>${value}</b></div>`).join('')}</div>${profile.badges.length?`<p class="badges">${profile.badges.map(b=>`<span>${esc(b)}</span>`).join('')}</p>`:''}<div class="dialog-actions"><button class="secondary" data-mode="leaderboard">${icons.trophy} Rankings</button><button class="primary" data-share-result="${result.score}">${icons.link} Share result</button></div>`,daily?'RANKED RESULT':'UNRANKED RESULT');
}
async function leaderboard() {
  show('Community leaderboard','<p>Loading ranked plans…</p>','RANKINGS');
  try {
    const board=await api('leaderboard?day='+(state.mode==='archive'?state.mission.day:state.daily.day));
    if(!dialog.open)return;
    show('Community leaderboard',board.rows.length?`<p>${board.total} ranked ${board.total===1?'plan':'plans'} in this installation.</p><ol class="standings">${board.rows.map(row=>`<li class="${row.you?'you':''}"><span>${row.rank}</span><b>${esc(row.name)}${row.you?' <em>YOU</em>':''}</b><strong>${row.score}%</strong></li>`).join('')}</ol>`:'<div class="empty-state">No ranked plans have been submitted for this crisis.</div>','RANKINGS');
  } catch(error) {if(dialog.open)show('Community leaderboard',`<p>${esc(error.message)}</p>`,'RANKINGS');}
}
const optionList=(id,label,items)=>`<label>${label}<select name="${id}">${items.map(([value,name])=>`<option value="${value}">${esc(name)}</option>`).join('')}</select></label>`;
function challenges() {
  show('Challenge creator',`${state.featured?`<button class="secondary featured" data-featured="${esc(state.featured)}">Play this community’s featured challenge</button>`:''}<p>Build a crisis from tested settings and share a playable challenge.</p><form id="creator" class="creator">
    ${optionList('crisis','Crisis',Array.from({length:30},(_,i)=>[i,missionFor(i).title]))}
    ${optionList('budget','Energy',[[10,'10'],[8,'8'],[9,'9'],[11,'11'],[12,'12']])}
    ${optionList('layout','City layout',[[0,'Meridian'],[1,'West Bank'],[2,'East Bank']])}
    ${optionList('difficulty','Difficulty',[[0,'Standard'],[1,'Hard'],[2,'Expert']])}
    ${optionList('network','Grid configuration',[[0,'Standard Grid'],[1,'Dispatch Network'],[2,'Emergency Supplies']])}
    ${optionList('objective','Priority objective',[[0,'Crisis priorities'],[1,'Water and healthcare'],[2,'Shelter and evacuation']])}
    <div class="dialog-actions"><button type="button" class="secondary" data-share-challenge>Share challenge</button><button class="primary">Test challenge</button></div>
    </form><form id="join" class="join"><label>Challenge code<input name="code" maxlength="13" required placeholder="Enter a challenge code"></label><button class="secondary">Play</button></form><details><summary>Community theme vote</summary><p>Vote for a future crisis theme.</p><div class="dialog-actions"><button class="secondary" data-vote="flood">Flood</button><button class="secondary" data-vote="freeze">Freeze</button><button class="secondary" data-vote="blackout">Blackout</button></div>${state.weekly?`<p>Last week: ${state.weekly.completions} plans committed. ${state.weekly.completions>=50?'Weekly milestone reached. ':''}${state.weekly.votes.map(([theme,n])=>esc(theme)+': '+n).join(' · ')}</p>`:''}</details>`,'COMMUNITY');
}
let practice=0;
function mode(id) {
  if(id==='daily')setMission(state.daily,'daily');
  if(id==='practice')setMission(validatedMission(missionFor(++practice%30)),'practice');
  if(id==='archive') {
    const previous=state.archive.map((m,i)=>`<button class="secondary" data-archive="${i}">${esc(m.title)} <small>CRISIS ${m.day+1}</small></button>`).join('');
    const seasons=[[3,10,16,19,22,29,'Winter emergencies'],[1,12,17,24,27,'High water'],[4,7,14,15,20,26,'Heat and dust']];
    show('Mission archive',`<div class="archive">${previous||'<div class="empty-state">Previous crises appear here after each daily reset.</div>'}</div><h3>Seasonal practice collections</h3>${seasons.map(collection=>{
      const name=collection.at(-1), missions=collection.slice(0,-1);
      return `<details><summary>${name}</summary><div class="archive">${missions.map(i=>`<button class="secondary" data-season="${i}">${missionFor(i).title}</button>`).join('')}</div></details>`;
    }).join('')}`,'UNRANKED RECOVERY');
  }
  if(id==='leaderboard')void leaderboard();
  if(id==='challenge')challenges();
}
$('modes').addEventListener('click',e=>{const tab=e.target.closest('[data-mode]');if(tab)mode(tab.dataset.mode);});
async function operations(change) {
  show('Moderator controls','<p>Checking permissions…</p>','OPERATIONS');
  try {
    const admin=await api('admin',change);
    if(!dialog.open)return;
    const today=admin.metrics[0];
    show('Moderator controls',`<p>Aggregated installation metrics for this UTC day.</p><div class="result-stats"><div><span>Unique opens</span><b>${today.open}</b></div><div><span>Ranked plans</span><b>${today.complete}</b></div><div><span>Returning players</span><b>${today.returning}</b></div><div><span>Reported errors</span><b>${today.error}</b></div></div><div class="dialog-actions"><button class="secondary" data-admin="recover">Run maintenance</button><button class="secondary" data-admin="maintenance" data-enable="${!admin.maintenance}">${admin.maintenance?'Resume':'Pause'} ranked play</button>${admin.reddit?`<button class="secondary" data-admin="dailyPosts" data-enable="${!admin.dailyPosts}">${admin.dailyPosts?'Disable':'Enable'} daily posts</button>`:''}</div>`,'OPERATIONS');
    dialog.querySelector('.dialog-notice').insertAdjacentHTML('beforebegin',`<form id="featured-form" class="join"><label>Featured challenge code<input name="code" maxlength="13" required value="${esc(admin.featured||'')}"></label><button class="secondary">Feature</button>${admin.featured?'<button type="button" data-clear-featured="true" class="secondary">Clear</button>':''}</form>`);
    state.maintenance=admin.maintenance;
    state.featured=admin.featured;
  } catch(error){if(dialog.open)show('Moderator controls',`<p>${esc(error.message)}</p>`,'OPERATIONS');}
}
$('operations').addEventListener('click',()=>operations());
function formMission() {
  const fields=new FormData($('creator'));
  return validatedMission(customMission(Object.fromEntries([...fields].map(([key,v])=>[key,Number(v)]))));
}
dialog.addEventListener('submit',e=>{
  e.preventDefault();
  try {
    if(e.target.id==='creator'){setMission(formMission(),'challenge');event('challenge');}
    if(e.target.id==='featured-form')void operations({action:'featured',code:new FormData(e.target).get('code').trim()});
    if(e.target.id==='join')setMission(validatedMission(decodeChallenge(new FormData(e.target).get('code').trim())),'challenge');
  } catch(error){notice(error.message);}
});
dialog.addEventListener('click',async e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const data=button.dataset;
  try {
    if('close' in data){rememberIntro();dialog.close();}
    if('confirm' in data)await submit();
    if(data.mode)mode(data.mode);
    if(data.season)setMission(validatedMission(missionFor(Number(data.season))),'practice');
    if(data.featured)setMission(validatedMission(decodeChallenge(data.featured)),'challenge');
    if(data.clearFeatured)await operations({action:'featured',code:null});
    if(data.archive)setMission(state.archive[Number(data.archive)],'archive');
    if(data.shareResult){await share('LAST CITY · '+state.mission.title+' · '+data.shareResult+'% city survival');event('share');notice('Result ready to share.');}
    if('shareChallenge' in data){
      const mission=formMission();
      await api('challenge',{code:mission.id});
      await share('LAST CITY challenge · '+mission.title+' · Code '+mission.id,mission.id);
      event('challenge');event('share');notice('Challenge ready to share. Code '+mission.id);
    }
    if(data.theme) {
      if(!themes.some(([key,,minimum])=>data.theme===key&&(state.profile.count||0)>=minimum))return;
      document.documentElement.dataset.theme=data.theme;
      try { localStorage.setItem('last-city-theme',data.theme); } catch {}
      appearance();
    }
    if(data.admin) {
      if(data.admin==='dailyPosts'&&data.enable==='true'&&!window.confirm('Allow LAST CITY to create one scheduled daily post in this subreddit?'))return;
      await operations({action:data.admin,enabled:data.enable==='true'});
    }
    if(data.vote){await api('vote',{theme:data.vote});notice('Your theme vote was recorded.');}
  }catch(error){notice(error.message);}
});

function tick() {
  if(!state.deadline)return;
  const delta=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));
  $('countdown').textContent=[Math.floor(delta/3600),Math.floor(delta/60)%60,delta%60].map(v=>String(v).padStart(2,'0')).join(':');
  if(delta===0&&!resetRequested){resetRequested=true;notice('The daily crisis has rotated.');void load(false).finally(()=>{setTimeout(()=>{resetRequested=false;},30000);});}
}
async function load(shared=true) {
  try {
    const data=await api('state');
    const restore=state.mode==='daily';
    Object.assign(state,{daily:data.mission,profile:data.profile,deadline:data.deadline,archive:data.archive,ready:true,completed:data.completed,signedIn:data.signedIn,maintenance:data.maintenance,weekly:data.weekly,featured:data.featured});
    applyTheme();
    if(shared&&shareData()){try{setMission(validatedMission(decodeChallenge(shareData())),'challenge');}catch(error){setMission(data.mission,'daily');notice(error.message);}}
    else if(shared&&data.pinnedArchive>=0)setMission(state.archive[data.pinnedArchive],'archive');
    else if(restore)setMission(data.mission,'daily');
    else render();
    tick();
    event('open');event(Date.now()-sessionStart>1500?'load-slow':'load-fast');
    maybeIntro();
  } catch(error) {
    state.ready=true;state.signedIn=false;render();notice(error.message);event('error');
  }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)event(Date.now()-sessionStart>=60000?'session-long':'session-short');
});
render();
void load();
setInterval(tick,1000);
