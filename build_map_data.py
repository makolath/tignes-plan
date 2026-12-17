import json
from pathlib import Path

ROOT = Path(__file__).parent
plan = json.loads((ROOT / "plan.json").read_text(encoding="utf-8"))
geom = json.loads((ROOT / "resort_geometries.json").read_text(encoding="utf-8"))

js = (
    "// Auto-generated from plan.json + resort_geometries.json so index.html works via file:// too\n"
    "window.TIGNES_PLAN = " + json.dumps(plan, separators=(",", ":"), ensure_ascii=False) + ";\n"
    "window.TIGNES_GEOM = " + json.dumps(geom, separators=(",", ":"), ensure_ascii=False) + ";\n"
)
(ROOT / "map_data.js").write_text(js, encoding="utf-8")
print(f"Wrote {ROOT / 'map_data.js'} ({len(js)/1024:.1f} KB)")
