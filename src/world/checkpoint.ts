// A police checkpoint on the road: booth, barrier arm, radar sign. Drive
// through it over the limit and the fine comes out of the day's takings.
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
  const white = new THREE.MeshStandardMaterial({ color: 0xe7e5dd, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.65 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x22415f, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 });
  const glow = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffe08a,
    emissiveIntensity: 0.6,
    roughness: 0.4,
  });
  const sign = new THREE.MeshStandardMaterial({
    map: signTexture(['رادار', '٤٠'], '#f3efe4', '#8a1d14'),
    roughness: 0.6,
  });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    px: number,
    py: number,
    pz: number,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.rotation.z = rz;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // concrete island the booth stands on
  add(new THREE.BoxGeometry(2.6, 0.18, 3.2), concrete, 5.2, 0.09, 0);
  // booth
  add(new THREE.BoxGeometry(2.2, 2.6, 2.6), white, 5.2, 1.4, 0);
  add(new THREE.BoxGeometry(2.4, 0.18, 2.8), blue, 5.2, 2.78, 0);
  add(new THREE.BoxGeometry(1.3, 0.9, 0.08), dark, 4.2, 1.7, 1.32);
  add(new THREE.BoxGeometry(1.0, 0.9, 0.08), glow, 6.0, 1.7, 1.32);
  // barrier arm across the lane
  add(new THREE.BoxGeometry(0.16, 0.16, 7.2), red, 3.9, 1.15, -3.4);
  for (let i = 0; i < 5; i++) {
    add(new THREE.BoxGeometry(0.18, 0.2, 0.5), white, 3.9, 1.15, -1.2 - i * 1.4);
  }
  add(new THREE.CylinderGeometry(0.16, 0.16, 1.2, 8), dark, 3.9, 0.6, 0.1);
  // radar sign on the near side
  add(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), white, 6.6, 1.2, 3.4);
  add(new THREE.BoxGeometry(1.7, 1.1, 0.1), sign, 6.6, 2.6, 3.4);
  // striped kerb paint on the island edge
  for (let i = 0; i < 4; i++) {
    add(new THREE.BoxGeometry(0.12, 0.2, 0.6), red, 3.95, 0.2, -1.4 + i * 0.9);
  }

  return { group, x, z, radius: 13, limitKmh: 45, fine: 100 };
}
