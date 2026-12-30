// The cab takes damage from hard knocks. A bent body still pulls, just weaker,
// and a wreck will not move at all until it is repaired at a workshop.
export interface DamageSystem {
  readonly health: number;
  readonly ratio: number;
  readonly wrecked: boolean;
  readonly knocks: number;
  /** what the engine still gives, 0..1 */
  readonly powerScale: number;
  /** impact is the speed lost in the knock, in metres per second */
  hit(impact: number): number;
  repair(): void;
}

const MAX_HEALTH = 100;
/** what a full repair costs at the workshop */
export const REPAIR_RATE = 2.5;

export function repairCost(health: number): number {
  return Math.ceil((MAX_HEALTH - health) * REPAIR_RATE);
}

export function createDamage(): DamageSystem {
  let health = MAX_HEALTH;
  let knocks = 0;
  return {
    get health() {
      return health;
    },
    get ratio() {
      return health / MAX_HEALTH;
    },
    get wrecked() {
      return health <= 0.5;
    },
    get knocks() {
      return knocks;
    },
    get powerScale() {
      if (health <= 0.5) return 0;
      return 0.55 + 0.45 * (health / MAX_HEALTH);
    },
    hit(impact: number) {
      const damage = Math.max(0, Math.min(55, impact * 2.4));
      health = Math.max(0, health - damage);
      knocks += 1;
      return damage;
    },
    repair() {
      health = MAX_HEALTH;
    },
  };
}
