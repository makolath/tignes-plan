"""One-command pipeline: build OSM graph -> route 5+1 day plan -> bundle map_data.js -> verify."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).parent
STEPS = [
    ("1/4 Build validated directed OSM graph", [sys.executable, str(ROOT / "build_osm_graph.py")]),
    ("2/4 Route & slice 5+1 day plan on OSM graph", [sys.executable, str(ROOT / "route_plan_osm.py")]),
    ("3/4 Bundle map_data.js from single OSM source", [sys.executable, str(ROOT / "build_map_data.py")]),
    ("4/4 Run full verification suite", [sys.executable, str(ROOT / "verify.py")]),
]

for title, cmd in STEPS:
    print(f"\n=== {title} ===")
    res = subprocess.run(cmd)
    if res.returncode != 0:
        raise SystemExit(f"Pipeline failed at step: {title}")

print("\nAll 4 pipeline steps completed cleanly!")
