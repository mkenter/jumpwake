import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { AtlasView, KnowledgeId } from '../../engine/atlas';
import { frameAtlas, layoutAtlas } from './layout';
import { composition, type Rect } from './composition';
import { leaderPath } from './leader';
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
  getFitZoom?: () => number;
}
export interface AtlasSceneProps {
  view: AtlasView;
  onReady?: (boundary: AtlasSceneBoundary | null) => void;
  onFailure?: (error: Error) => void;
  selected?: KnowledgeId | null;
  declared?: KnowledgeId | null;
  indexOpen?: boolean;
  inspectorOpen?: boolean;
}

function disposeScene(scene: THREE.Scene) {
  scene.traverse((object) => {
    if (
      object instanceof THREE.Mesh ||
      object instanceof THREE.Line ||
      object instanceof THREE.Points
    ) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
}

export function AtlasScene({
  view,
  onReady,
  onFailure,
  selected,
  declared,
  indexOpen,
  inspectorOpen,
}: AtlasSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const display = useRef({ selected, declared, indexOpen, inspectorOpen });
  const refresh = useRef<(() => void) | null>(null);
  useEffect(() => {
    display.current = { selected, declared, indexOpen, inspectorOpen };
    refresh.current?.();
  }, [selected, declared, indexOpen, inspectorOpen]);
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
    let stopMotion: (() => void) | undefined;
    const scene = new THREE.Scene();
    const labels = document.createElement('div');
    labels.className = styles.labels!;
    labels.setAttribute('aria-hidden', 'true');
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      stopMotion?.();
      observer?.disconnect();
      refresh.current = null;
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
      element.querySelector(`.${styles.leader}`)?.remove();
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
      // Fixed decorative marks carry no atlas data and are never pickable.
      const dustPositions: number[] = [];
      const dustSizes: number[] = [];
      const dustShapes: number[] = [];
      const dustOpacities: number[] = [];
      const dustSoftness: number[] = [];
      const dustPhases: number[] = [];
      for (let i = 0; i < 320; i++) {
        const coordinate = (n: number) =>
          (Math.sin(n * 127.1) * 43758.5453) % 1;
        dustPositions.push(
          coordinate(i * 3 + 1) * layout.radius * 1.8,
          coordinate(i * 3 + 2) * layout.radius * 1.8,
          coordinate(i * 3 + 3) * layout.radius * 1.8,
        );
        dustSizes.push(i % 19 === 0 ? 6 : i % 4 === 0 ? 4 : 2.5);
        dustShapes.push(i % 19 === 0 ? 2 : i % 4 === 0 ? 1 : 0);
        dustOpacities.push(0.06 + ((i * 37) % 100) * 0.0027);
        dustSoftness.push(0.2 + ((i * 53) % 100) * 0.004);
        dustPhases.push(((i * 71) % 320) / 320);
      }
      const dustGeometry = new THREE.BufferGeometry();
      dustGeometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(dustPositions, 3),
      );
      dustGeometry.setAttribute(
        'size',
        new THREE.Float32BufferAttribute(dustSizes, 1),
      );
      dustGeometry.setAttribute(
        'shape',
        new THREE.Float32BufferAttribute(dustShapes, 1),
      );
      dustGeometry.setAttribute(
        'opacity',
        new THREE.Float32BufferAttribute(dustOpacities, 1),
      );
      dustGeometry.setAttribute(
        'softness',
        new THREE.Float32BufferAttribute(dustSoftness, 1),
      );
      dustGeometry.setAttribute(
        'phase',
        new THREE.Float32BufferAttribute(dustPhases, 1),
      );
      const knownStars = layout.bodies.filter(
        (body) => body.kind.toLowerCase() === 'star',
      );
      const driftCenter =
        knownStars.length === 1
          ? new THREE.Vector3(...knownStars[0]!.position)
          : new THREE.Vector3();
      const dust = new THREE.Points(
        dustGeometry,
        new THREE.ShaderMaterial({
          uniforms: {
            pixelRatio: { value: renderer.getPixelRatio() },
            time: { value: 0 },
            driftCenter: { value: driftCenter },
          },
          vertexShader: `
            attribute float size;
            attribute float shape;
            attribute float opacity;
            attribute float softness;
            attribute float phase;
            uniform float pixelRatio;
            uniform float time;
            uniform vec3 driftCenter;
            varying float particleShape;
            varying float particleOpacity;
            varying float particleSoftness;
            void main() {
              particleShape = shape;
              float pulse = sin(time * (0.48 + phase * 0.36) + phase * 6.28318);
              particleOpacity = opacity * (0.675 + 0.325 * pulse);
              particleSoftness = softness;
              gl_PointSize = size * pixelRatio * (0.875 + 0.125 * pulse);
              float angle = time * (0.0085 + phase * 0.0115);
              float c = cos(angle);
              float s = sin(angle);
              vec3 relative = position - driftCenter;
              vec3 drift = driftCenter + vec3(c * relative.x - s * relative.z, relative.y, s * relative.x + c * relative.z);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(drift, 1.0);
            }
          `,
          fragmentShader: `
            varying float particleShape;
            varying float particleOpacity;
            varying float particleSoftness;
            void main() {
              vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
              float distance = length(p);
              if (particleShape >= 0.5 && particleShape < 1.5) distance = p.x + p.y;
              if (particleShape >= 1.5) distance = max(min(p.x, p.y) * 4.0, max(p.x, p.y));
              float alpha = particleOpacity * (1.0 - smoothstep(1.0 - particleSoftness, 1.0, distance));
              gl_FragColor = vec4(0.871, 0.788, 0.612, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
        }),
      );
      dust.frustumCulled = false;
      scene.add(dust);
      const labelEntries: {
        id: KnowledgeId;
        body: THREE.Object3D;
        label: HTMLSpanElement;
      }[] = [];
      for (const body of layout.bodies) {
        const color =
          body.kind.toLowerCase() === 'star'
            ? 0xf7c979
            : body.precision === 'approximate'
              ? 0x9baeb8
              : 0x80d7d0;
        const radius = body.kind.toLowerCase() === 'star' ? 0.38 : 0.27;
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 20, 12),
          new THREE.MeshBasicMaterial({
            color,
            wireframe: body.precision === 'approximate',
          }),
        );
        mesh.position.set(...body.position);
        mesh.userData.knowledgeId = body.id;
        scene.add(mesh);
        mesh.userData.radius = radius;
        pickables.set(body.id, mesh);
        const label = document.createElement('span');
        label.className = styles.label!;
        label.textContent = body.name;
        labels.append(label);
        labelEntries.push({ id: body.id, body: mesh, label });
      }
      const orbitGuides: {
        from: KnowledgeId;
        material: THREE.LineBasicMaterial;
      }[] = [];
      for (const orbit of layout.orbits) {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(
            orbit.points.map((point) => new THREE.Vector3(...point)),
          ),
          new THREE.LineBasicMaterial({
            color: 0xb69b6a,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          }),
        );
        scene.add(line);
        orbitGuides.push({ from: orbit.from, material: line.material });
      }
      const currentMarker = document.createElement('span');
      currentMarker.className = styles.currentMarker!;
      currentMarker.dataset.testid = 'declared-marker';
      const selectedMarker = document.createElement('span');
      selectedMarker.className = styles.selectedMarker!;
      selectedMarker.dataset.testid = 'selected-marker';
      labels.append(currentMarker, selectedMarker);
      const leader = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'svg',
      );
      leader.classList.add(styles.leader!);
      leader.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path',
      );
      leader.append(path);
      element.append(leader);
      const measureComposition = () => {
        const panels = [
          ['index', display.current.indexOpen],
          ['inspector', display.current.inspectorOpen],
        ] as const;
        const rectangles = panels.flatMap(([name, open]) => {
          const panel = open
            ? element
                .closest('main')
                ?.querySelector<HTMLElement>(`#atlas-${name}`)
            : null;
          return panel && !panel.hidden ? [panel.getBoundingClientRect()] : [];
        });
        return composition(element.getBoundingClientRect(), rectangles);
      };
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
          const width = element.clientWidth;
          const height = element.clientHeight;
          if (!width || !height) return;
          const frame = frameAtlas(layout.radius, width / height, 1.08);
          const offset = measureComposition();
          const dx =
            (offset.x * (frame.right - frame.left)) / width / activeCamera.zoom;
          const dy =
            (offset.y * (frame.top - frame.bottom)) /
            height /
            activeCamera.zoom;
          Object.assign(activeCamera, {
            left: frame.left - dx,
            right: frame.right - dx,
            top: frame.top + dy,
            bottom: frame.bottom + dy,
          });
          activeCamera.updateProjectionMatrix();
          const { selected, declared } = display.current;
          for (const { from, material } of orbitGuides) {
            material.opacity = from === selected ? 0.88 : 0.45;
          }
          activeRenderer.render(scene, activeCamera);
          for (const [id, marker] of [
            [display.current.declared, currentMarker],
            [display.current.selected, selectedMarker],
          ] as const) {
            const body = id ? pickables.get(id) : undefined;
            if (!body) {
              marker.style.display = 'none';
              continue;
            }
            const point = body.position.clone().project(activeCamera);
            marker.style.display = point.z >= -1 && point.z <= 1 ? '' : 'none';
            marker.style.left = `${((point.x + 1) * width) / 2}px`;
            const radius =
              (body.userData.radius * height * activeCamera.zoom) /
              (activeCamera.top - activeCamera.bottom);
            const y = ((1 - point.y) * height) / 2;
            if (marker === selectedMarker) {
              const size = Math.max(18, radius * 2 + 16);
              marker.style.width = `${size}px`;
              marker.style.height = `${size}px`;
              marker.style.top = `${y}px`;
            } else {
              const size = Math.max(8, Math.min(16, radius * 0.7));
              marker.style.width = `${size}px`;
              marker.style.height = `${size}px`;
              marker.style.top = `${y - radius - 10 - size * 0.21}px`;
            }
          }
          const occupied: Rect[] = [];
          const projected = labelEntries.flatMap(({ id, body, label }) => {
            const point = body.position.clone().project(activeCamera);
            if (
              Math.abs(point.z) > 1 ||
              Math.abs(point.x) > 1 ||
              Math.abs(point.y) > 1
            ) {
              label.style.visibility = 'hidden';
              return [];
            }
            const x = ((point.x + 1) * width) / 2;
            const y = ((1 - point.y) * height) / 2;
            const radius =
              (body.userData.radius * height * activeCamera.zoom) /
              (activeCamera.top - activeCamera.bottom);
            const side = Math.max(8, radius + (id === selected ? 10 : 3));
            const above = id === declared ? Math.max(side, radius + 31) : side;
            const order = id === selected ? 0 : id === declared ? 1 : 2;
            label.classList.toggle(styles.selectedLabel!, order === 0);
            label.classList.toggle(styles.declaredLabel!, order === 1);
            occupied.push({
              left: x - side,
              right: x + side,
              top: y - above,
              bottom: y + side,
            });
            return [{ label, x, y, side, above, order }];
          });
          projected.sort((first, second) => first.order - second.order);
          for (const { label, x, y, side, above } of projected) {
            const labelWidth = label.offsetWidth;
            const labelHeight = label.offsetHeight;
            const candidates: [number, number][] = [
              [x + side + 8, y - labelHeight / 2],
              [x - side - 8 - labelWidth, y - labelHeight / 2],
              [x - labelWidth / 2, y + side + 5],
              [x - labelWidth / 2, y - above - 5 - labelHeight],
            ];
            const box = candidates
              .map(([left, top]) => ({
                left,
                top,
                right: left + labelWidth,
                bottom: top + labelHeight,
              }))
              .find(
                (candidate) =>
                  candidate.left >= 4 &&
                  candidate.right <= width - 4 &&
                  candidate.top >= 4 &&
                  candidate.bottom <= height - 4 &&
                  !occupied.some(
                    (other) =>
                      candidate.left < other.right &&
                      candidate.right > other.left &&
                      candidate.top < other.bottom &&
                      candidate.bottom > other.top,
                  ),
              );
            label.style.visibility = box ? 'visible' : 'hidden';
            if (box) {
              label.style.left = `${box.left}px`;
              label.style.top = `${box.top}px`;
              occupied.push(box);
            }
          }
          const chart = element.getBoundingClientRect();
          const panel = display.current.inspectorOpen
            ? element
                .closest('main')
                ?.querySelector<HTMLElement>('#atlas-inspector')
            : null;
          const body = display.current.selected
            ? pickables.get(display.current.selected)
            : undefined;
          const index = display.current.indexOpen
            ? element
                .closest('main')
                ?.querySelector<HTMLElement>('#atlas-index')
            : null;
          let d: string | null = null;
          if (
            panel &&
            !panel.hidden &&
            body &&
            selectedMarker.style.display !== 'none'
          ) {
            const point = body.position.clone().project(activeCamera);
            const x = chart.left + ((point.x + 1) * width) / 2;
            const y = chart.top + ((1 - point.y) * height) / 2;
            const radius = parseFloat(selectedMarker.style.width) / 2;
            // Labels remain subject to collision handling above,
            // but do not suppress the connection to the inspector.
            const obstacles =
              index && !index.hidden ? [index.getBoundingClientRect()] : [];
            d = leaderPath(
              chart,
              panel.getBoundingClientRect(),
              x,
              y,
              radius,
              obstacles,
            );
          }
          path.setAttribute('d', d ?? '');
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
        getFitZoom: () => Math.max(0.25, measureComposition().fit),
      };
      refresh.current = resize;
      observer = new ResizeObserver(resize);
      observer.observe(element);
      element
        .closest('main')
        ?.querySelectorAll<HTMLElement>('#atlas-index, #atlas-inspector')
        .forEach((panel) => observer?.observe(panel));
      if (!cameraState.current)
        activeCamera.zoom = boundary.getFitZoom?.() ?? 1;
      resize();
      if (!failed) {
        ready = true;
        callbacks.current.onReady?.(boundary);
        if (failed || disposed) return cleanup;
        const motionPreference = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        );
        let frame = 0;
        let lastFrame: number | null = null;
        const tick = (now: number) => {
          if (disposed || failed || document.hidden || motionPreference.matches)
            return;
          if (lastFrame === null) lastFrame = now;
          if (now - lastFrame >= 50) {
            dust.material.uniforms.time!.value += (now - lastFrame) / 1000;
            lastFrame = now;
            try {
              activeRenderer.render(scene, activeCamera);
            } catch (error) {
              report(error);
              return;
            }
          }
          frame = requestAnimationFrame(tick);
        };
        const syncMotion = () => {
          cancelAnimationFrame(frame);
          lastFrame = null;
          if (
            !disposed &&
            !failed &&
            !document.hidden &&
            !motionPreference.matches
          )
            frame = requestAnimationFrame(tick);
        };
        motionPreference.addEventListener('change', syncMotion);
        document.addEventListener('visibilitychange', syncMotion);
        stopMotion = () => {
          cancelAnimationFrame(frame);
          motionPreference.removeEventListener('change', syncMotion);
          document.removeEventListener('visibilitychange', syncMotion);
        };
        syncMotion();
      }
    } catch (error) {
      report(error);
    }
    return cleanup;
  }, [view]);
  return <div ref={host} className={styles.scene} data-testid="atlas-scene" />;
}
