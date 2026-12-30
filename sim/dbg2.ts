import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI } from '../src/physics/spec';
import { RaycastVehicle } from '../src/physics/vehicle';
const DT = 1/60;
await RAPIER.init();
const world = new RAPIER.World({x:0,y:-9.81,z:0});
world.timestep = DT;
world.createCollider(RAPIER.ColliderDesc.cuboid(3000,0.5,3000).setTranslation(0,-0.5,0).setFriction(1.0));
const car = new RaycastVehicle(world, CLASSIC_TAXI, {x:0,y:0.75,z:0});
for (let i=0;i<60*60;i++){
  car.update(DT, {throttle:1,brake:0,steer:0,handbrake:false});
  world.step();
  if (i%(60*5)===0){
    const v = car.body.linvel();
    const sp = Math.hypot(v.x,v.z);
    console.log((i/60).toFixed(0)+'s', 'kmh', car.speedKmh.toFixed(0), 'v', sp.toFixed(1), 'dragN', (0.5*1.2*0.36*2*sp*sp).toFixed(0), 'rpm', car.engineRpm.toFixed(0), 'gear', car.currentGear);
  }
}
