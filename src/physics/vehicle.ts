// Raycast vehicle built on Rapier's DynamicRayCastVehicleController.
// No rendering or browser dependency: /sim runs this exact module in Node.

import RAPIER from '@dimforge/rapier3d-compat';
import type { VehicleInputState, VehicleSpec } from './spec';

export interface WheelState {
  index: number;
  isFront: boolean;
  suspensionLength: number;
  steerAngle: number;
  spin: number;
  inContact: boolean;
  contactNormalY: number;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

const WHEEL_ORDER = ['FL', 'FR', 'RL', 'RR'] as const;

export class RaycastVehicle {
  readonly spec: VehicleSpec;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  private controller: RAPIER.DynamicRayCastVehicleController;

  private steerAngle = 0;
  private gear = 0;
  private shiftTimer = 0;
  private rpm = 750;
  private lastSpeed = 0;
  private accelSmoothed = 0;
  private wheelStates: WheelState[] = [];

  constructor(world: RAPIER.World, spec: VehicleSpec, position: { x: number; y: number; z: number }, yaw = 0) {
    this.spec = spec;

    const rotation = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setRotation(rotation)
        .setLinearDamping(0.02)
        .setAngularDamping(0.45)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );

    this.collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(spec.body.halfWidth, spec.body.halfHeight, spec.body.halfLength)
        .setDensity(spec.mass / (8 * spec.body.halfWidth * spec.body.halfHeight * spec.body.halfLength))
        .setFriction(0.55)
        .setRestitution(0.05)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      this.body,
    );

    this.controller = world.createVehicleController(this.body);
    this.controller.setIndexForwardAxis = 2;
    this.controller.indexUpAxis = 1;

    const w = spec.wheel;
    const layout = [
      { x: -w.halfTrack, z: w.frontZ, front: true },
      { x: w.halfTrack, z: w.frontZ, front: true },
      { x: -w.halfTrack, z: w.rearZ, front: false },
      { x: w.halfTrack, z: w.rearZ, front: false },
    ];

    layout.forEach((wheel, i) => {
      const connection = { x: wheel.x, y: -0.05, z: wheel.z };
      this.controller.addWheel(connection, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, w.restLength, w.radius);
      this.controller.setWheelSuspensionStiffness(i, wheel.front ? w.frontStiffness : w.rearStiffness);
      this.controller.setWheelSuspensionCompression(i, w.compression);
      this.controller.setWheelSuspensionRelaxation(i, w.relaxation);
      this.controller.setWheelMaxSuspensionForce(i, w.maxSuspensionForce);
      this.controller.setWheelMaxSuspensionTravel(i, w.maxTravel);
      this.controller.setWheelFrictionSlip(i, wheel.front ? w.frontFrictionSlip : w.rearFrictionSlip);
      this.controller.setWheelSideFrictionStiffness(i, w.sideFrictionStiffness);
      this.wheelStates.push({
        index: i,
        isFront: wheel.front,
        suspensionLength: w.restLength,
        steerAngle: 0,
        spin: 0,
        inContact: false,
        contactNormalY: 1,
      });
    });

    this.rpm = spec.engine.idleRpm;
  }

  get forwardSpeed(): number {
    const v = this.body.linvel();
    const rot = this.body.rotation();
    // chassis forward is +Z in local space
    const fx = 2 * (rot.x * rot.z + rot.w * rot.y);
    const fy = 2 * (rot.y * rot.z - rot.w * rot.x);
    const fz = 1 - 2 * (rot.x * rot.x + rot.y * rot.y);
    return v.x * fx + v.y * fy + v.z * fz;
  }

  get speedKmh(): number {
    return Math.abs(this.forwardSpeed) * 3.6;
  }

  get engineRpm(): number {
    return this.rpm;
  }

  get currentGear(): number {
    return this.forwardSpeed < -0.3 ? -1 : this.gear + 1;
  }

  get gearCount(): number {
    return this.spec.engine.gears.length;
  }

  get wheels(): WheelState[] {
    return this.wheelStates;
  }

  /** Pitch and roll of the chassis in degrees, for HUD and self-tests. */
  get attitude(): { pitch: number; roll: number } {
    const q = this.body.rotation();
    const { x, y, z, w } = q;
    // rotate (0,1,0) and (1,0,0) by the quaternion
    const upY = 1 - 2 * (x * x + z * z);
    const upX = 2 * (x * y + w * z);
    const upZ = 2 * (y * z - w * x);
    const rightY = 2 * (x * y - w * z);
    const roll = Math.atan2(rightY, upY);
    const pitch = Math.asin(clamp(-upZ, -1, 1));
    void upX;
    return { pitch: (pitch * 180) / Math.PI, roll: (roll * 180) / Math.PI };
  }

  get acceleration(): number {
    return this.accelSmoothed;
  }

  private updateGearbox(dt: number, throttle: number): void {
    const e = this.spec.engine;
    const speed = Math.abs(this.forwardSpeed);
    const wheelRps = speed / (2 * Math.PI * this.spec.wheel.radius);
    const gearRatio = e.gears[Math.min(this.gear, e.gears.length - 1)];
    this.rpm = clamp(wheelRps * 60 * gearRatio * e.finalDrive, e.idleRpm, e.maxRpm);

    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    if (this.shiftTimer > 0) return;

    if (this.rpm > e.upshiftRpm && this.gear < e.gears.length - 1 && throttle > 0.1) {
      this.gear += 1;
      this.shiftTimer = e.shiftTime;
    } else if (this.rpm < e.downshiftRpm && this.gear > 0) {
      this.gear -= 1;
      this.shiftTimer = e.shiftTime * 0.6;
    }
  }

  update(dt: number, input: VehicleInputState): void {
    const spec = this.spec;
    const speed = this.forwardSpeed;
    const absSpeed = Math.abs(speed);

    this.updateGearbox(dt, input.throttle);

    // ---- steering -------------------------------------------------------
    const steerSpec = spec.steering;
    const speedBlend = clamp(absSpeed / steerSpec.speedForMin, 0, 1);
    const maxAngle = steerSpec.maxAngle + (steerSpec.highSpeedAngle - steerSpec.maxAngle) * speedBlend;
    const target = input.steer * maxAngle;
    const rate = Math.abs(target) > 1e-4 ? steerSpec.rate : steerSpec.returnRate;
    const delta = target - this.steerAngle;
    const maxDelta = rate * dt;
    this.steerAngle += clamp(delta, -maxDelta, maxDelta);
    this.controller.setWheelSteering(0, this.steerAngle);
    this.controller.setWheelSteering(1, this.steerAngle);

    // ---- engine ---------------------------------------------------------
    const e = spec.engine;
    const shifting = this.shiftTimer > 0;
    let driveForce = 0;
    if (input.throttle > 0.01 && !shifting) {
      const powerLimit = e.powerW / Math.max(absSpeed, 2.2);
      // above the power peak the engine also runs out of breath at the limiter
      const limiter = this.rpm > e.maxRpm * 0.9 ? 0.85 : 1;
      driveForce = Math.min(e.maxForce, powerLimit) * limiter * input.throttle;
    }
    if (input.brake > 0.01 && speed < 0.4 && input.throttle < 0.01) {
      // brake pedal doubles as reverse when stopped
      driveForce = -e.reverseForce * input.brake;
    }

    // engine braking when coasting
    if (input.throttle < 0.01 && absSpeed > 0.5) {
      driveForce -= Math.sign(speed) * e.engineBrake * Math.min(1, absSpeed / 6);
    }

    this.controller.setWheelEngineForce(2, driveForce / 2);
    this.controller.setWheelEngineForce(3, driveForce / 2);
    this.controller.setWheelEngineForce(0, 0);
    this.controller.setWheelEngineForce(1, 0);

    // ---- brakes ---------------------------------------------------------
    const b = spec.brakes;
    const braking = input.brake > 0.01 && speed > 0.2;
    const pedalForce = braking ? b.maxForce * input.brake : 0;
    const frontBrake = pedalForce * b.frontBias * 0.5;
    const rearBrake = pedalForce * (1 - b.frontBias) * 0.5 + (input.handbrake ? b.handbrakeForce * 0.5 : 0);
    this.controller.setWheelBrake(0, frontBrake);
    this.controller.setWheelBrake(1, frontBrake);
    this.controller.setWheelBrake(2, rearBrake);
    this.controller.setWheelBrake(3, rearBrake);

    // ---- aerodynamics ---------------------------------------------------
    const d = spec.drag;
    const v = this.body.linvel();
    this.body.resetForces(false);
    const groundSpeed = Math.hypot(v.x, v.z);
    if (groundSpeed > 0.15) {
      const dragMag = 0.5 * 1.2 * d.cd * d.frontalArea * groundSpeed * groundSpeed;
      const rolling = d.rollingResistance * spec.mass * 9.81;
      const resist = dragMag + rolling;
      this.body.addForce({ x: (-v.x / groundSpeed) * resist, y: 0, z: (-v.z / groundSpeed) * resist }, true);
    }

    // ---- step the vehicle model ----------------------------------------
    const chassisHandle = this.collider.handle;
    this.controller.updateVehicle(dt, undefined, undefined, (c) => c.handle !== chassisHandle);

    // ---- bookkeeping for HUD / tests ------------------------------------
    for (let i = 0; i < this.wheelStates.length; i++) {
      const ws = this.wheelStates[i];
      ws.suspensionLength = this.controller.wheelSuspensionLength(i) ?? spec.wheel.restLength;
      ws.spin = this.controller.wheelRotation(i) ?? 0;
      ws.inContact = this.controller.wheelIsInContact(i);
      ws.steerAngle = i < 2 ? this.steerAngle : 0;
      const n = this.controller.wheelContactNormal(i);
      ws.contactNormalY = n ? n.y : 0;
    }

    const newSpeed = this.forwardSpeed;
    const rawAccel = (newSpeed - this.lastSpeed) / Math.max(dt, 1e-4);
    this.accelSmoothed = this.accelSmoothed * 0.9 + rawAccel * 0.1;
    this.lastSpeed = newSpeed;
  }

  teleport(position: { x: number; y: number; z: number }, yaw = 0): void {
    this.body.setTranslation(position, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steerAngle = 0;
    this.gear = 0;
    this.shiftTimer = 0;
    this.lastSpeed = 0;
    this.accelSmoothed = 0;
  }
}

export const WHEEL_LABELS = WHEEL_ORDER;
