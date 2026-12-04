import type { Rect } from './composition';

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
  const bounds = {
    left: startX,
    right: endX,
    top: Math.min(startY, endY),
    bottom: Math.max(startY, endY),
  };
  if (
    obstacles.some(
      (o) =>
        bounds.left < o.right &&
        bounds.right > o.left &&
        bounds.top <= o.bottom &&
        bounds.bottom >= o.top,
    )
  )
    return null;
  return `M ${startX - chart.left} ${startY - chart.top} L ${elbowX - chart.left} ${endY - chart.top} L ${endX - chart.left} ${endY - chart.top}`;
}
