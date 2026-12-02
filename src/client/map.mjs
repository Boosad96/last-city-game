import { buildings } from '../shared/missions.mjs';
import { gridLinks } from '../shared/simulation.mjs';

const palette = {
  concrete: ['#465768','#293a4b','#1b2939'],
  blue: ['#395667','#233c4d','#172938'],
  brick: ['#645458','#44363f','#332b38'],
  metal: ['#505960','#323b46','#232d38'],
  glass: ['#355265','#1e394b','#182c40'],
};
const project = (x,y,z=0) => [424+(x-y)*66,172+(x+y)*35-z];
const points = (list) => list.map(p=>project(...p).join(',')).join(' ');
const poly = (list,fill,stroke='none',width=.65) => `<polygon points="${points(list)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
const slab = (x,y,w,d,z,fill,edge) => poly([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],fill,edge);
const line = (a,b,stroke,width=1,extra='') => `<path d="M${project(...a).join(' ')} L${project(...b).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
const circle = (x,y,z,r,fill,extra='') => `<circle cx="${project(x,y,z)[0]}" cy="${project(x,y,z)[1]}" r="${r}" fill="${fill}" ${extra}/>`;

function block(x,y,w,d,h,style='concrete',power=false,z=0,windows=true) {
  const [top,left,right] = palette[style];
  let svg = poly([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],left,'#627488',.5)
    + poly([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],right,'#5d7083',.5)
    + slab(x,y,w,d,z+h,top,'#8091a0');
  if (!windows) return svg;
  const floors = Math.floor((h-6)/9);
  for (let floor=0;floor<floors;floor++) {
    const height=z+8+floor*9;
    for (let k=0;k<Math.floor(w*9);k++) {
      const edge=x+.09+k*.106;
      const tint=power ? (k+floor)%3 ? '#7ff6df':'#ffcf80' : (k+2*floor)%5 ? '#142332':'#ae8155';
      svg+=line([edge,y+d,height],[edge+.053,y+d,height],tint,2.6);
    }
    for (let k=0;k<Math.floor(d*8);k++) {
      const edge=y+.083+k*.112;
      svg+=line([x+w,edge,height],[x+w,edge+.056,height],power ? '#4cb9c2' : (k+floor)%6 ? '#101e2e':'#93674b',2);
    }
  }
  return svg;
}
function tank(x,y,r,h,on) {
  const [cx,cy]=project(x,y);
  return `<path d="M ${cx-r},${cy-h} v${h} a${r},${r*.43} 0 0 0 ${r*2},0 v-${h}" fill="#264250" stroke="#668590" stroke-width=".7"/><ellipse cx="${cx}" cy="${cy-h}" rx="${r}" ry="${r*.43}" fill="${on?'#22888e':'#396477'}" stroke="#a0bbc2" stroke-width="1"/><ellipse cx="${cx}" cy="${cy-h+1}" rx="${r*.68}" ry="${r*.29}" fill="none" stroke="#78a2ab" stroke-width=".5"/>`;
}
function tree(x,y,t) {
  return circle(x+.04,y+.07,0,5,'#0e1a23')+line([x,y,0],[x,y,8],'#594841',1)+circle(x,y,11,t%2?5:4,t%2?'#294443':'#233b3d')+circle(x-.025,y-.025,13,2,'#3b5450');
}
function structure(i,x,y,on) {
  const b=(ox,oy,w,d,h,s,z=0,windows=true)=>block(x+ox,y+oy,w,d,h,s,on,z,windows);
  const roof=(ox,oy,w,d,z,fill,edge)=>slab(x+ox,y+oy,w,d,z,fill,edge);
  switch(i) {
    case 0: return b(.12,.11,.78,.76,9,'metal',0,false)+b(.21,.23,.28,.24,22,'metal',9,false)+b(.56,.41,.23,.33,18,'blue',9,false)+line([x+.63,y+.51,26],[x+.63,y+.51,41],'#95b1bc',2)+circle(x+.63,y+.51,42,2,on?'#50e2e0':'#ffb547');
    case 1: return b(.06,.12,.85,.76,7,'blue',0,false)+tank(x+.33,y+.37,15,25,on)+tank(x+.65,y+.59,13,21,on)+b(.12,.64,.24,.19,17,'metal',7,false);
    case 2: return b(.08,.13,.83,.67,40,'concrete')+b(.11,.18,.56,.56,18,'blue',40)+roof(.16,.22,.36,.34,58,'#1d3548','#98b7c4')+line([x+.23,y+.4,59],[x+.45,y+.4,59],'#eaf7f9',3)+line([x+.34,y+.29,59],[x+.34,y+.51,59],'#eaf7f9',3)+b(.67,.49,.27,.30,24,'glass');
    case 3: return b(.12,.12,.31,.55,48,'brick')+b(.5,.15,.31,.47,63,'concrete')+b(.22,.7,.55,.2,22,'metal')+b(.56,.20,.18,.19,6,'metal',63,false);
    case 4: return b(.11,.16,.77,.67,26,'blue')+roof(.19,.23,.61,.52,26,'#326367','#789b9b')+line([x+.23,y+.49,27],[x+.76,y+.49,27],'#75b6b2',2)+b(.17,.59,.27,.32,13,'concrete');
    case 5: return b(.08,.14,.83,.72,26,'brick')+roof(.14,.2,.7,.58,26,'#403943','#aa795d')+b(.19,.26,.2,.21,7,'metal',26,false)+b(.58,.48,.19,.23,7,'metal',26,false);
    case 6: return b(.13,.12,.71,.72,26,'brick')+b(.55,.19,.23,.27,21,'brick',26)+roof(.19,.19,.29,.29,26,'#912e3c','#c67869')+line([x+.26,y+.29,26],[x+.39,y+.29,26],'#eccbbb',2);
    case 7: return b(.09,.11,.83,.76,13,'metal')+b(.15,.25,.68,.45,15,'glass',13)+roof(.19,.29,.60,.37,28,'#2a5966','#7dabb4')+line([x+.18,y+.47,29],[x+.79,y+.47,29],'#70aaff',1.8);
    case 8: return b(.17,.18,.63,.63,18,'metal')+b(.34,.34,.3,.29,39,'glass',18)+line([x+.49,y+.48,57],[x+.49,y+.48,87],'#7c8e9d',2)+line([x+.28,y+.48,67],[x+.7,y+.48,67],'#879fad',1.5)+circle(x+.49,y+.48,87,2.6,on?'#55ddf4':'#ff626b','class="beacon"');
    default: return b(.1,.16,.8,.65,32,'glass')+b(.2,.26,.27,.18,8,'metal',32,false)+b(.54,.45,.26,.18,8,'metal',32,false);
  }
}
const order = [8,0,3,1,6,2,9,7,4,5];
const sites = (mission) => buildings.map(({at:[x,y]})=>mission.layout===1?[3-x,y]:mission.layout===2?[y,x]:[x,y]);

export function cityMap(mission,selected=[],active=-1) {
  const terrain = mission.weather==='dust' ? '#382a30' : mission.weather==='snow' ? '#2e404f' : '#243544';
  const site = sites(mission);
  let base = poly([[0,4.5,0],[4.5,4.5,0],[4.5,4.5,-28],[0,4.5,-28]],'#162639','#34495d')
    +poly([[4.5,0,0],[4.5,4.5,0],[4.5,4.5,-28],[4.5,0,-28]],'#101d2d','#304456')
    +slab(0,0,4.5,4.5,0,terrain,'#728391');
  for(let n=0;n<5;n++) {
    const t=n*1.1;
    base+=slab(t,0,.11,4.5,1,'#12232f','#465769')+slab(0,t,4.5,.11,1,'#12232f','#465769');
    for(let d=0;d<17;d++) {
      const k=.13+d*.251;
      base+=line([t+.057,k,2],[t+.057,k+.085,2],'#a3937b',.7)+line([k,t+.057,2],[k+.085,t+.057,2],'#a3937b',.7);
    }
  }
  for(let x=0;x<4;x++) for(let y=0;y<4;y++) {
    const bx=x*1.1, by=y*1.1;
    base+=slab(bx+.14,by+.14,.91,.91,1, (x+y)%3?'#293945':'#34434a','#64737a');
    for(let t=0;t<3;t++) {
      const px=bx+.22+t*.33,py=by+1;
      base+=tree(px,py,x+y+t)+line([px,by+.13,0],[px,by+.13,14],'#6b7b80',.9)+circle(px,by+.13,14,2,'#e5b887');
    }
    if (!site.some(([a,b])=>a===x&&b===y)) {
      base+=block(bx+.32,by+.24,.45,.46,16+(x*7+y*9)%15,'concrete')
          +block(bx+.70,by+.67,.24,.23,10,'brick');
    }
  }
  const edges = gridLinks(mission).map(([a,b])=>{
    const from=site[a],to=site[b], on=selected.includes(a)&&selected.includes(b);
    const focus=active===a||active===b;
    const p=points([[from[0]*1.1+.55,from[1]*1.1+.55,5],[to[0]*1.1+.55,from[1]*1.1+.55,5],[to[0]*1.1+.55,to[1]*1.1+.55,5]]);
    return `<polyline points="${p}" fill="none" stroke="${on?'#50e8ec':focus?'#ffb547':'#608aa1'}" stroke-width="${on?2.3:1.1}" opacity="${on||focus?.9:.3}" class="${on?'flow':''}"/>`;
  }).join('');
  const districts = order.slice().sort((a,b)=>site[a][0]+site[a][1]-site[b][0]-site[b][1]).map(i=>{
    const [x,y]=site[i].map(n=>n*1.1+.1);
    const on=selected.includes(i);
    const focus=i===active;
    return `<g ${active>=0?'role="button" tabindex="0"':''} data-site="${i}" aria-label="${buildings[i].name}" class="district${focus?' focus':''}">
      ${slab(x+.03,y+.05,.92,.89,3,on?'#235255':focus?'#574738':'#27343e',on?'#68eaf0':focus?'#ffc36a':'#627483')}
      ${slab(x+.21,y+.24,.79,.73,4,'#152330')}
      ${structure(i,x,y,on)}

    </g>`;
  }).join('');
  const labels=site.map(([x,y],i)=>{
    const [cx,cy]=project(x*1.1+.63,y*1.1+.72);
    const on=selected.includes(i), focus=active===i;
    return `<g transform="translate(${cx},${cy+18})" data-site="${i}" class="district" aria-hidden="true"><rect x="-13" y="-8" width="26" height="16" rx="3" fill="#0a1520" stroke="${on?'#54e4df':focus?'#ffbf6e':'#748b9d'}"/><text text-anchor="middle" y="3.4" class="map-number" fill="${on?'#85f8e4':focus?'#ffd18c':'#d0dce5'}">${String(i+1).padStart(2,'0')}</text></g>`;
  }).join('');
  const weather= mission.weather==='rain'||mission.weather==='snow'||mission.weather==='dust' ? `<g class="weather ${mission.weather}" aria-hidden="true">${Array.from({length:35},(_,i)=>{
    const x=130+(i*131)%590,y=100+(i*181)%390;
    return mission.weather==='rain'?`<path d="M${x} ${y} l-7 21"/>`:`<circle cx="${x}" cy="${y}" r="${1+i%3*.34}"/>`;
  }).join('')}</g>` : '';
  return `<svg class="city-svg" viewBox="87 92 674 447" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Isometric city and Butterfly Grid"><defs><pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#385065" opacity=".22"/></pattern><radialGradient id="haze"><stop stop-color="#41677b" stop-opacity=".28"/><stop offset="1" stop-color="#102031" stop-opacity="0"/></radialGradient></defs><rect x="87" y="92" width="674" height="447" fill="url(#grid)"/><ellipse cx="424" cy="355" rx="325" ry="209" fill="url(#haze)"/><ellipse cx="431" cy="422" rx="243" ry="76" fill="#040b13" opacity=".8"/>${base}${edges}${districts}${labels}${weather}</svg>`;
}
