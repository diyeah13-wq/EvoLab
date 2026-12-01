import { describe, expect, it } from 'vitest';
import { UniformGrid, bruteForceNearest, type GridPoint } from '../../src/sim/spatial/grid';

const pts = (...a: [number, number, number][]): GridPoint[] => a.map(([id, x, y]) => ({ id, x, y }));

describe('UniformGrid', () => {
  it('finds the nearest item within range and null outside it', () => {
    const items = pts([1, 10, 10], [2, 50, 50], [3, 90, 90]);
    const g = new UniformGrid(20, 100, 100);
    g.rebuild(items);
    expect(g.nearest(12, 12, 10)?.id).toBe(1);
    expect(g.nearest(50, 70, 10)).toBeNull();
    expect(g.nearest(50, 70, 20)?.id).toBe(2); // boundary is inclusive
  });

  it('breaks distance ties by lowest id regardless of insertion order', () => {
    const a = pts([5, 40, 50], [2, 60, 50], [9, 50, 40]);
    const g = new UniformGrid(20, 100, 100);
    g.rebuild(a);
    expect(g.nearest(50, 50, 30)?.id).toBe(2);
    g.rebuild([...a].reverse());
    expect(g.nearest(50, 50, 30)?.id).toBe(2);
    expect(bruteForceNearest(a, 50, 50, 30)?.id).toBe(2);
  });

  it('queryRadius returns items sorted by id, independent of insertion order', () => {
    const a = pts([7, 30, 30], [3, 35, 30], [5, 80, 80], [1, 30, 36]);
    const g = new UniformGrid(20, 100, 100);
    g.rebuild(a);
    expect(g.queryRadius(30, 30, 10).map((i) => i.id)).toEqual([1, 3, 7]);
    g.rebuild([...a].reverse());
    expect(g.queryRadius(30, 30, 10).map((i) => i.id)).toEqual([1, 3, 7]);
  });

  it('handles empty rebuilds, shrinking sets, and out-of-world items/queries', () => {
    const g = new UniformGrid(20, 100, 100);
    g.rebuild(pts([1, 5, 5], [2, 95, 95]));
    g.rebuild([]);
    expect(g.nearest(5, 5, 50)).toBeNull();
    const items = pts([1, -5, -5], [2, 105, 50]);
    g.rebuild(items);
    expect(g.nearest(-8, -8, 6)?.id).toBe(1);
    expect(g.nearest(100, 50, 6)?.id).toBe(2);
    expect(g.queryRadius(0, 0, 10).map((i) => i.id)).toEqual([1]);
  });
});
