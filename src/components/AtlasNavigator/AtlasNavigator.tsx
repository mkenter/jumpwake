import { useCallback, useEffect, useRef } from 'react';
import type { Vector3 } from 'three';
import type { AtlasView, KnowledgeId } from '../../engine/atlas';
import {
  AtlasScene,
  createAtlasNavigation,
  type AtlasNavigation,
  type AtlasSceneBoundary,
} from '../AtlasScene';

export interface AtlasNavigatorProps {
  view: AtlasView;
  onSelect: (id: KnowledgeId) => void;
  selected?: KnowledgeId | null;
  declared?: KnowledgeId | null;
  indexOpen?: boolean;
  inspectorOpen?: boolean;
  onFailure?: (error: Error) => void;
  onReady?: (
    navigation: AtlasNavigation | null,
    scene: AtlasSceneBoundary | null,
  ) => void;
}

/** Connects controls to the projected scene without owning location or knowledge. */
export function AtlasNavigator({
  view,
  selected = null,
  declared = null,
  indexOpen = false,
  inspectorOpen = false,
  onSelect,
  onFailure,
  onReady,
}: AtlasNavigatorProps) {
  const callbacks = useRef({ onSelect, onFailure, onReady });
  const navigation = useRef<AtlasNavigation | null>(null);
  const target = useRef<Vector3 | undefined>(undefined);
  useEffect(() => {
    callbacks.current = { onSelect, onFailure, onReady };
  }, [onSelect, onFailure, onReady]);
  const sceneReady = useCallback((scene: AtlasSceneBoundary | null) => {
    if (navigation.current) {
      target.current = navigation.current.getTarget();
      navigation.current.dispose();
      navigation.current = null;
    }
    if (scene) {
      navigation.current = createAtlasNavigation(
        scene,
        (id) => callbacks.current.onSelect(id),
        target.current,
      );
    }
    callbacks.current.onReady?.(navigation.current, scene);
  }, []);
  const failure = useCallback(
    (error: Error) => callbacks.current.onFailure?.(error),
    [],
  );
  return (
    <AtlasScene
      view={view}
      selected={selected}
      declared={declared}
      indexOpen={indexOpen}
      inspectorOpen={inspectorOpen}
      onReady={sceneReady}
      onFailure={failure}
    />
  );
}
