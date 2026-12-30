// A petrol station: forecourt, canopy, two pumps, a small shop and a lit sign.
import * as THREE from 'three';
import { signTexture } from './textures';
import { buildApron } from './apron';

export interface Station {
  group: THREE.Group;
  x: number;
  z: number;
  /** how close the cab has to be to refuel */
  radius: number;
}

export function createStation(x: number, z: number, rotation = 0, apron = 0): Station {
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
  // asphalt from the forecourt out to the street, with a dropped kerb
  buildApron(group, { width: 24, startZ: 6.5, length: apron, driveway: 11 });
  // canopy
  add(new THREE.BoxGeometry(14, 0.55, 10), white, 0, 4.7, 0);
  add(new THREE.BoxGeometry(14.6, 0.2, 10.6), red, 0, 5.05, 0);
  for (const cx of [-6.2, 6.2]) {
    for (const cz of [-4.2, 4.2]) {
      add(new THREE.CylinderGeometry(0.22, 0.22, 4.7, 10), white, cx, 2.35, cz);
    }
  }
  // lit soffit and lamps under the canopy
  add(new THREE.BoxGeometry(14.2, 0.06, 10.2), soffit, 0, 4.1, 0);
  for (const lx of [-4.4, 0, 4.4]) {
    for (const lz of [-2.6, 2.6]) {
      add(new THREE.BoxGeometry(1.5, 0.08, 0.5), glow, lx, 4.04, lz);
    }
  }
  // the lamps under the canopy actually light it: without a source of their
  // own the soffit read as a dark slab from the forecourt
  for (const lx of [-4.2, 4.2]) {
    const bulb = new THREE.PointLight(0xffe6b0, 26, 18, 2);
    bulb.position.set(lx, 4.1, 0);
    group.add(bulb);
  }
  // pumps: a steel body on a plinth, a lit display, a hose and a nozzle on
  // the side, and the price of a litre on a board over each one
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.38, metalness: 0.55 });
  const hose = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.85 });
  // a working pump shows litres and pounds: a lit panel with real digits
  const displayTex = signTexture(["١٢.٤٠ لتر", "١٤٨.٨٠ جنيه"], "#08170f", "#5cffa8", 62);
  const display = new THREE.MeshBasicMaterial({ map: displayTex });
  const priceSign = new THREE.MeshStandardMaterial({
    map: signTexture(["٩٢ أوكتان", "١٢ جنيه / لتر"], "#0d3b26", "#fff8d8", 74),
    roughness: 0.6,
    emissive: 0x120e04,
    emissiveIntensity: 0.35,
  });
  for (const px of [-3.4, 3.4]) {
    // plinth
    add(new THREE.BoxGeometry(1.35, 0.16, 0.95), dark, px, 0.08, 0);
    // body
    add(new THREE.BoxGeometry(0.98, 1.62, 0.6), steel, px, 0.97, 0);
    add(new THREE.BoxGeometry(1.04, 0.26, 0.66), red, px, 1.86, 0);
    add(new THREE.BoxGeometry(1.02, 0.1, 0.64), white, px, 1.99, 0);
    // display on both faces
    add(new THREE.BoxGeometry(0.62, 0.38, 0.03), display, px, 1.42, 0.31);
    add(new THREE.BoxGeometry(0.62, 0.38, 0.03), display, px, 1.42, -0.31);
    // two rows of real buttons, and a card slot under them
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        add(new THREE.BoxGeometry(0.1, 0.08, 0.035), steel, px - 0.18 + col * 0.12, 1.0 - row * 0.12, 0.31);
      }
    }
    add(new THREE.BoxGeometry(0.4, 0.05, 0.035), dark, px, 0.74, 0.31);
    // hose on the side, with the nozzle hanging in its holster
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px + 0.52, 1.5, 0.1),
      new THREE.Vector3(px + 0.78, 1.2, 0.18),
      new THREE.Vector3(px + 0.74, 0.78, 0.22),
      new THREE.Vector3(px + 0.56, 0.62, 0.2),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.045, 8, false), hose);
    tube.castShadow = true;
    group.add(tube);
    add(new THREE.BoxGeometry(0.12, 0.26, 0.1), dark, px + 0.54, 0.72, 0.2);
    add(new THREE.BoxGeometry(0.1, 0.1, 0.24), steel, px + 0.54, 0.86, 0.24);
    // price board over the pump
    add(new THREE.BoxGeometry(1.5, 0.62, 0.08), priceSign, px, 2.55, 0);
  }
  // shop behind the pumps: a real room behind a glazed front, not a painted
  // window. Shell first, then the counter, shelves, fridge and ceiling light
  // you actually see through the glass.
  const shopW = 11;
  const shopD = 4.2;
  const shopZ = -7.4;
  const shopFront = shopZ + shopD / 2;
  add(new THREE.BoxGeometry(shopW, 3.2, 0.22), white, 0, 1.6, shopZ - shopD / 2 + 0.11);
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.22, 3.2, shopD), white, sx * (shopW / 2 - 0.11), 1.6, shopZ);
  }
  add(new THREE.BoxGeometry(shopW, 0.2, shopD), white, 0, 3.1, shopZ);
  add(new THREE.BoxGeometry(shopW + 0.4, 0.34, shopD + 0.4), red, 0, 3.36, shopZ);
  // floor, ceiling light
  add(new THREE.BoxGeometry(shopW - 0.4, 0.08, shopD - 0.2), dark, 0, 0.04, shopZ);
  add(new THREE.BoxGeometry(shopW - 1.6, 0.06, shopD - 1.6), glow, 0, 2.94, shopZ);
  // counter with a register
  add(new THREE.BoxGeometry(3.6, 1.0, 0.8), white, -2.6, 0.55, shopZ + 1.2);
  add(new THREE.BoxGeometry(3.74, 0.08, 0.94), red, -2.6, 1.09, shopZ + 1.2);
  add(new THREE.BoxGeometry(0.56, 0.34, 0.46), dark, -3.5, 1.3, shopZ + 1.2);
  add(new THREE.BoxGeometry(0.38, 0.26, 0.04), glow, -3.5, 1.56, shopZ + 1.42);
  // shelving on the back wall, stacked with goods
  const goods = [0xd94f3d, 0xe8b93c, 0x3f7fb5, 0x4f9d63, 0xd9d3c4, 0xb5573f].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }),
  );
  for (let row = 0; row < 3; row++) {
    const shelfY = 0.62 + row * 0.66;
    add(new THREE.BoxGeometry(5.6, 0.07, 0.56), white, -2.2, shelfY, shopZ - shopD / 2 + 0.42);
    for (let i = 0; i < 9; i++) {
      const mat = goods[(i + row * 2) % goods.length];
      add(
        new THREE.BoxGeometry(0.28, 0.34, 0.34),
        mat,
        -4.9 + i * 0.6,
        shelfY + 0.21,
        shopZ - shopD / 2 + 0.42,
      );
    }
  }
  // drinks fridge, glowing green behind glass
  add(new THREE.BoxGeometry(1.4, 2.1, 0.8), white, 4.2, 1.05, shopZ - shopD / 2 + 0.5);
  const fridgeGlow = new THREE.MeshBasicMaterial({ color: 0xcdf3d6 });
  add(new THREE.BoxGeometry(1.2, 1.7, 0.06), fridgeGlow, 4.2, 1.15, shopZ - shopD / 2 + 0.92);
  const bottle = new THREE.MeshStandardMaterial({ color: 0x2f7d4a, roughness: 0.35, metalness: 0.1 });
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4; i++) {
      add(
        new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8),
        bottle,
        3.72 + i * 0.32,
        0.55 + row * 0.5,
        shopZ - shopD / 2 + 0.9,
      );
    }
  }
  // glazed front and door
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xb9d2da,
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.22,
  });
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(shopW - 0.4, 2.9), glass);
  frontGlass.position.set(0, 1.55, shopFront - 0.02);
  group.add(frontGlass);
  // mullions and the door frame
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8f9499, roughness: 0.45, metalness: 0.4 });
  for (const mx of [-5.2, -3.4, 1.4, 5.2]) {
    add(new THREE.BoxGeometry(0.1, 3.0, 0.12), frameMat, mx, 1.5, shopFront);
  }
  add(new THREE.BoxGeometry(shopW - 0.3, 0.14, 0.16), frameMat, 0, 2.98, shopFront);
  add(new THREE.BoxGeometry(0.12, 2.3, 0.14), frameMat, 2.9, 1.15, shopFront);
  add(new THREE.BoxGeometry(0.12, 2.3, 0.14), frameMat, 4.3, 1.15, shopFront);
  add(new THREE.BoxGeometry(1.5, 0.12, 0.16), frameMat, 3.6, 2.3, shopFront);
  add(new THREE.BoxGeometry(0.05, 0.5, 0.06), frameMat, 3.05, 1.1, shopFront + 0.08);
  // price sign by the road
  add(new THREE.CylinderGeometry(0.17, 0.17, 6.2, 8), white, -9.2, 3.1, 5.4);
  add(new THREE.BoxGeometry(3.6, 1.3, 0.3), white, -9.2, 6.5, 5.4);
  // the price itself is a flat face on the road side: a lit box reads as a
  // blank white panel from the street, because its face carries no texture
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 1.05),
    new THREE.MeshBasicMaterial({ map: signTexture(['٩٢ أوكتان', '١٢ جنيه / لتر'], '#0d3b26', '#fff8d8', 74) }),
  );
  board.position.set(-9.2, 6.5, 5.56);
  group.add(board);

  return { group, x, z, radius: 9 };
}
