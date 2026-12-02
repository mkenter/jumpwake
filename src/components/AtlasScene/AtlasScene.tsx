import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { AtlasView, KnowledgeId } from '../../engine/atlas';
import { frameAtlas, layoutAtlas } from './layout';
import styles from './AtlasScene.module.css';

/** The controls layer may manipulate the camera and call render without changing knowledge. */
export interface AtlasSceneBoundary {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  pickables: ReadonlyMap<KnowledgeId, THREE.Object3D>;
  /** Unmodified local framing for camera reset. */
  defaultCameraPosition: THREE.Vector3;
  render: () => void;
  reportFailure: (error: Error) => void;
}
export interface AtlasSceneProps {
  view: AtlasView;
  onReady?: (boundary: AtlasSceneBoundary | null) => void;
  onFailure?: (error: Error) => void;
}

function disposeScene(scene: THREE.Scene) {
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
}

export function AtlasScene({ view, onReady, onFailure }: AtlasSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onReady, onFailure });
  useEffect(() => {
    callbacks.current = { onReady, onFailure };
  }, [onReady, onFailure]);
  const cameraState = useRef<{
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    zoom: number;
  } | null>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer | undefined;
    let observer: ResizeObserver | undefined;
    let boundary: AtlasSceneBoundary | undefined;
    let camera: THREE.OrthographicCamera | undefined;
    let failed = false;
    let disposed = false;
    let ready = false;
    const scene = new THREE.Scene();
    const labels = document.createElement('div');
    labels.className = styles.labels!;
    labels.setAttribute('aria-hidden', 'true');
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      observer?.disconnect();
      if (camera && ready)
        cameraState.current = {
          position: camera.position.clone(),
          quaternion: camera.quaternion.clone(),
          zoom: camera.zoom,
        };
      renderer?.domElement.removeEventListener('webglcontextlost', contextLost);
      if (ready) callbacks.current.onReady?.(null);
      disposeScene(scene);
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
      labels.remove();
    };
    const report = (error: unknown) => {
      if (failed || disposed) return;
      failed = true;
      cleanup();
      callbacks.current.onFailure?.(
        error instanceof Error ? error : new Error(String(error)),
      );
    };
    const contextLost = (event: Event) => {
      event.preventDefault();
      report(new Error('Graphics context lost'));
    };
    try {
      const layout = layoutAtlas(view);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.domElement.addEventListener('webglcontextlost', contextLost);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.domElement.setAttribute('aria-hidden', 'true');
      element.append(renderer.domElement, labels);
      camera = new THREE.OrthographicCamera();
      const activeCamera = camera;
      const pickables = new Map<KnowledgeId, THREE.Object3D>();
      const labelEntries: { body: THREE.Object3D; label: HTMLSpanElement }[] =
        [];
      for (const body of layout.bodies) {
        const color =
          body.kind.toLowerCase() === 'star'
            ? 0xf7c979
            : body.precision === 'approximate'
              ? 0x9baeb8
              : 0x80d7d0;
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(
            body.kind.toLowerCase() === 'star' ? 0.28 : 0.18,
            20,
            12,
          ),
          new THREE.MeshBasicMaterial({
            color,
            wireframe: body.precision === 'approximate',
          }),
        );
        mesh.position.set(...body.position);
        mesh.userData.knowledgeId = body.id;
        scene.add(mesh);
        pickables.set(body.id, mesh);
        const label = document.createElement('span');
        label.className = styles.label!;
        label.textContent =
          body.precision === 'approximate'
            ? `${body.name} (approx.)`
            : body.name;
        labels.append(label);
        labelEntries.push({ body: mesh, label });
      }
      for (const link of layout.links) {
        const from = pickables.get(link.from);
        const to = pickables.get(link.to);
        if (from && to) {
          scene.add(
            new THREE.Line(
              new THREE.BufferGeometry().setFromPoints([
                from.position,
                to.position,
              ]),
              new THREE.LineBasicMaterial({
                color: 0x718995,
                transparent: true,
                opacity: 0.65,
              }),
            ),
          );
          const midpoint = new THREE.Object3D();
          midpoint.position
            .copy(from.position)
            .add(to.position)
            .multiplyScalar(0.5);
          const label = document.createElement('span');
          label.className = styles.label!;
          const fromName =
            layout.bodies.find((body) => body.id === link.from)?.name ??
            'Unknown';
          const toName =
            layout.bodies.find((body) => body.id === link.to)?.name ??
            'Unknown';
          label.textContent = `${fromName} ${link.kind} ${toName}`;
          labels.append(label);
          labelEntries.push({ body: midpoint, label });
        }
      }
      const activeRenderer = renderer;
      const render = () => {
        if (failed || disposed) return;
        try {
          activeCamera.updateMatrixWorld();
          const depth = -new THREE.Vector3().applyMatrix4(
            activeCamera.matrixWorldInverse,
          ).z;
          activeCamera.near = Math.max(0.01, depth - layout.radius);
          activeCamera.far = Math.max(
            activeCamera.near + 0.01,
            depth + layout.radius,
          );
          activeCamera.updateProjectionMatrix();
          activeRenderer.render(scene, activeCamera);
          const width = element.clientWidth;
          const height = element.clientHeight;
          const occupied: {
            left: number;
            right: number;
            top: number;
            bottom: number;
          }[] = [];
          for (const { body, label } of labelEntries) {
            const point = body.position.clone().project(activeCamera);
            const x = ((point.x + 1) * width) / 2 + 8;
            const y = ((1 - point.y) * height) / 2 - 9;
            label.style.left = `${x}px`;
            label.style.top = `${y}px`;
            // Measure even previously hidden labels; visibility preserves layout measurements.
            const box = {
              left: x,
              right: x + label.offsetWidth,
              top: y,
              bottom: y + label.offsetHeight,
            };
            const visible =
              point.z >= -1 &&
              point.z <= 1 &&
              box.left >= 0 &&
              box.right <= width &&
              box.top >= 0 &&
              box.bottom <= height &&
              !occupied.some(
                (other) =>
                  box.left < other.right &&
                  box.right > other.left &&
                  box.top < other.bottom &&
                  box.bottom > other.top,
              );
            label.style.visibility = visible ? 'visible' : 'hidden';
            if (visible) occupied.push(box);
          }
        } catch (error) {
          report(error);
        }
      };
      const initialFrame = frameAtlas(layout.radius, 1);
      const defaultCameraPosition = new THREE.Vector3(1, 0.8, 1.4)
        .normalize()
        .multiplyScalar(initialFrame.distance);
      if (cameraState.current) {
        activeCamera.position.copy(cameraState.current.position);
        activeCamera.quaternion.copy(cameraState.current.quaternion);
        activeCamera.zoom = cameraState.current.zoom;
      } else {
        activeCamera.position.copy(defaultCameraPosition);
        activeCamera.lookAt(0, 0, 0);
      }
      activeCamera.updateMatrixWorld();
      const depth = -new THREE.Vector3().applyMatrix4(
        activeCamera.matrixWorldInverse,
      ).z;
      if (depth < layout.radius + 0.01) {
        activeCamera.translateZ(layout.radius + 0.01 - depth);
      }
      const resize = () => {
        if (failed || disposed) return;
        try {
          const width = element.clientWidth;
          const height = element.clientHeight;
          if (!width || !height) return;
          const frame = frameAtlas(layout.radius, width / height);
          const { left, right, top, bottom } = frame;
          Object.assign(activeCamera, { left, right, top, bottom });
          activeRenderer.setSize(width, height, false);
          render();
        } catch (error) {
          report(error);
        }
      };
      boundary = {
        renderer,
        scene,
        camera: activeCamera,
        pickables,
        defaultCameraPosition,
        render,
        reportFailure: report,
      };
      observer = new ResizeObserver(resize);
      observer.observe(element);
      resize();
      if (!failed) {
        ready = true;
        callbacks.current.onReady?.(boundary);
      }
    } catch (error) {
      report(error);
    }
    return cleanup;
  }, [view]);
  return <div ref={host} className={styles.scene} data-testid="atlas-scene" />;
}
