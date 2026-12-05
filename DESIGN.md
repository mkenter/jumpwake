---
name: Jumpwake
description: An interstellar passenger liner meets an astronomical navigation instrument.
colors:
  chart-navy: '#0b1721'
  instrument-navy: '#152c40'
  instrument-hover: '#27465c'
  muted-gold: '#bca16c'
  dark-gold: '#a58a50'
  parchment: '#f5f0e5'
  light-ink: '#e8dec8'
  panel-ink: '#253a44'
  plum: '#75566b'
  focus-plum: '#ad7398'
typography:
  masthead:
    fontFamily: Georgia, serif
    fontSize: 1.2rem
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: 0.16em
  place-title:
    fontFamily: Georgia, serif
    fontSize: 1.5rem
    fontWeight: 500
  body:
    fontFamily: 'Avenir Next, Avenir, Segoe UI, sans-serif'
    fontSize: 1rem
    lineHeight: 1.6
  inspector-metadata:
    fontFamily: 'Avenir Next, Avenir, Segoe UI, sans-serif'
    fontSize: 0.85rem
    lineHeight: 1.4
  chart-label:
    fontFamily: sans-serif
    fontSize: 12px
    lineHeight: 18px
  world-code:
    fontFamily: monospace
    fontSize: 1.35rem
    fontWeight: 700
    lineHeight: 1.2
rounded:
  panel-corner: 8px
spacing:
  toolbar-gap: 0.4rem
  panel-inset: 1rem
  panel-padding-inline: 1.2rem
components:
  atlas-toolbar-button:
    backgroundColor: '{colors.instrument-navy}'
    textColor: '{colors.light-ink}'
    typography: '{typography.body}'
  atlas-toolbar-button-hover:
    backgroundColor: '{colors.instrument-hover}'
  index-search:
    backgroundColor: transparent
    textColor: '{colors.panel-ink}'
    typography: '{typography.body}'
    padding: 0.65rem
  atlas-panel:
    backgroundColor: '{colors.parchment}'
    textColor: '{colors.panel-ink}'
---

# Jumpwake Design System

## Overview

**An interstellar passenger liner meets an astronomical navigation instrument.** Draw on Art Deco travel posters, vintage cartography, astronomical charts, and ocean liner ephemera. The result should feel immersive, sophisticated, atmospheric, and purposeful. Use strong typography, clear hierarchy, and ornament with a navigational or structural purpose.

The existing atlas applies this identity through the dark chart, parchment overlays, gold rules, and the J/W Interstellar Atlas badge. The frontmatter records the current implementation. The logo and palette are starting points for future design work. Explore alternatives when they strengthen the direction or improve legibility.

## Colors

The current chart uses deep navy. The masthead and chart controls use a lighter instrument navy with warm light text. Muted gold delineates controls and panels and appears in the chart's orbital guides and leader. Warm parchment backs the index and inspector, with blue-grey ink for reference text and plum for emphasis, selection, and focus.

Use color to distinguish layers and support state. The current-location diamond, selection brackets, and world-profile confidence symbols also convey meaning through their shape or accompanying text.

## Typography

Georgia gives the masthead and place headings their serif character. Avenir Next with system fallbacks carries the interface and descriptive prose. The chart uses compact sans-serif labels. The world profile uses bold monospace for the code, with the separator on the character row and confidence marks below. The inspector uses a smaller sans-serif role for provenance and the confidence legend.

Give place names clear prominence. Keep mechanical details easy to scan at a glance, and use evocative descriptions where acquired information supports them. Keep provenance and fuller mechanical detail within reach through disclosure.

## Layout

Give the star chart the dominant visual area and keep navigation and reference controls subordinate. The current chart fills the viewport below a shallow masthead, with controls at the lower left. On desktop the searchable index opens on the left and the inspector sits on the right. Both can be open while the chart frames the visible space between them.

At 700px and below, the panels share a single scrollable lower position above the toolbar and occupy up to 45% of the chart area. The chart remains visible above the panel, and the layout reserves space for touch and keyboard access to tools. Keep formatting and overlays usable at narrow widths and accommodate long place names.

## Elevation & Depth

Tonal separation puts the parchment panels in front of the navy chart. The panels use a single soft shadow (`0 8px 30px #0008`), and the chart gets depth from its sparse starfield and schematic orbits. An understated leader connects the selected target to the inspector when the layout allows it. Preserve the chart's reduced-motion behavior when changing camera or panel interactions.

## Shapes

The existing form language uses square control frames, fine rules, and alternating rounded and square corners on the index and inspector. Double gold rules mark the masthead and panel tops. On the chart, line work, rings, brackets, and diamonds carry distinct navigational roles. Keep these distinctions legible when revisiting the treatment.

## Components

- **Masthead.** The J/W badge and tracked Interstellar Atlas wordmark sit beside the declared location and the legal link. The [full brand asset](public/brand/jumpwake-full.svg) includes the tagline. The [compact badge](public/brand/jumpwake-compact.svg) uses the monogram.
- **Chart controls.** The compact toolbar opens Places and the inspector, returns to the declared location, and exposes chart commands. Preserve clear control names, visible focus, and the distinction between current location and inspected selection.
- **Place index.** A labelled search field and ruled rows provide access to known places, including unplaced entries. Opening the index moves keyboard focus to search. Closing a panel via keyboard returns focus to its control.
- **Inspector.** Show place identity, reference information, and evidence in a clear reading order. The current world profile uses a compact code, per-slot confidence symbols, and a legend. Expandable World details and Reports & sources give access to values and provenance.
- **Chart.** Show positions and orbital relationships supported by acquired knowledge. Keep the declared-location diamond and selection brackets distinct. Keep the index and inspector usable when graphics are unavailable.

## Do's and Don'ts

- **Do** give chart geometry, labels, and selection priority over interface chrome.
- **Do** use typography and spacing to separate descriptions, mechanical values, and evidence. Add rules or frames where they clarify grouping or interaction.
- **Do** preserve keyboard, touch, reduced-motion, and graphics-fallback workflows, along with the [player-safe information boundaries](PRODUCT.md#capabilities-and-constraints).
- **Avoid** generic SaaS dashboard layouts, excessive cards and borders, and decorative flourishes without a clear purpose.
- **Avoid** repeated labels or headings that restate information already in view.
