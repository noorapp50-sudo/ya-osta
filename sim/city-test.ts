import { generateCity, validateCity } from '../src/world/city/generator';

const seeds = ['bahar-noor', 'port-said', 'delta', 'ostaa', 'nile', 'suez', 'mina', 'lighthouse', 'corniche', 'tram'];
const rows = seeds.map((seed) => validateCity(generateCity({ seed })));
console.table(rows);

const bySeed = seeds.map((seed) => {
  const a = generateCity({ seed });
  const b = generateCity({ seed });
  return JSON.stringify(a.buildings.slice(0, 20)) === JSON.stringify(b.buildings.slice(0, 20));
});
console.log('deterministic per seed:', bySeed.every(Boolean));
const distinct = new Set(seeds.map((s) => JSON.stringify(generateCity({ seed: s }).buildings.slice(0, 5)))).size;
console.log('distinct layouts:', distinct, 'of', seeds.length);
