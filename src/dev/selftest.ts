// Measures the milestone-1 acceptance numbers on the live track, using the same
// physics the player drives. Results are written to the page so a headless
// browser can read them.
import RAPIER from '@dimforge/rapier3d-compat';
import { RaycastVehicle } from '../physics/vehicle';

export interface SelfTestReport {
  accel0to100Seconds: number;
  topSpeedKmh: number;
  braking80to0Metres: number;
  maxRollDegrees: number;
  handbrakeYawDegrees: number;
  restHeight: number;
  passed: { accel: boolean; braking: boolean; roll: boolean; handbrake: boolean };
  timestamp: string;
}

const DT = 1 / 60;

export function runSelfTest(vehicle: RaycastVehicle, world: RAPIER.World, startPosition: { x: number; y: number; z: number }): SelfTestReport {
  const saved = vehicle.body.translation();
  const savedRot = vehicle.body.rotation();

  const drive = (input: { throttle: number; brake: number; steer: number; handbrake: boolean }) => {
    vehicle.update(DT, input);
    world.step();
  };

  const reset = () => {
    vehicle.teleport({ x: startPosition.x, y: startPosition.y, z: startPosition.z });
    for (let i = 0; i < 45; i++) drive({ throttle: 0, brake: 0, steer: 0, handbrake: false });
  };

  // --- acceleration -----------------------------------------------------
  reset();
  let t = 0;
  let t100 = -1;
  let top = 0;
  for (let i = 0; i < 60 * 45; i++) {
    drive({ throttle: 1, brake: 0, steer: 0, handbrake: false });
    t += DT;
    top = Math.max(top, vehicle.speedKmh);
    if (t100 < 0 && vehicle.speedKmh >= 100) t100 = t;
    // stop once the car is at its terminal speed so it never leaves the map
    if (t100 > 0 && t > t100 + 22) break;
  }

  // --- braking from 80 --------------------------------------------------
  reset();
  t = 0;
  while (vehicle.speedKmh < 80 && t < 60) {
    drive({ throttle: 1, brake: 0, steer: 0, handbrake: false });
    t += DT;
  }
  const brakeStart = vehicle.body.translation();
  let guard = 0;
  while (vehicle.speedKmh > 1 && guard < 60 * 30) {
    drive({ throttle: 0, brake: 1, steer: 0, handbrake: false });
    guard++;
  }
  const brakeEnd = vehicle.body.translation();
  const brakeDistance = Math.hypot(brakeEnd.x - brakeStart.x, brakeEnd.z - brakeStart.z);

  // --- body roll in a steady corner ------------------------------------
  reset();
  t = 0;
  while (vehicle.speedKmh < 55 && t < 40) {
    drive({ throttle: 1, brake: 0, steer: 0, handbrake: false });
    t += DT;
  }
  let maxRoll = 0;
  for (let i = 0; i < 150; i++) {
    drive({ throttle: 0.35, brake: 0, steer: 0.3, handbrake: false });
    maxRoll = Math.max(maxRoll, Math.abs(vehicle.attitude.roll));
  }

  // --- handbrake slide --------------------------------------------------
  reset();
  t = 0;
  while (vehicle.speedKmh < 60 && t < 40) {
    drive({ throttle: 1, brake: 0, steer: 0, handbrake: false });
    t += DT;
  }
  const yawOf = () => {
    const r = vehicle.body.rotation();
    return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
  };
  const yaw0 = yawOf();
  let maxYaw = 0;
  for (let i = 0; i < 150; i++) {
    drive({ throttle: 0.3, brake: 0, steer: 0.7, handbrake: true });
    let dy = yawOf() - yaw0;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    maxYaw = Math.max(maxYaw, Math.abs((dy * 180) / Math.PI));
  }

  // --- rest height ------------------------------------------------------
  reset();
  for (let i = 0; i < 120; i++) drive({ throttle: 0, brake: 0, steer: 0, handbrake: false });
  const restHeight = vehicle.body.translation().y;

  vehicle.body.setTranslation(saved, true);
  vehicle.body.setRotation(savedRot, true);
  vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  vehicle.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

  const report: SelfTestReport = {
    accel0to100Seconds: Math.round(t100 * 10) / 10,
    topSpeedKmh: Math.round(top),
    braking80to0Metres: Math.round(brakeDistance * 10) / 10,
    maxRollDegrees: Math.round(maxRoll * 100) / 100,
    handbrakeYawDegrees: Math.round(maxYaw),
    restHeight: Math.round(restHeight * 1000) / 1000,
    passed: {
      accel: t100 > 16 && t100 < 20,
      braking: brakeDistance >= 35 && brakeDistance <= 45,
      roll: maxRoll >= 1.2,
      handbrake: maxYaw > 25,
    },
    timestamp: new Date().toISOString(),
  };

  const target = document.getElementById('selftest-report');
  if (target) target.textContent = JSON.stringify(report);
  (window as unknown as { __SELFTEST__: SelfTestReport }).__SELFTEST__ = report;
  return report;
}
