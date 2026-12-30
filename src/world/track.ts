// The milestone-1 test track: a long straight with a turnaround apron, a
// skidpad, speed bumps and a start gantry, dressed with Egyptian street props.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { asphaltTexture, kerbTexture, sandTexture, signTexture } from './textures';

export interface TrackBounds {
  roadHalfWidth: number;
  straightStartZ: number;
  straightEndZ: number;
}

export class TestTrack {
  readonly group = new THREE.Group();
  readonly bounds: TrackBounds = { roadHalfWidth: 6, straightStartZ: -40, straightEndZ: 820 };
  readonly colliders: RAPIER.Collider[] = [];

  constructor(scene: THREE.Scene, world: RAPIER.World) {
    scene.add(this.group);
    this.buildGround(world);
    this.buildRoad();
    this.buildMarkings();
    this.buildKerb();
    this.buildBumps(world);
    this.buildCones();
    this.buildGantry();
    this.buildPalms();
    this.buildLamps();
    this.buildSkyline();
    this.buildSea();
  }

  private buildGround(world: RAPIER.World): void {
    const sand = sandTexture(160);
    const geo = new THREE.PlaneGeometry(2400, 2400);
    const mat = new THREE.MeshStandardMaterial({ map: sand, color: 0xbda37a, roughness: 0.95, metalness: 0 });
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.colliders.push(
      world.createCollider(RAPIER.ColliderDesc.cuboid(4000, 0.5, 4000).setTranslation(0, -0.5, 0).setFriction(1.0), body),
    );
  }

  private buildRoad(): void {
    const length = this.bounds.straightEndZ - this.bounds.straightStartZ;
    const geo = new THREE.PlaneGeometry(this.bounds.roadHalfWidth * 2, length, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: asphaltTexture(3),
      roughness: 0.82,
      metalness: 0.02,
      color: 0x9a9a9a,
    });
    const road = new THREE.Mesh(geo, mat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, (this.bounds.straightStartZ + this.bounds.straightEndZ) / 2);
    road.receiveShadow = true;
    this.group.add(road);

    // turnaround apron at the far end
    const apron = new THREE.Mesh(
      new THREE.CircleGeometry(58, 48),
      new THREE.MeshStandardMaterial({ map: asphaltTexture(6), roughness: 0.85, color: 0x9a9a9a }),
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, 0.021, this.bounds.straightEndZ + 20);
    apron.receiveShadow = true;
    this.group.add(apron);

    // skidpad to the east
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(70, 64),
      new THREE.MeshStandardMaterial({ map: asphaltTexture(10), roughness: 0.8, color: 0x8f8f8f }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(150, 0.021, 300);
    pad.receiveShadow = true;
    this.group.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(58, 59.2, 96),
      new THREE.MeshStandardMaterial({ color: 0xf1e9d2, roughness: 0.9 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(150, 0.03, 300);
    this.group.add(ring);
  }

  private buildMarkings(): void {
    const dashMat = new THREE.MeshStandardMaterial({ color: 0xf3ecd8, roughness: 0.85 });
    const dashGeo = new THREE.PlaneGeometry(0.16, 3);
    const count = Math.floor((this.bounds.straightEndZ - this.bounds.straightStartZ) / 9);
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      m.makeRotationX(-Math.PI / 2);
      m.setPosition(0, 0.035, this.bounds.straightStartZ + i * 9 + 4);
      dashes.setMatrixAt(i, m);
    }
    this.group.add(dashes);

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xf3ecd8, roughness: 0.85 });
    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.14, this.bounds.straightEndZ - this.bounds.straightStartZ), edgeMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(side * (this.bounds.roadHalfWidth - 0.5), 0.035, (this.bounds.straightStartZ + this.bounds.straightEndZ) / 2);
      this.group.add(edge);
    }

    // start line
    const startLine = new THREE.Mesh(
      new THREE.PlaneGeometry(this.bounds.roadHalfWidth * 2, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xf7f2e0, roughness: 0.8 }),
    );
    startLine.rotation.x = -Math.PI / 2;
    startLine.position.set(0, 0.036, 10);
    this.group.add(startLine);
  }

  private buildKerb(): void {
    const tex = kerbTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, this.bounds.straightEndZ - this.bounds.straightStartZ), mat);
      kerb.position.set(side * (this.bounds.roadHalfWidth + 0.3), 0.07, (this.bounds.straightStartZ + this.bounds.straightEndZ) / 2);
      kerb.receiveShadow = true;
      kerb.castShadow = true;
      this.group.add(kerb);
    }
  }

  private buildBumps(world: RAPIER.World): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2f2f31, roughness: 0.95 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8c341, roughness: 0.8 });
    const positions = [240, 330, 420];
    for (const z of positions) {
      const bump = new THREE.Mesh(new THREE.BoxGeometry(this.bounds.roadHalfWidth * 2 - 1, 0.11, 0.9), mat);
      bump.position.set(0, 0.055, z);
      bump.castShadow = true;
      bump.receiveShadow = true;
      this.group.add(bump);
      for (let i = -5; i <= 5; i += 2) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.9), stripeMat);
        stripe.position.set(i, 0.115, z);
        this.group.add(stripe);
      }
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      this.colliders.push(
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(this.bounds.roadHalfWidth - 0.5, 0.055, 0.45).setTranslation(0, 0.055, z).setFriction(0.9),
          body,
        ),
      );
    }
  }

  private buildCones(): void {
    const coneGeo = new THREE.ConeGeometry(0.22, 0.62, 12);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xe8622a, roughness: 0.7 });
    const positions: THREE.Vector3[] = [];
    for (let z = 40; z < this.bounds.straightEndZ; z += 30) {
      positions.push(new THREE.Vector3(-(this.bounds.roadHalfWidth + 1.4), 0.31, z));
      positions.push(new THREE.Vector3(this.bounds.roadHalfWidth + 1.4, 0.31, z));
    }
    const inst = new THREE.InstancedMesh(coneGeo, coneMat, positions.length);
    const m = new THREE.Matrix4();
    positions.forEach((p, i) => {
      m.makeTranslation(p.x, p.y, p.z);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = true;
    this.group.add(inst);
  }

  private buildGantry(): void {
    const steel = new THREE.MeshStandardMaterial({ color: 0x2b3a44, roughness: 0.6, metalness: 0.4 });
    const postGeo = new THREE.BoxGeometry(0.4, 7, 0.4);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, steel);
      post.position.set(side * (this.bounds.roadHalfWidth + 1.2), 3.5, 10);
      post.castShadow = true;
      this.group.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry((this.bounds.roadHalfWidth + 1.6) * 2, 1.5, 0.5), steel);
    beam.position.set(0, 7.2, 10);
    beam.castShadow = true;
    this.group.add(beam);

    const signMat = new THREE.MeshStandardMaterial({ map: signTexture(['يا أسطى', 'ميدان التدريب'], '#123c31', '#f5d67a'), roughness: 0.7 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), signMat);
    sign.position.set(0, 7.2, 9.7);
    sign.rotation.y = Math.PI;
    this.group.add(sign);
    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), steel);
    signBack.position.set(0, 7.2, 10.05);
    this.group.add(signBack);
  }

  private buildPalms(): void {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 6.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.95 });
    const frondGeo = new THREE.ConeGeometry(1.7, 0.5, 6, 1, true);
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x2f6b34, roughness: 0.9, side: THREE.DoubleSide });

    const spots: Array<[number, number]> = [];
    for (let z = -20; z < 820; z += 45) {
      spots.push([-14 - (z % 3) * 2, z]);
      spots.push([15 + (z % 4), z + 20]);
    }

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, spots.length * 7);
    trunks.castShadow = true;
    fronds.castShadow = true;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);

    spots.forEach(([x, z], i) => {
      const spin = (i * 2.399) % (Math.PI * 2);
      pos.set(x, 3.25, z);
      e.set(0, spin, 0);
      q.setFromEuler(e);
      m.compose(pos, q, scale);
      trunks.setMatrixAt(i, m);

      for (let f = 0; f < 7; f++) {
        pos.set(x, 6.5, z);
        e.set(0, spin + (f / 7) * Math.PI * 2, Math.PI / 2.2);
        q.setFromEuler(e);
        m.compose(pos, q, scale);
        fronds.setMatrixAt(i * 7 + f, m);
      }
    });

    this.group.add(trunks);
    this.group.add(fronds);
  }

  private buildLamps(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x39424a, roughness: 0.6, metalness: 0.5 });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd98a, emissiveIntensity: 0.6, roughness: 0.4 });
    for (let z = 30; z < 820; z += 60) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7, 8), poleMat);
      pole.position.set(-(this.bounds.roadHalfWidth + 2.6), 3.5, z);
      pole.castShadow = true;
      this.group.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.1), poleMat);
      arm.position.set(-(this.bounds.roadHalfWidth + 1.9), 7, z);
      this.group.add(arm);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.28), bulbMat);
      bulb.position.set(-(this.bounds.roadHalfWidth + 1.2), 6.9, z);
      this.group.add(bulb);
    }
  }

  private buildSkyline(): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0xb8a58c, roughness: 0.95 });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const count = 90;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 520 + Math.random() * 180;
      const h = 12 + Math.random() * 46;
      p.set(Math.cos(angle) * radius, h / 2, 300 + Math.sin(angle) * radius);
      s.set(18 + Math.random() * 26, h, 18 + Math.random() * 26);
      m.compose(p, q, s);
      inst.setMatrixAt(i, m);
    }
    this.group.add(inst);
  }

  private buildSea(): void {
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 900),
      new THREE.MeshStandardMaterial({ color: 0x2a6f86, roughness: 0.15, metalness: 0.5 }),
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(-950, -0.4, 350);
    this.group.add(sea);
  }
}
