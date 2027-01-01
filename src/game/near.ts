/**
 * Which of many things placed once are near a point, found through a grid of square cells: so the stage draws
 * its detailed trees, rocks and grass only near the camera. Pure, and tested in `near.test.ts`.
 */

export interface Placed {
  x: number;
  y: number;
}

export interface Grid {
  cell: number;
  /** Each cell's things, by index, keyed by the cell's column and row. */
  cells: Map<string, number[]>;
}

const key = (col: number, row: number): string => `${col},${row}`;

export function gridOf(items: readonly Placed[], cell: number): Grid {
  const cells = new Map<string, number[]>();
  items.forEach((item, i) => {
    const at = key(Math.floor(item.x / cell), Math.floor(item.y / cell));
    const list = cells.get(at);
    if (list) list.push(i);
    else cells.set(at, [i]);
  });
  return { cell, cells };
}

/** The cell a point is in, as one key: when it changes, what is near has to be found again. */
export const cellOf = (grid: Grid, x: number, y: number): string => key(Math.floor(x / grid.cell), Math.floor(y / grid.cell));

/**
 * Every thing within `reach` of anywhere in the cell that (x, y) is in, in the order they were placed: so the
 * answer holds, without looking again, for as long as the point stays in that cell.
 */
export function nearCell(grid: Grid, items: readonly Placed[], x: number, y: number, reach: number): number[] {
  const { cell } = grid;
  const [col, row] = [Math.floor(x / cell), Math.floor(y / cell)];
  const [cx, cy] = [(col + 0.5) * cell, (row + 0.5) * cell];
  const within = reach + cell * Math.SQRT1_2;
  const span = Math.ceil(within / cell);
  const found: number[] = [];
  for (let c = col - span; c <= col + span; c++) {
    for (let r = row - span; r <= row + span; r++) {
      for (const i of grid.cells.get(key(c, r)) ?? []) {
        const item = items[i]!;
        if (Math.hypot(item.x - cx, item.y - cy) <= within) found.push(i);
      }
    }
  }
  return found.sort((a, b) => a - b);
}
