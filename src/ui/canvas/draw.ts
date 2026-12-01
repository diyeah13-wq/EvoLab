/**
 * Pure canvas drawing for the world. No React, no DOM access, no timing: given a context,
 * a world snapshot and a view, it paints one frame. Flat shapes only (no glow, no
 * interpolation). Colour strings are precomputed so a frame allocates almost nothing.
 */
import type { WorldSnapshot } from '../../sim/engine';
import { MAX_ENERGY } from '../../sim/world/energy';

/** Maps world coordinates to device pixels: devicePx = world * scale + offset. */
export interface View {
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export const COLORS = {
  page: '#0b0e14',
  world: '#121826',
  worldBorder: '#232c40',
  obstacle: '#2a3350',
  obstacleBorder: '#3b4770',
  food: '#e6c36a',
  predator: '#e5707e',
  heading: '#e8edf7',
} as const;

const OBSTACLE_RADIUS = 6;
const PALETTE_SIZE = 32;

/** Low energy is a warm coral, high energy a soft teal-green. Index 0..PALETTE_SIZE-1. */
const ENERGY_PALETTE: readonly string[] = buildPalette();

function buildPalette(): string[] {
  const out: string[] = [];
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const t = i / (PALETTE_SIZE - 1);
    const hue = 8 + t * 150; // 8 (coral) -> 158 (green-teal)
    out.push(`hsl(${hue.toFixed(0)}, 62%, ${(52 + t * 6).toFixed(0)}%)`);
  }
  return out;
}

/** Colour for an energy value, clamped to [0, MAX_ENERGY]. */
export function energyColor(energy: number): string {
  const t = energy <= 0 ? 0 : energy >= MAX_ENERGY ? 1 : energy / MAX_ENERGY;
  return ENERGY_PALETTE[Math.round(t * (PALETTE_SIZE - 1))];
}

/**
 * Fits a world of worldW x worldH into a canvas of canvasW x canvasH (device pixels),
 * preserving aspect ratio and centring it.
 */
export function computeView(
  canvasW: number,
  canvasH: number,
  worldW: number,
  worldH: number,
): View {
  const scale = worldW > 0 && worldH > 0 ? Math.min(canvasW / worldW, canvasH / worldH) : 1;
  return {
    width: canvasW,
    height: canvasH,
    scale,
    offsetX: (canvasW - worldW * scale) / 2,
    offsetY: (canvasH - worldH * scale) / 2,
  };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawWorld(
  ctx: CanvasRenderingContext2D,
  snapshot: WorldSnapshot,
  view: View,
): void {
  // Page background in device pixels.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = COLORS.page;
  ctx.fillRect(0, 0, view.width, view.height);

  // Everything below is in world coordinates.
  ctx.setTransform(view.scale, 0, 0, view.scale, view.offsetX, view.offsetY);
  const w = snapshot.width;
  const h = snapshot.height;

  ctx.fillStyle = COLORS.world;
  ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 1 / view.scale;
  ctx.strokeStyle = COLORS.worldBorder;
  ctx.strokeRect(0, 0, w, h);

  // Obstacles (x/y is the centre).
  ctx.fillStyle = COLORS.obstacle;
  ctx.strokeStyle = COLORS.obstacleBorder;
  ctx.lineWidth = 1.5;
  for (const o of snapshot.obstacles.values()) {
    ctx.beginPath();
    roundedRectPath(ctx, o.x - o.width / 2, o.y - o.height / 2, o.width, o.height, OBSTACLE_RADIUS);
    ctx.fill();
    ctx.stroke();
  }

  // Food: diamonds, batched into one path.
  ctx.fillStyle = COLORS.food;
  ctx.beginPath();
  for (const f of snapshot.food.values()) {
    const s = 3.5;
    ctx.moveTo(f.x, f.y - s);
    ctx.lineTo(f.x + s, f.y);
    ctx.lineTo(f.x, f.y + s);
    ctx.lineTo(f.x - s, f.y);
    ctx.closePath();
  }
  ctx.fill();

  // Organisms: circle coloured by energy.
  for (const o of snapshot.organisms.values()) {
    ctx.fillStyle = energyColor(o.energy);
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.genome.traits.bodySize, 0, Math.PI * 2);
    ctx.fill();
  }

  // Heading markers, batched into one stroke.
  ctx.strokeStyle = COLORS.heading;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const o of snapshot.organisms.values()) {
    const r = o.genome.traits.bodySize;
    const cx = Math.cos(o.heading);
    const cy = Math.sin(o.heading);
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(o.x + cx * r * 1.8, o.y + cy * r * 1.8);
  }
  ctx.stroke();

  // Predators: triangles pointing along their heading, batched into one path.
  ctx.fillStyle = COLORS.predator;
  ctx.beginPath();
  for (const p of snapshot.predators.values()) {
    const cx = Math.cos(p.heading);
    const cy = Math.sin(p.heading);
    const len = 11;
    const back = 7;
    const half = 6;
    // Tip, then two rear corners (perpendicular is (-cy, cx)).
    ctx.moveTo(p.x + cx * len, p.y + cy * len);
    ctx.lineTo(p.x - cx * back - cy * half, p.y - cy * back + cx * half);
    ctx.lineTo(p.x - cx * back + cy * half, p.y - cy * back - cx * half);
    ctx.closePath();
  }
  ctx.fill();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
