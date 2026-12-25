# Tignes & Val d'Isère — 5+1 Day Snowboard Route Planner

Interactive ski-route map for a 6-day snowboarding trip (5 planned days + 1 full free exploration / weather buffer day) based in **Tignes Le Lac (2100m)**, avoiding drag lifts (T-bars / button lifts) with:
- Toggleable black-run alternatives, bonus laps, and return-to-base options (with clickable `#step` impact badges)
- Lift-to-lift **Descent Blocks**, dual-layer descent/sub-section map highlighting, and **Runs | Steps** playback mode
- Live **expected completion times** for every section, run, lift, and full day (active & with lunch)
- Live **All** resort coverage dashboard (distance, descent/ascent, piste/lift coverage %, difficulty mix)
- Selectable mountain lunch & après-ski stops (with Google ratings & Google Maps links), iconic photo spots, piste/lift search, a **Full** resort A–Z piste directory, timestamped YouTube previews, and live GPS tracking.

**Live map:** https://makolath.github.io/tignes-plan/

## Offline Use on the Mountain
1. Open the live map on Wi-Fi and tap **Add to Home Screen** (optional PWA install).
2. Open the **`⚙` Layers** menu on mobile and tap **Save Offline Map (IGN + Sat)** to pre-cache all 916 static IGN Topo & Satellite tiles before heading up the lift.

## Project Files
- `index.html`, `styles.css`, `js/` — Mobile-first interactive map app (`js/config.js`, `js/state.js`, `js/pois.js`, `js/map.js`, `js/gps.js`, `js/search.js`, `js/panels.js`, `js/ui.js`, `js/main.js`) with a peekable bottom sheet on phones, dual collapsible sidebars on desktop, and installable PWA support.
- `vendor/` — Locally bundled Leaflet CSS/JS (no CDN required offline).
- `sw.js`, `manifest.webmanifest`, `icon-*.png` — Offline PWA service worker (persistent tile cache + 2.5s network timeout fallback) & app icons.
- `plan.json` — Structured 5+1 day itinerary, toggle definitions, curated `foodStops`, and `scenicSpots`.
- `data/` — Single-source OSM ways (`osm_ways.json`), IGN RGE ALTI elevations (`elevations.json`), deterministic directed ski graph (`osm_graph.json`), and routed plan (`routed_plan.json`).
- `map_data.js` — Bundled data loaded by `index.html`.
- `tiles/` & `tiles_manifest.json` — 916 static WebP resort map tiles (zoom levels 11–15) and tile manifest for one-tap offline pre-caching.
- `types.d.ts` & `jsconfig.json` — TypeScript definitions enabling `// @ts-check` validation across `js/*.js` with zero build step.
- `scripts/` — Offline Python data pipeline (`build_osm_graph.py`, `route_plan_osm.py`, `build_map_data.py`, `build_all.py`) and automated verification suite (`verify.py`):
  ```bash
  python scripts/build_all.py
  npx --yes -p typescript@5 tsc --noEmit -p jsconfig.json
  ```

## Data Sources & Attributions
- **Piste & Lift Geometries:** Data &copy; [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, licensed under the [Open Database License (ODbL 1.0)](https://opendatacommons.org/licenses/odbl/).
- **Static Topo/Satellite Map Tiles (`tiles/`) & Elevations (`data/elevations.json`):** &copy; [IGN](https://www.ign.fr/) — *Plan IGN v2*, *BD ORTHO*, and *RGE ALTI* via Géoplateforme, licensed under France's [Licence Ouverte 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence/).
- **Optional Live Topographic Map:** &copy; [OpenTopoMap](https://opentopomap.org/) ([CC-BY-SA](https://creativecommons.org/licenses/by-sa/3.0/)) and &copy; OpenStreetMap contributors.
- **Mapping Library:** [Leaflet](https://leafletjs.com/) (BSD-2-Clause).
- **Video Previews & Venue Links:** External links to public YouTube videos and Google Maps.

## Disclaimer
This is a personal trip-planning tool and **not** an official Tignes or Val d'Isère piste map. Always follow live resort signage, piste/lift openings, weather warnings, and ski-patrol instructions on the mountain.
