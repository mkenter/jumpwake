/** Tracks a single tap/click without treating a drag or multi-touch gesture as a pick. */
export function createPickGesture(threshold = 5) {
  const pointers = new Set<number>();
  let candidate: { id: number; x: number; y: number } | null = null;
  return {
    down(id: number, x: number, y: number, eligible: boolean) {
      pointers.add(id);
      if (pointers.size !== 1 || !eligible) candidate = null;
      else candidate = { id, x, y };
    },
    move(id: number, x: number, y: number) {
      if (
        candidate?.id === id &&
        Math.hypot(x - candidate.x, y - candidate.y) > threshold
      )
        candidate = null;
    },
    up(id: number, x: number, y: number) {
      const picked =
        candidate?.id === id &&
        Math.hypot(x - candidate.x, y - candidate.y) <= threshold;
      pointers.delete(id);
      candidate = null;
      return picked;
    },
    cancel(id: number) {
      pointers.delete(id);
      candidate = null;
    },
  };
}
