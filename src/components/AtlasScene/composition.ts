export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Center of the usable chart, in pixels relative to the chart's center. */
export function compositionOffset(chart: Rect, overlay: Rect | null) {
  const width = chart.right - chart.left;
  const height = chart.bottom - chart.top;
  if (!overlay || width <= 0 || height <= 0) return { x: 0, y: 0 };
  const left = Math.max(chart.left, overlay.left);
  const right = Math.min(chart.right, overlay.right);
  const top = Math.max(chart.top, overlay.top);
  const bottom = Math.min(chart.bottom, overlay.bottom);
  if (left >= right || top >= bottom) return { x: 0, y: 0 };

  // Side panels consume a vertical strip; wide drawers consume a horizontal strip.
  // Ignore an overlay that would leave too little usable space to navigate.
  if (right - left < width * 0.65) {
    const onLeft = (left + right) / 2 < (chart.left + chart.right) / 2;
    const usable = onLeft ? chart.right - right : left - chart.left;
    if (usable < width * 0.35) return { x: 0, y: 0 };
    return { x: (onLeft ? width - usable : usable - width) / 2, y: 0 };
  }
  const onTop = (top + bottom) / 2 < (chart.top + chart.bottom) / 2;
  const usable = onTop ? chart.bottom - bottom : top - chart.top;
  if (usable < height * 0.35) return { x: 0, y: 0 };
  return { x: 0, y: (onTop ? height - usable : usable - height) / 2 };
}
