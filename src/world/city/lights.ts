// Traffic signals at the junctions around the player. One pole per approach,
// three lamps, a fixed cycle, and a query the traffic field uses to stop cars.
import * as THREE from 'three';
import type { City, Road } from './generator';

export interface SignalField {
  group: THREE.Group;
  update(dt: number): void;
  /** true when the approach is showing red and a car should hold at the line */
  isRed(road: Road, dir: 1 | -1): boolean;
}

const CYCLE = 14; // seconds: green 5.5, amber 1.5, red 5.5, amber 1.5
const GREEN = 5.5;
const AMBER = 1.5;

export function createSignals(city: City, focus: THREE.Vector3): SignalField {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.7, metalness: 0.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x24282a, roughness: 0.8 });
  const lampGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.11, 4.2, 8);
  const headGeo = new THREE.BoxGeometry(0.34, 0.92, 0.26);

  interface Lamp { red: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial; horizontal: boolean }
  const lamps: Lamp[] = [];

  const near = city.intersections
    .filter((i) => Math.hypot(i.x - focus.x, i.z - focus.z) < 320)
    .slice(0, 12);

  // How far from the junction centre the pole must stand so it sits on the
  // pavement and not in a traffic lane: the widest road leaving this node.
  const kerbOffset = (node: { x: number; z: number }): number => {
    let half = 0;
    for (const road of city.roads) {
      const a = city.intersections[road.a];
      const b = city.intersections[road.b];
      if ((a === node || b === node) && road.width / 2 > half) half = road.width / 2;
    }
    return half + 1.3;
  };

  for (const node of near) {
    const off = kerbOffset(node);
    for (const [dx, dz, horizontal] of [[1, 0, true], [-1, 0, true], [0, 1, false], [0, -1, false]] as Array<[number, number, boolean]>) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(node.x + dx * off, 2.1, node.z + dz * off);
      pole.castShadow = true;
      group.add(pole);

      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(node.x + dx * off, 4.0, node.z + dz * off);
      group.add(head);

      const red = new THREE.MeshStandardMaterial({ color: 0x5a0d0d, emissive: 0xd21b1b, emissiveIntensity: 0.1, roughness: 0.4 });
      const amber = new THREE.MeshStandardMaterial({ color: 0x6b4a05, emissive: 0xffa000, emissiveIntensity: 0.1, roughness: 0.4 });
      const green = new THREE.MeshStandardMaterial({ color: 0x0d4a22, emissive: 0x2fd35f, emissiveIntensity: 0.1, roughness: 0.4 });
      [red, amber, green].forEach((mat, k) => {
        const lamp = new THREE.Mesh(lampGeo, mat);
        // sit the lamps proud of the head, on the face that looks at the road
        lamp.position.set(node.x + dx * off - dx * 0.16, 4.34 - k * 0.3, node.z + dz * off - dz * 0.16);
        group.add(lamp);
      });
      lamps.push({ red, amber, green, horizontal });
    }
  }

  let clock = 0;
  const update = (dt: number): void => {
    clock = (clock + dt) % CYCLE;
    const phaseA = clock < GREEN ? 'green' : clock < GREEN + AMBER ? 'amber' : 'red';
    const phaseB = clock >= CYCLE / 2
      ? clock < CYCLE / 2 + GREEN ? 'green' : clock < CYCLE / 2 + GREEN + AMBER ? 'amber' : 'red'
      : 'red';
    for (const lamp of lamps) {
      const phase = lamp.horizontal ? phaseA : phaseB;
      lamp.red.emissiveIntensity = phase === 'red' ? 1.8 : 0.06;
      lamp.amber.emissiveIntensity = phase === 'amber' ? 1.8 : 0.06;
      lamp.green.emissiveIntensity = phase === 'green' ? 1.6 : 0.06;
    }
  };

  const isRed = (road: Road, dir: 1 | -1): boolean => {
    const a = city.intersections[road.a];
    const b = city.intersections[road.b];
    const horizontal = Math.abs(a.z - b.z) < 0.01;
    void dir;
    const phaseA = clock < GREEN ? 'green' : clock < GREEN + AMBER ? 'amber' : 'red';
    const phaseB = clock >= CYCLE / 2
      ? clock < CYCLE / 2 + GREEN ? 'green' : clock < CYCLE / 2 + GREEN + AMBER ? 'amber' : 'red'
      : 'red';
    return (horizontal ? phaseA : phaseB) !== 'green';
  };

  return { group, update, isRed };
}
