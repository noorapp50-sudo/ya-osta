// Procedural textures drawn on a canvas: nothing is downloaded, so the build
// has no binary art assets and no licence obligations.
import * as THREE from 'three';

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return [c, ctx];
}

function noise(ctx: CanvasRenderingContext2D, size: number, amount: number, alpha: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    d[i + 3] = Math.min(255, d[i + 3] * alpha + 255 * (1 - alpha));
  }
  ctx.putImageData(img, 0, 0);
}

export function asphaltTexture(repeat = 40): THREE.Texture {
  const size = 512;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#3a3a3c';
  ctx.fillRect(0, 0, size, size);
  noise(ctx, size, 46, 1);
  // aggregate speckles
  for (let i = 0; i < 5200; i++) {
    const g = 60 + Math.random() * 90;
    ctx.fillStyle = `rgba(${g},${g},${g},${0.18 + Math.random() * 0.3})`;
    const r = Math.random() * 1.8;
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // tar seams
  ctx.strokeStyle = 'rgba(20,20,22,0.55)';
  for (let i = 0; i < 5; i++) {
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    let x = Math.random() * size;
    ctx.moveTo(x, 0);
    for (let y = 0; y < size; y += 24) {
      x += (Math.random() - 0.5) * 22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function sandTexture(repeat = 120): THREE.Texture {
  const size = 256;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#c9b18a';
  ctx.fillRect(0, 0, size, size);
  noise(ctx, size, 26, 1);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${170 + Math.random() * 50},${150 + Math.random() * 40},${110 + Math.random() * 40},0.25)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function pavingTexture(): THREE.Texture {
  const size = 256;
  const [c, ctx] = canvas(size);
  // a dark joint base, so the slab joints still read at ten metres
  ctx.fillStyle = '#5f5a52';
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const bh = size / rows;
  const bw = bh * 1.6;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let x = -bw; x < size + bw; x += bw) {
      const shade = 0.96 + Math.random() * 0.06;
      const base = Math.random() < 0.05 ? [144, 140, 132] : [150, 146, 137];
      ctx.fillStyle = `rgb(${Math.round(base[0] * shade)},${Math.round(base[1] * shade)},${Math.round(base[2] * shade)})`;
      ctx.fillRect(x + offset + 1, r * bh + 1, bw - 2, bh - 2);
    }
  }
  noise(ctx, size, 14, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function kerbTexture(): THREE.Texture {
  const size = 128;
  const [c, ctx] = canvas(size);
  // a worn painted kerb: dusty off-white with a muted red band, not a fresh
  // traffic-cone red down the whole street
  ctx.fillStyle = '#cbc5b6';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#8e4a3c';
  ctx.fillRect(0, 0, size, size * 0.55);
  noise(ctx, size, 18, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A window as it looks from the street: aluminium frame, two panes split by a
// mullion and a transom, sky reflected in the top of the glass. Drawn once and
// used on a plane, so a facade of windows costs one mesh each instead of three.
export function windowTexture(): THREE.Texture {
  const w = 128;
  const h = 112;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.fillStyle = '#e9e4d6';
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 8, 0, h - 8);
  g.addColorStop(0, '#7d909a');
  g.addColorStop(0.45, '#465a64');
  g.addColorStop(1, '#243138');
  ctx.fillStyle = g;
  ctx.fillRect(7, 7, w - 14, h - 14);
  // sky streak across the top panes
  ctx.fillStyle = 'rgba(226,236,240,0.30)';
  ctx.beginPath();
  ctx.moveTo(7, 7);
  ctx.lineTo(w * 0.55, 7);
  ctx.lineTo(7, h * 0.55);
  ctx.closePath();
  ctx.fill();
  // mullion and transom
  ctx.fillStyle = '#e9e4d6';
  ctx.fillRect(w / 2 - 3, 7, 6, h - 14);
  ctx.fillRect(7, h * 0.42, w - 14, 5);
  // inner shadow so the glass sits behind the frame
  ctx.strokeStyle = 'rgba(30,34,38,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function signTexture(
  lines: string[],
  bg = '#0f3d2e',
  fg = '#f7e6b0',
  fontPx = 64,
): THREE.Texture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.font = `bold ${fontPx}px Cairo, "Segoe UI", Tahoma, sans-serif`;
  const step = fontPx * 1.12;
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * step);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function plateTexture(text: string): THREE.Texture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  ctx.fillStyle = '#f2f2ea';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1d1d1d';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = '#1d1d1d';
  ctx.font = 'bold 46px Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText('بحر النور', w / 2, 36);
  ctx.font = 'bold 44px monospace';
  ctx.fillText(text, w / 2, 88);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function shopSignTexture(name: string, bg: string, fg: string): THREE.Texture {
  const w = 512;
  const h = 150;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // a painted border, the way a hand-lettered shop sign is framed
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(9, 9, w - 18, h - 18);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // the name keeps its own proportions: shrink it to fit the board instead of
  // stretching it across the width
  let px = 74;
  ctx.font = `bold ${px}px "Noto Naskh Arabic", "Amiri", "Times New Roman", serif`;
  const maxW = w * 0.84;
  while (px > 22 && ctx.measureText(name).width > maxW) {
    px -= 4;
    ctx.font = `bold ${px}px "Noto Naskh Arabic", "Amiri", "Times New Roman", serif`;
  }
  ctx.fillText(name, w / 2, h / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function shutterTexture(): THREE.Texture {
  const size = 128;
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#9aa1a6';
  ctx.fillRect(0, 0, size, size);
  // rolled steel slats with a shadow line between them
  for (let y = 0; y < size; y += 10) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y + 7, size, 3);
  }
  noise(ctx, size, 10, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// The hanging edge of a shop awning: woven stripes with a scalloped bottom.
export function awningValanceTexture(): THREE.Texture {
  const w = 128;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h * 0.62);
  const scallops = 4;
  for (let i = scallops; i >= 0; i--) {
    const x = (i / scallops) * w;
    ctx.quadraticCurveTo(x + w / (scallops * 2), h, x, h * 0.62);
  }
  ctx.closePath();
  ctx.fill();
  // woven shading
  ctx.globalCompositeOperation = 'source-atop';
  for (let x = 0; x < w; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, 0, 4, h);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 0, w, 6);
  ctx.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
