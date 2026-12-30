// A back-street workshop: a bay with the shutter half up, a lit sign, tyres
// and a drum by the door.
import * as THREE from 'three';
import { signTexture } from './textures';
import { buildApron } from './apron';

export interface Garage {
  group: THREE.Group;
  x: number;
  z: number;
  /** how close the cab has to be to be repaired */
  radius: number;
}

export function createGarage(x: number, z: number, rotation = 0, apron = 0): Garage {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotation;

  const concrete = new THREE.MeshStandardMaterial({ color: 0x8f8b80, roughness: 0.95 });
  const wall = new THREE.MeshStandardMaterial({ color: 0xcfc4ad, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6c7480, roughness: 0.55, metalness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.7 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xfff2c0,
    emissive: 0xffe08a,
    emissiveIntensity: 0.8,
    roughness: 0.4,
  });
  const sign = new THREE.MeshStandardMaterial({
    map: signTexture(['ورشة الأسطى', 'سمكرة ودوكو'], '#14232b', '#ffd76e'),
    roughness: 0.6,
    emissive: 0x1b1207,
    emissiveIntensity: 0.4,
  });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    px: number,
    py: number,
    pz: number,
    rx = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // forecourt slab
  add(new THREE.BoxGeometry(13, 0.12, 11), concrete, 0, 0.06, 0);
  buildApron(group, { width: 18, startZ: 5.5, length: apron, driveway: 9 });
  // workshop block
  add(new THREE.BoxGeometry(11, 4.6, 8), wall, 0, 2.3, -1.4);
  add(new THREE.BoxGeometry(11.4, 0.3, 8.4), dark, 0, 4.7, -1.4);
  // bay floor inside the shutter
  add(new THREE.BoxGeometry(4.4, 0.06, 5.6), dark, -1.6, 0.14, 0.4);
  // roller shutter, half up
  add(new THREE.BoxGeometry(4.6, 1.9, 0.18), steel, -1.6, 2.5, 2.65);
  for (let i = 0; i < 5; i++) {
    add(new THREE.BoxGeometry(4.4, 0.06, 0.22), dark, -1.6, 1.8 + i * 0.36, 2.7);
  }
  // sign over the bay
  add(new THREE.BoxGeometry(5.6, 1.5, 0.2), sign, -1.6, 3.85, 2.75);
  // lamp over the door
  add(new THREE.BoxGeometry(1.2, 0.16, 0.4), lamp, -1.6, 3.0, 2.9);
  // tyre stack
  for (let i = 0; i < 3; i++) {
    add(new THREE.TorusGeometry(0.42, 0.16, 8, 16), rubber, 4.4, 0.3 + i * 0.34, 2.4, Math.PI / 2);
  }
  // oil drum
  add(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12), steel, 5.7, 0.55, 1.1);
  // side door and a window
  add(new THREE.BoxGeometry(1.1, 2.1, 0.1), dark, 2.4, 1.05, 2.65);
  add(new THREE.BoxGeometry(2.2, 1.2, 0.1), lamp, 3.6, 2.4, 2.65);

  return { group, x, z, radius: 9 };
}
