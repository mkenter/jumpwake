# Jumpwake

<img src="public/brand/jumpwake-full.svg" alt="Jumpwake Interstellar Atlas" width="420" />

Jumpwake is an independent procedural interstellar atlas for tabletop RPG play, built with React and TypeScript. The project is under active development.

The starter atlas places the navigator across the viewport. Open Known places & search for the index, reports, local information, and backup controls; select a place to inspect it, or dismiss the inspector to clear the chart. It displays only positioned claims from a player-safe projection, treats conflicting positions as unplaced, and supports camera rotation, pan, zoom, focus, reset, and selection. The chart accounts for open panels when framing, with separate markers for the declared location and inspected target. Select a known place in the inspector to declare it as the current location, or declare an unlisted label to create a provisional, unplaced reference. Return to the declared place or view the wider atlas with the map controls. Inspection and camera gestures do not change the declaration; keyboard controls are available on the focusable canvas. Declarations and acquired knowledge are saved locally and restored on the next visit. The index and inspector remain usable when graphics are unavailable. Body sizes, scene scale and orbital guides are schematic and do not claim physical sizes, distances or inclinations. Known moons appear smaller and gas giants larger than ordinary worlds. Guides appear only for positioned bodies with an unambiguous known orbital parent; disputed or missing information remains available in the index and inspector.

A fresh generated system opens at its main world with a public survey of the primary star and major bodies, including their generated names, schematic positions and orbital relationships. The known-places index summarizes recorded bodies around a known star. The local survey record can disclose generated satellites and their provenance. World profiles show acquired characteristics, uncertainty, and gas-giant presence; concise context uses established claims, while World details and Reports & sources retain values and provenance. Reports can add typed profile characteristics to known or provisional subjects. Changes appear after they are saved.

The engine can record attributed report text and structured claims against existing or provisional knowledge subjects. Reports retain their wording, optional date and precision, and explicit references, corrections, corroborations, and identity links; they do not alter objective facts or merge subjects. Conflicting positions remain unplaced. Use the index to record reports for known or new subjects, including structured assertions and explicit evidence links. The inspector shows original reports, sources, and links; reports are saved with the atlas.

The engine can generate a complete objective main-world characteristic profile from a seed and a version. Numeric characteristics use compact, individually addressable values; generation does not disclose them to players. A separately versioned system generator composes the profile into a bounded schematic star system, with gas giants when indicated and variable additional planets and satellites. Names, counts, orbital ordering, and positions are original deterministic conventions; the generator does not acquire player knowledge. Materialized names on older saves remain unchanged.

The snapshot storage boundary validates and atomically saves materialized system facts, player knowledge, local disclosure context, and declared location in IndexedDB. Its revision check prevents stale writers from overwriting a newer snapshot, and incompatible stored data is left untouched. The application loads the saved snapshot at startup and creates one when storage is empty. If another tab saves first, reload the saved atlas before retrying. Incompatible data is left untouched, and storage errors are reported without displaying unsaved changes.

Atlas backup controls download a JSON file containing the complete saved atlas, including hidden facts and undisclosed information. Keep backups private to avoid spoilers. A backup up to 10 MiB can be selected and explicitly confirmed to replace the current atlas. Invalid files and failed or conflicting restores leave the saved atlas unchanged.

## Run locally

Requires Node.js 24 and npm.

```sh
nvm use
npm ci
npm run dev
```

Run `npm run check` for formatting, lint, types and unit tests, `npm run build` for a production build, and `npm run test:e2e` for browser tests. Install Chromium with `npx playwright install chromium` first (or `--with-deps chromium` on Linux).

## License and acknowledgements

The original Jumpwake source code and artwork are released under the [MIT License](LICENSE). This license does **not** grant rights to Traveller trademarks, publications, or third-party sector data.

Jumpwake is an unofficial fan project. See [third-party notices](THIRD_PARTY_NOTICES.md) for attribution.
