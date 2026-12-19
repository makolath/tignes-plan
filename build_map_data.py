import json
from pathlib import Path

ROOT = Path(__file__).parent
routed_path = ROOT / "data" / "routed_plan.json"
plan = json.loads((routed_path if routed_path.exists() else ROOT / "plan.json").read_text(encoding="utf-8"))
geom = json.loads((ROOT / "resort_geometries.json").read_text(encoding="utf-8"))

# Keep only the slim background pistes/lifts in TIGNES_GEOM (route geometries now come directly from OSM-sliced routedSegments!)
slim_geom = {
    "background": geom.get("background", {"pistes": [], "lifts": []}),
    "hubs": {k: v for k, v in geom.get("nodes", {}).items() if "point" in v},
}

# Remove legacy verbose CSV node dictionary from browser bundle (already resolved into routedSegments!)
browser_plan = {
    "meta": plan.get("meta", {}),
    "days": [
        {k: v for k, v in d.items() if k != "segments"}
        for d in plan.get("days", [])
    ],
    "routedSegments": plan.get("routedSegments", {}),
}

js = (
    "// Auto-generated from data/routed_plan.json + resort_geometries.json\n"
    "window.TIGNES_PLAN = " + json.dumps(browser_plan, separators=(",", ":"), ensure_ascii=False) + ";\n"
    "window.TIGNES_GEOM = " + json.dumps(slim_geom, separators=(",", ":"), ensure_ascii=False) + ";\n"
)
(ROOT / "map_data.js").write_text(js, encoding="utf-8")
print(f"Wrote {ROOT / 'map_data.js'} ({len(js)/1024:.1f} KB)")
