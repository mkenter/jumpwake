import { describe, expect, it } from 'vitest';
import { createPickGesture } from './gesture';

describe('pick gesture', () => {
  it('accepts a click or tap with small movement', () => {
    const gesture = createPickGesture();
    gesture.down(1, 10, 10, true);
    gesture.move(1, 13, 14);
    expect(gesture.up(1, 13, 14)).toBe(true);
  });

  it('rejects a drag even if it returns to its starting point', () => {
    const gesture = createPickGesture();
    gesture.down(1, 10, 10, true);
    gesture.move(1, 30, 10);
    gesture.move(1, 10, 10);
    expect(gesture.up(1, 10, 10)).toBe(false);
  });

  it('rejects multiple pointers, cancellation and non-primary buttons', () => {
    const gesture = createPickGesture();
    gesture.down(1, 10, 10, true);
    gesture.down(2, 20, 10, false);
    expect(gesture.up(2, 20, 10)).toBe(false);
    expect(gesture.up(1, 10, 10)).toBe(false);
    gesture.down(3, 10, 10, true);
    gesture.cancel(3);
    expect(gesture.up(3, 10, 10)).toBe(false);
    gesture.down(4, 10, 10, false);
    expect(gesture.up(4, 10, 10)).toBe(false);
    gesture.down(5, 10, 10, true);
    expect(gesture.up(5, 10, 10)).toBe(true);
  });
});
