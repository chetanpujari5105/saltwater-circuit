import * as T from 'three';
import { junctions } from './world.js';
import { angleDelta, roadPath } from './actors.js';

const distance = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
const heading = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);
const edges = junctions.flatMap((a,i) => a.neighbors
  .filter(b=>junctions.indexOf(b)>i).map(b=>({a,b})));

export function roadPosition(x,z) {
  let closest, gap=Infinity;
  for (const edge of edges) {
    const {a,b}=edge;
    const dx=b.x-a.x,dz=b.z-a.z;
    const along=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
    const point={x:a.x+dx*along,z:a.z+dz*along};
    const distanceSquared=(point.x-x)**2+(point.z-z)**2;
    if (distanceSquared<gap) {
      closest={...point,edge};
      gap=distanceSquared;
    }
  }
  return closest;
}

export function routeTo(x,z,[tx,tz]) {
  const from=roadPosition(x,z), to=roadPosition(tx,tz);
  if (from.edge===to.edge) return compact([from,to]);
  const options=[from.edge.a,from.edge.b].flatMap(a=>[to.edge.a,to.edge.b].map(b=> {
    const path=compact([from,...roadPath(a,b),to]);
    return {path,length:path.reduce((length,point,i)=>length+(i ? distance(path[i-1],point) : 0),0)};
  }));
  return options.reduce((best,current)=>current.length<best.length ? current : best).path;
}

function compact(points) {
  return points.filter((point,i)=>i===0 || distance(point,points[i-1])>.08);
}

export function routeCue(route,entity,lookahead=[]) {
  const points=compact([...route,...lookahead]);
  if (points.length<2) return {icon:'◆',message:'Gate ahead'};
  const first=heading(points[0],points[1]);
  const turn=angleDelta(entity.heading,first);
  if (Math.abs(turn)>2.38) return {icon:'↶',message:'Turn around'};
  if (Math.abs(turn)>.85) return turn<0 ? {icon:'↱',message:'Turn right'} : {icon:'↰',message:'Turn left'};
  let approach=0;
  for (let i=1;i<points.length;i++) {
    approach+=distance(points[i-1],points[i]);
    if (approach>31 || i===points.length-1) break;
    const bend=angleDelta(heading(points[i-1],points[i]),heading(points[i],points[i+1]));
    if (Math.abs(bend)>.72) {
      const side=bend<0 ? 'Right' : 'Left';
      const meters=Math.round(approach);
      return {icon:bend<0 ? '↱' : '↰',message:meters>4 ? side+' turn in '+meters+' m' : 'Turn '+side.toLowerCase()};
    }
  }
  const remain=Math.round(route.reduce((sum,point,i)=>sum+(i ? distance(route[i-1],point) : 0),0));
  return {icon:'↑',message:remain>3 ? 'Ahead · '+remain+' m' : 'Gate ahead'};
}

export function makeRoadGuide(scene) {
  const maxDashes=28;
  const vertices=new T.BufferAttribute(new Float32Array(maxDashes*6*3),3);
  vertices.setUsage(T.DynamicDrawUsage);
  const mesh=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({
    color:'#d7f77b',transparent:true,opacity:.82,depthWrite:false,side:T.DoubleSide,
  }));
  mesh.geometry.setAttribute('position',vertices);
  mesh.geometry.setDrawRange(0,0);
  mesh.frustumCulled=false;
  scene.add(mesh);
  return points => {
    let count=0, covered=0;
    for (let i=1;i<points.length && covered<43;i++) {
      const a=points[i-1],b=points[i];
      const length=distance(a,b);
      if (length<.1) continue;
      const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length;
      const sx=dz*.21,sz=-dx*.21;
      const cap=Math.min(length,43-covered);
      for (let start=i===1 ? 3.25 : .45;start<cap-.25 && count<maxDashes*6;start+=3.15) {
        const end=Math.min(start+1.85,cap);
        const ax=a.x+dx*start,az=a.z+dz*start,bx=a.x+dx*end,bz=a.z+dz*end;
        for (const [x,z] of [[ax+sx,az+sz],[ax-sx,az-sz],[bx+sx,bz+sz],[bx+sx,bz+sz],[ax-sx,az-sz],[bx-sx,bz-sz]]) {
          vertices.setXYZ(count++,x,.092,z);
        }
      }
      covered+=length;
    }
    vertices.needsUpdate=true;
    mesh.geometry.setDrawRange(0,count);
  };
}
