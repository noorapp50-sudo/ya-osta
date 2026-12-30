// A police checkpoint on the road: a raised island, a booth with a light bar,
// a barrier arm and a radar sign facing the traffic.
import * as THREE from 'three';
import { signTexture } from './textures';

export interface Checkpoint {
  group: THREE.Group;
  x: number;
  z: number;
  /** how close the cab has to be for the radar to read it */
  radius: number;
  /** km/h allowed through the checkpoint */
  limitKmh: number;
  fine: number;
}

export function createCheckpoint(x: number, z: number, rotation = 0): Checkpoint {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotation;

  const concrete = new THREE.MeshStandardMaterial({ color: 0x9d9a90, roughness: 0.95 });
  const white = new THREE.MeshStandardMaterial({ color: 0xeceae2, roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x21303a,
    roughness: 0.25,
    metalness: 0.35,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.65 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1f3d5c, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffe08a,
    emissiveIntensity: 0.7,
    roughness: 0.4,
  });
  const beacon = new THREE.MeshStandardMaterial({
    color: 0x2b6cff,
    emissive: 0x2b6cff,
    emissiveIntensity: 1.1,
    roughness: 0.35,
  });
  const sign = new THREE.MeshStandardMaterial({
    map: signTexture(['رادار ٤٠'], '#b4231a', '#ffffff', 92),
    roughness: 0.6,
  });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    px: number,
    py: number,
    pz: number,
    ry = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // raised island the booth stands on
  add(new THREE.BoxGeometry(3.4, 0.3, 4.6), concrete, 5.4, 0.15, 0);
  for (let i = 0; i < 5; i++) {
    add(new THREE.BoxGeometry(3.4, 0.06, 0.34), i % 2 === 0 ? red : white, 5.4, 0.31, -1.8 + i * 0.9);
  }
  // booth
  add(new THREE.BoxGeometry(2.4, 2.9, 2.8), white, 5.4, 1.75, 0);
  add(new THREE.BoxGeometry(2.5, 0.75, 2.9), glass, 5.4, 2.15, 0);
  add(new THREE.BoxGeometry(3.0, 0.22, 3.4), blue, 5.4, 3.32, 0);
  add(new THREE.BoxGeometry(3.0, 0.12, 3.4), dark, 5.4, 3.46, 0);
  // light bar on the roof
  add(new THREE.BoxGeometry(1.6, 0.18, 0.34), beacon, 5.4, 3.6, 0);
  add(new THREE.BoxGeometry(0.34, 0.18, 0.34), red, 5.4, 3.6, 0);
  // door and a lit window on the traffic side
  add(new THREE.BoxGeometry(0.95, 2.05, 0.1), dark, 4.85, 1.33, 1.45);
  add(new THREE.BoxGeometry(0.9, 0.7, 0.1), lamp, 6.0, 2.15, 1.45);
  // barrier arm across the lane, with its post and counterweight
  add(new THREE.CylinderGeometry(0.17, 0.17, 1.3, 10), dark, 3.9, 0.95, 0.2);
  add(new THREE.BoxGeometry(0.2, 0.2, 7.0), white, 3.9, 1.45, -3.3);
  for (let i = 0; i < 6; i++) {
    add(new THREE.BoxGeometry(0.24, 0.24, 0.52), red, 3.9, 1.45, -0.9 - i * 1.1);
  }
  add(new THREE.BoxGeometry(0.5, 0.5, 0.5), dark, 3.9, 1.45, 0.45);
  // radar sign on a pole, facing the traffic coming in
  // two legs, clear of the face: a single centre pole crossed the lettering
  add(new THREE.CylinderGeometry(0.11, 0.11, 3.6, 10), white, 6.9, 1.8, 3.3);
  add(new THREE.CylinderGeometry(0.11, 0.11, 3.6, 10), white, 6.9, 1.8, 5.9);
  // the face has to look down the road at the cars coming in, not at the booth
  add(new THREE.BoxGeometry(3.4, 2.2, 0.14), sign, 6.75, 3.7, 4.6, -Math.PI / 2);
  add(new THREE.BoxGeometry(0.5, 0.22, 0.3), lamp, 6.9, 4.4, 4.6);

  return { group, x, z, radius: 13, limitKmh: 45, fine: 100 };
}
