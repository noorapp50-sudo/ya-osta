// Keyboard, touch and gamepad input, merged into one control state.
import type { VehicleInputState } from '../physics/spec';

export type Action = 'camera' | 'reset' | 'selftest' | 'devpanel' | 'togglehud' | 'mute' | 'interact' | 'horn';

export class InputManager {
  private keys = new Set<string>();
  private touch = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  private listeners: Array<(action: Action) => void> = [];
  private padIndex: number | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      const action = this.mapAction(e.code);
      if (action) {
        e.preventDefault();
        this.listeners.forEach((l) => l(action));
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('gamepadconnected', (e) => {
      this.padIndex = (e as GamepadEvent).gamepad.index;
    });
  }

  onAction(cb: (action: Action) => void): void {
    this.listeners.push(cb);
  }

  private mapAction(code: string): Action | null {
    switch (code) {
      case 'KeyC':
        return 'camera';
      case 'KeyR':
        return 'reset';
      case 'KeyT':
        return 'selftest';
      case 'F3':
        return 'devpanel';
      case 'KeyH':
        return 'togglehud';
      case 'KeyM':
        return 'mute';
      case 'KeyF':
        return 'interact';
      case 'KeyJ':
        return 'horn';
      default:
        return null;
    }
  }

  setTouch(partial: Partial<{ throttle: number; brake: number; steer: number; handbrake: boolean }>): void {
    Object.assign(this.touch, partial);
  }

  state(): VehicleInputState {
    let throttle = 0;
    let brake = 0;
    let steer = 0;
    let handbrake = false;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has('Space')) handbrake = true;

    throttle = Math.max(throttle, this.touch.throttle);
    brake = Math.max(brake, this.touch.brake);
    steer = Math.min(1, Math.max(-1, steer + this.touch.steer));
    handbrake = handbrake || this.touch.handbrake;

    const pad = this.readGamepad();
    if (pad) {
      steer = Math.min(1, Math.max(-1, steer + pad.steer));
      throttle = Math.max(throttle, pad.throttle);
      brake = Math.max(brake, pad.brake);
      handbrake = handbrake || pad.handbrake;
    }

    return { throttle, brake, steer, handbrake };
  }

  private readGamepad(): { steer: number; throttle: number; brake: number; handbrake: boolean } | null {
    if (this.padIndex === null || !navigator.getGamepads) return null;
    const pad = navigator.getGamepads()[this.padIndex];
    if (!pad) return null;
    const axis = pad.axes[0] ?? 0;
    return {
      steer: Math.abs(axis) > 0.12 ? axis : 0,
      throttle: pad.buttons[7]?.value ?? 0,
      brake: pad.buttons[6]?.value ?? 0,
      handbrake: (pad.buttons[0]?.value ?? 0) > 0.5,
    };
  }
}
