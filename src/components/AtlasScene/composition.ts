export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Center and fit scale of the usable chart, based solely on visible overlay rectangles. */
export function composition(chart: Rect, overlays: readonly Rect[]) {
  const width = chart.right - chart.left;
  const height = chart.bottom - chart.top;
  if (width <= 0 || height <= 0) return { x: 0, y: 0, fit: 1 };
  let usableLeft = chart.left;
  let usableRight = chart.right;
  let usableTop = chart.top;
  let usableBottom = chart.bottom;
  for (const overlay of overlays) {
    const left = Math.max(chart.left, overlay.left);
    const right = Math.min(chart.right, overlay.right);
    const top = Math.max(chart.top, overlay.top);
    const bottom = Math.min(chart.bottom, overlay.bottom);
    if (left >= right || top >= bottom) continue;
    if (right - left < width * 0.65) {
      if ((left + right) / 2 < (chart.left + chart.right) / 2)
        usableLeft = Math.max(usableLeft, right);
      else usableRight = Math.min(usableRight, left);
    } else if ((top + bottom) / 2 < (chart.top + chart.bottom) / 2) {
      usableTop = Math.max(usableTop, bottom);
    } else usableBottom = Math.min(usableBottom, top);
  }
  // Avoid squeezing the chart when drawers cover most of an axis.
  if (usableRight - usableLeft < width * 0.35) {
    usableLeft = chart.left;
    usableRight = chart.right;
  }
  if (usableBottom - usableTop < height * 0.35) {
    usableTop = chart.top;
    usableBottom = chart.bottom;
  }
  return {
    x: (usableLeft + usableRight - chart.left - chart.right) / 2,
    y: (usableTop + usableBottom - chart.top - chart.bottom) / 2,
    // The orthographic framing fits a sphere against the shorter axis.
    fit:
      Math.min(usableRight - usableLeft, usableBottom - usableTop) /
      Math.min(width, height),
  };
}
