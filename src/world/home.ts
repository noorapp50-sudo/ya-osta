// The hero's home building: entrance, lobby, a working elevator with sliding
// doors and a metal gate, and a landing on the fifth floor.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { signTexture } from './textures';

const FLOOR_HEIGHT = 3.2;
const HOME_FLOOR = 5;

export class HomeBuilding {
  readonly group = new THREE.Group();
  readonly position: THREE.Vector3;
  private car: THREE.Group;
  private carBody: RAPIER.RigidBody;
  private doors: THREE.Mesh[] = [];
  private gate: THREE.Mesh;
  private doorAmount = 0;
  private doorTarget = 0;
  private targetFloor = 0;
  private carFloor = 0;
  private velocity = 0;
  private state: 'idle' | 'moving' = 'idle';

  constructor(scene: THREE.Scene, world: RAPIER.World, position: THREE.Vector3) {
    this.position = position;
    scene.add(this.group);

    const concrete = new THREE.MeshStandardMaterial({ color: 0xd6cbb4, roughness: 0.92 });
    const darkConcrete = new THREE.MeshStandardMaterial({ color: 0x8d8577, roughness: 0.95 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x6f7a80, roughness: 0.45, metalness: 0.7 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d3f, roughness: 0.35, metalness: 0.8 });

    // ---- shell -----------------------------------------------------------
    // Hollow box: four walls and a roof, with a doorway gap in the street wall,
    // so the player can actually walk into the lobby.
    const height = (HOME_FLOOR + 4) * FLOOR_HEIGHT;
    const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concrete);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    wall(18, height, 0.5, 0, height / 2, -7); // back
    wall(0.5, height, 14, -8.75, height / 2, 0); // left
    wall(0.5, height, 14, 8.75, height / 2, 0); // right
    wall(18, 0.4, 14, 0, height, 0); // roof
    // street wall with a 2.8 m doorway
    wall(7.6, height, 0.5, -5.2, height / 2, 7);
    wall(7.6, height, 0.5, 5.2, height / 2, 7);
    wall(2.8, height - 3.4, 0.5, 0, 3.4 + (height - 3.4) / 2, 7);

    // windows on the street face
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x2b353b, roughness: 0.25, metalness: 0.1 });
    for (let floor = 1; floor < HOME_FLOOR + 4; floor++) {
      for (let i = -2; i <= 2; i++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.5, 0.12), windowMat);
        win.position.set(i * 3.1, floor * FLOOR_HEIGHT + 1.5, 7.02);
        this.group.add(win);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.75, 0.08), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8 }));
        frame.position.set(i * 3.1, floor * FLOOR_HEIGHT + 1.5, 7.0);
        this.group.add(frame);
      }
    }

    // ---- entrance --------------------------------------------------------
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 2.2), darkConcrete);
    canopy.position.set(0, 3.3, 8);
    canopy.castShadow = true;
    this.group.add(canopy);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.6),
      new THREE.MeshStandardMaterial({ map: signTexture(['عمارة النور'], '#123c31', '#f5d67a'), roughness: 0.7 }),
    );
    plaque.position.set(0, 3.1, 7.25);
    this.group.add(plaque);

    // ---- lobby -----------------------------------------------------------
    const lobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0xb9ab92, roughness: 0.8 }));
    lobbyFloor.position.set(0, 0.1, 2.5);
    lobbyFloor.receiveShadow = true;
    this.group.add(lobbyFloor);

    const lobbyWallMat = new THREE.MeshStandardMaterial({ color: 0xcfc3ac, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 8), lobbyWallMat);
      wall.position.set(side * 5, 1.6, 2.5);
      this.group.add(wall);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 0.3), lobbyWallMat);
    backWall.position.set(0, 1.6, -1.4);
    this.group.add(backWall);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 8), lobbyWallMat);
    ceiling.position.set(0, 3.2, 2.5);
    this.group.add(ceiling);

    // ---- elevator shaft --------------------------------------------------
    const shaftX = 0;
    const shaftZ = -0.2;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(3, FLOOR_HEIGHT * (HOME_FLOOR + 1), 3), new THREE.MeshStandardMaterial({ color: 0x3a3a3d, roughness: 0.9 }));
    shaft.position.set(shaftX, (FLOOR_HEIGHT * (HOME_FLOOR + 1)) / 2, shaftZ - 1.6);
    this.group.add(shaft);

    // sliding doors on the lobby side
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.4, 0.08), steel);
      panel.position.set(side * 0.63, 1.2, shaftZ + 0.05);
      this.group.add(panel);
      this.doors.push(panel);
    }
    // the old metal gate behind the doors
    this.gate = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.3, 0.05), brass);
    this.gate.position.set(0, 1.2, shaftZ - 0.12);
    this.group.add(this.gate);

    // call button
    const button = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0xffcc55, emissive: 0xffaa22, emissiveIntensity: 0.8 }));
    button.rotation.x = Math.PI / 2;
    button.position.set(1.7, 1.3, 0.06);
    this.group.add(button);

    // ---- elevator car ----------------------------------------------------
    this.car = new THREE.Group();
    const carFloor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 2.4), new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.7 }));
    this.car.add(carFloor);
    const carWallMat = new THREE.MeshStandardMaterial({ color: 0x7a6a55, roughness: 0.75 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 2.4), carWallMat);
      wall.position.set(side * 1.2, 1.15, 0);
      this.car.add(wall);
    }
    const carBack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.3, 0.1), carWallMat);
    carBack.position.set(0, 1.15, -1.2);
    this.car.add(carBack);
    const carRoof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 2.4), carWallMat);
    carRoof.position.set(0, 2.3, 0);
    this.car.add(carRoof);
    // mirror on the back wall
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshStandardMaterial({ color: 0xa8b6bd, metalness: 1, roughness: 0.15 }));
    mirror.position.set(0, 1.5, -1.14);
    this.car.add(mirror);
    this.car.position.set(shaftX, 0.06, shaftZ - 0.9);
    this.group.add(this.car);

    this.carBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x + shaftX, position.y + 0.06, position.z + shaftZ - 0.9));
    world.createCollider(RAPIER.ColliderDesc.cuboid(1.2, 0.06, 1.2).setFriction(0.9), this.carBody);

    // ---- colliders -------------------------------------------------------
    const addBox = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(position.x + x, position.y + y, position.z + z));
      world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(0.8), body);
    };
    // lobby floor, walls, ceiling, shell sides, entrance pillars
    addBox(10, 0.2, 8, 0, 0.1, 2.5);
    addBox(0.3, 3.2, 8, -5, 1.6, 2.5);
    addBox(0.3, 3.2, 8, 5, 1.6, 2.5);
    addBox(10, 3.2, 0.3, 0, 1.6, -1.4);
    addBox(10, 0.2, 8, 0, 3.25, 2.5);
    addBox(7.6, height, 0.5, -5.2, height / 2, 7);
    addBox(7.6, height, 0.5, 5.2, height / 2, 7);
    addBox(2.8, height - 3.4, 0.5, 0, 3.4 + (height - 3.4) / 2, 7);
    addBox(18, height, 0.5, 0, height / 2, -7);
    addBox(0.5, height, 14, -8.75, height / 2, 0);
    addBox(0.5, height, 14, 8.75, height / 2, 0);

    this.group.position.copy(position);
  }

  get elevatorFloor(): number {
    return Math.round(this.carFloor);
  }

  get isMoving(): boolean {
    return this.state === 'moving';
  }

  /** World position of the elevator car centre. */
  carCentre(): THREE.Vector3 {
    return new THREE.Vector3(this.position.x, this.position.y + this.carFloor * FLOOR_HEIGHT + 0.1, this.position.z - 0.9);
  }

  requestFloor(floor: number): void {
    this.targetFloor = Math.max(0, Math.min(HOME_FLOOR, floor));
    if (this.targetFloor !== this.carFloor) {
      this.state = 'moving';
      this.doorTarget = 0;
    }
  }

  setDoors(open: boolean): void {
    if (this.state === 'moving') return;
    this.doorTarget = open ? 1 : 0;
  }

  update(dt: number): void {
    this.doorAmount += (this.doorTarget - this.doorAmount) * Math.min(1, dt * 5);
    this.doors.forEach((panel, i) => {
      const side = i === 0 ? -1 : 1;
      panel.position.x = side * (0.63 + this.doorAmount * 1.15);
    });
    this.gate.position.z = -0.12 + this.doorAmount * 0.9;

    if (this.state === 'moving') {
      const target = this.targetFloor * FLOOR_HEIGHT;
      const diff = target - this.carFloor;
      this.velocity += Math.sign(diff) * 6 * dt;
      this.velocity = Math.max(-2.4, Math.min(2.4, this.velocity));
      this.carFloor += this.velocity * dt;
      if (Math.abs(target - this.carFloor) < 0.05) {
        this.carFloor = target;
        this.velocity = 0;
        this.state = 'idle';
        this.doorTarget = 1;
      }
      this.car.position.y = 0.06 + this.carFloor;
      this.carBody.setNextKinematicTranslation({
        x: this.position.x,
        y: this.position.y + 0.06 + this.carFloor,
        z: this.position.z - 0.9,
      });
    }
  }
}

export const HOME_BUILDING_FLOOR = HOME_FLOOR;
export const HOME_FLOOR_HEIGHT = FLOOR_HEIGHT;
