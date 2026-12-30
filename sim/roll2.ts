import RAPIER from '@dimforge/rapier3d-compat';
import { CLASSIC_TAXI, type VehicleSpec } from '../src/physics/spec';
import { RaycastVehicle } from '../src/physics/vehicle';
const DT = 1/60;
function makeWorld(){const w=new RAPIER.World({x:0,y:-9.81,z:0});w.timestep=DT;w.createCollider(RAPIER.ColliderDesc.cuboid(4000,0.5,4000).setTranslation(0,-0.5,0).setFriction(1.0));return w;}
function test(spec: VehicleSpec, steer: number, targetKmh: number){
  const world=makeWorld(); const car=new RaycastVehicle(world,spec,{x:0,y:0.75,z:0});
  for(let i=0;i<40;i++){car.update(DT,{throttle:0,brake:0,steer:0,handbrake:false});world.step();}
  let t=0; while(car.speedKmh<targetKmh && t<40){car.update(DT,{throttle:1,brake:0,steer:0,handbrake:false});world.step();t+=DT;}
  let maxRoll=0,maxLat=0;
  for(let i=0;i<120;i++){
    car.update(DT,{throttle:0.3,brake:0,steer,handbrake:false}); world.step();
    const att=car.attitude; maxRoll=Math.max(maxRoll,Math.abs(att.roll));
    const av=car.body.angvel(); const v=car.body.linvel(); const sp=Math.hypot(v.x,v.z);
    maxLat=Math.max(maxLat, Math.abs(sp*av.y));
  }
  return {roll:+maxRoll.toFixed(2), latG:+(maxLat/9.81).toFixed(2), y:+car.body.translation().y.toFixed(3), kmh:+car.speedKmh.toFixed(0)};
}
await RAPIER.init();
for (const com of [-0.1, -0.02, 0.05]) {
  for (const k of [18, 14, 11]) {
    const spec: VehicleSpec = { ...CLASSIC_TAXI, body: { ...CLASSIC_TAXI.body, centreOfMassY: com }, wheel: { ...CLASSIC_TAXI.wheel, frontStiffness: k, rearStiffness: k*0.85 } };
    console.log(`com ${com} k ${k}`, JSON.stringify(test(spec, 0.3, 55)));
  }
}
