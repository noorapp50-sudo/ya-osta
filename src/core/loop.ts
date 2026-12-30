// Fixed-timestep loop: physics runs at 60 Hz no matter the display rate.
export class GameLoop {
  private accumulator = 0;
  private last = 0;
  private running = false;
  private raf = 0;
  private readonly step: number;
  private onUpdate: (dt: number) => void;
  private onRender: (alpha: number, frameDt: number) => void;
  fps = 0;
  private paused = false;
  private frames = 0;
  private fpsTimer = 0;

  constructor(stepSeconds: number, onUpdate: (dt: number) => void, onRender: (alpha: number, frameDt: number) => void) {
    this.step = stepSeconds;
    this.onUpdate = onUpdate;
    this.onRender = onRender;
    document.addEventListener('visibilitychange', () => {
      // a hidden tab stops simulating and drawing: it saves the battery and
      // the next visible frame starts from a clean clock
      if (document.hidden) {
        this.last = 0;
        this.paused = true;
      } else {
        this.paused = false;
        this.last = performance.now();
      }
    });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      if (this.paused) {
        this.last = now;
        requestAnimationFrame(frame);
        return;
      }
      this.raf = requestAnimationFrame(frame);
      if (this.last === 0) this.last = now;
      let frameDt = (now - this.last) / 1000;
      this.last = now;
      if (frameDt > 0.25) frameDt = 0.25;
      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= this.step && steps < 5) {
        this.onUpdate(this.step);
        this.accumulator -= this.step;
        steps++;
      }
      if (steps === 5) this.accumulator = 0;
      this.frames++;
      this.fpsTimer += frameDt;
      if (this.fpsTimer >= 0.5) {
        this.fps = Math.round(this.frames / this.fpsTimer);
        this.frames = 0;
        this.fpsTimer = 0;
      }
      this.onRender(this.accumulator / this.step, frameDt);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
