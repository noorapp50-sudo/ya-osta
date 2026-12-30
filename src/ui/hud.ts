// DOM overlay: speedometer, gear, RPM bar, FPS, camera label, dev panel.
import type { InputManager } from '../core/input';

export interface HudState {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number;
  gearCount: number;
  fps: number;
  camera: string;
  handbrake: boolean;
  money?: number;
  trips?: number;
  /** 0..1 */
  fuel?: number;
  /** the live meter: shown only while a rider is in the cab */
  running?: number;
  metres?: number;
  patience?: number;
  fareState?: string;
}

function el(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing element #${id}`);
  return node;
}

export class Hud {
  private speed = el('hud-speed');
  private gear = el('hud-gear');
  private rpmFill = el('hud-rpm-fill');
  private fps = el('hud-fps');
  private camera = el('hud-camera');
  private handbrake = el('hud-handbrake');
  private money = el('hud-money');
  private trips = el('hud-trips');
  private fuelFill = el('hud-fuel-fill');
  private fuelText = el('hud-fuel-text');
  private cash = document.querySelector('.cash') as HTMLElement | null;
  private shownMoney = 0;
  private meter = document.getElementById('meter');
  private meterFare = document.getElementById('meter-fare');
  private meterMetres = document.getElementById('meter-metres');
  private meterState = document.getElementById('meter-state');
  private meterPatience = document.getElementById('meter-patience');
  private devPanel = el('dev-panel');
  private devBody = el('dev-body');
  private lastUpdate = 0;

  constructor() {
    this.setVisible(true);
  }

  setVisible(visible: boolean): void {
    const hud = document.getElementById('hud');
    if (hud) hud.classList.toggle('hidden', !visible);
  }

  toggleDevPanel(): boolean {
    this.devPanel.classList.toggle('hidden');
    return !this.devPanel.classList.contains('hidden');
  }

  update(state: HudState, now: number): void {
    if (now - this.lastUpdate < 80) return;
    this.lastUpdate = now;
    this.speed.textContent = Math.round(state.speedKmh).toString();
    this.gear.textContent = state.gear === -1 ? 'R' : state.gear.toString();
    const ratio = Math.max(0, Math.min(1, (state.rpm - 700) / (state.maxRpm - 700)));
    this.rpmFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    this.rpmFill.classList.toggle('redline', ratio > 0.88);
    this.fps.textContent = `${state.fps} FPS`;
    this.camera.textContent = state.camera;
    this.handbrake.classList.toggle('on', state.handbrake);
    if (state.money !== undefined && state.money !== this.shownMoney) {
      this.shownMoney = state.money;
      this.money.textContent = state.money.toLocaleString('en');
      this.cash?.classList.remove('bump');
      // restart the bump animation on each new fare
      void this.cash?.offsetWidth;
      this.cash?.classList.add('bump');
    }
    if (state.trips !== undefined) this.trips.textContent = `${state.trips} مشوار`;
    if (this.meter) {
      const live = state.fareState === 'onboard' || state.fareState === 'boarding';
      this.meter.classList.toggle('hidden', !live);
      if (live) {
        if (this.meterFare) this.meterFare.textContent = (state.running ?? 0).toString();
        if (this.meterMetres) {
          const m = state.metres ?? 0;
          this.meterMetres.textContent = m >= 1000 ? `${(m / 1000).toFixed(1)} كم` : `${m} متر`;
        }
        if (this.meterState) this.meterState.textContent = state.fareState === 'onboard' ? 'في المشوار' : 'بيركب';
        if (this.meterPatience) this.meterPatience.style.width = `${Math.round((state.patience ?? 1) * 100)}%`;
      }
    }
    if (state.fuel !== undefined) {
      const pct = Math.max(0, Math.min(1, state.fuel));
      this.fuelFill.style.width = `${(pct * 100).toFixed(1)}%`;
      this.fuelFill.classList.toggle('low', pct < 0.18);
      this.fuelText.textContent = pct < 0.18 ? 'بنزين — فاضي' : 'بنزين';
    }
  }

  dev(text: string): void {
    if (this.devPanel.classList.contains('hidden')) return;
    this.devBody.textContent = text;
  }
}

export function wireTouchControls(input: InputManager): void {
  const bind = (id: string, on: () => void, off: () => void) => {
    const node = document.getElementById(id);
    if (!node) return;
    const start = (e: Event) => {
      e.preventDefault();
      node.classList.add('pressed');
      on();
    };
    const end = (e: Event) => {
      e.preventDefault();
      node.classList.remove('pressed');
      off();
    };
    node.addEventListener('pointerdown', start);
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
    node.addEventListener('pointerleave', end);
  };

  bind('btn-left', () => input.setTouch({ steer: -1 }), () => input.setTouch({ steer: 0 }));
  bind('btn-right', () => input.setTouch({ steer: 1 }), () => input.setTouch({ steer: 0 }));
  bind('btn-gas', () => input.setTouch({ throttle: 1 }), () => input.setTouch({ throttle: 0 }));
  bind('btn-brake', () => input.setTouch({ brake: 1 }), () => input.setTouch({ brake: 0 }));
  bind('btn-handbrake', () => input.setTouch({ handbrake: true }), () => input.setTouch({ handbrake: false }));

  const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  if (isTouch) document.body.classList.add('touch-device');
}
