// The classic boxy taxi, built entirely from primitives. Doors, wheels and the
// steering wheel are separate parts with real pivots so later milestones can
// animate them.
import * as THREE from 'three';
import { plateTexture, signTexture } from '../world/textures';

export interface TaxiVisual {
  root: THREE.Group;
  shell: THREE.Group;
  wheels: THREE.Group[];
  steeringWheel: THREE.Object3D;
  doors: THREE.Group[];
  brakeLights: THREE.MeshStandardMaterial;
  headlights: THREE.MeshStandardMaterial;
  indicatorLights: THREE.MeshStandardMaterial;
  setBraking(braking: boolean): void;
  setDoor(index: number, openAmount: number): void;
  setIndicators(side: 'none' | 'left' | 'right'): void;
  applyBodyRoll(lateralAcceleration: number): void;
}

export function createTaxi(): TaxiVisual {
  const root = new THREE.Group();
  const shell = new THREE.Group();
  root.add(shell);

  const paint = new THREE.MeshPhysicalMaterial({
    color: 0xe9c25c,
    metalness: 0.15,
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const blackTrim = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.55, metalness: 0.2 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 1, roughness: 0.18 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x9fc4cf,
    metalness: 0,
    roughness: 0.08,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 });
  const interior = new THREE.MeshStandardMaterial({ color: 0x4a3a2e, roughness: 0.85 });
  const dashboardMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.7 });
  const headlights = new THREE.MeshStandardMaterial({ color: 0xfff8e0, emissive: 0xfff1c2, emissiveIntensity: 0.7, roughness: 0.2 });
  const brakeLights = new THREE.MeshStandardMaterial({ color: 0x7a0d0d, emissive: 0xd21b1b, emissiveIntensity: 0.5, roughness: 0.3 });
  const indicatorLights = new THREE.MeshStandardMaterial({ color: 0x8a5a00, emissive: 0xff9a00, emissiveIntensity: 0.2, roughness: 0.3 });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = shell) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // ---- lower body -------------------------------------------------------
  add(new THREE.BoxGeometry(1.58, 0.46, 4.02), paint, 0, -0.13, 0);
  // black rocker panels and fender line
  add(new THREE.BoxGeometry(1.6, 0.14, 4.04), blackTrim, 0, -0.36, 0);
  // bonnet and boot
  add(new THREE.BoxGeometry(1.5, 0.1, 1.02), paint, 0, 0.13, 1.42);
  add(new THREE.BoxGeometry(1.5, 0.1, 0.86), paint, 0, 0.13, -1.55);

  // ---- cabin ------------------------------------------------------------
  const cabin = new THREE.Group();
  shell.add(cabin);
  // a hollow shell: waist rail, roof rail, rear wall, floor and a cowl under
  // the windscreen. A solid box here puts painted metal right behind the glass.
  for (const side of [-1, 1]) {
    add(new THREE.BoxGeometry(0.07, 0.26, 1.98), paint, side * 0.685, 0.31, -0.12, cabin);
    add(new THREE.BoxGeometry(0.07, 0.1, 1.98), paint, side * 0.685, 0.73, -0.12, cabin);
  }
  add(new THREE.BoxGeometry(1.44, 0.62, 0.08), paint, 0, 0.44, -1.06, cabin);
  add(new THREE.BoxGeometry(1.44, 0.08, 1.98), blackTrim, 0, 0.15, -0.12, cabin);
  add(new THREE.BoxGeometry(1.44, 0.3, 0.1), paint, 0, 0.26, 0.84, cabin);
  // roof
  add(new THREE.BoxGeometry(1.4, 0.08, 1.92), blackTrim, 0, 0.78, -0.12, cabin);
  // window openings: dark glass planes inset on each side
  for (const side of [-1, 1]) {
    const glassSide = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.5), glass);
    glassSide.position.set(side * 0.725, 0.46, -0.12);
    glassSide.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    cabin.add(glassSide);
    // window frame: a dark rubber surround so the glass is set into the door
    add(new THREE.BoxGeometry(0.03, 0.04, 1.92), blackTrim, side * 0.73, 0.72, -0.12, cabin);
    add(new THREE.BoxGeometry(0.03, 0.04, 1.92), blackTrim, side * 0.73, 0.21, -0.12, cabin);
    add(new THREE.BoxGeometry(0.03, 0.52, 0.04), blackTrim, side * 0.73, 0.46, 0.83, cabin);
    add(new THREE.BoxGeometry(0.03, 0.52, 0.04), blackTrim, side * 0.73, 0.46, -1.07, cabin);
  }
  // windscreen surround
  add(new THREE.BoxGeometry(1.42, 0.04, 0.05), blackTrim, 0, 0.81, 0.86, cabin);
  add(new THREE.BoxGeometry(1.42, 0.04, 0.05), blackTrim, 0, 0.16, 0.95, cabin);
  // windscreen and rear window (tilted)
  const windscreen = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.66), glass);
  windscreen.position.set(0, 0.48, 0.9);
  windscreen.rotation.x = -0.34;
  cabin.add(windscreen);
  const rearWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.58), glass);
  rearWindow.position.set(0, 0.48, -1.13);
  rearWindow.rotation.x = 0.36;
  cabin.add(rearWindow);

  // pillars
  for (const side of [-1, 1]) {
    const aPillar = add(new THREE.BoxGeometry(0.08, 0.68, 0.08), paint, side * 0.68, 0.46, 0.86, cabin);
    aPillar.rotation.x = -0.34;
    add(new THREE.BoxGeometry(0.08, 0.68, 0.08), paint, side * 0.7, 0.46, -1.06, cabin);
    add(new THREE.BoxGeometry(0.07, 0.6, 0.07), paint, side * 0.72, 0.46, -0.12, cabin);
  }

  // chrome side strip
  for (const side of [-1, 1]) {
    add(new THREE.BoxGeometry(0.03, 0.05, 3.5), chrome, side * 0.8, 0.02, 0);
  }

  // ---- doors (separate parts with front-edge hinges) --------------------
  const doors: THREE.Group[] = [];
  const doorSpecs = [
    { side: -1, z: 0.52, length: 1.0 },
    { side: 1, z: 0.52, length: 1.0 },
    { side: -1, z: -0.55, length: 0.95 },
    { side: 1, z: -0.55, length: 0.95 },
  ];
  for (const spec of doorSpecs) {
    const hinge = new THREE.Group();
    hinge.position.set(spec.side * 0.79, -0.13, spec.z + spec.length / 2);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, spec.length), paint);
    panel.position.set(0, 0, -spec.length / 2);
    panel.castShadow = true;
    hinge.add(panel);
    const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(spec.length * 0.82, 0.42), glass);
    doorGlass.position.set(spec.side * 0.026, 0.46, -spec.length / 2);
    doorGlass.rotation.y = spec.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    hinge.add(doorGlass);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.16), chrome);
    handle.position.set(spec.side * 0.03, 0.14, -spec.length * 0.75);
    hinge.add(handle);
    shell.add(hinge);
    doors.push(hinge);
  }

  // ---- bumpers, lights, plates -----------------------------------------
  add(new THREE.BoxGeometry(1.62, 0.16, 0.18), chrome, 0, -0.2, 2.02);
  add(new THREE.BoxGeometry(1.62, 0.16, 0.18), chrome, 0, -0.2, -2.02);
  const headlightMesh = add(new THREE.BoxGeometry(0.36, 0.18, 0.08), headlights, -0.52, 0.06, 2.01);
  add(new THREE.BoxGeometry(0.36, 0.18, 0.08), headlights, 0.52, 0.06, 2.01);
  void headlightMesh;
  add(new THREE.BoxGeometry(0.3, 0.16, 0.07), brakeLights, -0.56, 0.08, -2.01);
  add(new THREE.BoxGeometry(0.3, 0.16, 0.07), brakeLights, 0.56, 0.08, -2.01);
  add(new THREE.BoxGeometry(0.16, 0.1, 0.06), indicatorLights, -0.78, 0.06, 1.99);
  add(new THREE.BoxGeometry(0.16, 0.1, 0.06), indicatorLights, 0.78, 0.06, 1.99);

  const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture('٧٤١٢'), roughness: 0.6 });
  const plateFront = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), plateMat);
  plateFront.position.set(0, -0.24, 2.03);
  shell.add(plateFront);
  const plateRear = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), plateMat);
  plateRear.position.set(0, -0.24, -2.03);
  plateRear.rotation.y = Math.PI;
  shell.add(plateRear);

  // taxi sign on the roof
  const signMat = new THREE.MeshStandardMaterial({ map: signTexture(['تاكسي'], '#f2c11f', '#20180a'), roughness: 0.5, emissive: 0x2a2100, emissiveIntensity: 0.4 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.26), signMat);
  sign.position.set(0, 0.94, -0.1);
  sign.castShadow = true;
  shell.add(sign);

  // mirrors
  for (const side of [-1, 1]) {
    const arm = add(new THREE.BoxGeometry(0.16, 0.04, 0.04), blackTrim, side * 0.84, 0.4, 0.78);
    void arm;
    add(new THREE.BoxGeometry(0.06, 0.14, 0.2), blackTrim, side * 0.93, 0.42, 0.76);
  }

  // wipers
  add(new THREE.BoxGeometry(0.5, 0.02, 0.02), blackTrim, -0.35, 0.24, 0.92);

  // ---- interior ---------------------------------------------------------
  add(new THREE.BoxGeometry(1.34, 0.2, 0.34), dashboardMat, 0, 0.2, 0.68);
  add(new THREE.BoxGeometry(1.3, 0.06, 0.5), dashboardMat, 0, 0.12, 0.5);
  // instrument binnacle
  add(new THREE.BoxGeometry(0.42, 0.16, 0.12), dashboardMat, -0.36, 0.32, 0.62);

  const steering = new THREE.Group();
  steering.position.set(-0.36, 0.4, 0.42);
  steering.rotation.x = -0.42;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 10, 24), blackTrim);
  rim.castShadow = true;
  steering.add(rim);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.02), blackTrim);
    spoke.position.set(0, 0, 0);
    spoke.rotation.z = (i / 3) * Math.PI * 2;
    spoke.position.x = Math.cos(spoke.rotation.z) * 0.09;
    spoke.position.y = Math.sin(spoke.rotation.z) * 0.09;
    steering.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), chrome);
  hub.rotation.x = Math.PI / 2;
  steering.add(hub);
  shell.add(steering);

  // gear lever
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), chrome);
  lever.position.set(-0.12, 0.24, 0.28);
  shell.add(lever);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), blackTrim);
  knob.position.set(-0.12, 0.37, 0.28);
  shell.add(knob);

  // seats
  const seatGeo = new THREE.BoxGeometry(0.52, 0.1, 0.5);
  const backGeo = new THREE.BoxGeometry(0.52, 0.5, 0.12);
  for (const side of [-1, 1]) {
    add(seatGeo, interior, side * 0.34, 0.08, 0.1);
    add(backGeo, interior, side * 0.34, 0.32, -0.15);
  }
  add(new THREE.BoxGeometry(1.24, 0.1, 0.48), interior, 0, 0.08, -0.85);
  add(new THREE.BoxGeometry(1.24, 0.44, 0.12), interior, 0, 0.3, -1.06);

  // rear-view mirror
  add(new THREE.BoxGeometry(0.24, 0.08, 0.03), blackTrim, 0, 0.66, 0.82);

  // radio face
  const radioMat = new THREE.MeshStandardMaterial({ color: 0x101014, emissive: 0x2f6f8a, emissiveIntensity: 0.5, roughness: 0.4 });
  add(new THREE.BoxGeometry(0.3, 0.1, 0.06), radioMat, 0, 0.16, 0.72);

  // ---- wheels -----------------------------------------------------------
  const wheels: THREE.Group[] = [];
  const tyreGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.2, 22);
  tyreGeo.rotateZ(Math.PI / 2);
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xc9c9c9, metalness: 0.85, roughness: 0.3 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, metalness: 0.75, roughness: 0.42 });
  // a black ring with a steel wheel inside it: rim disc, five studs, a hub cap
  const rimGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.205, 18);
  rimGeo.rotateZ(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.215, 12);
  capGeo.rotateZ(Math.PI / 2);
  const studGeo = new THREE.BoxGeometry(0.235, 0.045, 0.045);
  for (let i = 0; i < 4; i++) {
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(tyreGeo, rubber);
    tyre.castShadow = true;
    wheel.add(tyre);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wheel.add(rim);
    const cap = new THREE.Mesh(capGeo, hubMat);
    wheel.add(cap);
    for (let k = 0; k < 4; k++) {
      const stud = new THREE.Mesh(studGeo, hubMat);
      stud.rotation.x = (k / 4) * Math.PI;
      wheel.add(stud);
    }
    root.add(wheel);
    wheels.push(wheel);
  }

  const api: TaxiVisual = {
    root,
    shell,
    wheels,
    steeringWheel: steering,
    doors,
    brakeLights,
    headlights,
    indicatorLights,
    setBraking(braking: boolean) {
      brakeLights.emissiveIntensity = braking ? 2.4 : 0.35;
    },
    setDoor(index: number, openAmount: number) {
      const door = doors[index];
      if (!door) return;
      const side = index % 2 === 0 ? -1 : 1;
      door.rotation.y = side * openAmount * 1.05;
    },
    setIndicators(side: 'none' | 'left' | 'right') {
      indicatorLights.emissiveIntensity = side === 'none' ? 0.15 : 1.6;
      indicatorLights.color.setHex(side === 'left' ? 0x8a5a00 : 0x8a5a00);
    },
    applyBodyRoll(lateralAcceleration: number) {
      const target = THREE.MathUtils.clamp(-lateralAcceleration * 0.016, -0.075, 0.075);
      shell.rotation.z += (target - shell.rotation.z) * 0.15;
    },
  };

  return api;
}
