import * as T from 'three';
import { bakeParts } from './geometry.js';

export const limits = { left: -81, right: 83, top: -70, bottom: 54 };
const avenues = [
  { x: -60, w: 9 }, { x: -17, w: 10 }, { x: 32, w: 9 }, { x: 67, w: 10 },
];
const crossStreets = [
  { z: -57, w: 9 }, { z: -19, w: 10 }, { z: 19, w: 9 }, { z: 46, w: 11 },
];
export const roads = [
  ...avenues.map(({ x, w }) => ({ x, z: -5.5, w, d: 112.5 })),
  ...crossStreets.map(({ z, w }) => ({ x: 1, z, w: 160, d: w })),
  { x: 8, z: 0, w: 5.6, d: 38 },
];
export const places = {
  garage: [-46, -23.4],
  hatch: [-38, -23.1],
};

const gridX = [-60, -17, 8, 32, 67];
const gridZ = crossStreets.map(({ z }) => z);
export const junctions = gridZ.flatMap(z => gridX
  .filter(x => x !== 8 || z === -19 || z === 19)
  .map(x => ({ x, z, neighbors: [] })));
for (const node of junctions) {
  const row = junctions.filter(next => next.z === node.z);
  const column = junctions.filter(next => next.x === node.x);
  for (const line of [row, column]) {
    const index = line.indexOf(node);
    node.neighbors.push(...[line[index - 1], line[index + 1]].filter(Boolean));
  }
}

const bounds = [];
const occluders = [];
const windows = [];
const lamps = [];
const waterLines = [];
const mats = new Map();
const boxGeometry = new T.BoxGeometry();
const discGeometry = new T.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
const trunkGeometry = new T.CylinderGeometry(0.78, 1, 1, 7);
const bushGeometry = new T.IcosahedronGeometry(1, 1);
const roofGeometry = new T.BufferGeometry();
roofGeometry.setAttribute('position', new T.Float32BufferAttribute([
  -.5,0,.5,  .5,0,.5,  .5,1,0,   -.5,0,.5, .5,1,0, -.5,1,0,
   .5,0,-.5,-.5,0,-.5,-.5,1,0,   .5,0,-.5,-.5,1,0, .5,1,0,
   .5,0,.5,  .5,0,-.5, .5,1,0,  -.5,0,-.5,-.5,0,.5,-.5,1,0,
], 3));
roofGeometry.computeVertexNormals();

let seed = 8247;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function pick(items) { return items[Math.floor(random() * items.length)]; }

function material(color) {
  if (!mats.has(color)) mats.set(color, new T.MeshLambertMaterial({ color, flatShading: true }));
  return mats.get(color);
}

function batches(root, fadeable = false) {
  const shadowParts = [];
  const terrainParts = [];
  const dummy = new T.Object3D();
  function add(geometry, color, x, y, z, w, h, d, rotation = 0, shadow = true) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, rotation, 0);
    dummy.updateMatrix();
    const parts = shadow ? shadowParts : terrainParts;
    parts.push({geometry,color,matrix:dummy.matrix.clone()});
  }
  return {
    box: (...args) => add(boxGeometry, ...args),
    add,
    finish() {
      const surfaces = [];
      for (const [parts, castShadow] of [[shadowParts,true],[terrainParts,false]]) {
        if (!parts.length) continue;
        const mesh = bakeParts(parts,{castShadow});
        root.add(mesh);
        if (fadeable) surfaces.push(mesh.material);
      }
      return surfaces;
    },
  };
}

function sign(root, label, x, y, z, width, height, color, text = '#fff1cc') {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#283343'; ctx.fillRect(0, 0, 160, 32);
  ctx.fillStyle = color; ctx.fillRect(2, 2, 156, 28);
  ctx.font = 'bold 19px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = text; ctx.fillText(label, 80, 17, 148);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = map.minFilter = T.NearestFilter;
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map }));
  mesh.position.set(x, y, z);
  root.add(mesh);
}

function obstacle(x, z, w, d, h) {
  const area = { x, z, w, d, h };
  bounds.push(area);
  return area;
}

function house(root, x, z, w, d, color, roof, label) {
  const shell = new T.Group();
  root.add(shell);
  const batch = batches(shell, true);
  const h = label ? 4.7 : 3.9 + random() * .9;
  const lip = z + d / 2;
  const eave = h + .4;
  batch.box('#a5987b', x, .16, z, w + .8, .32, d + .9);
  batch.box(color, x, h / 2, z, w, h, d);
  batch.box('#e4c5a7', x, .55, z, w + .12, .3, d + .12);
  batch.add(roofGeometry, roof, x, eave, z, w + .85, 1.7, d + .9);
  const roofTrim = '#' + new T.Color(roof).multiplyScalar(.82).getHexString();
  batch.box(roofTrim, x, eave + 1.71, z, w + .96, .14, .24, 0, false);
  for (let i = 1; i < 9; i++) {
    const offset = i * (d + .9) / 18;
    const y = eave + 1.7 * (1 - i / 9);
    for (const side of [-1, 1]) batch.box(roofTrim, x, y + .023, z + offset * side, w + .85, .032, .045, 0, false);
  }
  batch.box(roof, x, h + .27, z, w + .9, .36, d + .92);
  batch.box('#d2a384', x, h + .02, z, w + .7, .16, d + .73);
  batch.box('#473e49', x + w * .23, eave + .74, z - .9, .65, 1.35, .66);
  batch.box('#775b53', x + w * .23, eave + 1.4, z - .9, .82, .2, .81);
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const wx = x + i * w / 5;
    batch.box('#f1d5a6', wx, 2.34, lip + .025, 1.26, 1.52, .17);
    batch.box('#304e58', wx, 2.34, lip + .13, .98, 1.18, .09);
    batch.box('#88a099', wx, 2.66, lip + .18, .84, .17, .07);
    batch.box('#e6c69a', wx, 1.55, lip + .16, 1.45, .12, .27);
    if (i === -1 || i === 2) windows.push([wx, 2.34, lip + .19]);
  }
  for (const dz of [-d * .24, d * .24]) {
    batch.box('#f1d5a6', x - w / 2 - .08, 2.3, z + dz, .21, 1.46, 1.35);
    batch.box('#3a5862', x - w / 2 - .2, 2.3, z + dz, .12, 1.17, 1.07);
  }
  batch.box('#d8b99e', x, .14, lip + .65, 2.5, .25, 1.3);
  batch.box(label ? '#2a5655' : '#744d47', x, 1.31, lip + .12, label ? 2.3 : 1.12, 2.4, .3);
  if (label) {
    for (let i = 0; i < Math.floor(w / 1.05); i++) {
      batch.box(i % 2 ? '#f6dcb2' : roof, x - w / 2 + .55 + i * 1.05, 3.34, lip + .8, 1.05, .21, 1.65);
    }
    sign(shell, label, x, 4.05, lip + .43, Math.min(w - 1, 9.6), 1.25, label === 'MIRA MOTOR WORKS' ? '#1c6e62' : '#a44836');
  }
  const area = obstacle(x, z, w, d, eave + 1.7);
  occluders.push({ ...area, materials: batch.finish() });
}

function palm(root, x, z, height, shade, forceStatic) {
  const part = forceStatic ?? batches(root, true);
  const bend = .8;
  for (let i = 0; i < 7; i++) {
    const t = (i + .5) / 7;
    part.add(trunkGeometry, i % 2 ? '#86614c' : '#aa7e53', x + bend * t * t, height * t, z, .29 - t * .1, height / 7 + .03, .27 - t * .09);
  }
  const colors = [shade, '#396744', '#69994c', '#83ac57'];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + .14;
    const length = 2.4 + random();
    for (let j = 0; j < 5; j++) {
      const t = (j + .25) / 5;
      part.box(colors[(i + (j === 4 ? 1 : 0)) % colors.length],
        x + bend + Math.sin(a) * length * t, height + Math.sin(t * Math.PI) * .46 - t * t * .95,
        z + Math.cos(a) * length * t, (1 - t) * 1.08 + .13, .16, length / 4.7, a);
    }
  }
  part.add(bushGeometry, '#5b7540', x + bend, height + .18, z, .65, .5, .6);
  obstacle(x, z, .67, .67, height);
  if (!forceStatic) occluders.push({ x, z, w: 3.4, d: 3.4, h: height + .4, materials: part.finish() });
}

function tree(batch, x, z, size) {
  batch.add(trunkGeometry, '#745440', x, size * .42, z, size * .21, size * .84, size * .2);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.91;
    batch.add(bushGeometry, pick(['#527c48', '#719657', '#8fa45c', '#496d47']), x + Math.cos(a) * size * .48,
      size * (1.14 + random() * .16), z + Math.sin(a) * size * .43, size * .74, size * (.54 + random() * .16), size * .69);
  }
  obstacle(x, z, size * .45, size * .45, size * 1.6);
}

function streetlight(batch, x, z, direction = 1) {
  batch.box('#333e51', x, 2.48, z, .17, 4.96, .18);
  batch.box('#43536a', x, .25, z, .36, .5, .35);
  batch.box('#333e51', x, 4.88, z + .62 * direction, .13, .14, 1.22);
  batch.box('#485465', x, 4.82, z + 1.25 * direction, .43, .21, .7);
  lamps.push([x, 4.69, z + 1.25 * direction]);
}

function crate(batch, x, z, color, size = .8) {
  batch.box(color, x, size * .55, z, size, size * 1.1, size);
  batch.box('#d1a273', x, size * 1.05, z, size * 1.06, .1, size * 1.06);
  batch.box('#8e654c', x, size * .37, z + size * .51, size * .9, .09, .03);
  obstacle(x, z, size, size, size * 1.1);
}

function streetDetails(batch, root) {
  for (const [x,z] of [[-55,-25.1],[-21.8,-13.6],[3,24.7],[24.8,24.6],[46,39.7],[59.5,54.75],[74,55.3]]) {
    batch.box('#886650',x,.61,z,2,.13,.48);
    batch.box('#a8795a',x,.97,z+.22,2,.44,.12);
    for (const side of [-1,1]) batch.box('#4e5660',x+side*.71,.3,z,.16,.6,.47);
  }
  const wires=[[-77,-26],[-54,-26],[-23,-26],[1,-26],[27,-26],[51,-26],[75,-26]];
  for (const [i,[x,z]] of wires.entries()) {
    batch.box('#7d5a4d',x,3.25,z,.23,6.5,.23);
    batch.box('#59494c',x,6.22,z,.25,.19,1.58);
    for (const side of [-1,1]) batch.box('#bf9c7a',x,6.37,z+side*.65,.20,.15,.15);
    if (i===0) continue;
    const [px,pz]=wires[i-1];
    for (const side of [-1,1]) {
      batch.box('#413948',(x+px)/2,6.45,(z+pz)/2+side*.65,Math.hypot(x-px,z-pz),.058,.058,0,false);
    }
  }
  for (const [x,z,tint] of [[15.1,12.4,'#e49254'],[25.9,17.1,'#61a896'],[37.5,51.2,'#a45652']]) {
    batch.box('#b28a66',x,.83,z,2.35,.14,1.25);
    batch.box('#70544c',x,.42,z,2.12,.81,.94);
    for (const dx of [-1,1]) for (const dz of [-.55,.55]) {
      batch.box('#5c6156',x+dx,1.47,z+dz,.096,2.9,.096);
    }
    for (let i=0;i<6;i++) batch.box(i%2 ? '#fff1c9' : tint,x-1.14+i*.45,2.87,z,.45,.13,1.52);
    for (let i=0;i<4;i++) batch.box(i%2 ? '#c69a64' : '#7b9e90',x-.81+i*.53,.98,z,.37,.16,.59);
  }
  for (const [x,z] of [[61.5,-25.4],[72.5,-24.7],[62.1,-13.6],[72.1,-12.5]]) {
    batch.box('#80533f',x,.082,z,.73,.16,.73);
    batch.add(trunkGeometry,'#e18454',x,.42,z,.25,.68,.25);
    batch.add(trunkGeometry,'#f0d1a6',x,.54,z,.23,.10,.23);
  }
  sign(root,'PORT PATROL',60.8,2.83,-23.9,4.1,1.02,'#784b59');
  batch.box('#594856',60.8,1.39,-24,.16,2.8,.24);
  sign(root,'SEAWALL',38.8,2.36,51.2,4.2,.88,'#3b6d67');
  batch.box('#765749',38.8,1.13,51.1,.18,2.24,.2);
}

function markings(batch) {
  for (const { x, w } of avenues) {
    for (let z = -65; z < 51; z += 4) {
      if (crossStreets.some(c => Math.abs(c.z - z) < c.w / 2 + 2)) continue;
      batch.box('#edd28e', x, .039, z, .15, .008, 1.8, 0, false);
      for (const side of [-1, 1]) batch.box('#c7c6ac', x + (w / 2 - .4) * side, .039, z, .08, .008, 4, 0, false);
    }
  }
  for (const { z, w } of crossStreets) {
    const crossings = z === -19 || z === 19 ? [...avenues, { x: 8, w: 5.6 }] : avenues;
    for (let x = -77; x < 81; x += 4) {
      if (crossings.some(a => Math.abs(a.x - x) < a.w / 2 + 2)) continue;
      batch.box('#efd08b', x, .039, z, 1.95, .008, .15, 0, false);
      for (const side of [-1, 1]) batch.box('#cccaad', x, .039, z + (w / 2 - .4) * side, 4, .008, .08, 0, false);
    }
  }
  for (const [x, z] of [[-17, 38.4], [32, 38.4], [67, 38.4], [8, 14]]) {
    for (let i = -3; i <= 3; i++) {
      batch.box('#e2d9bc', x + i * .69, .040, z, .42, .008, 1.7, 0, false);
    }
  }
}

export function createWorld(scene) {
  const root = new T.Group();
  scene.add(root);
  const batch = batches(root);
  batch.box('#8aab62', 0, -.21, -8, 206, .4, 127, 0, false);
  batch.box('#dac18d', 1, -.205, 55.5, 204, .40, 11, 0, false);
  batch.box('#e9d09c', 1, -.202, 60.15, 204, .40, 3.8, 0, false);
  batch.box('#b0bd99', 0, -.22, 62.3, 219, .38, 2.3, 0, false);
  batch.box('#52b3a5', 0, -.34, 67, 245, .45, 12, 0, false);
  batch.box('#319c9c', 0, -.34, 80, 284, .45, 14, 0, false);
  batch.box('#278b94', 0, -.34, 145, 400, .45, 115, 0, false);
  for (const { x, z, w, d } of roads) batch.box('#b9b095', x, -.065, z, w + 2.15, .16, d + 2.05, 0, false);
  for (const { x, z, w, d } of roads) batch.box('#606577', x, -.020, z, w, .10, d, 0, false);
  markings(batch);
  streetDetails(batch, root);
  const buildings = [
    [-72,-32,10,13,'#d0a28b','#975f56'], [-43,-33,17,10,'#d6b578','#486a62','MIRA MOTOR WORKS'],
    [-27,-44,10,13,'#cb9e87','#ac6650'], [-49,-48,13,8,'#d0b79b','#596b81'],
    [3,-36,15,13,'#f0ce99','#a45845','THE BLUE KETTLE'], [22,-48,11,10,'#c0a7af','#6f6375'],
    [48,-34,13,11,'#bcbd9a','#936650'], [58,-48,9,9,'#d3a49b','#786471'],
    [-73,2,10,13,'#c4b694','#828565'], [-48,0,14,12,'#d9b29b','#ab6855'],
    [-28,6,10,11,'#e3c197','#a97253'], [-5,-4,11,10,'#cbc4a0','#627e6f'],
    [20,10,14,10,'#dfbb98','#a7604e','MIRAVEL FISH MARKET'], [20,-7,11,9,'#ccb1a2','#806679'],
    [45,-5,11,10,'#c9b091','#a26d4c'], [56,7,12,9,'#bfd0a6','#728477'],
    [-70,33,12,7,'#cea57d','#678388','ICE HOUSE'], [-44,32,14,8,'#d4aba5','#a65f50'],
    [-29,33,10,9,'#e5c999','#b57555'], [-1,32,14,10,'#e0c499','#69897e'],
    [18,30,14,7,'#c9a797','#a66d58'], [46,33,13,10,'#e7bc86','#986651','SURF SUPPLY'],
    [58,29,9,8,'#c7b7ad','#787c8e'], [76,0,8,11,'#d4b18e','#9a6b55'],
    [76,-36,9,13,'#c4bdab','#67807a'], [77,33,8,10,'#d2aa85','#ac6e57'],
  ];
  for (const building of buildings) house(root, ...building);

  batch.box('#a8a899', -43, .018, -23.9, 17.4, .05, 6.5, 0, false);
  batch.box('#b8b497', 19, .015, 16.0, 16, .035, 4.2, 0, false);
  batch.box('#a19784', 73.5, .015, 52.0, 16, .033, 4, 0, false);
  for (let i = 0; i < 29; i++) {
    const z = 54 + i * .76;
    batch.box(i % 3 ? '#a47855' : '#b58960', 67, .22, z, 5.55, .29, .73);
    if (i % 5 === 0) for (const x of [64.65, 69.35]) batch.box('#765849', x, .61, z, .32, 1.23, .34);
  }
  batch.box('#a78367', 67, .24, 76.1, 12, .32, 3.65);
  for (let i = 0; i < 5; i++) {
    const x = 51 + i * 7.1;
    const z = 73.8 + (i % 2) * 7.5;
    if (i === 2) continue;
    batch.box('#5f615e', x, -.11, z, 2.1, .48, 5.1, i * .25);
    batch.box(pick(['#f1d59a','#d88061','#e9c7a0']), x, .17, z, 1.74, .32, 4.6, i * .25);
    batch.box('#526773', x, .405, z -.22, 1.25, .35, 1.19, i * .25);
  }
  sign(root, 'FERRY / JETTY', 72, 2.3, 54.8, 5.1, 1.05, '#30665e');
  batch.box('#574e49', 72, 1.1, 54.7, .19, 2.2, .24);
  for (const [x,z,h] of [[-73,52,5.2],[-47,54,6.3],[-30,53.5,5.8],[-9,54.7,6.1],[14,53.3,6.9],[29,55.1,6.8],
    [45,53,6.3],[55,55.8,6.75],[76,55.4,5.7],[-53,-25,5.3],[-27,-13,5],[-50,12,5.3],[1,11,5.3],
    [12,25.2,5.1],[39,25,5.5],[59,-12.1,4.8],[72,-10,5.4],[-3,-26,4.9]]) {
    palm(root, x, z, h, '#315e48');
  }
  for (const [x, z, s] of [[-77,-48,2.4],[-51,-39,2.9],[-23,-30,2.7],[-8,-49,2.9],[23,-29,2.5],
    [40,-48,2.7],[59,-33,2.4],[75,-49,2.5],[-71,-13,2.6],[-67.1,6,2.6],[-38,11,2.45],
    [-24,-5,2.4],[-30,-8,2.1],[26,-13,2.4],[43,8,2.7],[61,13,2.65],[74,12,2.35],
    [-52,37,2.5],[-36,38,2.65],[-24,26,2.2],[-7,38.7,2.45],[22,37.5,2.5],[38,38,2.9],[59,39,2.5],[77,24,2.8]]) tree(batch, x, z, s);
  for (const [x,z,d] of [[-69,-24,1],[-37,-13,-1],[-7,-25,1],[17,-14,-1],[50,-25,1],[76,-14,-1],
    [-66,24,-1],[-34,25,-1],[-5,24,-1],[22,24,-1],[48,25,-1],[73,24,-1],
    [-66,52,-1],[-38,52,-1],[-10,52,-1],[17,52,-1],[42,52,-1],[61,52,-1],[79,52,-1],
    [-43,-51,-1],[15,-51,-1],[48,-51,-1]]) streetlight(batch, x, z, d);

  for (let i = 0; i < 640; i++) {
    const x = random() * 190 - 93;
    const z = random() * 129 - 68;
    const onRoad = roadAt(x, z, .7);
    const sand = z > 52;
    const shade = onRoad ? pick(['#696c78', '#585e6b', '#777981']) : sand ? pick(['#ceae78','#e2c38a']) : pick(['#8c9961','#a9ad77','#778859']);
    batch.box(shade, x, onRoad ? .036 : .018, z, .04 + random() * .28, .006, .035 + random() * .15, 0, false);
  }
  for (let i = 0; i < 120; i++) {
    const x = random() * 173 - 85;
    const z = random() * 115 - 65;
    if (roadAt(x, z, 2.3) || collides(x, z, 1.2)) continue;
    batch.add(bushGeometry, pick(['#819458','#899851','#678451','#758e54']), x,.28,z,.40 + random()*.5,.23 + random()*.3,.43);
  }
  for (const [x, z] of [[-50,-25.6],[-51,-24.7],[-69,27.3],[-71,27.4],[12,10.4],[12,11.4],[26,4.2],[74,52.5],[75,53],[-.4,26]]) {
    crate(batch, x, z, pick(['#bd875e','#a97554','#7b9b89']));
  }
  for (const [x,z] of [[-23,-25], [24.3,-30], [55,13], [-71,35], [15,39.4], [56,39.4]]) {
    for (let i = 0; i < 8; i++) {
      batch.box('#ad9274', x + i * .53, .53, z, .38, 1.04, .14);
      if (i % 3 === 0) batch.box('#8b745f', x + i * .53, .58, z, .19, 1.16, .23);
    }
    batch.box('#94795f', x + 1.85, .65, z - .048, 4.15, .09, .18);
    obstacle(x + 1.85, z, 4.1, .24, 1.05);
  }
  const waves = new T.InstancedMesh(boxGeometry,material('#ffffff'),68);
  waves.instanceMatrix.setUsage(T.DynamicDrawUsage);
  waves.frustumCulled = false;
  root.add(waves);
  const ripple = new T.Object3D();
  for (let i = 0; i < waves.count; i++) {
    const x = random() * 218 - 109;
    const z = 62.15 + random() * 55;
    const w = .5 + random() * 2;
    const d = .055 + random() * .14;
    waves.setColorAt(i,new T.Color(i % 4 ? '#70ada0' : '#b8c6a1'));
    waterLines.push({x,z,w,d,offset:random()*6.3});
  }
  function moveWater(clock) {
    waterLines.forEach(({x,z,w,d,offset},i) => {
      ripple.position.set(x+Math.sin(clock*.48+offset)*1.15,-.065,z+Math.sin(clock*.34+offset)*.23);
      ripple.scale.set(w,.006,d);
      ripple.updateMatrix();
      waves.setMatrixAt(i,ripple.matrix);
    });
    waves.instanceMatrix.needsUpdate = true;
  }
  moveWater(0);
  batch.finish();
  return { windows, lamps, moveWater };
}

export function roadAt(x, z, margin = 0) {
  return roads.some(r => Math.abs(x - r.x) < r.w / 2 + margin && Math.abs(z - r.z) < r.d / 2 + margin);
}

export function collides(x, z, radius = 0.7) {
  if (x - radius < limits.left || x + radius > limits.right || z - radius < limits.top || z + radius > limits.bottom + 1) return true;
  return hitsObstacle(x,z,radius);
}

export function footBlocked(x,z,radius=.48) {
  if (z<=limits.bottom) return collides(x,z,radius);
  const beach=x-radius>=limits.left && x+radius<=limits.right && z+radius<=60;
  const pier=Math.abs(x-67)+radius<=2.77 && z+radius<=77.5;
  const landing=Math.abs(x-67)+radius<=5.9 && z-radius>=74.28 && z+radius<=77.9;
  return !(beach || pier || landing) || hitsObstacle(x,z,radius);
}

function hitsObstacle(x,z,radius) {
  return bounds.some(b => {
    const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2);
    const dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
    return dx * dx + dz * dz < radius * radius;
  });
}

export function sightBlocked(x, z, tx, tz) {
  const steps = Math.max(2, Math.ceil(Math.hypot(tx - x, tz - z) / 2));
  for (let i = 1; i < steps; i++) {
    const a = i / steps;
    const px = x + (tx - x) * a;
    const pz = z + (tz - z) * a;
    if (bounds.some(b => b.h > 2 && b.w > 3 && Math.abs(px - b.x) < b.w / 2 && Math.abs(pz - b.z) < b.d / 2)) return true;
  }
  return false;
}

export function updateOcclusion(target, camera) {
  const dx = camera.x - target.x;
  const dz = camera.z - target.z;
  const dy = camera.y - 1.3;
  for (const b of occluders) {
    let covered = false;
    for (let h = 2; h < b.h; h += 1.1) {
      if (Math.abs(target.x + dx * h / dy - b.x) < b.w / 2 + .15
        && Math.abs(target.z + dz * h / dy - b.z) < b.d / 2 + .15) covered = true;
    }
    for (const surface of b.materials) {
      if (surface.transparent === covered) continue;
      surface.transparent = covered;
      surface.opacity = covered ? .34 : 1;
      surface.depthWrite = !covered;
      surface.needsUpdate = true;
    }
  }
}

export function createMinimap(canvas) {
  const backdrop = document.createElement('canvas');
  backdrop.width = canvas.width; backdrop.height = canvas.height;
  const ctx = backdrop.getContext('2d');
  const p = (x, z) => [(x + 87) * canvas.width / 175, (z + 73) * canvas.height / 153];
  function rect(x, z, w, d, color) {
    const [left, top] = p(x - w / 2, z - d / 2);
    const [right, bottom] = p(x + w / 2, z + d / 2);
    ctx.fillStyle = color; ctx.fillRect(left, top, right - left, bottom - top);
  }
  rect(0, -8, 210, 132, '#688066');
  rect(0, 72, 210, 40, '#357477');
  rect(0, 57, 210, 12, '#b7a375');
  roads.forEach(({x,z,w,d}) => rect(x,z,w,d,'#3f5256'));
  bounds.filter(b => b.w > 4).forEach(({x,z,w,d}) => rect(x,z,w,d,'#ab877d'));
  rect(67,65,6,23,'#bc986a');
  return { backdrop, p };
}
