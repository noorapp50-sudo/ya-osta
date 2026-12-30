import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI } from '../src/physics/spec';
import { RaycastVehicle } from '../src/physics/vehicle';
const DT = 1/60;
await RAPIER.init();
async function trial(mult: number, powerMul: number) {
  const spec:any = JSON.parse(JSON.stringify(CLASSIC_TAXI));
  spec.engine.maxForce *= mult; spec.engine.powerW *= powerMul;
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep = DT;
  world.createCollider(RAPIER.ColliderDesc.cuboid(3000,0.5,3000).setTranslation(0,-0.5,0).setFriction(1.0));
  const car = new RaycastVehicle(world, spec, {x:0,y:0.75,z:0});
  let t100=-1, t=0, top=0;
  for (let i=0;i<60*40;i++){
    car.update(DT, {throttle:1,brake:0,steer:0,handbrake:false});
    world.step(); t+=DT;
    if (t100<0 && car.speedKmh>=100) t100=t;
    top = Math.max(top, car.speedKmh);
  }
  console.log(`maxForce x${mult} power x${powerMul}: t100=${t100.toFixed(1)} top=${top.toFixed(0)}`);
}
await trial(1,1); await trial(2,2); await trial(4,4); await trial(1,3); await trial(0.5,1);
