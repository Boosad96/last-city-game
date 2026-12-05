import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const base='http://127.0.0.1:3100';
const server=spawn(process.execPath,['src/server/local.mjs'],{env:{...process.env,PORT:'3100',LAST_CITY_FIXTURE_CLOCK:'true'},stdio:'inherit'});
let browser;
try {
  for(let trial=0;trial<45;trial++){
    if(await fetch(base+'/api/state').then(r=>r.ok).catch(()=>false))break;
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  await mkdir('assets/screenshots',{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write'],reducedMotion:'reduce'});
  await context.addInitScript(()=>{Date.now=()=>Date.UTC(2026,11,2,16);});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const shot=name=>page.screenshot({path:'assets/screenshots/'+name+'.png',fullPage:true});
  await page.goto(base);
  await page.getByRole('heading',{name:'How to play'}).waitFor();
  await page.getByRole('button',{name:'Skip'}).click();
  await page.waitForFunction(()=>localStorage.getItem('last-city-intro')==='1');
  await page.reload();
  await page.getByRole('heading',{name:'The Blackout'}).waitFor();
  await page.waitForFunction(()=>document.getElementById('countdown').textContent!=='--:--:--');
  assert.equal(await page.locator('dialog[open]').getByRole('heading',{name:'How to play'}).count(),0);
  await shot('opening');
  for(const width of [320,390,768]){
    const mobile=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    await mobile.addInitScript(()=>{Date.now=()=>Date.UTC(2026,11,2,16);});
    await mobile.goto(base);
    await mobile.getByRole('heading',{name:'How to play'}).waitFor();
    await mobile.getByRole('button',{name:'Skip'}).click();
    await mobile.getByRole('heading',{name:'The Blackout'}).waitFor();
    await mobile.waitForFunction(()=>document.getElementById('countdown').textContent!=='--:--:--');
    assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    if(width===390) {
      await mobile.screenshot({path:'assets/screenshots/mobile.png',fullPage:true});
      await mobile.getByRole('button',{name:'Water Works',exact:true}).tap();
      await mobile.getByRole('heading',{name:'Water Works'}).waitFor();
      await mobile.getByRole('button',{name:/Restore for/}).tap();
      assert.match(await mobile.locator('.energy strong').textContent(),/^7/);
    }
    await mobile.close();
  }

  await page.locator('#sites [data-site="1"]').click();
  await page.getByRole('heading',{name:'Water Works'}).waitFor();
  await shot('building-selection');
  for(const site of [0,1,2]) {
    await page.locator('#sites [data-site="'+site+'"]').click();
    await page.getByRole('button',{name:/Restore for/}).click();
  }
  assert.equal(await page.locator('.flow').count(),2);
  await shot('infrastructure-restoration');
  const restorationArt=await page.locator('.map').screenshot();
  await page.locator('#finish').click();
  await page.getByRole('button',{name:'Submit daily result'}).click();
  await page.getByRole('heading',{name:'Mission complete'}).waitFor();
  await page.getByText('#1 · local-preview').waitFor();
  await shot('mission-completion');
  await page.getByRole('button',{name:'Share result'}).click();
  await page.getByText('Result ready to share.').waitFor();
  const clipboard=await page.evaluate(()=>navigator.clipboard.readText());
  assert.match(clipboard,/LAST CITY/);
  assert.doesNotMatch(clipboard,/Water Works|Substation/);
  await page.getByRole('button',{name:'Rankings'}).click();
  await page.getByText('1 ranked plan in this installation.').waitFor();
  await page.getByRole('listitem').filter({hasText:'local-preview'}).getByText('YOU').waitFor();
  await shot('leaderboard');
  await page.getByRole('button',{name:'Close'}).click();
  await page.getByRole('button',{name:'Challenges'}).click();
  await page.locator('[name=network]').selectOption('1');
  await shot('challenge-creator');
  await page.getByRole('button',{name:'Share challenge'}).click();
  await page.getByText(/Challenge ready to share/).waitFor();
  const challengeShare=await page.evaluate(()=>navigator.clipboard.readText());
  const challengeUrl=challengeShare.split('\n').at(-1);
  assert.match(challengeUrl,/challenge=c[0-9a-z]{12}/);
  await page.goto(challengeUrl);
  await page.getByText('COMMUNITY CHALLENGE',{exact:false}).first().waitFor();
  await page.locator('#sites [data-site="4"]').click();
  await page.getByRole('button',{name:/Restore for/}).click();
  await page.locator('#finish').click();
  await page.getByText('UNRANKED RESULT').waitFor();
  await page.getByRole('button',{name:'Close'}).click();
  await page.getByRole('button',{name:'Practice',exact:true}).click();
  await page.getByRole('heading',{name:'The Great Flood'}).waitFor();
  await page.locator('#sites [data-site="7"]').click();
  await page.getByRole('button',{name:/Restore for/}).click();
  await shot('active-gameplay');
  const floodArt=await page.locator('.map').screenshot();
  await page.getByRole('button',{name:'Moderator controls'}).click();
  await page.getByRole('button',{name:'Feature',exact:true}).waitFor();
  await page.locator('#featured-form input').fill(new URL(challengeUrl).searchParams.get('challenge'));
  await page.getByRole('button',{name:'Feature',exact:true}).click();
  await page.getByRole('button',{name:'Clear',exact:true}).waitFor();
  await page.getByRole('button',{name:'Close'}).click();
  await page.getByRole('button',{name:'Challenges'}).click();
  await page.getByRole('button',{name:/featured challenge/}).click();
  await page.getByText('COMMUNITY CHALLENGE',{exact:false}).first().waitFor();
  assert.deepEqual(errors,[]);
  const launch=await browser.newPage({viewport:{width:600,height:290}});
  await launch.route('**/splash.mjs',route=>route.fulfill({path:'dist/client/splash.mjs',contentType:'text/javascript'}));
  await launch.goto(base+'/splash.html');
  await launch.locator('.map-preview .city-svg').waitFor();
  assert.equal(await launch.evaluate(()=>document.documentElement.scrollHeight<=innerHeight),true);
  await launch.screenshot({path:'assets/screenshots/reddit-launch.png'});
  const art=await browser.newPage({viewport:{width:1024,height:1024}});
  await art.setContent('<style>body{margin:0}</style>'+await readFile('assets/icon.svg','utf8'));
  await art.screenshot({path:'assets/icon.png'});
  const productionImages=[
    ['post-cover',1200,628,restorationArt,'Restore a city on the edge.'],
    ['game-banner',1600,600,floodArt,'One City. Limited Resources. Every Decision Matters.'],
  ];
  for(const [name,width,height,shot,tag] of productionImages) {
    const frame=await browser.newPage({viewport:{width,height}});
    await frame.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#0a1421;color:#eff6fb;font-family:system-ui}.cover{display:grid;grid-template-columns:34% 66%;align-items:center;height:100vh;overflow:hidden}.copy{padding:30px 6% 30px 9%;z-index:1}h1{font-size:clamp(50px,7.5vw,115px);line-height:.8;letter-spacing:-.09em;margin:16px 0 25px}p{font-size:23px;color:#aebfd0}.label{color:#ffba62;font:700 13px monospace;letter-spacing:.14em}figure{margin:0;width:100%;height:100%;position:relative}img{width:100%;height:100%;object-fit:cover;object-position:center;position:absolute;inset:0;filter:brightness(1.13)}.edge{position:absolute;inset:0;background:linear-gradient(90deg,#0a1421,transparent 21%);pointer-events:none}</style><div class="cover"><div class="copy"><span class="label">A DAILY STRATEGY GAME ON REDDIT</span><h1>LAST<br>CITY</h1><p>${tag}</p></div><figure><img src="data:image/png;base64,${shot.toString('base64')}" alt="Actual LAST CITY gameplay"><div class="edge"></div></figure></div>`);
    await frame.screenshot({path:'assets/'+name+'.png'});
    await frame.close();
  }
  const result=await browser.newPage({viewport:{width:1000,height:580}});
  await result.setContent(`<style>body{margin:0;background:#0a1421;color:#eff6fb;font-family:system-ui}main{margin:38px;border:1px solid #446580;background:#132738;padding:35px 42px;border-radius:20px}.micro{font:700 15px monospace;letter-spacing:.18em;color:#ffbe67}h1{font-size:58px;margin:10px 0 0;line-height:1;letter-spacing:-.06em}.score{font-size:112px;line-height:1.2;color:#6de2e7;font-weight:850;letter-spacing:-.08em}.score small{font-size:54px}.stats{display:flex;gap:35px;color:#b5c8d8;border-top:1px solid #446580;padding:19px 0}.stats b{color:#eff6fb}footer{font:700 15px monospace;color:#86a6ba;letter-spacing:.1em}</style><main><div class="micro">LAST CITY / RECOVERY REPORT</div><h1>{{MISSION}}</h1><div class="score">{{SCORE}}<small>%</small></div><div class="stats"><span><b>{{POPULATION}}</b> protected</span><span><b>{{ENERGY}}</b> energy used</span><span><b>{{RANK}}</b> strategy rank</span></div><footer>SPOILER-SAFE · DAILY STRATEGY ON REDDIT</footer></main>`);
  await result.screenshot({path:'assets/result-card-template.png'});
  console.log('Chromium passed desktop and 320, 390, 768 px checks. Captured nine gameplay screenshots.');
} finally {
  await browser?.close();
  server.kill();
}
