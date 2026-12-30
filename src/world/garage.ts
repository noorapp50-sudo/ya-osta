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
  // workshop block, hollow: back and side walls, a roof, and a front wall with
  // a 4.6 m bay opening, so the lit bay and the car on it can be seen
  add(new THREE.BoxGeometry(11, 4.6, 0.3), wall, 0, 2.3, -5.25);
  add(new THREE.BoxGeometry(0.3, 4.6, 8), wall, -5.35, 2.3, -1.4);
  add(new THREE.BoxGeometry(0.3, 4.6, 8), wall, 5.35, 2.3, -1.4);
  add(new THREE.BoxGeometry(11, 0.3, 8), wall, 0, 4.45, -1.4);
  add(new THREE.BoxGeometry(11.4, 0.3, 8.4), dark, 0, 4.7, -1.4);
  // front wall either side of the bay, and the lintel over it
  add(new THREE.BoxGeometry(3.2, 4.6, 0.3), wall, -3.9, 2.3, 2.55);
  add(new THREE.BoxGeometry(3.2, 4.6, 0.3), wall, 3.9, 2.3, 2.55);
  add(new THREE.BoxGeometry(4.6, 1.7, 0.3), wall, 0, 3.75, 2.55);
  // bay floor inside the shutter
  add(new THREE.BoxGeometry(4.4, 0.06, 5.6), dark, -1.6, 0.14, 0.4);
  // roller shutter, rolled up out of the way so the bay and the car on it show
  add(new THREE.BoxGeometry(4.6, 0.95, 0.22), steel, -1.6, 3.05, 2.65);
  for (let i = 0; i < 4; i++) {
    add(new THREE.BoxGeometry(4.4, 0.06, 0.26), dark, -1.6, 2.7 + i * 0.22, 2.7);
  }
  // strip light inside the bay
  add(new THREE.BoxGeometry(3.4, 0.08, 0.3), lamp, -1.6, 4.2, 0.6);
  const bayLight = new THREE.PointLight(0xffe9c0, 26, 12, 2);
  bayLight.position.set(-1.6, 3.6, 0.6);
  group.add(bayLight);
  // sign over the bay
  add(new THREE.BoxGeometry(4.2, 1.05, 0.18), sign, -1.4, 3.95, 2.72);
  // lamp over the door
  add(new THREE.BoxGeometry(1.2, 0.16, 0.4), lamp, -1.6, 3.0, 2.9);
  // tyres: round rings with a hub, stacked with a small offset so the tread
  // reads as separate tyres instead of one black block
  const hub = new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.55, metalness: 0.4 });
  for (let i = 0; i < 4; i++) {
    const tx = 4.35 + (i % 2) * 0.07;
    add(new THREE.TorusGeometry(0.4, 0.145, 12, 28), rubber, tx, 0.27 + i * 0.31, 2.4, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.23, 0.23, 0.2, 20), hub, tx, 0.27 + i * 0.31, 2.4);
  }
  // one tyre leaning against the wall, so the shape reads from the street
  add(new THREE.TorusGeometry(0.4, 0.145, 12, 28), rubber, 5.35, 0.44, 2.62);
  add(new THREE.CylinderGeometry(0.23, 0.23, 0.18, 20), hub, 5.35, 0.44, 2.62, Math.PI / 2);
  // oil drum
  add(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12), steel, 5.7, 0.55, 1.1);
  // side door and a window
  add(new THREE.BoxGeometry(1.1, 2.1, 0.1), dark, 2.4, 1.05, 2.65);
  // a real window beside the door: frame, sill and glass, with the bay's light
  // behind it, so it is not a blank cream rectangle
  const frame = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.35 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xa8c6d2,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.42,
  });
  add(new THREE.BoxGeometry(2.5, 1.5, 0.14), frame, 3.6, 2.4, 2.6);
  add(new THREE.BoxGeometry(2.1, 1.1, 0.02), lamp, 3.6, 2.4, 2.53);
  add(new THREE.BoxGeometry(2.1, 1.1, 0.05), glass, 3.6, 2.4, 2.68);
  add(new THREE.BoxGeometry(0.07, 1.1, 0.09), frame, 3.6, 2.4, 2.7);
  add(new THREE.BoxGeometry(2.62, 0.1, 0.24), frame, 3.6, 1.62, 2.72);

  return { group, x, z, radius: 9 };
}
