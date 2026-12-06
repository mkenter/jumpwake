import type {
  AtlasView,
  KnowledgeId,
  Position,
  Precision,
} from '../../engine/atlas';

export interface SceneBody {
  id: KnowledgeId;
  name: string;
  kind: string;
  position: Position;
  precision: Precision;
}
export interface SceneLayout {
  bodies: SceneBody[];
  orbits: { from: KnowledgeId; to: KnowledgeId; points: Position[] }[];
  radius: number;
}

/** Derive geometry exclusively from the player projection. Conflicting positions are unplaced. */
export function layoutAtlas(view: AtlasView): SceneLayout {
  const bodies = view.subjects.flatMap(({ id, claims }) => {
    const positions = claims.filter(
      (c) => c.field === 'position' && Array.isArray(c.value),
    );
    const first = positions[0];
    if (
      !first ||
      !Array.isArray(first.value) ||
      first.value.length !== 3 ||
      !first.value.every(Number.isFinite) ||
      positions.some(
        (c) =>
          !Array.isArray(c.value) ||
          c.value.length !== 3 ||
          c.value.some((n, i) => n !== (first.value as Position)[i]),
      )
    )
      return [];
    const text = (field: 'name' | 'kind', fallback: string) => {
      const values = [
        ...new Set(
          claims
            .filter((c) => c.field === field && typeof c.value === 'string')
            .map((c) => c.value as string),
        ),
      ];
      return values.length === 1 ? values[0]! : fallback;
    };
    return [
      {
        id,
        name: text('name', 'Unknown'),
        kind: text('kind', 'unknown'),
        position: first.value as unknown as Position,
        precision: positions.every((c) => c.precision === 'exact')
          ? ('exact' as const)
          : ('approximate' as const),
      },
    ];
  });
  // Normalize before finding the midpoint, avoiding overflow for large finite coordinates.
  const magnitude = Math.max(
    1,
    ...bodies.flatMap((b) => b.position.map(Math.abs)),
  );
  const normalized = bodies.map(
    (b) => b.position.map((n) => n / magnitude) as unknown as Position,
  );
  const min = [0, 1, 2].map((i) =>
    Math.min(...normalized.map((p) => p[i]!), 0),
  );
  const max = [0, 1, 2].map((i) =>
    Math.max(...normalized.map((p) => p[i]!), 0),
  );
  // Do not include the origin in the bounds unless there are no bodies.
  if (normalized.length)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(...normalized.map((p) => p[i]!));
      max[i] = Math.max(...normalized.map((p) => p[i]!));
    }
  const center = min.map((n, i) => (n + max[i]!) / 2);
  const span = Math.max(...min.map((n, i) => max[i]! - n));
  bodies.forEach((body, i) => {
    body.position = normalized[i]!.map((n, axis) =>
      span > 0 ? ((n - center[axis]!) / span) * 10 : 0,
    ) as unknown as Position;
  });
  bodies.sort(
    (a, b) => priority(a.kind) - priority(b.kind) || a.id.localeCompare(b.id),
  );
  const byId = new Map(bodies.map((body) => [body.id, body]));
  // Multiple reported parents or corrected relationships are disputed, even if
  // one endpoint is unplaced. Never infer a preferred parent from visibility.
  const relations = view.relationships.filter((r) => r.kind === 'orbits');
  const disputed = new Set(
    view.evidenceLinks.flatMap((link) =>
      link.kind === 'correction' && link.targetType === 'relationship'
        ? [link.from, link.to]
        : [],
    ),
  );
  const parents = new Map<KnowledgeId, Set<KnowledgeId>>();
  for (const relation of relations) {
    const targets = parents.get(relation.from) ?? new Set<KnowledgeId>();
    targets.add(relation.to);
    parents.set(relation.from, targets);
  }
  const orbits: SceneLayout['orbits'] = [];
  for (const [from, targets] of parents) {
    if (targets.size !== 1) continue;
    const to = [...targets][0]!;
    const reports = relations.filter((r) => r.from === from);
    if (reports.some((r) => r.id && disputed.has(r.id))) continue;
    // Cycles cannot establish a hierarchy.
    const visited = new Set<KnowledgeId>();
    const active = new Set<KnowledgeId>();
    const cyclic = (node: KnowledgeId): boolean => {
      if (active.has(node)) return true;
      if (visited.has(node)) return false;
      active.add(node);
      for (const parent of parents.get(node) ?? []) {
        if (cyclic(parent)) return true;
      }
      active.delete(node);
      visited.add(node);
      return false;
    };
    if (cyclic(from)) continue;
    const child = byId.get(from);
    const parent = byId.get(to);
    if (!child || !parent) continue;
    const delta = child.position.map(
      (n, i) => n - parent.position[i]!,
    ) as unknown as Position;
    const distance = Math.hypot(...delta);
    if (distance < 1e-6) continue;
    // The plane is a cartographic convention, not a measured inclination.
    // Choose a stable perpendicular in the horizontal plane when possible.
    const horizontal = Math.hypot(delta[0], delta[2]);
    const tangent: Position =
      horizontal > 1e-6
        ? [-delta[2] / horizontal, 0, delta[0] / horizontal]
        : [1, 0, 0];
    const points = Array.from({ length: 49 }, (_, i) => {
      const angle = (i / 48) * 2 * Math.PI;
      return parent.position.map(
        (n, axis) =>
          n +
          delta[axis]! * Math.cos(angle) +
          tangent[axis]! * distance * Math.sin(angle),
      ) as unknown as Position;
    });
    orbits.push({ from, to, points });
  }
  const radius = Math.max(
    1,
    ...bodies.map((b) => Math.hypot(...b.position) + 0.5),
    ...orbits.flatMap((orbit) =>
      orbit.points.map((point) => Math.hypot(...point) + 0.05),
    ),
  );
  return { bodies, orbits, radius };
}

/** Schematic sizes use only the known kind, not undisclosed physical properties. */
export function bodyRadius(kind: string): number {
  switch (kind.toLowerCase()) {
    case 'star':
      return 0.38;
    case 'gasgiant':
      return 0.34;
    case 'moon':
      return 0.13;
    default:
      return 0.27;
  }
}

export function priority(kind: string): number {
  return (
    ({ star: 0, world: 1, moon: 2, station: 3 } as Record<string, number>)[
      kind.toLowerCase()
    ] ?? 4
  );
}

/** A sphere fits in either dimension, even for very narrow viewports. */
export function frameAtlas(radius: number, aspect: number, padding = 1.25) {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const halfHeight = (Math.max(1, radius) * padding) / Math.min(1, safeAspect);
  return {
    left: -halfHeight * safeAspect,
    right: halfHeight * safeAspect,
    top: halfHeight,
    bottom: -halfHeight,
    near: 0.01,
    far: Math.max(1, radius) * 10 + 10,
    distance: Math.max(1, radius) * 3 + 1,
  };
}
