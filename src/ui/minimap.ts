// A simple top-down map of the city: roads drawn once, the car drawn each frame.
import type { City } from '../world/city/generator';

export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private base: HTMLCanvasElement;
  private baseCtx: CanvasRenderingContext2D;
  private size = 190;
  private worldSize = 1;
  /** the base is drawn 4x so a zoomed window stays sharp */
  private baseScale = 4;
  /** how much ground the window shows, in metres */
  private window = 340;

  constructor(city: City) {
    const node = document.getElementById('minimap');
    if (!(node instanceof HTMLCanvasElement)) throw new Error('missing #minimap canvas');
    const ctx = node.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;

    this.base = document.createElement('canvas');
    this.base.width = this.size * this.baseScale;
    this.base.height = this.size * this.baseScale;
    const baseCtx = this.base.getContext('2d');
    if (!baseCtx) throw new Error('2D context unavailable');
    this.baseCtx = baseCtx;

    this.worldSize = city.size * 1.08;
    this.drawBase(city);
  }

  private toMap(x: number, z: number): { x: number; y: number } {
    const n = this.size * this.baseScale;
    return {
      x: n / 2 + (x / this.worldSize) * n,
      y: n / 2 + (z / this.worldSize) * n,
    };
  }

  private drawBase(city: City): void {
    const ctx = this.baseCtx;
    const n = this.size * this.baseScale;
    ctx.clearRect(0, 0, n, n);
    ctx.fillStyle = 'rgba(24, 34, 30, 0.92)';
    ctx.fillRect(0, 0, n, n);

    ctx.lineCap = 'round';
    for (const road of city.roads) {
      const a = this.toMap(city.intersections[road.a].x, city.intersections[road.a].z);
      const b = this.toMap(city.intersections[road.b].x, city.intersections[road.b].z);
      ctx.strokeStyle =
        road.kind === 'avenue' ? 'rgba(245, 214, 122, 0.9)' : road.kind === 'street' ? 'rgba(214, 205, 186, 0.65)' : 'rgba(170, 160, 145, 0.4)';
      ctx.lineWidth = (road.kind === 'avenue' ? 2.4 : road.kind === 'street' ? 1.4 : 0.8) * this.baseScale * 0.9;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // sea on the west edge
    const seaX = this.toMap(-city.size / 2 - 60, 0).x;
    ctx.fillStyle = 'rgba(47, 113, 134, 0.55)';
    ctx.fillRect(0, 0, Math.max(0, seaX), n);
  }

  draw(x: number, z: number, heading: number, destination?: { x: number; z: number }): void {
    const ctx = this.ctx;
    const n = this.size * this.baseScale;
    // a window on the city, not the whole 2.5 km grid squeezed into 190 px
    const half = (this.window / this.worldSize) * n * 0.5;
    const centre = this.toMap(x, z);
    ctx.clearRect(0, 0, this.size, this.size);
    ctx.drawImage(this.base, centre.x - half, centre.y - half, half * 2, half * 2, 0, 0, this.size, this.size);
    if (destination) {
      const dx = ((destination.x - x) / this.window) * this.size;
      const dz = ((destination.z - z) / this.window) * this.size;
      const px = this.size / 2 + dx;
      const py = this.size / 2 + dz;
      const clamped = { x: Math.max(10, Math.min(this.size - 10, px)), y: Math.max(10, Math.min(this.size - 10, py)) };
      ctx.fillStyle = 'rgba(255, 210, 120, 0.95)';
      ctx.beginPath();
      ctx.arc(clamped.x, clamped.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30, 24, 12, 0.8)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    const p = { x: this.size / 2, y: this.size / 2 };
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(heading);
    ctx.fillStyle = '#f5d67a';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.2, 5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
