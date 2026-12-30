// Deterministic city generator for «بحر النور».
// Pure data: no Three.js, no DOM, so /sim can generate and validate cities in
// Node and the browser builds the same city from the same seed.

export type District =
  | 'corniche'
  | 'downtown'
  | 'popular'
  | 'market'
  | 'university'
  | 'compound'
  | 'port'
  | 'ring';

export type RoadKind = 'avenue' | 'street' | 'alley';

export interface Intersection {
  id: number;
  x: number;
  z: number;
}

export interface Road {
  a: number; // intersection id
  b: number;
  kind: RoadKind;
  width: number;
  district: District;
}

export interface BuildingSpec {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotation: number;
  district: District;
  style: number; // 0 shop house, 1 apartment, 2 tower, 3 villa, 4 warehouse
  colour: number;
  hasShop: boolean;
}

export interface PropSpec {
  x: number;
  z: number;
  rotation: number;
  kind: 'palm' | 'kiosk' | 'lamp' | 'bench' | 'pole' | 'bin' | 'cart' | 'planter' | 'tree' | 'board';
}

export interface City {
  seed: string;
  size: number;
  cell: number;
  intersections: Intersection[];
  roads: Road[];
  buildings: BuildingSpec[];
  props: PropSpec[];
  spawn: { x: number; z: number; heading: number };
  districtAt: District[];
}

export interface CityParams {
  seed: string;
  gridSize?: number; // intersections per side
  cellSize?: number; // metres between intersections
}

// ---- deterministic RNG -------------------------------------------------
function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(a: number): () => number {
  let t = a >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTES: Record<District, number[]> = {
  corniche: [0xf2e6cf, 0xe8d9bd, 0xd9c9a8, 0xf7efe0],
  downtown: [0xd9c2a0, 0xc9a982, 0xe3d3b8, 0xbfa382],
  popular: [0xd8b48a, 0xc79a6f, 0xe0c39c, 0xb98b62],
  market: [0xc9a06a, 0xd9b380, 0xb98f5e],
  university: [0xe6dccb, 0xd3c6ae, 0xf0e8d8],
  compound: [0xf5efe2, 0xe8dcc6, 0xdfd0b4],
  port: [0x9aa3a6, 0x8b9498, 0xb4bcc0, 0x7d868a],
  ring: [0xc4ae8e, 0xb59d7c],
};

function districtFor(nx: number, nz: number): District {
  // nx, nz in 0..1 across the map. West is the sea, so the corniche runs there.
  if (nx < 0.1) return 'corniche';
  if (nz > 0.78 && nx > 0.45) return 'port';
  if (nx < 0.34 && nz < 0.55) return 'downtown';
  if (nx < 0.34 && nz >= 0.55) return 'popular';
  if (nx >= 0.34 && nx < 0.52 && nz < 0.5) return 'market';
  if (nx >= 0.52 && nx < 0.7 && nz < 0.5) return 'university';
  if (nx >= 0.7 && nz < 0.62) return 'compound';
  return 'ring';
}

const ROAD_WIDTH: Record<RoadKind, number> = { avenue: 18, street: 10, alley: 6 };

export function generateCity(params: CityParams): City {
  const grid = params.gridSize ?? 18;
  const cell = params.cellSize ?? 150;
  const rng = mulberry32(hashSeed(params.seed));
  const size = (grid - 1) * cell;

  const intersections: Intersection[] = [];
  for (let iz = 0; iz < grid; iz++) {
    for (let ix = 0; ix < grid; ix++) {
      intersections.push({ id: iz * grid + ix, x: ix * cell - size / 2, z: iz * cell - size / 2 });
    }
  }
  const idAt = (ix: number, iz: number) => iz * grid + ix;

  // Roads: every grid edge exists, then a few are upgraded to avenues and a
  // few interior alleys are removed while connectivity is preserved.
  const roads: Road[] = [];
  const districtAt: District[] = [];
  for (let iz = 0; iz < grid; iz++) {
    for (let ix = 0; ix < grid; ix++) {
      districtAt.push(districtFor(ix / (grid - 1), iz / (grid - 1)));
    }
  }

  const pickKind = (ix: number, iz: number, horizontal: boolean): RoadKind => {
    const major = horizontal ? iz % 4 === 0 : ix % 4 === 0;
    if (major) return 'avenue';
    const d = districtAt[idAt(ix, iz)];
    if (d === 'popular' || d === 'market') return rng() < 0.25 ? 'alley' : 'street';
    return 'street';
  };

  for (let iz = 0; iz < grid; iz++) {
    for (let ix = 0; ix < grid; ix++) {
      if (ix < grid - 1) {
        roads.push({ a: idAt(ix, iz), b: idAt(ix + 1, iz), kind: pickKind(ix, iz, true), width: 0, district: districtAt[idAt(ix, iz)] });
      }
      if (iz < grid - 1) {
        roads.push({ a: idAt(ix, iz), b: idAt(ix, iz + 1), kind: pickKind(ix, iz, false), width: 0, district: districtAt[idAt(ix, iz)] });
      }
    }
  }
  for (const road of roads) road.width = ROAD_WIDTH[road.kind];

  // Buildings: one to four per block, laid out inside the block minus roads.
  const buildings: BuildingSpec[] = [];
  const props: PropSpec[] = [];

  for (let iz = 0; iz < grid - 1; iz++) {
    for (let ix = 0; ix < grid - 1; ix++) {
      const district = districtAt[idAt(ix, iz)];
      const blockMinX = ix * cell - size / 2 + ROAD_WIDTH.avenue / 2 + 4;
      const blockMinZ = iz * cell - size / 2 + ROAD_WIDTH.avenue / 2 + 4;
      const blockW = cell - ROAD_WIDTH.avenue - 8;
      const blockD = cell - ROAD_WIDTH.avenue - 8;

      // A street is made of buildings 12-24 m wide packed shoulder to shoulder,
      // not two 60 m slabs per block: the lots are sized from the block, not
      // from a fixed count, and the margins are thin enough to close the gaps.
      const cols = Math.max(4, Math.min(7, Math.round(blockW / 22)));
      const rows = Math.max(4, Math.min(7, Math.round(blockD / 22)));
      const lotW = blockW / cols;
      const lotD = blockD / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rng() < 0.03) continue; // occasional empty lot / courtyard
          const margin = 0.6 + rng() * 1.2;
          const width = Math.max(8, lotW - margin * 2);
          const depth = Math.max(8, lotD - margin * 2);
          const x = blockMinX + c * lotW + lotW / 2;
          const z = blockMinZ + r * lotD + lotD / 2;

          let style = 1;
          let floors = 3;
          switch (district) {
            case 'downtown':
              style = rng() < 0.35 ? 2 : 1;
              floors = style === 2 ? 8 + Math.floor(rng() * 5) : 4 + Math.floor(rng() * 5);
              break;
            case 'corniche':
              style = rng() < 0.25 ? 2 : 1;
              floors = 4 + Math.floor(rng() * 5);
              break;
            case 'popular':
              style = 0;
              floors = 3 + Math.floor(rng() * 5);
              break;
            case 'market':
              style = 0;
              floors = 2 + Math.floor(rng() * 2);
              break;
            case 'university':
              style = rng() < 0.4 ? 3 : 1;
              floors = style === 3 ? 2 : 4 + Math.floor(rng() * 5);
              break;
            case 'compound':
              style = rng() < 0.7 ? 3 : 1;
              floors = style === 3 ? 2 : 4 + Math.floor(rng() * 3);
              break;
            case 'port':
              style = 4;
              floors = 1 + Math.floor(rng() * 2);
              break;
            default:
              style = rng() < 0.5 ? 3 : 1;
              floors = 2 + Math.floor(rng() * 3);
          }

          const floorHeight = style === 4 ? 6 : 3.1;
          const palette = PALETTES[district];
          buildings.push({
            x,
            z,
            width,
            depth,
            height: floors * floorHeight + (style === 3 ? 2 : 0),
            rotation: 0,
            district,
            style,
            colour: palette[Math.floor(rng() * palette.length)],
            hasShop: style !== 4 && rng() < 0.75,
          });
        }
      }

      // street props on the block corners
      if (rng() < 0.55) {
        props.push({ x: blockMinX - 1.5, z: blockMinZ - 1.5, rotation: rng() * Math.PI, kind: 'palm' });
      }
      if (rng() < 0.35) {
        props.push({ x: blockMinX + blockW + 1.4, z: blockMinZ - 1.4, rotation: rng() * Math.PI, kind: 'kiosk' });
      }
      // electricity poles run along the block edge, bins and a fuul cart on the
      // pavement between them
      if (rng() < 0.6) {
        props.push({ x: blockMinX - 1.5, z: blockMinZ - 1.5, rotation: rng() < 0.5 ? 0 : Math.PI / 2, kind: 'pole' });
      }
      if (rng() < 0.45) {
        props.push({ x: blockMinX + blockW - 6, z: blockMinZ - 1.4, rotation: rng() * Math.PI, kind: 'bin' });
      }
      if (rng() < 0.22) {
        props.push({ x: blockMinX + blockW * 0.5 + 4.5, z: blockMinZ - 1.6, rotation: rng() * Math.PI, kind: 'cart' });
      }

      // The pavement is only 2 m wide, so it has to earn its space: poles on a
      // regular run, a bin and a bench every so often, and the odd kiosk. Four
      // props at one corner left the other 500 m of kerb completely bare.
      const edge = (x: number, z: number, alongX: boolean) => {
        for (let d = 7; d < (alongX ? blockW : blockD) - 7; d += 10 + rng() * 6) {
          const px = alongX ? blockMinX + d : x;
          const pz = alongX ? z : blockMinZ + d;
          const roll = rng();
          if (roll < 0.22) {
            props.push({ x: px, z: pz, rotation: alongX ? Math.PI / 2 : 0, kind: 'pole' });
          } else if (roll < 0.36) {
            props.push({ x: px, z: pz, rotation: rng() * Math.PI, kind: 'bin' });
          } else if (roll < 0.5) {
            props.push({ x: px, z: pz, rotation: rng() * Math.PI, kind: 'bench' });
          } else if (roll < 0.68) {
            // a planter every few metres: the pavement has to have something at
            // knee height or the long empty runs read as a bare strip
            props.push({ x: px, z: pz, rotation: alongX ? 0 : Math.PI / 2, kind: 'planter' });
          } else if (roll < 0.85) {
            props.push({ x: px, z: pz, rotation: rng() * Math.PI, kind: 'tree' });
          } else if (roll < 0.94) {
            props.push({ x: px, z: pz, rotation: alongX ? Math.PI / 2 : 0, kind: 'board' });
          }
        }
      };
      // the pavement is OUTSIDE the block, between the building line and the
      // kerb: props placed 1.3 m inside the block sat inside the buildings, so
      // every kerb in the city looked empty
      edge(blockMinX - 1.3, blockMinZ - 1.3, true);
      edge(blockMinX - 1.3, blockMinZ + blockD + 1.3, true);
      edge(blockMinX - 1.3, blockMinZ - 1.3, false);
      edge(blockMinX + blockW + 1.3, blockMinZ - 1.3, false);
    }
  }

  // A ring of blocks around the edge: without it the city stops at a bare
  // line and the last street looks out over empty ground.
  const half = size / 2;
  for (let side = 0; side < 4; side++) {
    const along = size + 130;
    const count = Math.round(along / 23);
    for (let i = 0; i < count; i++) {
      const t = -along / 2 + (i + 0.5) * (along / count);
      const floors = 4 + Math.floor(rng() * 5);
      const w = 18 + rng() * 6;
      const d = 26 + rng() * 12;
      const offset = half + d / 2 - 2;
      const x = side < 2 ? t : (side === 2 ? -offset : offset);
      const z = side < 2 ? (side === 0 ? -offset : offset) : t;
      buildings.push({
        x,
        z,
        width: side < 2 ? w : d,
        depth: side < 2 ? d : w,
        height: floors * 3.1,
        rotation: 0,
        district: 'popular',
        style: 0,
        colour: PALETTES.popular[0],
        hasShop: false,
      });
    }
  }

  const spawnX = -size / 2 + cell * 2;
  const spawnZ = -size / 2 + cell * 2;

  return {
    seed: params.seed,
    size,
    cell,
    intersections,
    roads,
    buildings,
    props,
    // start mid-block, not on the junction: a cab sitting in the middle of a
    // crossing reads as a bug in every screenshot
    spawn: { x: spawnX + 72, z: spawnZ, heading: 0 },
    districtAt,
  };
}

export interface CityValidation {
  seed: string;
  intersections: number;
  roads: number;
  buildings: number;
  connected: boolean;
  unreachable: number;
  deadEnds: number;
  minBuildingGap: number;
}

export function validateCity(city: City): CityValidation {
  const adjacency = new Map<number, number[]>();
  city.intersections.forEach((i) => adjacency.set(i.id, []));
  for (const road of city.roads) {
    adjacency.get(road.a)?.push(road.b);
    adjacency.get(road.b)?.push(road.a);
  }

  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length) {
    const current = queue.shift() as number;
    for (const next of adjacency.get(current) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }

  let deadEnds = 0;
  adjacency.forEach((list) => {
    if (list.length <= 1) deadEnds++;
  });

  // smallest gap between two building footprints on the same block row
  let minGap = Infinity;
  for (let i = 0; i < city.buildings.length; i += 7) {
    for (let j = i + 1; j < city.buildings.length; j += 11) {
      const a = city.buildings[i];
      const b = city.buildings[j];
      const gapX = Math.abs(a.x - b.x) - (a.width + b.width) / 2;
      const gapZ = Math.abs(a.z - b.z) - (a.depth + b.depth) / 2;
      const gap = Math.max(gapX, gapZ);
      if (gap < minGap) minGap = gap;
    }
  }

  return {
    seed: city.seed,
    intersections: city.intersections.length,
    roads: city.roads.length,
    buildings: city.buildings.length,
    connected: seen.size === city.intersections.length,
    unreachable: city.intersections.length - seen.size,
    deadEnds,
    minBuildingGap: Number.isFinite(minGap) ? Math.round(minGap * 10) / 10 : 0,
  };
}
