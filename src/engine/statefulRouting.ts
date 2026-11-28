import type { FuelSource, FuelStateModel, RouteSystem } from '../rules/types';
import type { RouteEvent, RouteResult, RoutingPreference } from './routing';

type Input<S extends RouteSystem> = {
  originId: string;
  destinationId: string;
  preference: RoutingPreference;
  mode: 'waypoints' | 'direct';
  origin: number;
  destination: number;
  targets: number[];
  systems: S[];
  ids: Map<string, number>;
  visitable: boolean[];
  neighbors: { target: number; distance: number; tons: number }[][];
  sources: FuelSource[][];
  levels: number[];
  scale: number;
  operating: number;
  model: FuelStateModel;
};
type Label = {
  stage: number;
  world: number;
  fuel: readonly number[];
  cost: number;
  jumps: number;
  distance: number;
  itinerary: number[];
  serial: number;
  parent?: Label;
  event?: RouteEvent;
};

/** Edition-neutral search over explicit fuel states supplied by a rules adapter. */
export function findStatefulRoute<S extends RouteSystem>(
  input: Input<S>,
): RouteResult {
  const {
    originId,
    destinationId,
    preference,
    mode,
    origin,
    targets,
    systems,
    visitable,
    neighbors,
    sources,
    levels,
    scale,
    operating,
    model,
  } = input;
  if (!visitable[origin])
    return { status: 'unreachable', originId, destinationId, failedLeg: 0 };
  const advance = (stage: number, world: number) => {
    if (mode === 'direct') return stage + (targets[stage] === world ? 1 : 0);
    while (stage < targets.length && targets[stage] === world) stage++;
    return stage;
  };
  const compare = (a: Label, b: Label) => {
    const score =
      preference === 'fewest-jumps'
        ? a.jumps - b.jumps || a.cost - b.cost
        : a.cost - b.cost || a.jumps - b.jumps;
    const primary = score || a.distance - b.distance;
    if (primary) return primary;
    for (let i = 0; i < a.itinerary.length; i++) {
      const delta = a.itinerary[i]! - b.itinerary[i]!;
      if (delta) return delta;
    }
    return a.serial - b.serial;
  };
  const key = (label: Label) =>
    `${label.stage}/${label.world}/${label.fuel.join(',')}`;
  const total = (fuel: readonly number[]) => fuel.reduce((a, b) => a + b, 0);
  const best = new Map<string, Label>();
  const heap: Label[] = [];
  let serial = 0;
  const put = (label: Label) => {
    const id = key(label);
    const previous = best.get(id);
    if (previous && compare(previous, label) <= 0) return;
    best.set(id, label);
    let i = heap.length;
    heap.push(label);
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (compare(heap[parent]!, label) <= 0) break;
      heap[i] = heap[parent]!;
      i = parent;
    }
    heap[i] = label;
  };
  const pop = () => {
    const first = heap[0];
    const last = heap.pop();
    if (heap.length && last) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let child = i * 2 + 1;
        if (
          child + 1 < heap.length &&
          compare(heap[child + 1]!, heap[child]!) < 0
        )
          child++;
        if (compare(last, heap[child]!) <= 0) break;
        heap[i] = heap[child]!;
        i = child;
      }
      heap[i] = last;
    }
    return first;
  };
  const initialStage = mode === 'waypoints' ? advance(0, origin) : 0;
  put({
    stage: initialStage,
    world: origin,
    fuel: model.initial,
    cost: 0,
    jumps: 0,
    distance: 0,
    itinerary: [],
    serial: serial++,
  });
  let furthest = initialStage;
  while (heap.length) {
    const label = pop()!;
    if (best.get(key(label)) !== label) continue;
    furthest = Math.max(furthest, label.stage);
    const fuel = total(label.fuel);
    if (
      label.stage === targets.length ||
      (targets.length === 1 &&
        label.world === input.destination &&
        label.jumps === 0)
    ) {
      const events: RouteEvent[] = [];
      for (let step: Label | undefined = label; step; step = step.parent)
        if (step.event) events.push(step.event);
      return {
        status: 'reachable',
        originId,
        destinationId,
        events: events.reverse(),
        totalCostCredits: label.cost,
        jumpCount: label.jumps,
        totalDistance: label.distance,
        fuelRemainingTons: fuel / scale,
      };
    }
    for (const source of sources[label.world]!) {
      for (const departure of levels) {
        if (departure <= fuel) continue;
        const amount = departure - fuel;
        const after = model.add(label.fuel, source, amount);
        if (!after) continue;
        const cost = (amount / scale) * source.creditsPerTon;
        put({
          ...label,
          fuel: after,
          cost: label.cost + cost,
          serial: serial++,
          parent: label,
          event: {
            ...source,
            kind: 'refuel',
            systemId: systems[label.world]!.id,
            tons: amount / scale,
            costCredits: cost,
            fuelBeforeTons: fuel / scale,
            fuelAfterTons: departure / scale,
            fuelStateBefore: model.describe(label.fuel, scale),
            fuelStateAfter: model.describe(after, scale),
          },
        });
      }
    }
    for (const { target, distance, tons } of neighbors[label.world]!) {
      if ((mode === 'direct' && target !== targets[label.stage]) || fuel < tons)
        continue;
      const after = model.consume(label.fuel, tons);
      if (!after) continue;
      put({
        ...label,
        stage: advance(label.stage, target),
        world: target,
        fuel: after,
        jumps: label.jumps + 1,
        distance: label.distance + distance,
        itinerary: [
          ...label.itinerary,
          target * levels.length + levels.indexOf(fuel),
        ],
        serial: serial++,
        parent: label,
        event: {
          kind: 'jump',
          fromId: systems[label.world]!.id,
          toId: systems[target]!.id,
          distance,
          fuelConsumedTons: (tons - operating) / scale,
          ...(operating
            ? { operatingFuelConsumedTons: operating / scale }
            : {}),
          fuelBeforeTons: fuel / scale,
          fuelAfterTons: (fuel - tons) / scale,
          fuelStateBefore: model.describe(label.fuel, scale),
          fuelStateAfterJump: model.describe(
            model.consume(label.fuel, tons - operating)!,
            scale,
          ),
          fuelStateAfter: model.describe(after, scale),
        },
      });
    }
  }
  return {
    status: 'unreachable',
    originId,
    destinationId,
    failedLeg: furthest,
  };
}
