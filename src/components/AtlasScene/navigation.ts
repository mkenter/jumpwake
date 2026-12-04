import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { KnowledgeId } from '../../engine/atlas';
import type { AtlasSceneBoundary } from './AtlasScene';
import { createPickGesture } from './gesture';

/** Camera controls operate solely on the projected scene; selection never changes location. */
export function createAtlasNavigation(
  boundary: AtlasSceneBoundary,
  select: (id: KnowledgeId) => void,
  target?: THREE.Vector3,
) {
  const { camera, renderer, pickables, render } = boundary;
  const canvas = renderer.domElement;
  // OrbitControls initializes its target at the origin; restore the view direction
  // when a scene is rebuilt after a data change.
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  const restoredTarget =
    target?.clone() ??
    camera.position
      .clone()
      .addScaledVector(direction, camera.position.length());
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(restoredTarget);
  controls.update();
  controls.enableDamping = false;
  controls.minZoom = 0.25;
  controls.maxZoom = 8;
  controls.addEventListener('change', render);
  const initialPosition = boundary.defaultCameraPosition.clone();
  const raycaster = new THREE.Raycaster();
  const gesture = createPickGesture();
  const previousTabIndex = canvas.getAttribute('tabindex');
  const previousAriaHidden = canvas.getAttribute('aria-hidden');
  const previousAriaLabel = canvas.getAttribute('aria-label');
  canvas.tabIndex = 0;
  canvas.removeAttribute('aria-hidden');
  canvas.setAttribute(
    'aria-label',
    'Atlas camera. Arrow keys rotate, Shift and arrow keys pan, plus and minus zoom, Home resets.',
  );
  const pointerDown = (event: PointerEvent) => {
    gesture.down(
      event.pointerId,
      event.clientX,
      event.clientY,
      event.isPrimary && event.button === 0,
    );
  };
  const pointerMove = (event: PointerEvent) =>
    gesture.move(event.pointerId, event.clientX, event.clientY);
  const pointerUp = (event: PointerEvent) => {
    if (!gesture.up(event.pointerId, event.clientX, event.clientY)) return;
    const rect = canvas.getBoundingClientRect();
    if (
      !rect.width ||
      !rect.height ||
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      return;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((event.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    );
    const hit = raycaster.intersectObjects([...pickables.values()])[0];
    if (hit) {
      for (const [id, object] of pickables)
        if (object === hit.object) {
          select(id);
          break;
        }
    }
  };
  const pointerCancel = (event: PointerEvent) =>
    gesture.cancel(event.pointerId);
  const reset = () => {
    camera.position.copy(initialPosition);
    camera.zoom = boundary.getFitZoom?.() ?? 1;
    camera.updateProjectionMatrix();
    controls.target.set(0, 0, 0);
    controls.update();
    render();
  };
  const keyDown = (event: KeyboardEvent) => {
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const direction = arrows[event.key];
    if (direction && event.shiftKey) {
      const distance = ((camera.top - camera.bottom) / camera.zoom) * 0.05;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      const delta = right
        .multiplyScalar(direction[0] * distance)
        .add(up.multiplyScalar(direction[1] * distance));
      controls.target.add(delta);
      camera.position.add(delta);
    } else if (direction) {
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta -= direction[0] * 0.1;
      spherical.phi = THREE.MathUtils.clamp(
        spherical.phi - direction[1] * 0.1,
        0.01,
        Math.PI - 0.01,
      );
      camera.position
        .copy(controls.target)
        .add(offset.setFromSpherical(spherical));
    } else if (event.key === '+' || event.key === '=') {
      camera.zoom = Math.min(controls.maxZoom, camera.zoom * 1.2);
      camera.updateProjectionMatrix();
    } else if (event.key === '-' || event.key === '_') {
      camera.zoom = Math.max(controls.minZoom, camera.zoom / 1.2);
      camera.updateProjectionMatrix();
    } else if (event.key === 'Home') {
      event.preventDefault();
      reset();
      return;
    } else return;
    event.preventDefault();
    controls.update();
    render();
  };
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.ownerDocument.addEventListener('pointermove', pointerMove);
  canvas.ownerDocument.addEventListener('pointerup', pointerUp);
  canvas.ownerDocument.addEventListener('pointercancel', pointerCancel);
  canvas.addEventListener('keydown', keyDown);
  const restoreAttribute = (name: string, value: string | null) => {
    if (value === null) canvas.removeAttribute(name);
    else canvas.setAttribute(name, value);
  };
  return {
    getTarget() {
      return controls.target.clone();
    },
    focus(id: KnowledgeId) {
      const object = pickables.get(id);
      if (!object) return false;
      const delta = object.position.clone().sub(controls.target);
      camera.position.add(delta);
      controls.target.copy(object.position);
      controls.update();
      render();
      return true;
    },
    reset,
    dispose() {
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.ownerDocument.removeEventListener('pointermove', pointerMove);
      canvas.ownerDocument.removeEventListener('pointerup', pointerUp);
      canvas.ownerDocument.removeEventListener('pointercancel', pointerCancel);
      canvas.removeEventListener('keydown', keyDown);
      restoreAttribute('tabindex', previousTabIndex);
      restoreAttribute('aria-hidden', previousAriaHidden);
      restoreAttribute('aria-label', previousAriaLabel);
      controls.removeEventListener('change', render);
      controls.dispose();
    },
  };
}

export type AtlasNavigation = ReturnType<typeof createAtlasNavigation>;
