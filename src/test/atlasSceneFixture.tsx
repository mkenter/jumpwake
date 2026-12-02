import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AtlasScene, type AtlasSceneBoundary } from '../components/AtlasScene';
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
let current: AtlasSceneBoundary | null = null;
let disposals = 0;
export function Fixture() {
  const [mounted, setMounted] = useState(true);
  const [wide, setWide] = useState(false);
  const [showMoon, setShowMoon] = useState(true);
  const [status, setStatus] = useState('starting');
  const ready = useCallback((boundary: AtlasSceneBoundary | null) => {
    current = boundary;
    if (boundary) {
      const dispose = boundary.renderer.dispose.bind(boundary.renderer);
      boundary.renderer.dispose = () => {
        disposals++;
        dispose();
      };
      setStatus('ready');
    } else setStatus('disposed');
  }, []);
  const failure = useCallback(() => setStatus('failed'), []);
  return (
    <>
      <output data-testid="status">{status}</output>
      <button onClick={() => setWide((v) => !v)}>Resize</button>
      <button onClick={() => setShowMoon((v) => !v)}>Change data</button>
      <button onClick={() => setMounted(false)}>Unmount</button>
      <div
        data-testid="container"
        style={{ width: wide ? 620 : 400, height: 300 }}
      >
        {mounted && (
          <AtlasScene
            view={showMoon ? view : unplacedView}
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
        bodies: [...current.pickables.keys()],
        lines: current.scene.children.filter((c) => c.type === 'Line').length,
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
