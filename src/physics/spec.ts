// Vehicle tuning data. Pure data: no rendering, no browser APIs, so the same
// numbers are used by the game and by the headless calibration runs in /sim.

export interface VehicleSpec {
  id: string;
  nameAr: string;
  mass: number;
  body: { halfWidth: number; halfHeight: number; halfLength: number; centreOfMassY: number };
  inertia: { x: number; y: number; z: number };
  wheel: {
    radius: number;
    restLength: number;
    maxTravel: number;
    halfTrack: number;
    frontZ: number;
    rearZ: number;
    frontStiffness: number;
    rearStiffness: number;
    compression: number;
    relaxation: number;
    maxSuspensionForce: number;
    frontFrictionSlip: number;
    rearFrictionSlip: number;
    sideFrictionStiffness: number;
  };
  engine: {
    maxForce: number; // N at the contact patch, both driven wheels together
    powerW: number; // wheel power cap used for the falling force curve
    reverseForce: number;
    idleRpm: number;
    maxRpm: number;
    gears: number[];
    finalDrive: number;
    upshiftRpm: number;
    downshiftRpm: number;
    shiftTime: number;
    engineBrake: number;
  };
  brakes: {
    maxForce: number; // N total
    frontBias: number; // 0..1 share to the front axle
    handbrakeForce: number; // N on the rear axle
  };
  steering: {
    maxAngle: number; // rad at low speed
    highSpeedAngle: number; // rad at speedForMin and above
    speedForMin: number; // m/s
    rate: number; // rad/s toward the target
    returnRate: number; // rad/s back to centre
  };
  drag: { frontalArea: number; cd: number; rollingResistance: number };
}

export const CLASSIC_TAXI: VehicleSpec = {
  id: 'classic-taxi',
  nameAr: 'تاكسي كلاسيك',
  mass: 1050,
  body: { halfWidth: 0.79, halfHeight: 0.42, halfLength: 2.05, centreOfMassY: -0.10 },
  inertia: { x: 420, y: 1550, z: 1500 },
  wheel: {
    radius: 0.31,
    restLength: 0.30,
    maxTravel: 0.22,
    halfTrack: 0.72,
    frontZ: 1.32,
    rearZ: -1.33,
    frontStiffness: 18,
    rearStiffness: 15,
    compression: 2.1,
    relaxation: 2.6,
    maxSuspensionForce: 30000,
    frontFrictionSlip: 2.4,
    rearFrictionSlip: 2.2,
    sideFrictionStiffness: 0.85,
  },
  engine: {
    maxForce: 2400,
    powerW: 68000,
    reverseForce: 1500,
    idleRpm: 750,
    maxRpm: 6000,
    gears: [3.4, 2.05, 1.38, 1.0],
    finalDrive: 3.9,
    upshiftRpm: 5200,
    downshiftRpm: 1700,
    shiftTime: 0.35,
    engineBrake: 220,
  },
  brakes: { maxForce: 150, frontBias: 0.62, handbrakeForce: 115 },
  steering: {
    maxAngle: 0.62,
    highSpeedAngle: 0.16,
    speedForMin: 34,
    rate: 3.4,
    returnRate: 4.6,
  },
  drag: { frontalArea: 2.0, cd: 0.36, rollingResistance: 0.015 },
};

export interface VehicleInputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. 1 (right)
  handbrake: boolean;
}
