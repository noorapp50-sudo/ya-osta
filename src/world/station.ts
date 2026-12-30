// A petrol station: forecourt, canopy, two pumps, a small shop and a lit sign.
import * as THREE from 'three';

export interface Station {
  group: THREE.Group;
  x: number;
  z: number;
  /** how close the cab has to be to refuel */
  radius: number;
}

export function createStation(x: number, z: number, rotation = 0): Station {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotation;

  const concrete = new THREE.MeshStandardMaterial({ color: 0x9d9a90, roughness: 0.95 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e7e0, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xbf3a2b, roughness: 0.65 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.6 });
  const glow = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    roughness: 0.4,
    emissive: 0xffdf8a,
    emissiveIntensity: 0.55,
  });
  // the canopy underside would otherwise read as a dark slab from the road
  // the underside of a canopy is lit by its own lamps: an unlit standard
  // material reads as a brown slab from the forecourt, so this one ignores
  // lighting and stays the colour of painted steel
  const soffit = new THREE.MeshBasicMaterial({ color: 0xeee9dc });

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    px: number,
    py: number,
    pz: number,
    ry = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // forecourt
  add(new THREE.BoxGeometry(17, 0.14, 13), concrete, 0, 0.07, 0);
  // canopy
  add(new THREE.BoxGeometry(14, 0.55, 10), white, 0, 4.7, 0);
  add(new THREE.BoxGeometry(14.6, 0.2, 10.6), red, 0, 5.05, 0);
  for (const cx of [-6.2, 6.2]) {
    for (const cz of [-4.2, 4.2]) {
      add(new THREE.CylinderGeometry(0.22, 0.22, 4.7, 10), white, cx, 2.35, cz);
    }
  }
  // lit soffit and lamps under the canopy
  add(new THREE.BoxGeometry(13.6, 0.08, 9.6), soffit, 0, 4.4, 0);
  for (const lx of [-4.4, 0, 4.4]) {
    for (const lz of [-2.6, 2.6]) {
      add(new THREE.BoxGeometry(1.5, 0.1, 0.5), glow, lx, 4.34, lz);
    }
  }
  // the lamps under the canopy actually light it: without a source of their
  // own the soffit read as a dark slab from the forecourt
  for (const lx of [-4.2, 4.2]) {
    const bulb = new THREE.PointLight(0xffe6b0, 26, 18, 2);
    bulb.position.set(lx, 4.1, 0);
    group.add(bulb);
  }
  // pumps
  for (const px of [-3.4, 3.4]) {
    add(new THREE.BoxGeometry(0.95, 1.5, 0.62), white, px, 0.88, 0);
    add(new THREE.BoxGeometry(1.0, 0.22, 0.7), red, px, 1.72, 0);
    add(new THREE.BoxGeometry(0.52, 0.42, 0.07), dark, px, 1.1, 0.33);
    add(new THREE.BoxGeometry(0.12, 1.1, 0.12), dark, px + 0.6, 0.7, 0);
  }
  // shop behind the pumps
  add(new THREE.BoxGeometry(11, 3.2, 4.2), white, 0, 1.6, -7.4);
  add(new THREE.BoxGeometry(11.4, 0.32, 4.6), red, 0, 3.32, -7.4);
  add(new THREE.BoxGeometry(2.6, 1.7, 0.1), glow, 0, 1.55, -5.24);
  add(new THREE.BoxGeometry(1.4, 2.1, 0.1), dark, 3.6, 1.05, -5.24);
  // price sign by the road
  add(new THREE.CylinderGeometry(0.17, 0.17, 6.2, 8), white, -9.2, 3.1, 5.4);
  add(new THREE.BoxGeometry(3.6, 1.3, 0.32), glow, -9.2, 6.5, 5.4);
  add(new THREE.BoxGeometry(3.2, 0.9, 0.06), dark, -9.2, 6.5, 5.6);

  return { group, x, z, radius: 9 };
}
