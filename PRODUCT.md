# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Jumpwake serves tabletop RPG players, particularly solo players using Classic Traveller (1981). Players consult the atlas during play and return to it as they explore a setting and accumulate information.

## Product Purpose

Jumpwake is an immersive procedural interstellar atlas for world exploration and reference. It supports play at the table or on one's own. Rules adjudication and gameplay happen outside the atlas.

A player can find a known place, quickly read its mechanical profile, see what the available records say and where they came from, then record new information or consult a local source. The atlas preserves that evolving record across sessions.

## Positioning

Jumpwake generates a stable underlying world and presents a player-safe view that grows through discovery. The chart, index, and inspector reflect acquired knowledge and eligible local information. Reports can remain uncertain, conflict, or describe provisional places while preserving the original evidence and objective world facts.

## Operating Context

- A fresh atlas opens at a generated main world with a public survey. Players can consult an eligible local survey record to acquire more information.
- Players use the star chart or searchable index to find and inspect places. They explicitly declare their current location and can create a provisional, unplaced reference when a place is missing from the index.
- The inspector gives players a mechanical world profile, a description based on acquired information, and access to the underlying reports and sources. Players can add attributed reports with structured claims and explicit links to earlier evidence.

## Capabilities and Constraints

- Location, inspection, and camera state are independent. Browsing and moving the camera preserve the player's declaration and knowledge. Declaring a location or adding a report preserves established world facts.
- Unknown or disputed positions remain unplaced. Schematic positions and orbital guides communicate known relationships without implying measured distances or inclinations.
- Hidden facts cannot affect player-facing content, geometry, counts, camera framing, selection, search, or accessibility output. Equivalent acquired knowledge and eligible disclosures produce equivalent player-facing views.
- Local browser storage preserves the materialized world, acquired knowledge, and declared location. Complete JSON backups include hidden facts and undisclosed information and should be kept private. A restore requires explicit confirmation and preserves saved data if validation or saving fails.

## Brand Commitments

Jumpwake is an unofficial, non-commercial fan project. Preserve its attribution and legal notices. The original code, artwork, and documentation use the MIT License. Traveller and third-party material retain their respective rights. See the [third-party notices](THIRD_PARTY_NOTICES.md) and [in-app attribution](public/legal.html).

## Evidence on Hand

- The [README](README.md) describes the shipping workflows and their limitations.
- The [generated opening](src/data/generatedAtlas.ts) provides real public survey content and a local disclosure to use in examples.
- The [atlas recovery browser tests](e2e/atlas-recovery-equivalence.spec.ts) exercise spoiler protection and keyboard access through graphics loss and restore.

## Product Principles

- **Protect discovery.** Let acquired knowledge determine what the player can see and what the atlas can show spatially.
- **Preserve the evidence.** Keep original accounts, provenance, corrections, contradictions, and provisional identities available for review.
- **Support reference during play.** Make mechanical information quick to scan and keep descriptions and supporting evidence within reach.
- **Keep the player in control.** Make declarations and knowledge acquisition explicit, and keep the atlas usable across visits and without graphics.

## Accessibility & Inclusion

Preserve keyboard operation, visible focus, reduced-motion support, and responsive layouts. The index and inspector must remain usable when graphics are unavailable. Convey evidence and selection states through accessible labels, text, or shape as appropriate, alongside color.
