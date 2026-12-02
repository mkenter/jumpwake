import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { KnowledgeId } from '../../engine/atlas';
import type { AtlasSceneBoundary } from './AtlasScene';
import { createAtlasNavigation } from './navigation';

const id = (value: string) => value as KnowledgeId;
function scene() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.5),
    new THREE.MeshBasicMaterial(),
  );
  body.position.set(2, 0, 0);
  const render = vi.fn();
  const boundary: AtlasSceneBoundary = {
    renderer: { domElement: canvas } as THREE.WebGLRenderer,
    scene: new THREE.Scene(),
    camera,
    pickables: new Map([[id('known'), body]]),
    defaultCameraPosition: new THREE.Vector3(0, 0, 10),
    render,
    reportFailure: vi.fn(),
  };
  return { canvas, camera, body, boundary, render };
}

describe('atlas navigation', () => {
  it('focuses only known pickables, then restores local framing', () => {
    const { camera, body, boundary, render } = scene();
    const select = vi.fn();
    const navigation = createAtlasNavigation(boundary, select);
    expect(navigation.focus(id('unplaced'))).toBe(false);
    expect(
      camera.position.distanceTo(new THREE.Vector3(0, 0, 10)),
    ).toBeLessThan(1e-10);
    expect(navigation.focus(id('known'))).toBe(true);
    expect(navigation.getTarget().toArray()).toEqual(body.position.toArray());
    expect(
      camera.position.distanceTo(new THREE.Vector3(2, 0, 10)),
    ).toBeLessThan(1e-10);
    camera.zoom = 3;
    navigation.reset();
    expect(
      camera.position.distanceTo(new THREE.Vector3(0, 0, 10)),
    ).toBeLessThan(1e-10);
    expect(navigation.getTarget().toArray()).toEqual([0, 0, 0]);
    expect(camera.zoom).toBe(1);
    expect(select).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalled();
    navigation.dispose();
  });

  it('maps a screen hit to its knowledge ID and ignores a drag or empty space', () => {
    const { canvas, body, boundary } = scene();
    document.body.append(canvas);
    Object.defineProperties(canvas, {
      clientWidth: { value: 100 },
      clientHeight: { value: 100 },
    });
    canvas.setPointerCapture = vi.fn();
    canvas.releasePointerCapture = vi.fn();
    canvas.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    body.updateMatrixWorld();
    const select = vi.fn();
    const navigation = createAtlasNavigation(boundary, select);
    const pointer = (type: string, x: number, y: number) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        button: 0,
        clientX: x,
        clientY: y,
      });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        pointerType: { value: 'mouse' },
        isPrimary: { value: true },
      });
      canvas.dispatchEvent(event);
    };
    pointer('pointerdown', 70, 50);
    pointer('pointerup', 70, 50);
    expect(select).toHaveBeenCalledExactlyOnceWith(id('known'));
    pointer('pointerdown', 70, 50);
    pointer('pointermove', 90, 50);
    pointer('pointerup', 70, 50);
    expect(select).toHaveBeenCalledTimes(1);
    pointer('pointerdown', 5, 5);
    pointer('pointerup', 5, 5);
    expect(select).toHaveBeenCalledTimes(1);
    navigation.dispose();
    canvas.remove();
  });

  it('provides keyboard camera movement and restores canvas attributes on disposal', () => {
    const { canvas, camera, boundary, render } = scene();
    const navigation = createAtlasNavigation(boundary, vi.fn());
    expect(canvas.tabIndex).toBe(0);
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(camera.position.x).not.toBeCloseTo(0);
    const beforePan = navigation.getTarget().clone();
    canvas.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true }),
    );
    expect(navigation.getTarget().equals(beforePan)).toBe(false);
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
    expect(camera.zoom).toBeGreaterThan(1);
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(camera.zoom).toBe(1);
    expect(
      camera.position.distanceTo(new THREE.Vector3(0, 0, 10)),
    ).toBeLessThan(1e-10);
    navigation.dispose();
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
    expect(canvas.hasAttribute('tabindex')).toBe(false);
    render.mockClear();
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(render).not.toHaveBeenCalled();
  });
});
