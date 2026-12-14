import { contours } from "d3-contour";
import { BATTLE, Territory, battleRandom } from "./territory";
import type { Point, Side } from "./territory";

/** Smooth contested cells into a moving liquid boundary; units stay in the model. */
export function createTerritoryBattle(page: HTMLElement, origin: Point) {
  const width = page.clientWidth;
  const height = page.clientHeight;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
  const simulation = new Territory(width, height, origin, battleRandom(seed));
  const field = Float32Array.from(simulation.owners);
  const horizontal = new Float32Array(field.length);
  const smooth = new Float32Array(field.length);
  const weights = [1, 4, 6, 4, 1];
  const columns = simulation.columns;
  const rows = simulation.rows;
  let elapsed = 0;
  const sample = (x: number, y: number): number => {
    x = Math.max(0, Math.min(columns - 1, x));
    y = Math.max(0, Math.min(rows - 1, y));
    const left = Math.floor(x),
      top = Math.floor(y);
    const right = Math.min(columns - 1, left + 1),
      bottom = Math.min(rows - 1, top + 1);
    const dx = x - left,
      dy = y - top;
    return (
      ((smooth[top * columns + left] ?? 0) * (1 - dx) +
        (smooth[top * columns + right] ?? 0) * dx) *
        (1 - dy) +
      ((smooth[bottom * columns + left] ?? 0) * (1 - dx) +
        (smooth[bottom * columns + right] ?? 0) * dx) *
        dy
    );
  };
  let frame = 0;
  let cancel: (() => void) | undefined;
  let disposed = false;

  // One extra sample beyond each edge keeps the contour outside the viewport at full coverage.
  const nx = columns * 2,
    ny = rows * 2;
  const density = new Array<number>((nx + 3) * (ny + 3));
  const trace = contours().size([nx + 3, ny + 3]);
  const draw = (dt: number): string => {
    // Interpolate between simulation ticks at the display refresh rate.
    const blend = 1 - Math.exp(-dt / 0.15);
    // Ease cell transfers in time, then convolve spatially before tracing the half-density contour.
    for (let i = 0; i < field.length; i++)
      field[i] =
        (field[i] ?? 0) +
        ((simulation.owners[i] ?? 0) - (field[i] ?? 0)) * blend;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < columns; x++) {
        let value = 0;
        for (let k = -2; k <= 2; k++)
          value +=
            (field[y * columns + Math.max(0, Math.min(columns - 1, x + k))] ??
              0) * (weights[k + 2] ?? 0);
        horizontal[y * columns + x] = value / 16;
      }
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < columns; x++) {
        let value = 0;
        for (let k = -2; k <= 2; k++)
          value +=
            (horizontal[Math.max(0, Math.min(rows - 1, y + k)) * columns + x] ??
              0) * (weights[k + 2] ?? 0);
        smooth[y * columns + x] = value / 16;
      }
    // Trace just the boundary. A CSS path is painted synchronously, without decoding a new image each frame.
    for (let y = -1; y <= ny + 1; y++)
      for (let x = -1; x <= nx + 1; x++) {
        const gx = x / 2 - 0.5,
          gy = y / 2 - 0.5;
        density[(y + 1) * (nx + 3) + x + 1] = sample(
          gx + Math.sin(gy / 4 + elapsed * 2.4) * 0.35,
          gy + Math.sin(gx / 5 - elapsed * 2.1) * 0.3,
        );
      }
    const scaleX = page.clientWidth / nx,
      scaleY = page.clientHeight / ny;
    const { coordinates } = trace.contour(density, 0.5);
    if (!coordinates.length) return "inset(100%)";
    let path = "";
    for (const polygon of coordinates) {
      for (const ring of polygon) {
        path += "M";
        for (const point of ring) {
          path +=
            ((point[0]! - 1.5) * scaleX).toFixed(2) +
            " " +
            ((point[1]! - 1.5) * scaleY).toFixed(2) +
            " ";
        }
        path += "Z";
      }
    }
    return `path(evenodd, "${path}")`;
  };
  return {
    play(onFrame: (clip: string) => void): Promise<Side | null> {
      onFrame(draw(0));
      return new Promise((resolve) => {
        let last = performance.now();
        let accumulator = 0;
        let settling = 0;
        const finish = (winner: Side | null) => {
          cancelAnimationFrame(frame);
          resolve(winner);
        };
        cancel = () => finish(null);
        const update = (now: number) => {
          if (disposed) {
            finish(null);
            return;
          }
          const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
          last = now;
          elapsed += dt;
          accumulator += simulation.winner === null ? dt * BATTLE.speed : dt;
          while (accumulator >= BATTLE.tick) {
            if (simulation.winner === null) simulation.step(BATTLE.tick);
            else {
              settling += BATTLE.tick;
            }
            accumulator -= BATTLE.tick;
          }
          onFrame(draw(dt));
          if (simulation.winner !== null && settling >= BATTLE.finishSeconds) {
            finish(simulation.winner);
          } else frame = requestAnimationFrame(update);
        };
        frame = requestAnimationFrame(update);
      });
    },
    dispose(): void {
      disposed = true;
      cancel?.();
    },
  };
}
