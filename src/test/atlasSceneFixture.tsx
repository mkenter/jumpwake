import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { AtlasNavigator } from '../components/AtlasNavigator';
import type {
  AtlasNavigation,
  AtlasSceneBoundary,
} from '../components/AtlasScene';
import { STARTER_CONTEXT, STARTER_KNOWLEDGE } from '../data/starterAtlas';
import { projectAtlas, type Claim, type KnowledgeId } from '../engine/atlas';

const moonPosition: Claim = {
  id: 'moon-position',
  subject: 'moon' as KnowledgeId,
  field: 'position',
  value: [11, 0, 0],
  precision: 'exact',
  evidence: [],
};
const view = projectAtlas(
  { ...STARTER_KNOWLEDGE, claims: [...STARTER_KNOWLEDGE.claims, moonPosition] },
  STARTER_CONTEXT,
);
const unplacedView = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
const makeBoundsView = (expanded: boolean) => ({
  ...view,
  relationships: [],
  subjects: (expanded ? ['a', 'b'] : ['a']).map((id, index) => ({
    id: id as KnowledgeId,
    claims: [
      {
        ...moonPosition,
        subject: id as KnowledgeId,
        value: (index ? [1, 1, 1] : [0, 0, 0]) as Claim['value'],
      },
    ],
  })),
});
const smallView = makeBoundsView(false);
const largeView = makeBoundsView(true);
let current: AtlasSceneBoundary | null = null;
let navigation: AtlasNavigation | null = null;
let disposals = 0;
export function Fixture() {
  const [mounted, setMounted] = useState(true);
  const [wide, setWide] = useState(false);
  const [showMoon, setShowMoon] = useState(true);
  const [bounds, setBounds] = useState<'normal' | 'small' | 'large'>('normal');
  const [status, setStatus] = useState('starting');
  const [selected, setSelected] = useState('none');
  const [location] = useState('world');
  const ready = (
    controller: AtlasNavigation | null,
    boundary: AtlasSceneBoundary | null,
  ) => {
    navigation = controller;
    current = boundary;
    if (boundary) {
      const dispose = boundary.renderer.dispose.bind(boundary.renderer);
      boundary.renderer.dispose = () => {
        disposals++;
        dispose();
      };
      setStatus('ready');
    } else setStatus('disposed');
  };
  const failure = () => setStatus('failed');
  return (
    <>
      <output data-testid="status">{status}</output>
      <output data-testid="selection">{selected}</output>
      <output data-testid="location">{location}</output>
      <button onClick={() => navigation?.focus('world' as KnowledgeId)}>
        Focus world
      </button>
      <button onClick={() => navigation?.reset()}>Reset camera</button>
      <button onClick={() => setWide((v) => !v)}>Resize</button>
      <button onClick={() => setShowMoon((v) => !v)}>Change data</button>
      <button onClick={() => setBounds('small')}>Small bounds</button>
      <button onClick={() => setBounds('large')}>Large bounds</button>
      <button onClick={() => setMounted(false)}>Unmount</button>
      <div
        data-testid="container"
        style={{ width: wide ? 620 : 400, height: 300 }}
      >
        {mounted && (
          <AtlasNavigator
            view={
              bounds === 'small'
                ? smallView
                : bounds === 'large'
                  ? largeView
                  : showMoon
                    ? view
                    : unplacedView
            }
            onSelect={setSelected}
            onReady={ready}
            onFailure={failure}
          />
        )}
      </div>
    </>
  );
}
Object.assign(window, {
  atlasTest: {
    fail: () => current?.reportFailure(new Error('Graphics context lost')),
    loseContext: () => current?.renderer.forceContextLoss(),
    showDust: (visible: boolean) => {
      current?.scene.children.forEach((object) => {
        if (object instanceof THREE.Points) object.visible = visible;
      });
    },
    screenPoint: (id: KnowledgeId) => {
      if (!current) return null;
      const object = current.pickables.get(id);
      if (!object) return null;
      const point = object.position.clone().project(current.camera);
      const rect = current.renderer.domElement.getBoundingClientRect();
      return {
        x: rect.left + ((point.x + 1) * rect.width) / 2,
        y: rect.top + ((1 - point.y) * rect.height) / 2,
      };
    },
    moveCamera: () => {
      if (current) {
        current.camera.position.set(4, 5, 6);
        current.camera.lookAt(0, 0, 0);
        current.render();
      }
    },
    inspect: () => {
      if (!current) return { disposals };
      current.render();
      const gl = current.renderer.getContext();
      const pixel = new Uint8Array(
        gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
      );
      gl.readPixels(
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixel,
      );
      let nontransparent = 0;
      for (let i = 3; i < pixel.length; i += 4) if (pixel[i]) nontransparent++;
      return {
        disposals,
        camera: current.camera.position.toArray(),
        zoom: current.camera.zoom,
        target: navigation?.getTarget().toArray(),
        depths: [...current.pickables.values()].map(
          (body) => body.position.clone().project(current!.camera).z,
        ),
        bodies: [...current.pickables.keys()],
        dustTime: current.scene.children.flatMap((object) =>
          object instanceof THREE.Points &&
          object.material instanceof THREE.ShaderMaterial
            ? [object.material.uniforms.time!.value as number]
            : [],
        )[0],
        lines: current.scene.children.filter((c) => c.type === 'Line').length,
        dustStyles: current.scene.children.flatMap((object) => {
          if (!(object instanceof THREE.Points)) return [];
          const sizes = object.geometry.getAttribute('size');
          const shapes = object.geometry.getAttribute('shape');
          const opacities = object.geometry.getAttribute('opacity');
          const softness = object.geometry.getAttribute('softness');
          return Array.from({ length: sizes.count }, (_, i) => [
            sizes.getX(i),
            shapes.getX(i),
            opacities.getX(i),
            softness.getX(i),
          ]);
        }),
        dust: current.scene.children.flatMap((object) => {
          if (!(object instanceof THREE.Points)) return [];
          const positions = object.geometry.getAttribute('position');
          return Array.from({ length: positions.count }, (_, index) =>
            new THREE.Vector3()
              .fromBufferAttribute(positions, index)
              .project(current!.camera)
              .toArray(),
          );
        }),
        guidePoints: current.scene.children.flatMap((object) => {
          if (!(object instanceof THREE.Line)) return [];
          const positions = object.geometry.getAttribute('position');
          return Array.from({ length: positions.count }, (_, index) => {
            const point = new THREE.Vector3().fromBufferAttribute(
              positions,
              index,
            );
            const projected = point.clone().project(current!.camera);
            const rect = current!.renderer.domElement.getBoundingClientRect();
            return {
              position: point.toArray(),
              projected: projected.toArray(),
              x: rect.left + ((projected.x + 1) * rect.width) / 2,
              y: rect.top + ((1 - projected.y) * rect.height) / 2,
            };
          });
        }),
        guideDepths: current.scene.children.flatMap((object) => {
          if (!(object instanceof THREE.Line)) return [];
          const positions = object.geometry.getAttribute('position');
          return Array.from(
            { length: positions.count },
            (_, index) =>
              new THREE.Vector3()
                .fromBufferAttribute(positions, index)
                .project(current!.camera).z,
          );
        }),
        calls: current.renderer.info.render.calls,
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        nontransparent,
        error: gl.getError(),
      };
    },
  },
});
createRoot(document.getElementById('root')!).render(<Fixture />);
