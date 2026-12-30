// Camera modes: chase, hood, bumper, driver first person, cinematic.
import * as THREE from 'three';

export type CameraMode = 'chase' | 'hood' | 'bumper' | 'driver' | 'cinematic';

const ORDER: CameraMode[] = ['chase', 'hood', 'bumper', 'driver', 'cinematic'];

const LABELS: Record<CameraMode, string> = {
  chase: 'كاميرا خلفية',
  hood: 'من الكابوت',
  bumper: 'من الأكصدام',
  driver: 'من جوه العربية',
  cinematic: 'سينمائية',
};

export class CameraRig {
  mode: CameraMode = 'chase';
  private camera: THREE.PerspectiveCamera;
  private current = new THREE.Vector3(0, 4, -10);
  private lookAt = new THREE.Vector3();
  private cinematicAngle = 0;
  private shake = 0;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  label(): string {
    return LABELS[this.mode];
  }

  next(): CameraMode {
    const i = ORDER.indexOf(this.mode);
    this.mode = ORDER[(i + 1) % ORDER.length];
    return this.mode;
  }

  set(mode: CameraMode): void {
    this.mode = mode;
  }

  addShake(amount: number): void {
    this.shake = Math.min(1, this.shake + amount);
  }

  update(bodyPosition: THREE.Vector3, bodyQuaternion: THREE.Quaternion, speedKmh: number, lateralAccel: number, dt: number): void {
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(bodyQuaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(bodyQuaternion);
    let desired = new THREE.Vector3();
    let target = new THREE.Vector3();
    let lerp = 1 - Math.pow(0.0015, dt);
    let fov = 62;

    switch (this.mode) {
      case 'chase': {
        const back = 6.0 + Math.min(2.2, speedKmh * 0.012);
        const height = 2.05;
        desired.copy(bodyPosition).addScaledVector(forward, -back).addScaledVector(up, height);
        target.copy(bodyPosition).addScaledVector(forward, 5.5).addScaledVector(up, 1.05);
        fov = 60 + Math.min(14, speedKmh * 0.09);
        break;
      }
      case 'hood': {
        desired.copy(bodyPosition).addScaledVector(forward, 1.15).addScaledVector(up, 0.86);
        target.copy(bodyPosition).addScaledVector(forward, 22).addScaledVector(up, 0.9);
        lerp = 1 - Math.pow(0.00001, dt);
        fov = 66 + Math.min(12, speedKmh * 0.07);
        break;
      }
      case 'bumper': {
        desired.copy(bodyPosition).addScaledVector(forward, 2.05).addScaledVector(up, 0.42);
        target.copy(bodyPosition).addScaledVector(forward, 24).addScaledVector(up, 0.5);
        lerp = 1 - Math.pow(0.00001, dt);
        fov = 70 + Math.min(12, speedKmh * 0.07);
        break;
      }
      case 'driver': {
        const head = new THREE.Vector3(-0.36, 0.62, 0.12).applyQuaternion(bodyQuaternion);
        desired.copy(bodyPosition).add(head);
        const glance = THREE.MathUtils.clamp(-lateralAccel * 0.006, -0.09, 0.09);
        target
          .copy(bodyPosition)
          .addScaledVector(forward, 20)
          .addScaledVector(up, 0.62)
          .add(new THREE.Vector3(glance * 8, 0, 0));
        lerp = 1 - Math.pow(0.000001, dt);
        fov = 68 + Math.min(10, speedKmh * 0.06);
        break;
      }
      case 'cinematic': {
        this.cinematicAngle += dt * 0.25;
        const radius = 9;
        desired.set(
          bodyPosition.x + Math.cos(this.cinematicAngle) * radius,
          bodyPosition.y + 3.2,
          bodyPosition.z + Math.sin(this.cinematicAngle) * radius,
        );
        target.copy(bodyPosition).addScaledVector(up, 0.8);
        lerp = 1 - Math.pow(0.02, dt);
        fov = 48;
        break;
      }
    }

    this.current.lerp(desired, lerp);
    this.lookAt.lerp(target, Math.min(1, lerp * 1.6));
    this.camera.position.copy(this.current);
    if (this.shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.09;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.09;
      this.shake *= 0.9;
    }
    this.camera.lookAt(this.lookAt);
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
  }

  /** Indoor first-person view, used inside the home building and the elevator. */
  updateFirstPerson(eye: THREE.Vector3, heading: number, dt: number): void {
    const look = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    this.camera.position.copy(eye);
    this.lookAt.copy(eye).add(look.multiplyScalar(10));
    this.camera.lookAt(this.lookAt);
    this.camera.fov += (72 - this.camera.fov) * Math.min(1, dt * 4);
    this.camera.updateProjectionMatrix();
    this.current.copy(eye);
  }

  updateFoot(position: THREE.Vector3, heading: number, dt: number, maxDistance = 4.2): void {
    const distance = Math.max(1.1, maxDistance);
    const behind = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(-distance);
    const desired = position.clone().add(behind).add(new THREE.Vector3(0, 2.15, 0));
    this.current.lerp(desired, 1 - Math.pow(0.0008, dt));
    this.lookAt.lerp(position.clone().add(new THREE.Vector3(0, 1.45, 0)), 1 - Math.pow(0.00005, dt));
    this.camera.position.copy(this.current);
    this.camera.lookAt(this.lookAt);
    this.camera.fov += (60 - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
  }

  snapTo(bodyPosition: THREE.Vector3, bodyQuaternion: THREE.Quaternion): void {
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(bodyQuaternion);
    this.current.copy(bodyPosition).addScaledVector(forward, -7).add(new THREE.Vector3(0, 2.4, 0));
    this.lookAt.copy(bodyPosition);
  }
}
