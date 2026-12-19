# Tignes & Val d'Isère — 6-Day Snowboard Route Planner

Interactive ski-route map for a 6-day snowboarding trip based in **Tignes Le Lac (2100m)**, avoiding drag lifts (T-bars / button lifts) with toggleable black-run alternatives, bonus laps, return-to-base options, timestamped YouTube piste previews, and live GPS tracking.

**Live map:** https://makolath.github.io/tignes-plan/

## Project Files
- `index.html`, `styles.css`, `js/` — Mobile-first interactive map app (`js/config.js`, `js/state.js`, `js/map.js`, `js/gps.js`, `js/ui.js`, `js/main.js`) with peekable bottom sheet on phones, dual collapsible sidebars on desktop, and installable PWA support (**Add to Home Screen**).
- `vendor/` — Locally bundled Leaflet CSS/JS (no CDN required offline).
- `sw.js`, `manifest.webmanifest`, `icon-*.png` — Offline PWA service worker & app icons.
- `plan.json` — Structured 6-day itinerary, segments, and toggle definitions.
- `data/` — Single-source OSM ways (`osm_ways.json`), IGN RGE ALTI elevations (`elevations.json`), directed ski graph (`osm_graph.json`), and routed plan (`routed_plan.json`).
- `map_data.js` — Bundled data loaded by `index.html`.
- `tiles/` — Static WebP resort map tiles (zoom levels 11–15) for fast, offline-friendly loading.
- `types.d.ts` & `jsconfig.json` — TypeScript definitions enabling `// @ts-check` validation across `js/*.js` with zero build step.
- `build_all.py` & `verify.py` — One-command rebuild and automated verification suite:
  ```bash
  python build_all.py
  npx --yes -p typescript@5 tsc --noEmit -p jsconfig.json
  ```

## Data Sources & Attributions
- **Piste & Lift Geometries:** Data &copy; [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, licensed under the [Open Database License (ODbL 1.0)](https://opendatacommons.org/licenses/odbl/).
- **Static Topo/Satellite Map Tiles (`tiles/`) & Elevations (`data/elevations.json`):** &copy; [IGN](https://www.ign.fr/) — *Plan IGN v2*, *BD ORTHO*, and *RGE ALTI* via Géoplateforme, licensed under France's [Licence Ouverte 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/).
- **Optional Live Topographic Map:** &copy; [OpenTopoMap](https://opentopomap.org/) ([CC-BY-SA](https://creativecommons.org/licenses/by-sa/3.0/)) and &copy; OpenStreetMap contributors.
- **Mapping Library:** [Leaflet](https://leafletjs.com/) (BSD-2-Clause).
- **Video Previews:** External links to public YouTube videos.

## Disclaimer
This is a personal trip-planning tool and **not** an official Tignes or Val d'Isère piste map. Always follow live resort signage, piste/lift openings, weather warnings, and ski-patrol instructions on the mountain.
