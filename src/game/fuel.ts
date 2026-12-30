// The cab's tank. It drains while the cab is driven, and an empty tank stops it
// until the driver refuels at a station.
export interface FuelSystem {
  readonly litres: number;
  readonly capacity: number;
  /** 0..1, what the gauge shows */
  readonly ratio: number;
  readonly empty: boolean;
  readonly pricePerLitre: number;
  update(dt: number, speedKmh: number, throttle: number): void;
  /** fills the tank and returns how many litres went in */
  fillToFull(): number;
}

const CAPACITY = 40;
const PRICE_PER_LITRE = 12;
/** litres a second at a steady cruise: a full tank lasts about 20 minutes */
const DRAIN = 0.045;

export function createFuel(startLitres = CAPACITY): FuelSystem {
  let litres = Math.max(0, Math.min(CAPACITY, startLitres));
  return {
    get litres() {
      return litres;
    },
    capacity: CAPACITY,
    get ratio() {
      return litres / CAPACITY;
    },
    get empty() {
      return litres <= 0.02;
    },
    pricePerLitre: PRICE_PER_LITRE,
    update(dt: number, speedKmh: number, throttle: number) {
      if (litres <= 0) {
        litres = 0;
        return;
      }
      const load = 0.35 + 0.65 * Math.max(0, Math.min(1, throttle));
      const speedFactor = 0.55 + Math.min(1.3, Math.max(0, speedKmh) / 70);
      litres = Math.max(0, litres - dt * DRAIN * load * speedFactor);
    },
    fillToFull() {
      const added = CAPACITY - litres;
      litres = CAPACITY;
      return added;
    },
  };
}
