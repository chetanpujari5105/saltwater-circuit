const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const angleDelta = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));

export function advanceVehicle(car, input, clear, dt, grip = 1) {
  const {throttle,steer,handbrake} = input;
  const max = car.stats.max * grip;
  const opposing = throttle && Math.sign(car.speed) !== throttle && Math.abs(car.speed) > .08;
  const acceleration = opposing ? 38 : throttle < 0 ? 12 : car.stats.acceleration;
  if (throttle >= 0) {
    car.reverseDelay=0;
    car.brakingForward=false;
  } else if (car.speed>2.4) car.brakingForward=true;
  if (opposing && Math.abs(car.speed) <= acceleration*dt+.001) {
    car.speed=0;
    car.reverseDelay=car.brakingForward ? .31 : 0;
    car.brakingForward=false;
  }
  else if (throttle<0 && car.reverseDelay>0) car.reverseDelay-=dt;
  else if (throttle) car.speed+=acceleration*throttle*dt;
  else car.speed*=Math.exp(-dt*1.64);
  if (handbrake) car.speed*=Math.exp(-dt*(steer ? 2.3 : 6.2));
  car.speed=clamp(car.speed,-7.7,max);
  if (Math.abs(car.speed)<.10 && !throttle) car.speed=0;

  car.steering += (steer-car.steering)*(1-Math.exp(-dt*20));
  const turnPace=max*(1-.44*Math.abs(car.steering));
  const cornerBrake=19+car.stats.acceleration*Math.max(0,throttle);
  if (car.speed>turnPace) car.speed=Math.max(turnPace,car.speed-cornerBrake*Math.abs(car.steering)*dt);
  const pace=Math.abs(car.speed);
  const engagement=Math.min(1,pace/1.85);
  const speedFactor=1-.47*pace/car.stats.max;
  const drifting=handbrake && pace>4.9 && Math.abs(car.steering)>.18;
  const turn=car.steering*car.stats.steer*engagement*speedFactor*(drifting ? 1.52 : 1);
  const heading=car.heading-turn*Math.sign(car.speed)*dt;
  if (clear(car.x,car.z,heading)) car.heading=heading;

  const slip=angleDelta(car.travelAngle,car.heading);
  car.travelAngle+=slip*(1-Math.exp(-dt*(drifting ? 5 : 31)));
  const dx=Math.sin(car.travelAngle)*car.speed*dt;
  const dz=Math.cos(car.travelAngle)*car.speed*dt;
  const x=car.x+dx, z=car.z+dz;
  if (clear(x,z,car.heading)) {
    car.x=x; car.z=z;
    return {impact:0,blocked:false,drifting};
  }

  // Keep the free component of a glancing collision so a scrape does not pin the car.
  const alongX=Math.abs(dx)>.002 && clear(x,car.z,car.heading);
  const alongZ=Math.abs(dz)>.002 && clear(car.x,z,car.heading);
  if (alongX || alongZ) {
    if (alongX && (!alongZ || Math.abs(dx)>=Math.abs(dz))) car.x=x;
    else car.z=z;
    car.speed*=Math.exp(-dt*2.8);
    return {impact:0,blocked:false,drifting};
  }

  const impact=Math.abs(car.speed);
  car.speed*=.23;
  return {impact,blocked:Boolean(throttle),drifting:false};
}
