import { requestExpandedMode } from '@devvit/web/client';
import { cityMap } from './map.mjs';
import { missionFor } from '../shared/missions.mjs';

const preview=document.querySelector('.map-preview');
preview.innerHTML=cityMap(missionFor(0),[0,1,2]);
fetch('/api/state').then(response=>response.ok?response.json():null).then(state=>{
  if(!state)return;
  const mission=state.archive[state.pinnedArchive]||state.mission;
  preview.innerHTML=cityMap(mission,mission.priorities);
  document.querySelector('.launch-crisis').textContent=mission.title;
}).catch(()=>{});
document.querySelector('button').addEventListener('click',event=>requestExpandedMode(event,'game'));
