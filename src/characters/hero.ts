// A low-poly humanoid built from capsules: the driver on foot, and the
// passengers waiting for a lift. Joints are real pivots so the walk cycle bends
// knees and elbows instead of swinging whole boxes.
import * as THREE from 'three';

export interface HeroVisual {
  root: THREE.Group;
  update(dt: number, speed: number, turn: number): void;
  setVisible(visible: boolean): void;
  setHail(hailing: boolean): void;
}

export function createHero(shirt = 0xdfe7ee, trousers = 0x2f3a46, skin = 0xa9744f): HeroVisual {
  const root = new THREE.Group();

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.82 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: trousers, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.68 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x191411, roughness: 0.92 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.35 });

  const body = new THREE.Group();
  root.add(body);

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    return m;
  };

  // pelvis + torso: a slightly tapered chest reads better than a box
  const pelvis = mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.2, 12), trouserMat);
  pelvis.position.y = 1.0;
  pelvis.scale.z = 0.74;
  body.add(pelvis);

  const torso = mesh(new THREE.CylinderGeometry(0.175, 0.145, 0.44, 14), shirtMat);
  torso.position.y = 1.265;
  torso.scale.z = 0.7;
  body.add(torso);

  const chest = mesh(new THREE.SphereGeometry(0.185, 14, 10), shirtMat);
  chest.position.y = 1.45;
  chest.scale.set(1.0, 0.5, 0.68);
  body.add(chest);

  const collar = mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.05, 12), shirtMat);
  collar.position.y = 1.5;
  body.add(collar);

  const neck = mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 10), skinMat);
  neck.position.y = 1.535;
  body.add(neck);

  const head = mesh(new THREE.SphereGeometry(0.115, 16, 14), skinMat);
  head.position.y = 1.665;
  head.scale.set(0.94, 1.1, 1.0);
  body.add(head);

  const hair = mesh(new THREE.SphereGeometry(0.119, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.set(0, 1.675, -0.008);
  hair.scale.set(0.96, 1.08, 1.02);
  body.add(hair);

  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.0165, 8, 8), eyeMat);
    eye.position.set(side * 0.042, 1.678, 0.1);
    body.add(eye);
  }
  const nose = mesh(new THREE.BoxGeometry(0.032, 0.045, 0.045), skinMat);
  nose.position.set(0, 1.645, 0.108);
  body.add(nose);
  const brow = mesh(new THREE.BoxGeometry(0.155, 0.014, 0.02), hairMat);
  brow.position.set(0, 1.706, 0.096);
  body.add(brow);

  // arms: shirt sleeve down to the elbow, bare forearm, then a hand
  const arms: Array<{ shoulder: THREE.Group; elbow: THREE.Group }> = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.198, 1.44, 0);
    body.add(shoulder);

    const sleeve = mesh(new THREE.CapsuleGeometry(0.058, 0.2, 4, 10), shirtMat);
    sleeve.position.y = -0.155;
    shoulder.add(sleeve);

    const elbow = new THREE.Group();
    elbow.position.y = -0.31;
    shoulder.add(elbow);

    const forearm = mesh(new THREE.CapsuleGeometry(0.048, 0.19, 4, 10), skinMat);
    forearm.position.y = -0.145;
    elbow.add(forearm);

    const hand = mesh(new THREE.SphereGeometry(0.055, 10, 8), skinMat);
    hand.position.y = -0.3;
    hand.scale.set(0.85, 1.1, 0.7);
    elbow.add(hand);

    arms.push({ shoulder, elbow });
  }

  const legs: Array<{ hip: THREE.Group; knee: THREE.Group }> = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.92, 0);
    body.add(hip);

    const thigh = mesh(new THREE.CapsuleGeometry(0.085, 0.27, 4, 10), trouserMat);
    thigh.position.y = -0.22;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);

    const shin = mesh(new THREE.CapsuleGeometry(0.068, 0.25, 4, 10), trouserMat);
    shin.position.y = -0.2;
    knee.add(shin);

    const foot = mesh(new THREE.BoxGeometry(0.105, 0.085, 0.245), shoeMat);
    foot.position.set(0, -0.445, 0.045);
    knee.add(foot);

    legs.push({ hip, knee });
  }

  let phase = 0;
  let lean = 0;
  let hail = false;
  let hailBlend = 0;

  return {
    root,
    setVisible(visible: boolean) {
      root.visible = visible;
    },
    setHail(hailing: boolean) {
      hail = hailing;
    },
    update(dt: number, speed: number, turn: number) {
      const stride = Math.min(1, speed / 3.2);
      phase += dt * (2.2 + stride * 5.4);
      hailBlend += ((hail ? 1 : 0) - hailBlend) * Math.min(1, dt * 5);

      const swing = Math.sin(phase) * 0.58 * stride;
      const counter = Math.sin(phase + Math.PI) * 0.42 * stride;

      // legs: swing at the hip, and the knee folds on the way back
      legs[0].hip.rotation.x = swing;
      legs[1].hip.rotation.x = -swing;
      legs[0].knee.rotation.x = Math.max(0, -swing) * 1.15 + stride * 0.12;
      legs[1].knee.rotation.x = Math.max(0, swing) * 1.15 + stride * 0.12;

      // arms: counter-swing, with a little elbow bend
      const idleSway = Math.sin(phase * 0.6) * 0.045 * (1 - stride);
      arms[0].shoulder.rotation.x = -counter + idleSway;
      arms[0].shoulder.rotation.z = 0.09;
      arms[0].elbow.rotation.x = 0.22 + stride * 0.28;
      arms[1].shoulder.rotation.x = counter - idleSway;
      arms[1].shoulder.rotation.z = -0.09;
      arms[1].elbow.rotation.x = 0.22 + stride * 0.28;

      // hailing: right arm up and waving, so a passenger reads as waiting
      if (hailBlend > 0.01) {
        const wave = Math.sin(phase * 3.4) * 0.22;
        arms[1].shoulder.rotation.x = -counter * (1 - hailBlend) + (-2.35 + wave) * hailBlend;
        arms[1].shoulder.rotation.z = -0.09 * (1 - hailBlend) + 0.34 * hailBlend;
        arms[1].elbow.rotation.x = (0.22 + stride * 0.28) * (1 - hailBlend) + 0.5 * hailBlend;
      }

      body.position.y = Math.abs(Math.sin(phase)) * 0.035 * stride + Math.sin(phase * 0.6) * 0.006 * (1 - stride);
      lean += (turn * 0.12 - lean) * Math.min(1, dt * 6);
      body.rotation.z = -lean;
      body.rotation.x = stride * 0.06;
    },
  };
}
