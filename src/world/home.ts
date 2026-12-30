// The hero's home building: entrance, lobby, a working elevator with sliding
// doors and a metal gate, and a landing on the fifth floor.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { signTexture, windowTexture } from './textures';
import { figure } from './city/pedestrians';

const FLOOR_HEIGHT = 3.2;
const HOME_FLOOR = 5;

export class HomeBuilding {
  readonly group = new THREE.Group();
  readonly position: THREE.Vector3;
  private car: THREE.Group;
  private carBody: RAPIER.RigidBody;
  private doors: THREE.Mesh[] = [];
  private gate: THREE.Mesh;
  private doorAmount = 0;
  private doorTarget = 0;
  private targetFloor = 0;
  private carFloor = 0;
  private velocity = 0;
  private state: 'idle' | 'moving' = 'idle';
  readonly flatDoorPosition: THREE.Vector3 = new THREE.Vector3();

  constructor(scene: THREE.Scene, world: RAPIER.World, position: THREE.Vector3) {
    this.position = position;
    scene.add(this.group);

    const concrete = new THREE.MeshStandardMaterial({ color: 0xd8c8a8, roughness: 0.92 });
    const darkConcrete = new THREE.MeshStandardMaterial({ color: 0xb09a78, roughness: 0.95 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x6f7a80, roughness: 0.45, metalness: 0.7 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d3f, roughness: 0.35, metalness: 0.8 });

    // ---- shell -----------------------------------------------------------
    // Hollow box: four walls and a roof, with a doorway gap in the street wall,
    // so the player can actually walk into the lobby.
    const height = (HOME_FLOOR + 4) * FLOOR_HEIGHT;
    const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concrete);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    wall(18, height, 0.5, 0, height / 2, -7); // back
    wall(0.5, height, 14, -8.75, height / 2, 0); // left
    wall(0.5, height, 14, 8.75, height / 2, 0); // right
    wall(18, 0.4, 14, 0, height, 0); // roof
    // street wall with a 2.8 m doorway
    wall(7.6, height, 0.5, -5.2, height / 2, 7);
    wall(7.6, height, 0.5, 5.2, height / 2, 7);
    wall(2.8, height - 3.4, 0.5, 0, 3.4 + (height - 3.4) / 2, 7);

    // windows on every face, not just the street one: a blank plaster wall
    // next to the station filled a quarter of the frame
    const windowMat = new THREE.MeshStandardMaterial({ map: windowTexture(), roughness: 0.35, metalness: 0.12 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8 });
    // the glass sits just proud of the wall face: buried inside the 0.5 m wall
    // the whole facade read as blank plaster, which is what the player saw.
    // Egyptian apartment windows: 1.4 m wide on a 2 m pitch, 1.5 m tall, so a
    // floor of the street face carries nine of them, not five rooms-sized holes.
    const winGeo = new THREE.PlaneGeometry(1.4, 1.5);
    const sillGeo = new THREE.BoxGeometry(1.6, 0.09, 0.26);
    const wins: { x: number; y: number; z: number; ry: number }[] = [];
    const sills: { x: number; y: number; z: number; ry: number }[] = [];
    const addWindow = (x: number, y: number, z: number, axis: 'x' | 'z', out: number) => {
      const ry = axis === 'z' ? (out > 0 ? 0 : Math.PI) : out > 0 ? Math.PI / 2 : -Math.PI / 2;
      wins.push({ x, y, z, ry });
      sills.push({ x, y: y - 0.8, z, ry });
    };
    for (let floor = 1; floor < HOME_FLOOR + 4; floor++) {
      const wy = floor * FLOOR_HEIGHT + 1.5;
      for (let i = -4; i <= 4; i++) {
        addWindow(i * 2.0, wy, 7.32, 'z', 1);
        addWindow(i * 2.0, wy, -7.32, 'z', -1);
      }
      for (let j = -2; j <= 2; j++) {
        addWindow(-9.06, wy, j * 2.4, 'x', -1);
        addWindow(9.06, wy, j * 2.4, 'x', 1);
      }
      // a thin balcony band: a 22 cm slab and a light balustrade, not the
      // metre-deep grey stripe that read as a storey-high band
      const slab = new THREE.Mesh(new THREE.BoxGeometry(17, 0.22, 1.0), darkConcrete);
      slab.position.set(0, floor * FLOOR_HEIGHT - 0.15, 7.6);
      slab.castShadow = true;
      this.group.add(slab);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(17, 0.92, 0.05), frameMat);
      rail.position.set(0, floor * FLOOR_HEIGHT + 0.45, 8.06);
      this.group.add(rail);
      const handrail = new THREE.Mesh(new THREE.BoxGeometry(17, 0.07, 0.09), steel);
      handrail.position.set(0, floor * FLOOR_HEIGHT + 0.94, 8.06);
      this.group.add(handrail);
    }
    const placeInstanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: { x: number; y: number; z: number; ry: number }[]) => {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      const mtx = new THREE.Matrix4();
      const quat = new THREE.Quaternion();
      const eul = new THREE.Euler();
      const p = new THREE.Vector3();
      const one = new THREE.Vector3(1, 1, 1);
      list.forEach((w, i) => {
        eul.set(0, w.ry, 0);
        quat.setFromEuler(eul);
        p.set(w.x, w.y, w.z);
        mtx.compose(p, quat, one);
        mesh.setMatrixAt(i, mtx);
      });
      mesh.instanceMatrix.needsUpdate = true;
      this.group.add(mesh);
      return mesh;
    };
    placeInstanced(winGeo, windowMat, wins);
    placeInstanced(sillGeo, frameMat, sills);

    // ---- entrance --------------------------------------------------------
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x5d7f78, roughness: 0.92 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 2.2), canopyMat);
    canopy.position.set(0, 3.3, 8);
    canopy.castShadow = true;
    this.group.add(canopy);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.6),
      new THREE.MeshStandardMaterial({ map: signTexture(['عمارة النور'], '#123c31', '#f5d67a'), roughness: 0.7 }),
    );
    // beside the door, clear of the canopy, and proud of the wall face
    plaque.scale.set(0.56, 0.6, 1);
    plaque.position.set(-2.45, 2.0, 7.3);
    this.group.add(plaque);

    // the door itself: two dark leaves with glass, brass handles and a threshold
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb08d3f, roughness: 0.35, metalness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x2f3b41, roughness: 0.2, metalness: 0.25 });
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.34, 2.75, 0.09), doorMat);
      leaf.position.set(side * 0.7, 1.375, 7.0);
      leaf.castShadow = true;
      this.group.add(leaf);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.0, 0.06), glassMat);
      pane.position.set(side * 0.7, 1.95, 7.06);
      this.group.add(pane);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), brassMat);
      handle.position.set(side * 0.12, 1.15, 7.09);
      this.group.add(handle);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.3, 0.24), frameMat);
    lintel.position.set(0, 2.9, 7.14);
    this.group.add(lintel);
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 1.0), new THREE.MeshStandardMaterial({ color: 0xb0a898, roughness: 0.9 }));
    step.position.set(0, 0.08, 7.75);
    step.receiveShadow = true;
    this.group.add(step);

    // intercom with a bell and a row of name buttons, beside the door
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.07), new THREE.MeshStandardMaterial({ color: 0x3b3f42, roughness: 0.5, metalness: 0.4 }));
    panel.position.set(1.72, 1.5, 7.3);
    this.group.add(panel);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), brassMat);
    bell.rotation.x = Math.PI / 2;
    bell.position.set(1.72, 1.68, 7.35);
    this.group.add(bell);
    for (let k = 0; k < 6; k++) {
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.02), brassMat);
      btn.position.set(1.72, 1.56 - k * 0.06, 7.34);
      this.group.add(btn);
    }

    // the ground floor is a wall of windows with grilles, a bench and a plant,
    // not a blank strip of plaster
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0x3f4a44, roughness: 0.6, metalness: 0.35 });
    for (const gx of [-7.9, -6.3]) {
      const gwin = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.15), windowMat);
      gwin.position.set(gx, 1.95, 7.32);
      this.group.add(gwin);
      for (let k = -2; k <= 2; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.2, 0.035), grilleMat);
        bar.position.set(gx + k * 0.26, 1.95, 7.36);
        this.group.add(bar);
      }
      const sillG = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 0.26), frameMat);
      sillG.position.set(gx, 1.3, 7.33);
      this.group.add(sillG);
    }
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.42), new THREE.MeshStandardMaterial({ color: 0x7a5a36, roughness: 0.85 }));
    seat.position.y = 0.45;
    bench.add(seat);
    for (const sx of [-0.7, 0.7]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.38), grilleMat);
      leg.position.set(sx, 0.22, 0);
      bench.add(leg);
    }
    bench.position.set(-4.6, 0, 7.0);
    bench.castShadow = true;
    this.group.add(bench);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.9 }));
    pot.position.set(-1.95, 0.21, 7.15);
    this.group.add(pot);
    const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.95 }));
    shrub.scale.set(1, 1.15, 1);
    shrub.position.set(-1.95, 0.72, 7.15);
    this.group.add(shrub);

    // what an Egyptian ground floor actually carries along the wall: a drain
    // pipe, the electricity box, a notice board, and a lip on the door canopy
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0xb3b0a4, roughness: 0.8 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, height - 0.4, 10), pipeMat);
    pipe.position.set(-8.55, (height - 0.4) / 2, 7.34);
    this.group.add(pipe);
    for (let k = 1; k < 6; k++) {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.1), pipeMat);
      clamp.position.set(-8.55, k * 3.2 - 0.4, 7.32);
      this.group.add(clamp);
    }
    const elec = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.22), new THREE.MeshStandardMaterial({ color: 0x9aa09a, roughness: 0.6, metalness: 0.3 }));
    elec.position.set(-5.1, 1.7, 7.32);
    this.group.add(elec);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 0.08), new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.85 }));
    board.position.set(-3.15, 1.75, 7.3);
    this.group.add(board);
    for (let k = 0; k < 3; k++) {
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.36), new THREE.MeshStandardMaterial({ color: 0xf2efe4, roughness: 0.95 }));
      paper.position.set(-3.4 + (k % 2) * 0.34, 2.05 - Math.floor(k / 2) * 0.45, 7.35);
      this.group.add(paper);
    }
    const lip = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.34, 0.08), canopyMat);
    lip.position.set(0, 3.15, 9.05);
    this.group.add(lip);

    // the bawwab standing by the entrance, in a galabeya
    const doorman = figure();
    const dMats: Record<keyof typeof doorman, THREE.MeshStandardMaterial> = {
      skin: new THREE.MeshStandardMaterial({ color: 0xa9744f, roughness: 0.8 }),
      shirt: new THREE.MeshStandardMaterial({ color: 0xe0dbcd, roughness: 0.9 }),
      armLShirt: new THREE.MeshStandardMaterial({ color: 0xe0dbcd, roughness: 0.9 }),
      armRShirt: new THREE.MeshStandardMaterial({ color: 0xe0dbcd, roughness: 0.9 }),
      armLSkin: new THREE.MeshStandardMaterial({ color: 0xa9744f, roughness: 0.8 }),
      armRSkin: new THREE.MeshStandardMaterial({ color: 0xa9744f, roughness: 0.8 }),
      hips: new THREE.MeshStandardMaterial({ color: 0x6b6152, roughness: 0.9 }),
      thighL: new THREE.MeshStandardMaterial({ color: 0x6b6152, roughness: 0.9 }),
      thighR: new THREE.MeshStandardMaterial({ color: 0x6b6152, roughness: 0.9 }),
      calfL: new THREE.MeshStandardMaterial({ color: 0x6b6152, roughness: 0.9 }),
      calfR: new THREE.MeshStandardMaterial({ color: 0x6b6152, roughness: 0.9 }),
      shoeL: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.7 }),
      shoeR: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.7 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.9 }),
    };
    const bawwab = new THREE.Group();
    for (const k of Object.keys(doorman) as (keyof typeof doorman)[]) {
      const part = new THREE.Mesh(doorman[k], dMats[k]);
      part.castShadow = true;
      bawwab.add(part);
    }
    bawwab.position.set(-3.3, 0, 6.5);
    bawwab.rotation.y = -0.35;
    this.group.add(bawwab);

    // ---- lobby -----------------------------------------------------------
    const lobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0xb9ab92, roughness: 0.8 }));
    lobbyFloor.position.set(0, 0.1, 2.5);
    lobbyFloor.receiveShadow = true;
    this.group.add(lobbyFloor);

    const lobbyWallMat = new THREE.MeshStandardMaterial({ color: 0xcfc3ac, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 8), lobbyWallMat);
      wall.position.set(side * 5, 1.6, 2.5);
      this.group.add(wall);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 0.3), lobbyWallMat);
    backWall.position.set(0, 1.6, -1.4);
    this.group.add(backWall);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 8), lobbyWallMat);
    ceiling.position.set(0, 3.2, 2.5);
    this.group.add(ceiling);

    // ---- elevator shaft --------------------------------------------------
    const shaftX = 0;
    const shaftZ = -0.2;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(3, FLOOR_HEIGHT * (HOME_FLOOR + 1), 3), new THREE.MeshStandardMaterial({ color: 0x3a3a3d, roughness: 0.9 }));
    shaft.position.set(shaftX, (FLOOR_HEIGHT * (HOME_FLOOR + 1)) / 2, shaftZ - 1.6);
    this.group.add(shaft);

    // sliding doors on the lobby side
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.4, 0.08), steel);
      panel.position.set(side * 0.63, 1.2, shaftZ + 0.05);
      this.group.add(panel);
      this.doors.push(panel);
    }
    // the old metal gate behind the doors
    this.gate = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.3, 0.05), brass);
    this.gate.position.set(0, 1.2, shaftZ - 0.12);
    this.group.add(this.gate);

    // call button
    const button = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0xffcc55, emissive: 0xffaa22, emissiveIntensity: 0.8 }));
    button.rotation.x = Math.PI / 2;
    button.position.set(1.7, 1.3, 0.06);
    this.group.add(button);

    // ---- fifth-floor landing and the flat --------------------------------
    const landingY = HOME_FLOOR * FLOOR_HEIGHT;
    const landing = new THREE.Mesh(new THREE.BoxGeometry(10, 0.24, 8), new THREE.MeshStandardMaterial({ color: 0xa89a83, roughness: 0.85 }));
    landing.position.set(0, landingY + 0.12, 2.5);
    landing.receiveShadow = true;
    this.group.add(landing);

    const flatDoor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.1), new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.7 }));
    flatDoor.position.set(2.4, landingY + 1.1, 1.2);
    this.group.add(flatDoor);
    const flatDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.08), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8 }));
    flatDoorFrame.position.set(2.4, landingY + 1.2, 1.26);
    this.group.add(flatDoorFrame);
    this.flatDoorPosition = new THREE.Vector3(2.4, landingY, 2.2);

    // the flat itself, behind the landing wall
    const roomY = landingY;
    const roomFloor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 6.4), new THREE.MeshStandardMaterial({ color: 0x8a6f52, roughness: 0.8 }));
    roomFloor.position.set(0, roomY + 0.1, -4.2);
    roomFloor.receiveShadow = true;
    this.group.add(roomFloor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe3d8c4, roughness: 0.9 });
    const roomWall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      mesh.position.set(x, roomY + y, z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    roomWall(9, 1.1, 0.2, 0, 0.55, -7.3);
    roomWall(2.2, 0.9, 0.2, -3.4, 2.55, -7.3);
    roomWall(2.2, 0.9, 0.2, 3.4, 2.55, -7.3);
    const windowGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.1),
      new THREE.MeshPhysicalMaterial({ color: 0xbcd7e4, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0 }),
    );
    windowGlass.position.set(0, roomY + 2, -7.2);
    this.group.add(windowGlass);
    const windowLight = new THREE.PointLight(0xfff0d0, 30, 18, 2);
    windowLight.position.set(0, roomY + 2, -6.6);
    this.group.add(windowLight);
    roomWall(0.2, 3, 6.4, -4.5, 1.5, -4.2);
    roomWall(0.2, 3, 6.4, 4.5, 1.5, -4.2);
    roomWall(3.1, 3, 0.2, -2.95, 1.5, -1.1);
    roomWall(3.1, 3, 0.2, 2.95, 1.5, -1.1);
    const roomCeiling = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 6.4), wallMat);
    roomCeiling.position.set(0, roomY + 3, -4.2);
    this.group.add(roomCeiling);

    // furniture: bed, wardrobe, TV, kitchenette, rug
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c4128, roughness: 0.7 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cf, roughness: 0.95 });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 2.1), woodMat);
    bed.position.set(-3.2, roomY + 0.35, -5.4);
    bed.castShadow = true;
    this.group.add(bed);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 2), clothMat);
    mattress.position.set(-3.2, roomY + 0.63, -5.4);
    this.group.add(mattress);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.42), new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.95 }));
    pillow.position.set(-3.2, roomY + 0.8, -6.1);
    this.group.add(pillow);

    const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.1, 0.6), woodMat);
    wardrobe.position.set(3.6, roomY + 1.05, -6.6);
    wardrobe.castShadow = true;
    this.group.add(wardrobe);

    const tvStand = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.45), woodMat);
    tvStand.position.set(0, roomY + 0.25, -1.45);
    this.group.add(tvStand);
    const tv = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.85, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0d0f12, emissive: 0x1b3a52, emissiveIntensity: 0.6, roughness: 0.35 }),
    );
    tv.position.set(0, roomY + 1.05, -1.5);
    this.group.add(tv);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.6), new THREE.MeshStandardMaterial({ color: 0x9aa0a3, roughness: 0.5, metalness: 0.3 }));
    counter.position.set(-3.1, roomY + 0.45, -1.6);
    this.group.add(counter);

    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), new THREE.MeshStandardMaterial({ color: 0x8c3f3a, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.4, roomY + 0.22, -4);
    this.group.add(rug);

    const lamp = new THREE.PointLight(0xffe0a8, 42, 16, 2);
    const fill = new THREE.PointLight(0xbfd0e0, 12, 14, 2);
    fill.position.set(0, roomY + 2.2, -5.6);
    this.group.add(fill);
    lamp.position.set(0, roomY + 2.7, -4.2);
    this.group.add(lamp);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffe0a0, emissiveIntensity: 2 }));
    bulb.position.copy(lamp.position);
    this.group.add(bulb);

    // ---- elevator car ----------------------------------------------------
    this.car = new THREE.Group();
    const carFloor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 2.4), new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.7 }));
    this.car.add(carFloor);
    const carWallMat = new THREE.MeshStandardMaterial({ color: 0x7a6a55, roughness: 0.75 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 2.4), carWallMat);
      wall.position.set(side * 1.2, 1.15, 0);
      this.car.add(wall);
    }
    const carBack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.3, 0.1), carWallMat);
    carBack.position.set(0, 1.15, -1.2);
    this.car.add(carBack);
    const carRoof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 2.4), carWallMat);
    carRoof.position.set(0, 2.3, 0);
    this.car.add(carRoof);
    // mirror on the back wall
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshStandardMaterial({ color: 0xa8b6bd, metalness: 1, roughness: 0.15 }));
    mirror.position.set(0, 1.5, -1.14);
    this.car.add(mirror);
    this.car.position.set(shaftX, 0.06, shaftZ - 0.9);
    this.group.add(this.car);

    this.carBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x + shaftX, position.y + 0.06, position.z + shaftZ - 0.9));
    world.createCollider(RAPIER.ColliderDesc.cuboid(1.2, 0.06, 1.2).setFriction(0.9), this.carBody);

    // ---- colliders -------------------------------------------------------
    const addBox = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(position.x + x, position.y + y, position.z + z));
      world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setFriction(0.8), body);
    };
    // lobby floor, walls, ceiling, shell sides, entrance pillars
    addBox(10, 0.2, 8, 0, 0.1, 2.5);
    addBox(0.3, 3.2, 8, -5, 1.6, 2.5);
    addBox(0.3, 3.2, 8, 5, 1.6, 2.5);
    addBox(10, 3.2, 0.3, 0, 1.6, -1.4);
    addBox(10, 0.2, 8, 0, 3.25, 2.5);
    addBox(7.6, height, 0.5, -5.2, height / 2, 7);
    addBox(7.6, height, 0.5, 5.2, height / 2, 7);
    addBox(2.8, height - 3.4, 0.5, 0, 3.4 + (height - 3.4) / 2, 7);
    addBox(10, 0.24, 8, 0, HOME_FLOOR * FLOOR_HEIGHT + 0.12, 2.5); // fifth-floor landing
    addBox(9, 0.2, 6.4, 0, HOME_FLOOR * FLOOR_HEIGHT + 0.1, -4.2); // flat floor
    addBox(9, 3, 0.2, 0, HOME_FLOOR * FLOOR_HEIGHT + 1.5, -7.3);
    addBox(0.2, 3, 6.4, -4.5, HOME_FLOOR * FLOOR_HEIGHT + 1.5, -4.2);
    addBox(0.2, 3, 6.4, 4.5, HOME_FLOOR * FLOOR_HEIGHT + 1.5, -4.2);
    addBox(3.1, 3, 0.2, -2.95, HOME_FLOOR * FLOOR_HEIGHT + 1.5, -1.1);
    addBox(3.1, 3, 0.2, 2.95, HOME_FLOOR * FLOOR_HEIGHT + 1.5, -1.1);
    addBox(18, height, 0.5, 0, height / 2, -7);
    addBox(0.5, height, 14, -8.75, height / 2, 0);
    addBox(0.5, height, 14, 8.75, height / 2, 0);

    this.group.position.copy(position);
  }

  get elevatorFloor(): number {
    return Math.round(this.carFloor);
  }

  get isMoving(): boolean {
    return this.state === 'moving';
  }

  /** World position of the elevator car centre. */
  carCentre(): THREE.Vector3 {
    return new THREE.Vector3(this.position.x, this.position.y + this.carFloor * FLOOR_HEIGHT + 0.1, this.position.z - 0.9);
  }

  requestFloor(floor: number): void {
    this.targetFloor = Math.max(0, Math.min(HOME_FLOOR, floor));
    if (this.targetFloor !== this.carFloor) {
      this.state = 'moving';
      this.doorTarget = 0;
    }
  }

  setDoors(open: boolean): void {
    if (this.state === 'moving') return;
    this.doorTarget = open ? 1 : 0;
  }

  update(dt: number): void {
    this.doorAmount += (this.doorTarget - this.doorAmount) * Math.min(1, dt * 5);
    this.doors.forEach((panel, i) => {
      const side = i === 0 ? -1 : 1;
      panel.position.x = side * (0.63 + this.doorAmount * 1.15);
    });
    this.gate.position.z = -0.12 + this.doorAmount * 0.9;

    if (this.state === 'moving') {
      const target = this.targetFloor * FLOOR_HEIGHT;
      const diff = target - this.carFloor;
      this.velocity += Math.sign(diff) * 6 * dt;
      this.velocity = Math.max(-2.4, Math.min(2.4, this.velocity));
      this.carFloor += this.velocity * dt;
      if (Math.abs(target - this.carFloor) < 0.05) {
        this.carFloor = target;
        this.velocity = 0;
        this.state = 'idle';
        this.doorTarget = 1;
      }
      this.car.position.y = 0.06 + this.carFloor;
      this.carBody.setNextKinematicTranslation({
        x: this.position.x,
        y: this.position.y + 0.06 + this.carFloor,
        z: this.position.z - 0.9,
      });
    }
  }
}

export const HOME_BUILDING_FLOOR = HOME_FLOOR;
export const HOME_FLOOR_HEIGHT = FLOOR_HEIGHT;
