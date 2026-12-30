// A simple top-down map of the city: roads drawn once, the car drawn each frame.
import type { City } from '../world/city/generator';

export class Minimap {
  private ctx: CanvasRenderingContext2D;
  private base: HTMLCanvasElement;
  private baseCtx: CanvasRenderingContext2D;
  private size = 190;
  private worldSize = 1;

  constructor(city: City) {
    const node = document.getElementById('minimap');
    if (!(node instanceof HTMLCanvasElement)) throw new Error('missing #minimap canvas');
    const ctx = node.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;

    this.base = document.createElement('canvas');
    this.base.width = this.size;
    this.base.height = this.size;
    const baseCtx = this.base.getContext('2d');
    if (!baseCtx) throw new Error('2D context unavailable');
    this.baseCtx = baseCtx;

    this.worldSize = city.size * 1.08;
    this.drawBase(city);
  }

  private toMap(x: number, z: number): { x: number; y: number } {
    return {
      x: this.size / 2 + (x / this.worldSize) * this.size,
      y: this.size / 2 + (z / this.worldSize) * this.size,
    };
  }

  private drawBase(city: City): void {
    const ctx = this.baseCtx;
    ctx.clearRect(0, 0, this.size, this.size);
    ctx.fillStyle = 'rgba(24, 34, 30, 0.92)';
    ctx.fillRect(0, 0, this.size, this.size);

    ctx.lineCap = 'round';
    for (const road of city.roads) {
      const a = this.toMap(city.intersections[road.a].x, city.intersections[road.a].z);
      const b = this.toMap(city.intersections[road.b].x, city.intersections[road.b].z);
      ctx.strokeStyle =
        road.kind === 'avenue' ? 'rgba(245, 214, 122, 0.9)' : road.kind === 'street' ? 'rgba(214, 205, 186, 0.65)' : 'rgba(170, 160, 145, 0.4)';
      ctx.lineWidth = road.kind === 'avenue' ? 2.4 : road.kind === 'street' ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // sea on the west edge
    const seaX = this.toMap(-city.size / 2 - 60, 0).x;
    ctx.fillStyle = 'rgba(47, 113, 134, 0.55)';
    ctx.fillRect(0, 0, Math.max(0, seaX), this.size);
  }

  draw(x: number, z: number, heading: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.size, this.size);
    ctx.drawImage(this.base, 0, 0);
    const p = this.toMap(x, z);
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
