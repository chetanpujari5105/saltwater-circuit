import * as T from 'three';
import { createWorld, createMinimap, places, collides, footBlocked, roadAt, sightBlocked, updateOcclusion } from './world.js';
import { makeCar, drawCar, makePerson, drawPerson, angleDelta, nearestJunction, roadPath, offsetLoop, groundGlow } from './actors.js';
import { createAudio } from './sound.js';
import { advanceVehicle } from './driving.js';
import { makeRoadGuide, roadPosition, routeCue, routeTo } from './navigation.js';
import { FREE_ROAM, STORY, storyName, storyReward, marketContact, ferryRelay, portScanner, vanRoute, storyStages, lines, isEscapeStage, districtName } from './story.js';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'hud','job','objective','timer','race-status','district','driving-jobs','free-roam','radio','radio-speaker','radio-line','route-cue','route-icon','route-instruction','condition','condition-label','integrity','credits','heat','heat-label','map','interaction',
  'speed','speed-number','vehicle-name','mute','pause','overlay','title','start','menu','menu-title','menu-kicker','menu-copy',
  'menu-actions','controls','close-controls','dialogue','speaker','line','portrait','next-line','notice',
].map(id => [id, byId(id)]));
const names = ['Harbor Sprint','Seawall Showdown','Blackout Run'];
const rewards = [120, 200, 350];
const routes = [
  [[-17,-19],[-17,19],[32,19],[32,46],[67,46]],
  [[32,46],[-17,46],[-60,46],[-60,19],[-60,-19],[-17,-19]],
  [[32,-19],[67,-19],[67,19],[67,46],[32,46]],
];
const rivalLine = [[35,44.1],[-15.1,44.1],[-58.1,44.1],[-58.1,19],[-58.1,-17.1],[-17,-17.1]];
const checkpoint = [-17,-19];
const garageFinish = [-43,-19];
const storeKey = 'saltwater-circuit-save-v2';
const audio = createAudio();
let save = readSave();

function readSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(storeKey) ?? '{}') ?? {};
    const prior = JSON.parse(localStorage.getItem('saltwater-circuit-save-v1') ?? '{}') ?? {};
    return { completed:T.MathUtils.clamp(Math.trunc(Number(raw.completed) || 0),0,3),
      muted:(raw.muted ?? prior.muted) === true, storyComplete:raw.storyComplete === true,
      bestRace:Number.isFinite(raw.bestRace) && raw.bestRace > 0 ? raw.bestRace : null };
  } catch { return { completed:0, muted:false, bestRace:null, storyComplete:false }; }
}
function saveGame() {
  try { localStorage.setItem(storeKey, JSON.stringify(save)); } catch { /* Play remains available without storage. */ }
}
function initRenderer() {
  try {
    return new T.WebGLRenderer({canvas:byId('world'), antialias:false, alpha:false, powerPreference:'high-performance'});
  } catch {
    [ui.start,ui['driving-jobs'],ui['free-roam']].forEach(button => { button.disabled=true; });
    document.querySelector('.tagline').textContent = 'A browser with WebGL 2 enabled is required to play.';
    return null;
  }
}
const renderer = initRenderer();
if (renderer) startGame(renderer);

function startGame(renderer) {
  const scene = new T.Scene();
  scene.background = new T.Color('#4a9c98');
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const camera = new T.OrthographicCamera(-34,34,19,-19,.1,360);
  const cameraOffset = new T.Vector3(-53,93,59);
  const cameraTarget = new T.Vector3(44,0,37);
  const screenRight = new T.Vector3(cameraOffset.z,0,-cameraOffset.x).normalize();
  const screenUp = new T.Vector3(-cameraOffset.x,0,-cameraOffset.z).normalize();
  const hemi = new T.HemisphereLight('#fff0da','#848b9b',2.05);
  const sun = new T.DirectionalLight('#fff0d1',2.0);
  sun.position.set(-47,85,-46);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, {left:-112,right:112,top:112,bottom:-112,near:1,far:240});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .12;
  sun.shadow.bias = -.00045;
  scene.add(hemi,sun);

  const world = createWorld(scene);
  const harborLights = new T.Group();
  scene.add(harborLights);
  const lightGeometry = new T.BoxGeometry();
  const lightShape = new T.Object3D();
  function makeStaticLights(points,color,w,h,d) {
    const group = new T.InstancedMesh(lightGeometry,new T.MeshBasicMaterial({color}),points.length);
    points.forEach(([x,y,z],i) => {
      lightShape.position.set(x,y,z);
      lightShape.scale.set(w,h,d);
      lightShape.updateMatrix();
      group.setMatrixAt(i,lightShape.matrix);
    });
    harborLights.add(group);
  }
  makeStaticLights(world.windows,'#e7ab69',.88,1.08,.055);
  makeStaticLights(world.lamps,'#ffe8aa',.35,.09,.53);
  for (const [x,,z] of world.lamps) harborLights.add(groundGlow('#ffc882',x,z,11,.79));

  const player = makePerson(scene,{x:-42,z:-24,shirt:'#df7e4d',skin:'#bb795e',hair:'#473241'});
  const mira = makePerson(scene,{x:places.garage[0],z:places.garage[1],shirt:'#7fb5a0',skin:'#be8261',hair:'#382d38',name:'Mira'});
  const daya=makePerson(scene,{x:marketContact[0],z:marketContact[1],shirt:'#d58472',skin:'#a66c52',hair:'#4a303c',name:'Daya',
    ambient:'The stalls close when the last boat comes in. The boats don’t keep a schedule.'});
  const jettyClerk=makePerson(scene,{x:67.2,z:74.1,shirt:'#78a8bd',skin:'#bf896c',hair:'#403041',name:'Nilan',
    ambient:'The seawall lamps are the first thing you see from the ferry.'});
  const walkers = [
    {path:[[-68,24.5],[-26,24.5]],shirt:'#b87d91',skin:'#bc8460',hair:'#57453d',name:'Leena',ambient:'There’s always a breeze on the seawall.'},
    {path:[[36,24.6],[61,24.6]],shirt:'#cb9e57',skin:'#99684f',hair:'#332837',name:'Ivo',ambient:'Good corners beat a fast engine in this town.'},
    {path:[[-11,-24.7],[25,-24.7]],shirt:'#a8ad67',skin:'#be8963',hair:'#523939',name:'Reva',ambient:'The market lane is narrow, but it gets you out of traffic.'},
    {path:[[34,51.9],[62,51.9]],shirt:'#72aea5',skin:'#bc765a',hair:'#513843',name:'Tara',ambient:'Walk out to the jetty. You can see the whole bay from the end.'},
    {path:[[69.5,51.9],[79,51.9]],shirt:'#b17688',skin:'#cf946e',hair:'#533c40',name:'Avi',ambient:'Last ferry’s usually quiet. I like it that way.'},
    {path:[[-56,52.2],[-29,52.2]],shirt:'#658caa',skin:'#b37a59',hair:'#392c43',name:'Anil',ambient:'If the town gets too loud, keep going toward the water.'},
    {path:[[10.5,2],[10.5,15]],shirt:'#efbb65',skin:'#9d684c',hair:'#4c3542',name:'Sai',ambient:'Daya knows every van that comes through the market.'},
    {path:[[40,-62.3],[62,-62.3]],shirt:'#bea9a4',skin:'#c49470',hair:'#593c4a',name:'Kiran',ambient:'Patrol watches the north port junction. Easy on the throttle there.'},
    {path:[[-52,-25.5],[-41,-25.5]],shirt:'#879fb4',skin:'#b67d5b',hair:'#42333a',name:'Nisha',ambient:'Mira can get any car running. Keeping it clean is up to you.'},
    {path:[[15.7,15.1],[24.8,15.1]],shirt:'#e4b675',skin:'#ab7556',hair:'#473539',name:'Rafi',ambient:'This is where all the early boats unload.'},
    {path:[[11.7,24.7],[29,24.7]],shirt:'#659183',skin:'#c38f71',hair:'#473946',name:'Meera',ambient:'Watch out for the vans when the market lets out.'},
    {path:[[39,52.9],[57.5,53.3]],shirt:'#ab8fb7',skin:'#a56d57',hair:'#362b42',name:'Neel',ambient:'A walk by the water beats sitting in traffic.'},
  ].map((entry,index) => {
    const [[x,z],[tx,tz]]=entry.path;
    const offset=.12+index%4*.19;
    return makePerson(scene,{...entry,x:T.MathUtils.lerp(x,tx,offset),z:T.MathUtils.lerp(z,tz,offset)});
  });
  const people=[mira,daya,jettyClerk,...walkers];

  const garages = [
    ['hatch','#d5aa46',...places.hatch,Math.PI/2],
    ['pickup','#b76b54',64,50.7,-Math.PI/2],
    ['van','#679d93',-21.2,-33,0],
    ['hatch','#6386a5',57.7,39.8,-Math.PI/2],
    ['pickup','#dcd1aa',-70.5,-24.9,Math.PI/2],
    ['coupe','#8972a7',48.7,39.5,Math.PI/2],
    ['hatch','#4fa590',-26.4,39.2,Math.PI/2],
  ];
  const cars = garages.map(data => makeCar(scene,...data));
  const rival = makeCar(scene,'hatch','#40a499',67,44.1,-Math.PI/2);
  rival.group.visible=false;
  const courier=makeCar(scene,'van','#45988e',19.5,20.7,Math.PI/2);
  courier.group.visible=false;
  const routeSets = [
    [[-60,-57],[-17,-57],[-17,-19],[-17,19],[-60,19],[-60,-19]],
    [[-17,-19],[32,-19],[67,-19],[67,19],[32,19],[-17,19]],
    [[32,-57],[67,-57],[67,-19],[32,-19]],
    [[-60,19],[-17,19],[-17,46],[-60,46]],
    [[32,19],[67,19],[67,46],[32,46]],
    [[-17,-19],[-17,-57],[32,-57],[32,-19],[32,19],[-17,19]],
  ];
  const traffic = routeSets.map((points,i) => {
    const route = offsetLoop(points,1.95);
    const first = i % route.length, next = (first + 1) % route.length;
    const [ax,az] = route[first];
    const [bx,bz] = route[next];
    const offset = .25 + i % 3 * .16;
    const car = makeCar(scene,['hatch','van','pickup'][i%3],
      ['#7996a3','#c57d64','#dabd7d','#808a79','#ead8bb','#a882a2','#748fa8','#9b695a'][i],
      T.MathUtils.lerp(ax,bx,offset),T.MathUtils.lerp(az,bz,offset),Math.atan2(bx-ax,bz-az));
    return Object.assign(car,{route,next,cruise:7 + i % 3 * 1.2,origin:[car.x,car.z,car.heading,next]});
  });
  const police = Array.from({length:3}, () => {
    const car = makeCar(scene,'patrol','#444c64',0,0,0);
    car.group.visible = false;
    return Object.assign(car,{active:false,path:[],repath:0,wobble:0});
  });
  const beacons=[makeBeacon(scene)];
  const paintRoute=makeRoadGuide(scene);
  const smoke = Array.from({length:32}, () => {
    const mesh = new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({
      color:'#ced3c2', transparent:true, depthWrite:false, opacity:0,
    }));
    mesh.visible = false; scene.add(mesh);
    return {mesh, age:0,lifetime:0,vx:0,vz:0};
  });
  let smokeIndex = 0;
  const { backdrop, p: mapPoint } = createMinimap(ui.map);
  const mapContext = ui.map.getContext('2d');
  const keys = new Set();
  let mode = 'title', menuReturn = 'title', clock = 0, cameraZoom = 1;
  let mission=0, stage='sprint', gate=0, raceTime=0, raceStart=false, rivalTime=null, rivalGate=0;
  let inCar=null, night=false, heat=0, hiddenTime=0, escapeDistance=0;
  let dialogue=null, active=false, noticeFor=0, lastHit=-5, skidFor=0, mapTime=0, shake=0;
  let targets=[], guidance=[], blockedFor=0, waterTime=0, raceResult='';
  let radioFor=0, courierStep=0, tailLost=0, storyRetry='start', pursuitTime=0, scannerCooldown=0;
  const courierTarget=[0,0];
  const portraitContext=ui.portrait.getContext('2d');
  portraitContext.imageSmoothingEnabled=false;
  const screen = byId('world');

  function setNight(value) {
    night = value;
    scene.background.set(value ? '#243451' : '#4a9c98');
    hemi.color.set(value ? '#9eafd9' : '#fff0da');
    hemi.groundColor.set(value ? '#4b526d' : '#858b9b');
    hemi.intensity = value ? .86 : 1.95;
    sun.color.set(value ? '#8191cd' : '#ffebc8');
    sun.intensity = value ? .62 : 1.75;
    harborLights.visible = value;
  }

  function setMode(next) {
    mode = next;
    ui.hud.hidden = next === 'title' || !active;
    ui.overlay.hidden = next === 'playing' || next === 'dialogue';
    ui.overlay.classList.toggle('modal', next !== 'title');
    ui.title.hidden = next !== 'title';
    ui.menu.hidden = !['paused','fail','complete'].includes(next);
    ui.controls.hidden = next !== 'controls';
    ui.dialogue.hidden = next !== 'dialogue';
    ui.radio.hidden = next !== 'playing' || radioFor<=0;
    keys.clear();
    if (next === 'playing') screen.focus({preventScroll:true});
  }

  function menu(kicker,title,copy,actions,kind) {
    setMode(kind);
    ui['menu-kicker'].textContent = kicker;
    ui['menu-title'].textContent = title;
    ui['menu-copy'].textContent = copy;
    ui['menu-actions'].replaceChildren(...actions.map(([label, onClick],i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = i === 0 ? 'primary' : 'secondary'; b.textContent = label;
      b.addEventListener('click',onClick); return b;
    }));
    ui['menu-actions'].firstElementChild.focus();
  }

  function showRadio(speaker,message,seconds=5.7) {
    radioFor=seconds;
    ui['radio-speaker'].textContent=speaker+' · RADIO';
    ui['radio-line'].textContent=message;
    ui.radio.hidden=mode!=='playing';
  }

  function showNotice(message, seconds = 2.4) {
    ui.notice.textContent = message;
    ui.notice.hidden = false;
    noticeFor = seconds;
  }

  function say(speaker, lines, after) {
    dialogue = { speaker, lines, after, cursor:0 };
    portraitContext.clearRect(0,0,24,24);
    const portrait=people.find(person=>person.name===speaker)?.frames[0][0].image;
    if (portrait) portraitContext.drawImage(portrait,3,1,11,11,2,2,20,20);
    setMode('dialogue');
    displayLine();
  }
  function displayLine() {
    ui.speaker.textContent = dialogue.speaker;
    ui.line.textContent = dialogue.lines[dialogue.cursor];
  }
  function advanceLine() {
    if (!dialogue) return;
    if (++dialogue.cursor < dialogue.lines.length) { displayLine(); return; }
    const { after } = dialogue;
    dialogue = null; setMode('playing'); after?.();
  }

  function placeCar(car,x,z,heading) {
    Object.assign(car,{x,z,heading,travelAngle:heading,steering:0,reverseDelay:0,brakingForward:false,speed:0,condition:100});
    drawCar(car,night,clock);
  }

  function begin(index,retry='start') {
    active=true; mission=index;
    dialogue=null; inCar=null;
    gate=0; raceTime=0; raceStart=false; rivalTime=null; rivalGate=0; raceResult='';
    heat=0; hiddenTime=0; escapeDistance=0; lastHit=-5; shake=0; blockedFor=0;
    courierStep=0; tailLost=0; storyRetry=retry; pursuitTime=0; scannerCooldown=0; radioFor=0;
    setNight(index===2 || (index===STORY && retry==='getaway'));
    for (const car of police) { car.active=false; car.group.visible=false; }
    cars.forEach((car,i) => placeCar(car,...garages[i].slice(2)));
    traffic.forEach((car,i) => {
      placeCar(car,...car.origin.slice(0,3));
      car.next=car.origin[3];
      car.group.visible=!night || i===2 || i===4;
    });
    smoke.forEach(puff => { puff.age=0; puff.lifetime=0; puff.mesh.visible=false; });
    ui.notice.hidden=true; noticeFor=0;
    stage=['sprint','race','trigger','free','storyMeet'][index];
    courier.group.visible=false;
    rival.group.visible=index===1;
    if (index===0) {
      inCar=cars[0];
      placeCar(inCar,-41,-21.1,Math.PI/2);
      showNotice('W accelerate · S brake · A left · D right',4.6);
    } else if (index===1) {
      inCar=cars[1];
      placeCar(inCar,66,48.4,-Math.PI/2);
      placeCar(rival,66,44.2,-Math.PI/2);
      showNotice('Ivo starts when you move. Pass through each gate.',4.2);
    } else if (index===2) {
      inCar=cars[0];
      placeCar(inCar,-42,-21.1,Math.PI/2);
      showNotice('The night run starts at the first junction.',3.4);
    } else if (index===STORY && retry==='tail') {
      inCar=cars[0]; placeCar(inCar,12.5,21.7,Math.PI/2);
      startTail();
    } else if (index===STORY && retry==='getaway') {
      stage='storyGetaway';
      placeCar(courier,...ferryRelay,-Math.PI/2);
      courier.group.visible=true;
      inCar=cars[0]; placeCar(inCar,29.5,48.15,-Math.PI/2);
      showRadio('Mira','You’ve got the relay. Pull away before the patrol catches up.');
    } else {
      Object.assign(player,{x:-43.7,z:-23.7,heading:0});
      drawPerson(player,0,0,clock,night);
      if (index===FREE_ROAM) showNotice('Explore on foot or take any parked car. Use E to interact.',4.8);
    }
    player.health=100;
    player.group.visible=!inCar;
    const spawn=inCar||player;
    cameraTarget.set(spawn.x,0,spawn.z);
    setMode('playing');
    updateObjectives();
    updateRoute();
    updateHud();
  }

  function pause(reason) {
    if (mode !== 'playing') return;
    menu('MIRAVEL PORT','Paused',typeof reason==='string' ? reason : runName(),[
      ['Resume',() => setMode('playing')],['Controls',openControls],['Recover car',() => {setMode('playing');recoverCar();}],
      mission===FREE_ROAM ? ['Driving jobs',openJobs] : ['Restart '+(mission===STORY?'story':'job'),() => begin(mission)],
      ['Main menu',home],
    ],'paused');
  }
  function openControls() {
    menuReturn = mode;
    setMode('controls');
    ui['close-controls'].focus();
  }
  function closeControls() {
    setMode(menuReturn);
    if (menuReturn === 'title') ui.start.focus();
    else ui['menu-actions'].firstElementChild?.focus();
  }
  function fail(reason) {
    audio.cue('collision');
    menu(runName(),'Run stopped',reason,[
      ['Retry',() => begin(mission,storyRetry)], ['Controls',openControls], ['Main menu',home],
    ],'fail');
  }
  function runName() {
    return mission===STORY ? storyName : names[mission] ?? 'Free roam';
  }

  function home() {
    active=false;
    inCar=null;
    radioFor=0;
    ui.notice.hidden=true;
    paintRoute([]);
    courier.group.visible=false;
    rival.group.visible=false;
    police.forEach(car=>{car.active=false;car.group.visible=false;});
    traffic.forEach(car=>{car.group.visible=true;});
    setNight(false);
    cameraTarget.set(44,0,37);
    setMode('title');
    updateTitle();
    ui.start.focus();
  }

  function openJobs() {
    audio.start();
    begin(save.completed===names.length ? 0 : save.completed);
  }

  function updateTitle() {
    ui.start.textContent=save.storyComplete ? 'Replay story ↗' : 'Play story ↗';
    ui['driving-jobs'].textContent=save.completed===names.length ? 'Replay driving jobs' : 'Driving jobs';
  }

  function completeStory() {
    stage='done';
    const first=!save.storyComplete;
    save.storyComplete=true;
    saveGame();
    audio.cue('success');
    menu('STORY COMPLETE',storyName,first ? 'The seawall is lit again. +'+storyReward+' credits.'
      : 'The seawall is lit again.',[
      ['Explore Miravel',()=>begin(FREE_ROAM)],
      ['Driving jobs',openJobs],
      ['Main menu',home],
    ],'complete');
    updateObjectives();
    updateHud();
  }

  function complete() {
    stage='done';
    const first=save.completed<=mission;
    save.completed=Math.max(save.completed,mission+1);
    saveGame();
    audio.cue('success');
    const prize=first ? ' +' + rewards[mission] + ' credits.' : '';
    const detail=mission===1 ? raceResult+prize : mission===2 ? 'Back at the garage. Miravel is open.'+prize
      : 'All gates cleared in '+raceTime.toFixed(1)+' seconds.'+prize;
    const actions=[[mission===2 ? 'Free roam' : 'Next run',() => begin(mission+1)]];
    if (mission===1) actions.push(['Race again',() => begin(1)]);
    menu(mission===2 ? 'ALL RUNS COMPLETE' : 'RUN COMPLETE',names[mission],detail,actions,'complete');
    updateObjectives();
    updateHud();
  }

  function updateObjectives() {
    const list=routes[mission];
    let message;
    const next=list?.[gate];
    const storyPhase=storyStages[stage];
    switch (stage) {
      case 'storyMeet':
      case 'storyReturn':
        targets=[{at:places.garage}]; break;
      case 'storyCar':
      case 'storyTailCar':
        targets=[{at:nearestCarPosition()}]; break;
      case 'storyGetaway':
        targets=inCar ? [] : [{at:nearestCarPosition()}];
        if (inCar) message='Pull away from the seawall';
        break;
      case 'storyMarket':
        targets=[{at:marketContact}]; break;
      case 'storyTail':
        targets=[{at:courierTarget,tracking:true}]; break;
      case 'storyRelay':
        targets=[{at:ferryRelay}]; break;
      case 'storyEscape':
      case 'sandboxEscape':
        targets=[]; message=hiddenTime>1 ? 'Stay out of sight' : 'Outrun the port patrol'; break;
      case 'sprint':
        targets=next ? [{at:next}] : [];
        message='Clear the harbor gates';
        break;
      case 'race':
        targets=next ? [{at:next}] : [];
        message='Race Ivo along the seawall';
        break;
      case 'trigger':
        targets=[{at:checkpoint}];
        message='Reach the night checkpoint';
        break;
      case 'blackout':
        targets=next ? [{at:next}] : [];
        message='Clear the gates with patrol on your tail';
        break;
      case 'escape':
        targets=[];
        message=hiddenTime>1 ? 'Stay out of sight' : 'Outrun the port patrol';
        break;
      case 'return':
        targets=[{at:garageFinish}];
        message='Return to Mira’s garage';
        break;
      case 'free':
        targets=[];
        message='Explore Miravel';
        break;
      default:
        targets=[];
        message='Run complete';
    }
    changeText(ui.objective,message ?? storyPhase?.[1] ?? 'Explore Miravel');
    const count=['sprint','race','blackout'].includes(stage) ? '  ·  ' + gate + '/' + list.length : '';
    changeText(ui.job,runName().toUpperCase()+(storyPhase ? '  ·  '+storyPhase[0] : count));
  }

  function nearestCarPosition() {
    if (stage==='storyCar') return [cars[0].x,cars[0].z];
    const car=cars.reduce((best,current)=>
      Math.hypot(current.x-player.x,current.z-player.z)<Math.hypot(best.x-player.x,best.z-player.z) ? current : best);
    return [car.x,car.z];
  }

  function storyStage(next) {
    stage=next;
    updateObjectives();
    updateRoute();
  }

  function stageConversation(person) {
    if (person===mira && stage==='storyMeet') {
      say(person.name,lines.brief,()=>storyStage('storyCar'));
    } else if (person===daya && stage==='storyMarket') {
      say(person.name,lines.market,()=> {
        prepareCourier();
        storyStage('storyTailCar');
      });
    } else if (person===mira && stage==='storyReturn') {
      say(person.name,lines.finish,completeStory);
    } else {
      say(person.name,[person.ambient ?? 'The coupe by the waterfront handles well if you give the corners room.']);
    }
  }

  function prepareCourier() {
    courierStep=0; tailLost=0;
    placeCar(courier,19.5,20.7,Math.PI/2);
    courier.group.visible=true;
  }

  function startTail() {
    prepareCourier();
    stage='storyTail'; storyRetry='tail';
    courierTarget[0]=courier.x; courierTarget[1]=courier.z;
    showRadio('Yusuf','Stay behind the teal van. I’m pulling over at the seawall.');
  }

  function moveCourier(dt) {
    const destination=vanRoute[courierStep];
    const dx=destination[0]-courier.x,dz=destination[1]-courier.z;
    const distance=Math.hypot(dx,dz);
    if (distance<.55) {
      courierStep++;
      if (courierStep>=vanRoute.length) {
        placeCar(courier,...ferryRelay,-Math.PI/2);
        storyStage('storyRelay');
        showRadio('Yusuf','I’ve parked. The relay is in the back.');
      }
      return;
    }
    const car=inCar||player;
    const gap=Math.hypot(car.x-courier.x,car.z-courier.z);
    tailLost=gap>44 ? tailLost+dt : 0;
    if (tailLost>11) {fail('The relay van got away. Retry from the market.');return;}
    const yaw=Math.atan2(dx,dz), turn=angleDelta(courier.heading,yaw);
    const cruise=gap>30 ? 4.8 : gap>22 ? 7.1 : 10.0;
    const speed=cruise*(Math.abs(turn)>.46 ? .66 : 1);
    courier.speed+=T.MathUtils.clamp(speed-courier.speed,-21*dt,8*dt);
    courier.heading+=T.MathUtils.clamp(turn,-dt*3.1,dt*3.1);
    const step=Math.min(distance,courier.speed*dt);
    courier.x+=dx/distance*step;courier.z+=dz/distance*step;
    courierTarget[0]=courier.x; courierTarget[1]=courier.z;
  }

  function pickupRelay() {
    storyRetry='getaway';
    setNight(true);
    traffic.forEach((car,i)=>{car.group.visible=i===2 || i===4;});
    storyStage('storyGetaway');
    audio.cue('pickup');
    showRadio('Mira','Relay confirmed. The port road just closed. Get in your car and keep moving.');
  }

  function startPursuit(next) {
    stage=next; heat=1; hiddenTime=0; escapeDistance=0; pursuitTime=0;
    dispatchPolice(0); audio.cue('pursuit');
  }

  function objectiveStep(dt) {
    const previousGate=gate, previousStage=stage;
    const entity=inCar||player;
    const within=(p,radius)=>p && Math.hypot(entity.x-p[0],entity.z-p[1])<radius;
    if (!raceStart && inCar && Math.abs(inCar.speed)>1.1 && ['sprint','race'].includes(stage)) raceStart=true;
    if (raceStart && ['sprint','race'].includes(stage)) raceTime+=dt;

    if ((stage==='sprint' || stage==='race' || stage==='blackout')
      && inCar && Math.abs(inCar.speed)>.45 && within(routes[mission][gate],6.25)) {
      gate++;
      audio.cue('pickup');
      if (stage==='blackout' && (gate===2 || gate===4)) {
        heat++;
        dispatchPolice(heat-1);
        audio.cue('pursuit');
      }
      if (gate===routes[mission].length) {
        if (mission===2) {
          stage='escape'; hiddenTime=0;
          showNotice('Build a lead on the straights or hide around a corner.',3.6);
        } else {
          if (mission===1) {
            const best=save.bestRace===null || raceTime<save.bestRace;
            if (best) save.bestRace=raceTime;
            raceResult=(rivalTime===null ? 'You beat Ivo.' : 'Ivo won by '+Math.max(0,raceTime-rivalTime).toFixed(1)+'s.')
              +' Your time '+raceTime.toFixed(1)+'s.'+(best ? ' Best run saved.' : '');
          }
          complete();
        }
      } else showNotice('Gate '+gate+' of '+routes[mission].length,1.2);
    }
    if (stage==='storyTail') {
      moveCourier(dt);
    } else if (stage==='storyGetaway' && inCar && Math.abs(inCar.speed)>1.5) {
      startPursuit('storyEscape');
      showRadio('Mira','Patrol has your plate. Build a lead or break line of sight.');
    } else if (stage==='free' && inCar && scannerCooldown<=0 && Math.abs(inCar.speed)>15.4 && within(portScanner,5.8)) {
      startPursuit('sandboxEscape');
      showRadio('Port Patrol','Speed check triggered. Lose sight of the patrol to clear your heat.');
    } else if (stage==='trigger' && inCar && Math.abs(inCar.speed)>.45 && within(checkpoint,6.2)) {
      stage='blackout'; heat=1; hiddenTime=0;
      dispatchPolice(0);
      audio.cue('pursuit');
      showNotice('PATROL ALERT · Keep moving through the lit gates',3.4);
    } else if (stage==='blackout' || isEscapeStage(stage)) {
      const escaping=isEscapeStage(stage);
      const sightRange=escaping ? 18 : 24;
      if (stage==='storyEscape' || stage==='sandboxEscape') {
        pursuitTime+=dt;
        if (heat===1 && pursuitTime>=7.5) {
          heat=2; dispatchPolice(1); audio.cue('pursuit');
          showRadio('Port Patrol','A second patrol car is en route.');
        }
      }
      const seen=police.some(car => car.active && Math.hypot(car.x-entity.x,car.z-entity.z)<sightRange
        && !sightBlocked(car.x,car.z,entity.x,entity.z));
      hiddenTime=seen ? 0 : hiddenTime+dt;
      if (escaping && inCar && Math.abs(inCar.speed)>10) {
        const nearest=police.reduce((range,car) => car.active
          ? Math.min(range,Math.hypot(car.x-entity.x,car.z-entity.z)) : range,Infinity);
        if (nearest>6.6) escapeDistance+=Math.abs(inCar.speed)*dt;
      }
      const pursuitReady=stage!=='storyEscape' || pursuitTime>=8.2;
      if (escaping && pursuitReady && (hiddenTime>4.2 || escapeDistance>=escapeGoal())) {
        heat=0;
        police.forEach(car => { car.active=false; car.group.visible=false; });
        if (stage==='storyEscape') {
          stage='storyReturn';
          showRadio('Mira','They lost you. Park outside the garage and bring the relay over.');
        } else if (stage==='sandboxEscape') {
          stage='free'; scannerCooldown=12;
          showNotice('Patrol lost',3.2);
        } else {
          stage='return';
          showNotice('Patrol lost. Take it back to Mira.',3.2);
        }
        audio.cue('success');
      }
    } else if (stage==='return' && within(garageFinish,6.3)) complete();
    if (gate!==previousGate || stage!==previousStage) {
      updateObjectives();
      updateRoute();
    }
  }

  function escapeGoal() {
    return stage==='sandboxEscape' ? 38 : stage==='storyEscape' ? 50 : 65;
  }

  function moveRival(dt) {
    if (stage!=='race' || !raceStart) return;
    const target=rivalLine[rivalGate];
    if (!target) {
      rival.speed=0;
      if (rivalTime===null) rivalTime=raceTime;
      return;
    }
    const dx=target[0]-rival.x,dz=target[1]-rival.z;
    const distance=Math.hypot(dx,dz);
    if (distance<.52) {rivalGate++;return;}
    const direction=Math.atan2(dx,dz);
    const turn=angleDelta(rival.heading,direction);
    const pace=(rivalGate%2===0 ? 7.55 : 8.25) * (Math.abs(turn)>.35 ? .64 : 1);
    rival.speed+=T.MathUtils.clamp(pace-rival.speed,-19*dt,9*dt);
    rival.heading+=T.MathUtils.clamp(turn,-dt*3.2,dt*3.2);
    const step=Math.min(distance,rival.speed*dt);
    rival.x+=dx/distance*step; rival.z+=dz/distance*step;
  }

  function dispatchPolice(index) {
    const entity = inCar || player;
    const options = [[67,19],[32,-19],[67,-57],[-17,19],[32,46],[-60,-19],[-17,-57]];
    const sorted = options.map(([x,z]) => ({x,z,d:Math.hypot(x-entity.x,z-entity.z)})).sort((a,b) => a.d-b.d);
    const car = police[index];
    const occupied = ({ x,z }) => [...cars,...police,...traffic].some(other =>
      other.group.visible && Math.hypot(other.x-x,other.z-z) < 5);
    const heading = inCar?.heading ?? 0;
    const storyChase=stage==='storyEscape' && index===0;
    const trailing = index === 0 ? (storyChase ? [13,15,18,20,22] : [20,22,25,28]).map(d => ({
      x:entity.x - Math.sin(heading)*d, z:entity.z - Math.cos(heading)*d,
    })).find(point => roadAt(point.x,point.z,-.8)
      && !vehicleHitsWorld(car,point.x,point.z,heading) && !occupied(point)) : null;
    const open = trailing ?? sorted.find(point => point.d >= 21 && !occupied(point)) ?? sorted.at(-1);
    placeCar(car,open.x,open.z,Math.atan2(entity.x-open.x,entity.z-open.z));
    Object.assign(car,{active:true,path:[],repath:0,wobble:0});
    if (storyChase) car.speed=9;
    car.group.visible = true;
  }

  function getInteraction() {
    if (inCar) return {label:'Exit vehicle',type:'exit'};
    if (stage==='storyRelay' && Math.hypot(player.x-ferryRelay[0],player.z-ferryRelay[1])<4.35) {
      return {label:'Collect the relay',type:'relay'};
    }
    const contact=stage==='storyMarket' ? daya : ['storyMeet','storyReturn'].includes(stage) ? mira : null;
    const gap=person=>Math.hypot(player.x-person.x,player.z-person.z);
    const talk=person=>({label:'Talk to '+person.name,type:'talk',person});
    if (contact && gap(contact)<3.8) return talk(contact);
    let nearest=null, distance=3.8;
    for (const car of cars) {
      const range=gap(car);
      if (range<distance) {
        nearest={label:'Enter '+car.stats.name.toLowerCase(),type:'enter',car};
        distance=range;
      }
    }
    if (nearest && ['storyCar','storyTailCar','storyGetaway'].includes(stage)) return nearest;
    for (const person of people) {
      const range=gap(person);
      if (range<distance) { nearest=talk(person); distance=range; }
    }
    return nearest;
  }

  function interact() {
    if (mode === 'dialogue') { advanceLine(); return; }
    if (mode !== 'playing') return;
    const action = getInteraction();
    if (!action) return;
    if (action.type==='talk') {
      stageConversation(action.person);
    } else if (action.type==='relay') {
      pickupRelay();
    } else if (action.type === 'enter') {
      inCar=action.car;
      player.group.visible=false;
      blockedFor=0;
      audio.cue('pickup');
      if (stage==='storyCar' && inCar===cars[0]) storyStage('storyMarket');
      if (stage==='storyTailCar') {
        startTail();updateObjectives();updateRoute();
      }
      if (stage==='storyGetaway') {updateObjectives();updateRoute();}
    } else {
      if (Math.abs(inCar.speed) > 2.2) { showNotice('Slow down to exit'); return; }
      const { x,z,heading } = inCar;
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const offsets = [[fz*2.35,-fx*2.35],[-fz*2.35,fx*2.35],[-fx*3.05,-fz*3.05]];
      const exit = offsets.map(([dx,dz]) => [x+dx,z+dz]).find(([a,b]) => !footBlocked(a,b,.6)
        && ![...cars,...traffic,...police,courier].some(car => car!==inCar && car.group.visible && carTouches(car,a,b,.55)));
      if (!exit) { showNotice('Move the car to make room'); return; }
      [player.x,player.z] = exit;
      inCar.speed = 0; inCar = null;
      player.group.visible = true; drawPerson(player,0,0,clock,night);
      if (stage==='storyGetaway') {updateObjectives();updateRoute();}
    }
  }

  const pressed = (...codes) => codes.some(code => keys.has(code));

  function vehicleClear(car,x,z,heading) {
    if (vehicleHitsWorld(car,x,z,heading)) return false;
    return ![...cars,...traffic,...(stage==='storyRelay' ? [courier] : [])].some(other => other!==car && other.group.visible
      && vehiclesTouch(car,x,z,heading,other));
  }

  function recoverCar() {
    if (!inCar) { showNotice('Get into a vehicle to recover it'); return; }
    const car=inCar;
    const anchors=[car.x,car.z];
    for (const distance of [0,2,4.5,7,10,14]) {
      for (let side=0;side<8;side++) {
        const angle=side*Math.PI/4;
        const x=anchors[0]+Math.sin(angle)*distance,z=anchors[1]+Math.cos(angle)*distance;
        if (!roadAt(x,z,-.6)) continue;
        const point=roadPosition(x,z);
        const streetHeading=Math.atan2(point.edge.b.x-point.edge.a.x,point.edge.b.z-point.edge.a.z);
        const route=targets[0] ? routeTo(x,z,targets[0].at) : [];
        const preferred=route.length>1 ? Math.atan2(route[1].x-route[0].x,route[1].z-route[0].z) : car.heading;
        const options=[streetHeading,streetHeading+Math.PI,streetHeading+Math.PI/2,streetHeading-Math.PI/2];
        options.sort((a,b)=>Math.abs(angleDelta(preferred,a))-Math.abs(angleDelta(preferred,b)));
        for (const heading of options) {
          const forwardX=x+Math.sin(heading)*3.5,forwardZ=z+Math.cos(heading)*3.5;
          if (!roadAt(forwardX,forwardZ,-.7) || !vehicleClear(car,x,z,heading)
            || !vehicleClear(car,forwardX,forwardZ,heading)) continue;
          const condition=car.condition;
          placeCar(car,x,z,heading);
          car.condition=condition;
          blockedFor=0;
          updateRoute();
          showNotice('Back on the road',1.5);
          return;
        }
      }
    }
    showNotice('Move a little farther from the obstruction',2.2);
  }

  function drive(dt) {
    const car=inCar;
    const up=pressed('KeyW','ArrowUp'), down=pressed('KeyS','ArrowDown');
    const steer=Number(pressed('KeyD','ArrowLeft'))-Number(pressed('KeyA','ArrowRight'));
    const handbrake=pressed('Space') || (up && down);
    const clear=(x,z,heading)=>vehicleClear(car,x,z,heading);
    const throttle=Number(up)-Number(down);
    const pace=stage==='sprint' && gate<2 ? .74 : 1;
    const grip=roadAt(car.x,car.z,1.4) ? 1 : .81;
    const {impact,blocked,drifting}=advanceVehicle(car,{throttle,steer,handbrake},clear,dt,pace*grip);
    if (blocked) {
      const previous=blockedFor;
      blockedFor+=dt;
      if (blockedFor>.24 && !steer) easePastTraffic(car,throttle);
      if (previous<.65 && blockedFor>=.65) showNotice('S reverse · R recover to the road',3);
    } else blockedFor=0;
    if (impact>6.3 && clock-lastHit>.68) {
      car.condition=Math.max(0,car.condition-Math.ceil(impact*.56));
      lastHit=clock; shake=Math.min(.24,impact*.010);
      audio.cue('collision');
      for (let i=0;i<4;i++) puff(car.x,car.z,.42+i*.12,.65);
      if (!car.condition) fail('The car took too much damage. Retry this run from the start.');
    }
    skidFor-=dt;
    if (drifting && skidFor<=0) {
      skidFor=.044;
      puff(car.x-Math.sin(car.heading)*1.65,car.z-Math.cos(car.heading)*1.65,.24,.38);
    }
  }

  function easePastTraffic(car,throttle) {
    if (!throttle) return;
    const fx=Math.sin(car.heading)*throttle;
    const fz=Math.cos(car.heading)*throttle;
    const x=car.x+fx*.44,z=car.z+fz*.44;
    if (vehicleHitsWorld(car,x,z,car.heading)) return;
    if (!traffic.some(other => other.group.visible && vehiclesTouch(car,x,z,car.heading,other))) return;
    for (const offset of [.24,-.24,.46,-.46,.72,-.72,1,-1]) {
      const sx=fz*offset,sz=-fx*offset;
      if (vehicleClear(car,car.x+sx,car.z+sz,car.heading) && vehicleClear(car,x+sx,z+sz,car.heading)) {
        car.x+=sx; car.z+=sz; blockedFor=0;
        return;
      }
    }
  }

  function walk(dt) {
    const lr = Number(pressed('KeyD','ArrowRight')) - Number(pressed('KeyA','ArrowLeft'));
    const ud = Number(pressed('KeyW','ArrowUp')) - Number(pressed('KeyS','ArrowDown'));
    const speed = (pressed('ShiftLeft','ShiftRight') ? 8.8 : 5.65) / (lr && ud ? Math.SQRT2 : 1);
    const dx = (screenRight.x*lr + screenUp.x*ud)*speed*dt;
    const dz = (screenRight.z*lr + screenUp.z*ud)*speed*dt;
    function safe(x,z) {
      return !footBlocked(x,z) && ![...cars,...traffic,...police,courier].some(car => car.group.visible && carTouches(car,x,z,.42));
    }
    if (safe(player.x+dx,player.z)) player.x+=dx;
    if (safe(player.x,player.z+dz)) player.z+=dz;
    drawPerson(player,dx/dt,dz/dt,clock,night);
  }

  function movePedestrians(dt) {
    for (const person of walkers) {
      if (person.wait>0) {
        person.wait-=dt;
        drawPerson(person,0,0,clock,night);
        continue;
      }
      const [tx,tz] = person.path[person.step];
      const dx=tx-person.x,dz=tz-person.z;
      const gap=Math.hypot(dx,dz);
      if (gap<.4) {person.step=1-person.step;person.wait=.7+Math.random()*1.25;continue;}
      const speed=1.36/Math.max(gap,.2);
      person.x+=dx*speed*dt; person.z+=dz*speed*dt;
      drawPerson(person,dx*speed,dz*speed,clock,night);
    }
  }

  function moveTraffic(dt) {
    for (const car of traffic) {
      if (!car.group.visible) continue;
      const [tx,tz] = car.route[car.next];
      const dx = tx-car.x, dz = tz-car.z;
      const gap = Math.hypot(dx,dz);
      if (gap < .42) { car.next = (car.next+1)%car.route.length; continue; }
      const targetHeading = Math.atan2(dx,dz);
      const desiredX = dx/gap, desiredZ = dz/gap;
      const playerEntity = inCar || player;
      const others = [...traffic,...cars,playerEntity].filter(other => other!==car && other.group.visible);
      const blocked = others.some(other => {
        const vx=other.x-car.x,vz=other.z-car.z;
        const ahead=vx*desiredX+vz*desiredZ;
        return ahead > .18 && ahead < (other === player && !inCar ? 3.2 : 4.9)
          && Math.abs(vx*desiredZ-vz*desiredX) < 1.58;
      });
      const speed = blocked ? 0 : car.cruise;
      car.speed += T.MathUtils.clamp(speed-car.speed,-24*dt,6*dt);
      const step = Math.min(gap,car.speed*dt);
      const x=car.x+desiredX*step, z=car.z+desiredZ*step;
      const heading=car.heading+T.MathUtils.clamp(angleDelta(car.heading,targetHeading),-dt*3.7,dt*3.7);
      const closing=inCar && Math.hypot(x-inCar.x,z-inCar.z)<Math.hypot(car.x-inCar.x,car.z-inCar.z);
      if (closing && vehiclesTouch(car,x,z,heading,inCar)) {
        car.speed=0;
        continue;
      }
      Object.assign(car,{x,z,heading});
    }
  }

  function movePolice(dt) {
    const entity = inCar || player;
    for (const car of police) {
      if (!car.active) continue;
      car.repath-=dt;
      const distance = Math.hypot(entity.x-car.x,entity.z-car.z);
      const direct = distance < 22 && Math.abs(entity.x-car.x) * Math.abs(entity.z-car.z) < 52
        && !sightBlocked(car.x,car.z,entity.x,entity.z);
      if (car.repath <= 0) {
        const from=nearestJunction(car.x,car.z), to=nearestJunction(entity.x,entity.z);
        car.path=roadPath(from,to);
        if (Math.hypot(car.x-from.x,car.z-from.z) < 4) car.path.shift();
        car.repath=1.7;
      }
      const target = direct ? entity : car.path[0] ?? entity;
      const dx=target.x-car.x,dz=target.z-car.z, gap=Math.hypot(dx,dz);
      if (gap < 2.8 && car.path.length) car.path.shift();
      if (gap < .1) continue;
      const wanted=Math.atan2(dx,dz);
      const turn=angleDelta(car.heading,wanted);
      car.heading+=T.MathUtils.clamp(turn,-dt*3.05,dt*3.05);
      const topSpeed = (isEscapeStage(stage) ? 10.25 : 14.3) + heat*.4;
      const stopping = (direct && distance < 4.6) || (!direct && gap < 1.0);
      const speed = stopping ? 0 : Math.abs(turn) > .60 ? 5.7 : topSpeed;
      car.speed += T.MathUtils.clamp(speed-car.speed,-27*dt,8*dt);
      const step = Math.min(gap,car.speed*dt);
      const px=car.x+Math.sin(car.heading)*step, pz=car.z+Math.cos(car.heading)*step;
      if (vehicleHitsWorld(car,px,pz,car.heading)) {
        car.heading+=.7*dt;
        car.speed=0; car.wobble+=dt;
        if (car.wobble > 1.1) {
          const escape = Math.min(1.7, gap);
          const ax = car.x + dx/gap*escape, az = car.z + dz/gap*escape;
          if (!vehicleHitsWorld(car,ax,az,wanted)
            && Math.hypot(ax-entity.x,az-entity.z)>=Math.min(distance,4.18)) {
            car.x=ax; car.z=az; car.heading=wanted;
          }
          car.repath=0; car.wobble=0;
        }
      } else if (Math.hypot(px-entity.x,pz-entity.z)<Math.min(distance,4.18)) {
        car.speed=0;
      } else {
        car.x=px; car.z=pz; car.wobble=0;
      }
      if (distance < 4.65 && clock-lastHit > 1.55 && (!inCar || Math.abs(inCar.speed)<9 || distance<3.7)) {
        lastHit=clock;
        audio.cue('collision');
        if (!inCar) {
          player.health=Math.max(0,player.health-20);
          if (!player.health) {fail('The patrol caught you on foot.');return;}
          continue;
        }
        inCar.condition=Math.max(0,inCar.condition-5);
        shake=.20;
        if (!inCar.condition) { fail('The patrol stopped your car.'); return; }
      }
    }
  }

  function puff(x,z,height,volume) {
    const cloud=smoke[smokeIndex++ % smoke.length];
    cloud.age=0; cloud.lifetime=.28+Math.random()*.40;
    cloud.vx=(Math.random()-.5)*2.4; cloud.vz=(Math.random()-.5)*2.4;
    cloud.mesh.visible=true;
    cloud.mesh.position.set(x+(Math.random()-.5)*1.5,height,z+(Math.random()-.5)*1.5);
    cloud.mesh.rotation.y=Math.random()*6.3;
    cloud.mesh.scale.setScalar(volume);
  }

  function updatePuffs(dt) {
    for (const cloud of smoke) {
      if (!cloud.mesh.visible) continue;
      cloud.age+=dt;
      const remaining=1-cloud.age/cloud.lifetime;
      if (remaining <= 0) { cloud.mesh.visible=false; continue; }
      cloud.mesh.position.x+=cloud.vx*dt; cloud.mesh.position.z+=cloud.vz*dt;
      cloud.mesh.position.y+=dt*1.9;
      cloud.mesh.scale.multiplyScalar(1+dt*.8);
      cloud.mesh.material.opacity=remaining*.49;
    }
  }

  function updateHud() {
    const balance = rewards.slice(0,save.completed).reduce((sum,value) => sum+value,0)+(save.storyComplete ? storyReward : 0);
    const position=inCar||player;
    changeText(ui.district,districtName(position.x,position.z));
    changeText(ui.credits,String(balance).padStart(3,'0'));
    const condition=inCar ? inCar.condition : player.health;
    ui.condition.style.width=condition+'%';
    ui.integrity.setAttribute('aria-valuenow',condition);
    changeText(ui['condition-label'],inCar ? 'CAR' : 'HP');
    ui.speed.hidden=!inCar;
    if (inCar) {
      changeText(ui['speed-number'],String(Math.round(Math.abs(inCar.speed)*4.3)));
      changeText(ui['vehicle-name'],inCar.stats.name);
    }
    ui.timer.hidden=!['sprint','race'].includes(stage);
    if (!ui.timer.hidden) changeText(ui.timer,raceTime.toFixed(1)+'s');
    ui['race-status'].hidden=!(stage==='race' && raceStart) && stage!=='storyTail';
    if (stage==='race' && raceStart) {
      changeText(ui['race-status'],rivalTime===null ? 'IVO  '+rivalGate+'/'+rivalLine.length : 'IVO FINISHED');
    } else if (stage==='storyTail') {
      const distance=Math.round(Math.hypot(position.x-courier.x,position.z-courier.z));
      changeText(ui['race-status'],tailLost>0 ? 'KEEP UP · '+Math.ceil(11-tailLost)+' s' : 'VAN · '+distance+' m');
    }

    ui.heat.hidden=heat===0;
    if (heat) {
      const escapeLabel=hiddenTime>.25 ? 'CLEAR '+Math.ceil(4.2-hiddenTime)+'s'
        : 'LEAD '+Math.min(100,Math.floor(escapeDistance/escapeGoal()*100))+'%';
      changeText(ui['heat-label'],isEscapeStage(stage) ? escapeLabel : 'HEAT');
      [...ui.heat.querySelectorAll('i')].forEach((slot,i) => slot.classList.toggle('active',i < heat));
    }
    const interaction=mode==='playing' && (!inCar || Math.abs(inCar.speed)<2.2) ? getInteraction() : null;
    ui.interaction.hidden=!interaction;
    if (interaction) changeText(ui.interaction.querySelector('span'),interaction.label);
  }

  function updateRoute() {
    const target=targets[0];
    const entity=inCar||player;
    ui['route-cue'].hidden=!(inCar && target && mode==='playing');
    if (!target) {
      guidance=[];
      paintRoute([]);
      return;
    }
    guidance=routeTo(entity.x,entity.z,target.at);
    const next=['sprint','race','blackout'].includes(stage) ? routes[mission][gate+1] : null;
    const line=next ? [...guidance,...routeTo(...target.at,next).slice(1)] : guidance;
    paintRoute(inCar && !target.tracking ? line : []);
    if (!ui['route-cue'].hidden) {
      const result=target.tracking ? {icon:'◆',message:'Stay with the van'} : routeCue(guidance,entity,line.slice(guidance.length));
      changeText(ui['route-icon'],result.icon);
      changeText(ui['route-instruction'],result.message);
    }
  }

  function drawMap() {
    mapContext.drawImage(backdrop,0,0);
    const entity=inCar||player;
    if (guidance.length) {
      const line=guidance.map(({x,z})=>[x,z]);
      mapContext.strokeStyle='#c3ed93b3';
      mapContext.lineWidth=1.75;
      mapContext.setLineDash([2.3,2]);
      mapContext.beginPath();
      line.forEach(([x,z],i)=>{
        const [a,b]=mapPoint(x,z);
        if (i) mapContext.lineTo(a,b); else mapContext.moveTo(a,b);
      });
      mapContext.stroke();
      mapContext.setLineDash([]);
    }
    function dot(x,z,color,r) {
      const [a,b]=mapPoint(x,z);
      mapContext.fillStyle=color; mapContext.beginPath(); mapContext.arc(a,b,r,0,Math.PI*2); mapContext.fill();
    }
    targets.forEach(({at}) => {
      const [x,z]=mapPoint(...at);
      mapContext.strokeStyle='#213c34'; mapContext.lineWidth=2.6;
      mapContext.fillStyle='#dbf987'; mapContext.beginPath();
      mapContext.moveTo(x,z-4.7); mapContext.lineTo(x+4.7,z); mapContext.lineTo(x,z+4.7); mapContext.lineTo(x-4.7,z);
      mapContext.closePath(); mapContext.stroke(); mapContext.fill();
    });
    police.filter(car => car.active).forEach(car => dot(car.x,car.z,'#f18d84',2.4));
    if (stage==='race') dot(rival.x,rival.z,'#71ebee',2.7);
    if (stage==='free') dot(...portScanner,'#f1c095',2.1);
    const [x,z]=mapPoint(entity.x,entity.z);
    mapContext.save(); mapContext.translate(x,z); mapContext.rotate(Math.PI-(entity.heading??0));
    mapContext.fillStyle='#fff2d9'; mapContext.strokeStyle='#14292a'; mapContext.lineWidth=1.5;
    mapContext.beginPath(); mapContext.moveTo(0,-5); mapContext.lineTo(3.6,3.5); mapContext.lineTo(0,2.4); mapContext.lineTo(-3.6,3.5);
    mapContext.closePath(); mapContext.stroke(); mapContext.fill(); mapContext.restore();
  }

  function setMute(value) {
    save.muted=value; saveGame(); audio.mute(value);
    ui.mute.textContent=value ? 'SOUND OFF' : 'SOUND ON';
    ui.mute.setAttribute('aria-label',value ? 'Unmute sound' : 'Mute sound');
    ui.mute.setAttribute('aria-pressed',String(value));
  }

  function resize() {
    const aspect=window.innerWidth/Math.max(1,window.innerHeight);
    const height=360;
    renderer.setSize(Math.max(220,Math.round(height*aspect)),height,false);
    const width=Math.max(27.5,19.3*aspect);
    Object.assign(camera,{left:-width,right:width,top:width/aspect,bottom:-width/aspect});
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize',resize);
  const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight']);
  window.addEventListener('keydown',event => {
    if (mode === 'playing' && movementKeys.has(event.code)) {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof HTMLButtonElement && event.code === 'Space') return;
      event.preventDefault(); keys.add(event.code);
    }
    if (event.repeat) return;
    if (event.code === 'KeyE' && ['playing','dialogue'].includes(mode)) { event.preventDefault(); interact(); }
    if (event.code === 'KeyR' && mode==='playing') {event.preventDefault();recoverCar();}
    if (event.code === 'Escape') {
      if (mode === 'playing') pause();
      else if (mode === 'paused') setMode('playing');
      else if (mode === 'controls') closeControls();
    }
  });
  window.addEventListener('keyup',event => keys.delete(event.code));
  function pauseForFocus() {
    keys.clear();
    pause('Window inactive. Resume when you’re ready.');
  }
  window.addEventListener('blur',pauseForFocus);
  document.addEventListener('visibilitychange',() => {if (document.hidden) pauseForFocus();});
  updateTitle();
  ui.start.addEventListener('click',() => {audio.start();begin(STORY);});
  ui['driving-jobs'].addEventListener('click',openJobs);
  ui['free-roam'].addEventListener('click',()=>{audio.start();begin(FREE_ROAM);});
  document.querySelectorAll('[data-controls]').forEach(button => button.addEventListener('click',openControls));
  ui['close-controls'].addEventListener('click',closeControls);
  ui['next-line'].addEventListener('click',advanceLine);
  ui.pause.addEventListener('click',pause);
  ui.mute.addEventListener('click',() => { setMute(!save.muted); ui.mute.blur(); });
  audio.mute(save.muted);
  ui.mute.textContent=save.muted ? 'SOUND OFF' : 'SOUND ON';
  ui.mute.setAttribute('aria-label',save.muted ? 'Unmute sound' : 'Mute sound');
  ui.mute.setAttribute('aria-pressed',String(save.muted));
  setNight(false); setMode('title'); resize();

  let last = performance.now();
  let accumulator=0;
  let hudAt=0;
  let occAt=0;
  const fixedStep=1/60;
  renderer.setAnimationLoop(now => {
    const elapsed=Math.max(0,Math.min(.1,(now-last)/1000));
    last=now;
    accumulator+=elapsed;
    while (accumulator>=fixedStep) {
      simulate(fixedStep);
      accumulator-=fixedStep;
    }
    drawFrame(Math.max(.001,elapsed));
    renderer.render(scene,camera);
  });

  function simulate(dt) {
    if (mode!=='playing' && mode!=='title') return;
    clock+=dt;
    if (mode==='playing') {
      if (inCar) drive(dt); else walk(dt);
      if (mode==='playing') {
        moveRival(dt);
        movePolice(dt);
        if (mode==='playing') objectiveStep(dt);
      }
      if (noticeFor>0 && (noticeFor-=dt)<=0) ui.notice.hidden=true;
      if (radioFor>0 && (radioFor-=dt)<=0) ui.radio.hidden=true;
      if (scannerCooldown>0) scannerCooldown-=dt;
    }
    moveTraffic(dt);
    movePedestrians(dt);
    updatePuffs(dt);
  }

  function drawFrame(dt) {
    waterTime+=dt;
    if (waterTime>=.08) {world.moveWater(clock);waterTime=0;}
    for (const car of [...cars,...traffic,...police,rival,courier]) if (car.group.visible) drawCar(car,night,clock);
    for (const [i,beam] of beacons.entries()) {
      beam.visible=active && Boolean(targets[i]);
      if (!beam.visible) continue;
      const {at}=targets[i];
      beam.position.set(at[0],0,at[1]);
      beam.children[1].position.y=3.75+Math.sin(clock*3+i)*.37;
      beam.children[1].rotation.y=clock*1.35;
    }
    const entity=inCar||player;
    if (active && !inCar) player.group.position.y=player.z>54 && Math.abs(player.x-67)<2.65 ? .31 : 0;
    const desired=active
      ? new T.Vector3(entity.x+(inCar ? Math.sin(inCar.heading)*inCar.speed*.22 : 0),0,
        entity.z+(inCar ? Math.cos(inCar.heading)*inCar.speed*.22 : 0))
      : new T.Vector3(42+Math.sin(clock*.14)*2.1,0,37+Math.sin(clock*.12)*1.15);
    const factor=1-Math.exp(-dt*(active ? 6.5 : 1.6));
    cameraTarget.lerp(desired,factor);
    const desiredZoom=active ? inCar ? 1/(1+Math.abs(inCar.speed)*.0075) : 1.12 : .85;
    cameraZoom+=(desiredZoom-cameraZoom)*factor;
    camera.zoom=cameraZoom;
    camera.updateProjectionMatrix();
    shake=Math.max(0,shake-dt*2);
    camera.position.copy(cameraTarget).add(cameraOffset);
    if (shake) camera.position.addScaledVector(screenRight,Math.sin(clock*88)*shake);
    camera.lookAt(cameraTarget);
    if (active) {
      occAt-=dt; hudAt-=dt; mapTime-=dt;
      if (occAt<=0) {updateOcclusion(entity,camera.position);occAt=.05;}
      if (hudAt<=0) {updateHud();hudAt=.055;}
      if (mapTime<=0) {updateRoute();drawMap();mapTime=.085;}
    }
    audio.update(mode==='playing',Boolean(inCar),inCar?.speed??0,night);
  }

}

function changeText(node,text) { if (node.textContent !== text) node.textContent=text; }

function carTouches(car,x,z,pad) {
  const fx=Math.sin(car.heading),fz=Math.cos(car.heading);
  const dx=x-car.x,dz=z-car.z;
  return Math.abs(dx*fx+dz*fz)<car.stats.length/2+pad && Math.abs(dx*fz-dz*fx)<car.stats.width/2+pad;
}
function vehicleHitsWorld(car,x,z,heading) {
  const reach=car.stats.length*.26;
  const fx=Math.sin(heading)*reach,fz=Math.cos(heading)*reach;
  const r=car.stats.width*.53;
  return collides(x+fx,z+fz,r) || collides(x-fx,z-fz,r);
}
function vehiclesTouch(car,x,z,heading,other) {
  const reach=car.stats.length*.27;
  const fx=Math.sin(heading)*reach,fz=Math.cos(heading)*reach;
  const pad=car.stats.width*.36;
  return carTouches(other,x+fx,z+fz,pad)||carTouches(other,x-fx,z-fz,pad);
}

function makeBeacon(scene) {
  const group=new T.Group();
  const ring=new T.Mesh(new T.RingGeometry(3.42,3.77,28).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:'#d9f68c',transparent:true,opacity:.9,depthWrite:false}));
  ring.position.y=.08;
  const diamond=new T.Mesh(new T.OctahedronGeometry(.46),
    new T.MeshBasicMaterial({color:'#ddff8b',depthTest:false}));
  diamond.position.y=3.7; diamond.scale.y=1.36; diamond.renderOrder=5;
  const center=groundGlow('#caff7d',0,0,9,.31);
  group.add(ring,diamond,center); scene.add(group);
  return group;
}
