import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
ROUTED_PATH = DATA_DIR / "routed_plan.json"
OSM_WAYS_PATH = DATA_DIR / "osm_ways.json"

IGNORED_AERIAL = {"pylon", "station", "goods", "zip_line", "magic_carpet"}
VALID_BG_DIFFS = {"novice", "easy", "intermediate", "advanced", "expert"}

def build_background_from_osm(ways):
    pistes = []
    lifts = []
    for w in ways:
        g = w.get("geometry", [])
        tags = w.get("tags", {})
        if len(g) < 2:
            continue
        coords = [[round(p["lat"], 6), round(p["lon"], 6)] for p in g]
        if tags.get("area") == "yes" or coords[0] == coords[-1]:
            continue
        name = tags.get("piste:name") or tags.get("name") or tags.get("ref") or ""
        if tags.get("railway") == "funicular" or (
            "aerialway" in tags and tags["aerialway"] not in IGNORED_AERIAL
        ):
            kind = "funicular" if tags.get("railway") == "funicular" else tags.get("aerialway", "lift")
            lifts.append({"name": name, "kind": kind, "geom": coords})
        elif tags.get("piste:type") == "downhill":
            diff = tags.get("piste:difficulty", "")
            if diff in VALID_BG_DIFFS:
                pistes.append({"name": name, "diff": diff, "geom": coords})
    return {"pistes": pistes, "lifts": lifts}

def build_tiles_manifest():
    manifest = {}
    for key, folder in (("ign", "ign_topo"), ("sat", "ign_sat")):
        base = ROOT / "tiles" / folder
        if base.exists():
            paths = sorted(
                p.relative_to(ROOT).as_posix()
                for p in base.rglob("*.webp")
            )
            manifest[key] = paths
        else:
            manifest[key] = []
    out = ROOT / "tiles_manifest.json"
    out.write_text(json.dumps(manifest, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {out} ({out.stat().st_size/1024:.1f} KB; ign={len(manifest['ign'])}, sat={len(manifest['sat'])} tiles)")

def main():
    plan = json.loads(ROUTED_PATH.read_text(encoding="utf-8"))
    ways = json.loads(OSM_WAYS_PATH.read_text(encoding="utf-8"))

    slim_geom = {
        "background": build_background_from_osm(ways),
    }

    browser_plan = {
        "meta": plan.get("meta", {}),
        "days": [
            {k: v for k, v in d.items() if k != "segments"}
            for d in plan.get("days", [])
        ],
        "scenicSpots": plan.get("scenicSpots", []),
        "routedSegments": plan.get("routedSegments", {}),
    }

    js = (
        "// Auto-generated from data/routed_plan.json + data/osm_ways.json\n"
        "window.TIGNES_PLAN = " + json.dumps(browser_plan, separators=(",", ":"), ensure_ascii=False) + ";\n"
        "window.TIGNES_GEOM = " + json.dumps(slim_geom, separators=(",", ":"), ensure_ascii=False) + ";\n"
    )
    out = ROOT / "map_data.js"
    out.write_text(js, encoding="utf-8")
    bg = slim_geom["background"]
    print(f"Wrote {out} ({len(js)/1024:.1f} KB; bg: {len(bg['pistes'])} pistes, {len(bg['lifts'])} lifts)")
    build_tiles_manifest()

if __name__ == "__main__":
    main()
