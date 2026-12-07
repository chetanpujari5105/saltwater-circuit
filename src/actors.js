import * as T from 'three';
import { junctions } from './world.js';
import { bakeParts } from './geometry.js';

const box = new T.BoxGeometry();
const wheel = new T.CylinderGeometry(.42, .42, .26, 9).rotateZ(Math.PI / 2);
const flat = new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
const materials = new Map();

function paint(color, unlit = false) {
  const key = color + '|' + unlit;
  if (!materials.has(key)) {
    const Shader = unlit ? T.MeshBasicMaterial : T.MeshLambertMaterial;
    materials.set(key, new Shader({ color }));
  }
  return materials.get(key);
}
function part(root, color, x, y, z, w, h, d, geometry = box, unlit = false) {
  const mesh = new T.Mesh(geometry, paint(color, unlit));
  mesh.position.set(x,y,z); mesh.scale.set(w,h,d);
  mesh.castShadow = !unlit;
  mesh.receiveShadow = !unlit;
  root.add(mesh);
  return mesh;
}
function texture(canvas) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = map.minFilter = T.NearestFilter;
  return map;
}
const makeShadow = (root, w, d) => {
  const spot = new T.Mesh(flat, new T.MeshBasicMaterial({color:'#232936',opacity:.22,transparent:true,depthWrite:false}));
  spot.scale.set(w,1,d); spot.position.y = .046; root.add(spot);
};
function makeBeam() {
  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const falloff = ctx.createRadialGradient(32, 12, 9, 32, 15, 75);
  falloff.addColorStop(0, 'rgba(255,231,164,.48)'); falloff.addColorStop(.46, 'rgba(255,219,153,.27)'); falloff.addColorStop(1, 'rgba(255,216,142,0)');
  ctx.fillStyle = falloff; ctx.beginPath(); ctx.moveTo(29,2); ctx.lineTo(35,2); ctx.lineTo(64,80); ctx.lineTo(0,80); ctx.closePath(); ctx.fill();
  return texture(canvas);
}
let beamMap;
let glowMap;
function glowTexture() {
  if (glowMap) return glowMap;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gradient = g.createRadialGradient(32,32,0,32,32,30);
  gradient.addColorStop(0,'rgba(255,255,255,.78)');
  gradient.addColorStop(.35,'rgba(255,255,255,.40)');
  gradient.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle = gradient; g.fillRect(0,0,64,64);
  glowMap = texture(c);
  return glowMap;
}
export function groundGlow(color, x, z, size, opacity) {
  const mesh = new T.Mesh(new T.PlaneGeometry(size,size).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({ map:glowTexture(), color, transparent:true, opacity, depthWrite:false, blending:T.AdditiveBlending }));
  mesh.position.set(x,.071,z);
  return mesh;
}

export const vehicleTypes = {
  hatch: { name:'KITE HATCH', length:4.25, width:2.10, acceleration:17, max:25, steer:2.85, roof:1.18 },
  pickup: { name:'TIDE PICKUP', length:4.85, width:2.23, acceleration:15, max:23.5, steer:2.63, roof:1.37 },
  van: { name:'CARGO VAN', length:4.9, width:2.26, acceleration:13, max:20, steer:2.33, roof:1.84 },
  coupe: { name:'REEF COUPÉ', length:4.55, width:2.16, acceleration:18, max:26.5, steer:2.64, roof:1.05 },
  patrol: { name:'PORT PATROL', length:4.65, width:2.18, acceleration:12, max:19, steer:2.5, roof:1.20 },
};

export function makeCar(scene, kind, color, x, z, heading) {
  const stats = vehicleTypes[kind];
  const { length:l, width:w, roof } = stats;
  const group = new T.Group(); scene.add(group);
  const dark = new T.Color(color).multiplyScalar(.62).getStyle();
  makeShadow(group, w * .66, l * .58);
  part(group,'#303845',0,.51,0,w*1.02,.42,l*.96);
  part(group,color,0,.77,.03,w,.62,l*.94);
  part(group,dark,0,.51,-.05,w*1.025,.14,l*.8);
  part(group,color,0,1.00,l*.30,w*.97,.18,l*.3);
  part(group,'#374954',0,roof+.04,-l*.09,w*.89,.45,l*(kind === 'van' ? .69 : .48));
  part(group,kind === 'patrol' ? '#d5d6c6' : color,0,roof+.31,kind === 'van' ? -l*.16 : -l*.11,w*.91,.13,l*(kind === 'van' ? .65 : .41));
  part(group,'#678387',0,roof+.05,l*.164,w*.78,.19,.1);
  part(group,'#78918d',0,roof+.12,l*.155,w*.72,.062,.10);
  part(group,'#414d58',0,.58,l*.48,w*.88,.14,.11);
  part(group,'#adabb0',0,.47,l*.50,w*.93,.13,.13);
  part(group,'#adabb0',0,.47,-l*.50,w*.93,.13,.13);
  for (const side of [-1,1]) {
    for (const end of [-1,1]) {
      const tire = new T.Group(); tire.position.set(side*w*.50,.44,end*l*.288);
      part(tire,'#252937',0,0,0,1.12,1,1,wheel);
      part(tire,'#9c9ea2',side*.14,0,0,.19,.55,.55,wheel);
      group.add(tire);
    }
    part(group,color,side*w*.469,roof+.02,-l*.055,.12,.44,.11);
    part(group,color,side*w*.535,roof-.08,l*.12,.20,.13,.26);
    part(group,'#fff0b0',side*w*.355,.80,l*.472,.37,.15,.11,box,true);
    part(group,'#d75b53',side*w*.367,.77,-l*.474,.32,.15,.11,box,true);
  }
  if (kind === 'pickup') {
    part(group,dark,0,1.08,-l*.326,w*.78,.13,l*.26);
    for (const side of [-1,1]) part(group,color,side*w*.449,1.16,-l*.325,.18,.28,l*.275);
  } else if (kind === 'van') {
    part(group,color,0,roof-.18,-l*.292,w*.91,.56,l*.37);
    part(group,'#ccdec7',0,roof-.39,-l*.48,w*.70,.37,.095);
  } else if (kind === 'patrol') {
    part(group,'#d8d9cb',0,.83,l*.29,w*.93,.19,l*.30);
  } else if (kind === 'coupe') {
    part(group,'#ffe4ad',-.16,1.097,l*.296,.20,.021,l*.3);
    part(group,'#ffe4ad',-.16,roof+.386,-l*.11,.20,.02,l*.405);
    part(group,dark,0,.96,-l*.464,w*.89,.16,.28);
    part(group,'#333746',0,.35,l*.51,w*.82,.10,.15);
  }
  group.updateMatrixWorld(true);
  const opaque = [];
  const emissive = [];
  for (const child of [...group.children]) {
    if (child.isMesh && child.material.transparent) continue;
    child.traverse(mesh => {
      if (!mesh.isMesh) return;
      const parts = mesh.material.isMeshBasicMaterial ? emissive : opaque;
      parts.push({geometry:mesh.geometry,matrix:mesh.matrixWorld,color:mesh.material.color});
    });
    group.remove(child);
  }
  group.add(bakeParts(opaque),bakeParts(emissive,{unlit:true,receiveShadow:false}));
  beamMap ??= makeBeam();
  const lights = new T.Group(); group.add(lights);
  for (const side of [-1,1]) {
    const beam = new T.Mesh(new T.PlaneGeometry(6.9,12).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({map:beamMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    beam.position.set(side*.60,.052,l*.49+5.35);
    lights.add(beam);
    lights.add(groundGlow('#f66853',side*.60,-l*.55,2.8,.25));
  }
  lights.visible = false;
  const siren = [];
  if (kind === 'patrol') {
    part(group,'#495461',0,roof+.42,-l*.085,1.35,.14,.31);
    for (const side of [-1,1]) {
      const tint = side < 0 ? '#ff4858' : '#6a9dff';
      const bar = part(group,tint,side*.34,roof+.515,-l*.085,.58,.13,.27,box,true);
      const glow = groundGlow(tint,side*1.8,0,8,.55);
      group.add(glow); siren.push({bar,glow});
    }
  }
  const car = { kind, stats, group, lights, siren, x, z, heading, travelAngle:heading, steering:0, speed:0, condition:100 };
  drawCar(car, false, 0);
  return car;
}

export function drawCar(car, night, clock) {
  car.group.position.set(car.x,0,car.z);
  car.group.rotation.y = car.heading;
  car.lights.visible = night;
  car.siren.forEach(({bar, glow}, index) => {
    const flash = Math.floor(clock * 8) % 2 === index;
    bar.visible = flash;
    glow.visible = flash && night;
  });
}

function frameSprite(shirt, skin, hair, backwards, stride) {
  const canvas = document.createElement('canvas'); canvas.width = 16; canvas.height = 23;
  const c = canvas.getContext('2d');
  const draw = (color,x,y,w,h) => {c.fillStyle=color;c.fillRect(x,y,w,h);};
  const outline = '#302b36';
  const legA = stride === 1 ? 1 : 0, legB = stride === 2 ? 1 : 0;
  draw(outline,5,15-legA,4,7); draw(outline,9,15-legB,4,7);
  draw('#3f5269',6,15,2,5-legA); draw('#617784',9,15,2,5-legB);
  draw('#292b37',5,20-legA,4,2); draw('#292b37',9,20-legB,4,2);
  draw(outline,4,8,9,9); draw(outline,3,9+legA,11,6);
  draw(shirt,5,9,7,6); draw(shirt,4,10,8,4);
  draw(skin,4,13+legA,2,2); draw(skin,11,12+legB,2,2);
  draw('#fff0ba',7,10,3,1);
  draw(outline,5,1,7,8); draw(outline,4,3,9,4);
  draw(hair,6,2,5,2); draw(hair,5,3,7,2);
  draw(backwards ? hair : skin,5,5,7,2);
  draw(backwards ? hair : skin,6,7,5,1);
  if (!backwards) { draw('#593d42',6,5,1,1); draw('#593d42',10,5,1,1); draw('#e19875',8,7,2,1); }
  return texture(canvas);
}

export function makePerson(scene, { x, z, shirt, skin, hair, name, path, ambient }) {
  const group = new T.Group();
  scene.add(group);
  makeShadow(group,.80,.49);
  const frames = [false,true].map(back => [0,1,2].map(i => frameSprite(shirt,skin,hair,back,i)));
  const material = new T.SpriteMaterial({map:frames[0][0], depthWrite:false, alphaTest:.48});
  const sprite = new T.Sprite(material);
  sprite.scale.set(2.0,2.875,1);
  sprite.center.set(.5,.095);
  sprite.position.y=.12;
  group.add(sprite);
  group.position.set(x,0,z);
  return { x,z,group,sprite,frames,name,path,ambient,step:1,face:0,heading:0,wait:0 };
}

export function drawPerson(person, dx = 0, dz = 0, clock = 0, night = false) {
  person.group.position.set(person.x,0,person.z);
  const moving = Math.abs(dx) + Math.abs(dz) > .01;
  if (moving) {
    person.heading=Math.atan2(dx,dz);
    person.face = dz - dx * .80 < -.12 ? 1 : 0;
    if (Math.abs(dx + dz * .8) > .07) person.sprite.scale.x = (dx + dz * .8 < 0 ? -1 : 1) * 2;
  }
  const cycle = Math.floor(clock * 9) % 4;
  const frame = person.frames[person.face][moving ? [1,0,2,0][cycle] : 0];
  if (person.sprite.material.map !== frame) person.sprite.material.map = frame;
  person.sprite.material.color.set(night ? '#8d99c7' : '#fff3dc');
}

export const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const manhattan = (a,b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
export function nearestJunction(x,z) {
  const point = {x,z};
  return junctions.reduce((best, node) => manhattan(node,point) < manhattan(best,point) ? node : best);
}

export function roadPath(from, to) {
  const queue = [[from]];
  const seen = new Set([from]);
  for (let i = 0; i < queue.length; i++) {
    const path = queue[i];
    const node = path.at(-1);
    if (node === to) return path;
    for (const next of node.neighbors) {
      if (seen.has(next)) continue;
      seen.add(next); queue.push([...path,next]);
    }
  }
  return [from];
}

export function offsetLoop(points, lane) {
  return points.map(([x,z], i) => {
    const [px,pz] = points.at(i-1);
    const [nx,nz] = points[(i+1)%points.length];
    return [x + (Math.sign(z-pz)+Math.sign(nz-z))*lane, z - (Math.sign(x-px)+Math.sign(nx-x))*lane];
  });
}
