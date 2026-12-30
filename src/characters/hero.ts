// The driver on foot: a simple rigged figure built from primitives, with a
// procedural walk cycle. Replaced by a proper humanoid + animations later.
import * as THREE from 'three';

export interface HeroVisual {
  root: THREE.Group;
  update(dt: number, speed: number, turn: number): void;
  setVisible(visible: boolean): void;
}

export function createHero(shirt = 0xdfe7ee, trousers = 0x2f3a46, skin = 0xa9744f): HeroVisual {
  const root = new THREE.Group();

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: trousers, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x191411, roughness: 0.9 });

  const body = new THREE.Group();
  root.add(body);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.54, 0.22), shirtMat);
  torso.position.y = 1.22;
  torso.castShadow = true;
  body.add(torso);

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.22), trouserMat);
  hips.position.y = 0.9;
  hips.castShadow = true;
  body.add(hips);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.09, 8), skinMat);
  neck.position.y = 1.53;
  body.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skinMat);
  head.position.y = 1.66;
  head.castShadow = true;
  body.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.68;
  body.add(hair);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.05), skinMat);
  nose.position.set(0, 1.65, 0.12);
  body.add(nose);

  const armGeo = new THREE.BoxGeometry(0.12, 0.46, 0.13);
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  for (const [group, side] of [[armL, -1], [armR, 1]] as Array<[THREE.Group, number]>) {
    group.position.set(side * 0.255, 1.44, 0);
    const upper = new THREE.Mesh(armGeo, shirtMat);
    upper.position.y = -0.23;
    upper.castShadow = true;
    group.add(upper);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.09), skinMat);
    hand.position.y = -0.5;
    group.add(hand);
    body.add(group);
  }

  const legGeo = new THREE.BoxGeometry(0.14, 0.62, 0.15);
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  for (const [group, side] of [[legL, -1], [legR, 1]] as Array<[THREE.Group, number]>) {
    group.position.set(side * 0.11, 0.86, 0);
    const thigh = new THREE.Mesh(legGeo, trouserMat);
    thigh.position.y = -0.31;
    thigh.castShadow = true;
    group.add(thigh);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.26), shoeMat);
    foot.position.set(0, -0.66, 0.05);
    group.add(foot);
    body.add(group);
  }

  let phase = 0;
  let lean = 0;

  return {
    root,
    update(dt: number, speed: number, turn: number) {
      const stride = Math.min(1, speed / 3.2);
      phase += dt * (2.4 + stride * 5.6);
      const swing = Math.sin(phase) * 0.55 * stride;
      const counter = Math.sin(phase + Math.PI) * 0.4 * stride;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -counter;
      armR.rotation.x = counter;
      // a small bob and a lean into the turn
      body.position.y = Math.abs(Math.sin(phase)) * 0.035 * stride;
      lean += (turn * 0.12 - lean) * Math.min(1, dt * 6);
      body.rotation.z = -lean;
      body.rotation.x = stride * 0.06;
    },
    setVisible(visible: boolean) {
      root.visible = visible;
    },
  };
}
