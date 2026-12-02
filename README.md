# Jumpwake

<img src="public/brand/jumpwake-full.svg" alt="Jumpwake Navigation Service" width="420" />

**Work in progress · v0.1.0**

Jumpwake opens a player-safe atlas and includes an interstellar route planner for **Classic Traveller (1981)**, built with React and TypeScript. It plots journeys between worlds on a hex chart and works out where a ship can jump, where it can refuel, and what the fuel will cost.

The project is under active development and is not a complete Traveller simulation.

## What it does

- **Plots passages** on an interactive 8 × 10 subsector chart, with selectable worlds and a chronological journey manifest.
- **Accounts for jump fuel**, ship range, partial fuel loads, fuel purchases, and gas-giant scooping.
- **Plans ordered stops or specified jumps**, carrying fuel across the whole itinerary and identifying infeasible legs.
- **Compares two routes:** lowest purchased fuel cost and fewest jumps. They are not always the same journey.
- **Lets you configure your vessel**, including displacement, jump rating, fuel capacity, starting fuel, scoops, and streamlining. The applied ship is saved locally in the browser.
- **Imports Traveller Map T5 tab-delimited data** from a local file, including subsectors from a whole sector. The last imported file and selected subsector are saved locally on the device when browser storage is available; files are not uploaded.
- **Shares passages by link**, including the route preference and vessel particulars. Imported-chart recipients need the same T5 file on their device; chart data is not included in the link.
- **Works on desktop and mobile**, with keyboard-accessible chart inspection, responsive chart/manifest views, and reduced-motion support.

The default fictional chart, **Ember Reach**, is included so you can explore without downloading any Traveller data.

## Try a passage

In Ember Reach, select **Aster Quay → Cinder Rest**. The default ship can make a three-jump passage using free fuel from gas giants, or a two-jump passage that buys fuel at Brass Ledger. Switch the routing preference to compare the itineraries.

You can also try **Aster Quay → Orison** for a route with paid fuel and a return visit, or **Aster Quay → Last Ember** for an unreachable destination.

To use your own chart, open **Chart bureau** and choose or drop a UTF-8 T5 tab-delimited file. The [Traveller Map data API](https://travellermap.com/doc/api) and [file-format documentation](https://travellermap.com/doc/fileformats) describe compatible exports. Jumpwake doesn't download or bundle official map data.

## How it works

The route planner models fuel aboard as part of the search state, so a cheaper journey can involve different refueling decisions, repeated visits, or additional jumps. Both preferences use the same routing engine and Classic Traveller 1981 rules adapter. The routing logic is independent of React.

The implementation includes unit tests, an independent routing-correctness review, and Playwright tests covering imports, routes, keyboard and touch interaction, and different screen sizes.

The CT81 adapter uses fuel equal to one tenth of hull displacement per parsec jumped (Book 2, pp. 6–7, 14–15). It offers refined fuel at A/B ports for Cr500 per ton, unrefined at C/D for Cr100 per ton, and no purchased fuel at E/X (Book 3, p. 10; Book 2, pp. 14–15). A/B unrefined sales at Cr100 are a referee assumption enabled by default; authored systems can set `unrefinedFuelAvailable: false` on an A/B port. Gas-giant and confirmed accessible surface-water scooping provide free unrefined fuel (Book 2 pp. 6, 15; Book 3 pp. 5, 7, 16). Both require a streamlined vessel with scoops. Authored systems may set `openWater: true` or `false` to record confirmed access or a referee assertion; omitted means unknown, and hydrographics alone never confirms water. The referee selects typical-week or expedited timing (Book 2 p. 4; Book 3 p. 5); it is metadata only and does not affect fuel consumption or optimization. Small-craft fuel ferrying is deferred to DEV-77. Scout-service loan ships may receive free fuel at known scout bases (Book 1 p. 25); its grade is unknown absent further reference data, and eligibility is a referee assertion. Reference details remain tracked in DEV-79. The supported hull sizes produce whole-ton jump consumption; fractional tons are not rounded.

The vessel editor can assess operational particulars against the bundled examples or a locally imported catalog. A complete assessment supplies the computer-limited jump rating and streamlining to routing; it does not certify construction legality or assess software. Referee ratings can fill unavailable entries with a stated source. Saved vessels and shared passages retain operational particulars and referee overrides; older route-only vessels remain explicitly incomplete. Shared passages do not include private catalogs. Reapply the particulars after changing the catalog. The bundled data contains only supplied examples; a private catalog can be partial or complete. See the [catalog format](docs/drive-catalog.md). Synthetic coverage is not verified CT81 data; private dataset verification and real-vessel validation remain maintainer tasks.

Imported UWP and PBG profiles retain unknown values separately from zero. Inspection shows main-world size, hydrographics, facilities and travel-zone advisories; zones do not by themselves prohibit travel. Referee-supplied missing observations and explicit prohibitions can be provided through the world-facts interfaces. Unknown fuel sources are not assumed available by the planner. UWP does not describe complete system geometry or prove that surface liquid is water. Reference-data and interpretation gaps are tracked in DEV-79.

Operational vessels account for plant and jump consumption from one shared tank. Book 2 pp. 14–15 and 23 specify a plant allowance of 10 tons per plant rating for four weeks; the planner interpolates this as 2.5 tons per rating per week. It provisionally assumes one ordinary operating week per jump, adjustable by the referee from zero to four; this is not a detailed travel-time model, and idle or abnormal operation is not predicted. The exact search is limited to 256 critical fuel levels; the editor rejects combinations exceeding that bound. The displayed maximum endurance assumes all remaining fuel is available to the plant, without reserving jump fuel. Existing route-only vessels continue to model jump fuel alone until operational particulars are applied. The supported bundled catalog remains incomplete; see DEV-79 for reference-data dependencies.

Fuel grade is tracked as refined, unrefined, or unknown within the shared tank. Existing saved vessels and links start with unknown grade unless specified. The referee can forbid mixed loads, choose an order for consuming grades, or require known refined fuel for both jump and plant consumption; these policies are planning choices, not rules stated in the cited text. There is no automatic purging, dilution, or purification. Book 2 p. 6 distinguishes equipment capable of using unrefined fuel; the editor records this as a referee assertion independently of streamlining. The manifest reports grade quantities and jump-fuel exposure for later risk assessment; it does not resolve malfunctions or misjumps. Consumption is allocated to the jump before the provisional plant allowance. Reference-data gaps remain tracked in DEV-79.

Voyage time estimates use CT81 Book 2 pp. 4, 10–11 and Book 3 p. 10: nominal jumps take seven days, while actual durations are referee supplied. Explicit rest-to-rest distances and maneuver acceleration determine transit time; world diameter and departure radius assess the recommended 100-diameter limit without preventing risky jumps. Port and refueling times are referee inputs; missing segments stay unknown. The commercial week in system includes transit and services, so it should not be added to those durations. The published approximate five-hour size-8 example differs from the approximately 6.29-hour rest-to-rest calculation over 100 diameters at 1G. Time inputs are local to the current passage and are not saved or shared. They do not change routing or plant fuel; integration is deferred to DEV-67.

**Current boundaries:** planning is limited to one active subsector. Fuel risk, full ship construction, and small-craft fuel ferrying are not modeled.

The default atlas provides a searchable index, inspector, and player-safe navigator. The route planner remains available at `/planner`. It lays out only positioned claims from an `AtlasView`, treats conflicting positions as unplaced, and supports camera rotation, pan, zoom, focus, reset, and picking by knowledge subject ID. Pointer and touch gestures do not change declared location; the focusable canvas also supports keyboard camera controls. If graphics are unavailable, the index and inspector remain usable. The scene uses schematic scale and does not claim physical distances.

## Run locally

Requires **Node.js 24** and npm.

```sh
nvm use
npm ci
npm run dev
```

Open the URL printed by Vite. No account, API keys, or backend are required.

| Command               | Purpose                                           |
| --------------------- | ------------------------------------------------- |
| `npm run dev`         | Development server                                |
| `npm run check`       | Formatting, lint, types, and unit/component tests |
| `npm run build`       | Production build                                  |
| `npm run preview`     | Preview built assets                              |
| `npm run test:e2e`    | Playwright browser tests                          |
| `npm run build:logos` | Regenerate standalone SVG brand assets            |

Before running browser tests, install Chromium with `npx playwright install chromium` (or `--with-deps chromium` on Linux). The browser suite runs against a production preview at `127.0.0.1:4173`.

The engine can also be used directly:

```ts
import { createRouter } from './src/engine';
import { EMBER_REACH } from './src/data/emberReach';
import { createClassicTraveller1981Rules } from './src/rules/classicTraveller1981';

const rules = createClassicTraveller1981Rules(
  {
    displacementTons: 100,
    jumpRating: 2,
    jumpFuelCapacityTons: 27,
    hasFuelScoops: true,
    streamlined: true,
  },
  { initialFuelTons: 13 },
);

const router = createRouter(EMBER_REACH, rules);
const cheapest = router.findRoute('aster', 'cinder', 'lowest-fuel-cost');
const shortest = router.findRoute('aster', 'cinder', 'fewest-jumps');
```

## License and acknowledgements

The original Jumpwake source code and artwork are released under the [MIT License](LICENSE). This license does **not** grant rights to Traveller trademarks, publications, or third-party sector data.

Jumpwake is an unofficial fan project. See [third-party notices](THIRD_PARTY_NOTICES.md) for attribution.
