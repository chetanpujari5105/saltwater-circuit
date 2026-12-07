import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceVehicle } from './driving.js';

const stats={max:25,acceleration:17,steer:2.85};
const idle={throttle:0,steer:0,handbrake:false};
const forward={...idle,throttle:1};

function carAt(x,z,heading) {
  return {x,z,heading,travelAngle:heading,steering:0,speed:0,stats};
}

function drive(car,input,clear,frames) {
  let result;
  for (let frame=0;frame<frames;frame++) result=advanceVehicle(car,input,clear,1/60);
  return result;
}

test('a glancing hit keeps moving along a wall without repeated impacts',() => {
  const car=carAt(-45,-25.3,1.96);
  const result=drive(car,forward,(_x,z)=>z>=-26.46,81);
  assert.ok(car.x>-37.5);
  assert.ok(car.z>=-26.46);
  assert.ok(car.speed>4);
  assert.equal(result.impact,0);
});

test('braking and reversing release a car after a head-on hit',() => {
  const car=carAt(0,0,Math.PI/2);
  const clear=x=>x<3;
  assert.equal(drive(car,forward,clear,75).blocked,true);
  drive(car,{...idle,throttle:-1},clear,39);
  assert.ok(car.x<2);
  assert.ok(car.speed<0);
});

test('the handbrake shortens the stopping distance',() => {
  const engineBrake=carAt(0,0,0);
  const handbrake=carAt(0,0,0);
  engineBrake.speed=18;
  handbrake.speed=18;
  drive(engineBrake,idle,()=>true,24);
  drive(handbrake,{...idle,handbrake:true},()=>true,24);
  assert.ok(handbrake.z<engineBrake.z*.65);
});

test('right and left steering match the driver’s perspective',() => {
  const right=carAt(0,0,Math.PI/2);
  const left=carAt(0,0,Math.PI/2);
  drive(right,{...forward,steer:1},()=>true,32);
  drive(left,{...forward,steer:-1},()=>true,32);
  assert.ok(right.z>1.5);
  assert.ok(left.z<-1.5);
});

test('holding the brake stops the car briefly before it reverses',() => {
  const car=carAt(0,0,Math.PI/2);
  car.speed=19;
  const brake={...idle,throttle:-1};
  drive(car,brake,()=>true,36);
  assert.equal(car.speed,0);
  drive(car,brake,()=>true,32);
  assert.ok(car.speed<0);
});
