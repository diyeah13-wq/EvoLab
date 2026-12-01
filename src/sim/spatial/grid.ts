/**
 * Uniform spatial grid (design.md, "Spatial grid").
 *
 * Results never depend on insertion order: `nearest` breaks distance ties by
 * lowest id, and `queryRadius` returns items sorted by ascending id.
 * Range checks are inclusive (distance <= range), using squared distances
 * computed identically in the grid and in `bruteForceNearest`.
 *
 * Pure TypeScript: no DOM, no randomness, no clocks.
 */

export interface GridPoint {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export class UniformGrid<T extends GridPoint> {
  private readonly cellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  /** cellStart[c]..cellStart[c+1] indexes into `slots` (CSR layout). */
  private readonly cellStart: Int32Array;
  private slots: T[] = [];
  private cellOf: Int32Array = new Int32Array(0);

  constructor(cellSize: number, worldWidth: number, worldHeight: number) {
    if (!(cellSize > 0) || !(worldWidth > 0) || !(worldHeight > 0)) {
      throw new RangeError('UniformGrid requires positive cellSize, worldWidth and worldHeight');
    }
    this.cellSize = cellSize;
    this.cols = Math.max(1, Math.ceil(worldWidth / cellSize));
    this.rows = Math.max(1, Math.ceil(worldHeight / cellSize));
    this.cellStart = new Int32Array(this.cols * this.rows + 1);
  }

  /** Rebuilds the grid from `items`. Buffers are reused between calls. */
  rebuild(items: readonly T[]): void {
    const n = items.length;
    const { cols, rows, cellStart } = this;
    if (this.cellOf.length < n) this.cellOf = new Int32Array(Math.max(n, this.cellOf.length * 2));
    const cellOf = this.cellOf;

    cellStart.fill(0);
    for (let i = 0; i < n; i++) {
      const it = items[i];
      const c = this.clampCol(it.x) + this.clampRow(it.y) * cols;
      cellOf[i] = c;
      cellStart[c + 1]++;
    }
    const cellCount = cols * rows;
    for (let c = 0; c < cellCount; c++) cellStart[c + 1] += cellStart[c];

    // Fill using a moving cursor per cell; cellStart is restored afterwards.
    const slots = this.slots;
    slots.length = n;
    for (let i = 0; i < n; i++) {
      const c = cellOf[i];
      slots[cellStart[c]++] = items[i];
    }
    // After filling, cellStart[c] equals the original cellStart[c + 1]; shift back.
    for (let c = cellCount; c > 0; c--) cellStart[c] = cellStart[c - 1];
    cellStart[0] = 0;
  }

  /**
   * Nearest item with distance <= maxRange from (x, y); ties go to the lowest id.
   * Returns null when none. Does not allocate.
   */
  nearest(x: number, y: number, maxRange: number): T | null {
    if (!(maxRange >= 0)) return null;
    const { cols, cellStart, slots } = this;
    const c0 = this.clampCol(x - maxRange);
    const c1 = this.clampCol(x + maxRange);
    const r0 = this.clampRow(y - maxRange);
    const r1 = this.clampRow(y + maxRange);
    const r2 = maxRange * maxRange;
    let best: T | null = null;
    let bestD2 = 0;
    for (let r = r0; r <= r1; r++) {
      const rowBase = r * cols;
      for (let c = c0; c <= c1; c++) {
        const end = cellStart[rowBase + c + 1];
        for (let k = cellStart[rowBase + c]; k < end; k++) {
          const it = slots[k];
          const dx = it.x - x;
          const dy = it.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          if (best === null || d2 < bestD2 || (d2 === bestD2 && it.id < best.id)) {
            best = it;
            bestD2 = d2;
          }
        }
      }
    }
    return best;
  }

  /**
   * All items with distance <= radius from (x, y), sorted by ascending id.
   * Pass `out` to reuse an array (it is cleared first) and avoid allocation.
   */
  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    if (!(radius >= 0)) return out;
    const { cols, cellStart, slots } = this;
    const c0 = this.clampCol(x - radius);
    const c1 = this.clampCol(x + radius);
    const r0 = this.clampRow(y - radius);
    const r1 = this.clampRow(y + radius);
    const rr = radius * radius;
    for (let r = r0; r <= r1; r++) {
      const rowBase = r * cols;
      for (let c = c0; c <= c1; c++) {
        const end = cellStart[rowBase + c + 1];
        for (let k = cellStart[rowBase + c]; k < end; k++) {
          const it = slots[k];
          const dx = it.x - x;
          const dy = it.y - y;
          if (dx * dx + dy * dy <= rr) out.push(it);
        }
      }
    }
    out.sort(byId);
    return out;
  }

  private clampCol(x: number): number {
    const c = Math.floor(x / this.cellSize);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  private clampRow(y: number): number {
    const r = Math.floor(y / this.cellSize);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }
}

function byId(a: GridPoint, b: GridPoint): number {
  return a.id - b.id;
}

/** Linear-scan reference with the same range rule and lowest-id tie-break. */
export function bruteForceNearest<T extends GridPoint>(
  items: readonly T[],
  x: number,
  y: number,
  maxRange: number,
): T | null {
  if (!(maxRange >= 0)) return null;
  const r2 = maxRange * maxRange;
  let best: T | null = null;
  let bestD2 = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const dx = it.x - x;
    const dy = it.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    if (best === null || d2 < bestD2 || (d2 === bestD2 && it.id < best.id)) {
      best = it;
      bestD2 = d2;
    }
  }
  return best;
}
