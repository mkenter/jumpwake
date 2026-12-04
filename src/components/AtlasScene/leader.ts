import type { Rect } from './composition';

function intersectsSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: Rect,
) {
  let min = 0;
  let max = 1;
  for (const [origin, delta, low, high] of [
    [x1, x2 - x1, rect.left, rect.right],
    [y1, y2 - y1, rect.top, rect.bottom],
  ] as const) {
    if (delta === 0) {
      if (origin < low || origin > high) return false;
    } else {
      const a = (low - origin) / delta;
      const b = (high - origin) / delta;
      min = Math.max(min, Math.min(a, b));
      max = Math.min(max, Math.max(a, b));
      if (min > max) return false;
    }
  }
  return true;
}

/** Screen-space annotation, absent whenever a clear connection cannot be made. */
export function leaderPath(
  chart: Rect,
  panel: Rect,
  x: number,
  y: number,
  radius: number,
  obstacles: readonly Rect[],
) {
  const width = chart.right - chart.left;
  if (
    width < 700 ||
    panel.left <= chart.left ||
    panel.left >= chart.right ||
    x - radius < chart.left ||
    x + radius >= panel.left ||
    y - radius < chart.top ||
    y + radius > chart.bottom
  )
    return null;
  if (
    obstacles.some(
      (o) =>
        x + radius > o.left &&
        x - radius < o.right &&
        y + radius > o.top &&
        y - radius < o.bottom,
    )
  )
    return null;
  const startX = x + radius;
  const endX = panel.left;
  const endY = Math.max(
    panel.top + 24,
    Math.min(panel.bottom - 24, y - radius - 20),
  );
  if (endX - startX < 32 || endY < chart.top || endY > chart.bottom)
    return null;
  const elbowX = Math.min(startX + 24, endX - 8);
  const startY = y - radius;
  if (
    obstacles.some(
      (o) =>
        intersectsSegment(startX, startY, elbowX, endY, o) ||
        intersectsSegment(elbowX, endY, endX, endY, o),
    )
  )
    return null;
  return `M ${startX - chart.left} ${startY - chart.top} L ${elbowX - chart.left} ${endY - chart.top} L ${endX - chart.left} ${endY - chart.top}`;
}
