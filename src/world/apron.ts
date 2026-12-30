// The paved approach from a building's frontage out to the street: asphalt
// instead of the city's paving, a kerb and a pavement along the road, and a
// driveway gap you can actually drive through. Built in the owner's local
// space, so the caller only has to point +z at the street.
import * as THREE from 'three';
import { asphaltTexture } from './textures';

export interface ApronOptions {
  /** width of the asphalt apron, across the frontage */
  width: number;
  /** local z where the apron starts (the frontage edge) */
  startZ: number;
  /** how far the apron runs out towards the street */
  length: number;
  /** width of the driveway opening in the kerb */
  driveway: number;
}

export function buildApron(group: THREE.Group, o: ApronOptions): void {
  if (o.length <= 0.5) return;
  const tex = asphaltTexture(Math.max(2, Math.round(o.length / 4)));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const asphalt = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0x8b8b88,
    roughness: 0.92,
    metalness: 0.02,
  });
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.9 });
  const walkMat = new THREE.MeshStandardMaterial({ color: 0xc4beb2, roughness: 0.95 });
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xe8e4d6, roughness: 0.8 });

  const midZ = o.startZ + o.length / 2;
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(o.width, o.length), asphalt);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, 0.02, midZ);
  apron.receiveShadow = true;
  group.add(apron);

  // pavement and kerb along the street, split by the driveway opening
  const walkDepth = 2.2;
  const walkZ = o.startZ + o.length - walkDepth / 2;
  const gap = Math.min(o.driveway, o.width - 6);
  const sideW = (o.width - gap) / 2;
  for (const s of [-1, 1]) {
    const cx = s * (gap / 2 + sideW / 2);
    const walk = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.16, walkDepth), walkMat);
    walk.position.set(cx, 0.08, walkZ);
    walk.receiveShadow = true;
    walk.castShadow = true;
    group.add(walk);
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(sideW, 0.22, 0.28), kerbMat);
    kerb.position.set(cx, 0.11, o.startZ + o.length - 0.14);
    kerb.receiveShadow = true;
    group.add(kerb);
  }
  // the kerb also wraps the two corners of the driveway, so the opening reads
  // as a dropped kerb rather than a hole in the pavement
  for (const s of [-1, 1]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, walkDepth), kerbMat);
    corner.position.set(s * (gap / 2), 0.11, walkZ);
    group.add(corner);
  }

  // guide lines up the driveway, worn and dashed like a forecourt entrance
  const dashes = Math.max(2, Math.floor((o.length - walkDepth) / 3));
  for (let i = 0; i < dashes; i++) {
    for (const s of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.4), paintMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(s * 2.2, 0.035, o.startZ + 1.4 + i * 3);
      group.add(line);
    }
  }
}
