import csv
import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).parent
DATA_DIR = ROOT / "data"
OSM_WAYS_PATH = DATA_DIR / "osm_ways.json"
ELEV_PATH = DATA_DIR / "elevations.json"
CSV_PATH = ROOT / "Tignes pistes + lifts list - Pistes.csv"
OUT_GRAPH = DATA_DIR / "osm_graph.json"

def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode("ascii")
    s = s.lower()
    s = re.sub(r"\b(de l'|d'|l'|la |le |les |du |des |de |piste )\b", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s

def dist_m(a, b):
    dlat = (a[0] - b[0]) * 111320.0
    dlon = (a[1] - b[1]) * 111320.0 * math.cos(math.radians(45.46))
    return math.hypot(dlat, dlon)

def line_length_m(coords):
    return sum(dist_m(coords[i], coords[i + 1]) for i in range(len(coords) - 1))

def pt_key(lat, lon):
    return f"{lat:.6f},{lon:.6f}"

DIFF_MAP = {
    "novice": "green",
    "easy": "blue",
    "intermediate": "red",
    "advanced": "black",
    "expert": "black",
}

DRAG_TYPES = {"t-bar", "platter", "drag_lift", "rope_tow", "j-bar"}
IGNORED_AERIAL = {"pylon", "station", "goods", "zip_line", "magic_carpet"}

HUBS = {
    "hub:Tignes 2100": {"name": "Tignes Le Lac (2100m)", "point": [45.4689, 6.9067], "radius": 320},
    "hub:Val Claret": {"name": "Val Claret", "point": [45.4545, 6.8995], "radius": 350},
    "hub:La Daille": {"name": "La Daille", "point": [45.4602, 6.9640], "radius": 260},
    "hub:Val D'Isere": {"name": "Val d'Isere", "point": [45.4468, 6.9768], "radius": 450},
    "hub:Rocher De Bellevarde": {"name": "Rocher de Bellevarde", "point": [45.4433, 6.9507], "radius": 280},
    "hub:Brevieres": {"name": "Les Brevieres (1550m)", "point": [45.5062, 6.9211], "radius": 220},
    "hub:Fornet": {"name": "Le Fornet (1930m)", "point": [45.4504, 7.0116], "radius": 220},
}

def load_video_lookup():
    """Load YouTube timestamped links from the CSV purely as a video reference lookup."""
    by_norm = defaultdict(list)
    if not CSV_PATH.exists():
        return by_norm
    with open(CSV_PATH, encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        next(reader, None)
        for row in reader:
            if len(row) < 4:
                continue
            name, ntype, area, link = row[0].strip(), row[1].strip().lower(), row[2].strip(), row[3].strip()
            if not link.startswith("http"):
                continue
            base = re.sub(r"\s*-\s*(lift|bar|button|gondola|e|w)\s*$", "", name, flags=re.I).strip()
            is_lift = ntype in ("chairlift", "gondola", "funicular")
            by_norm[(norm(base), is_lift)].append({"csvName": name, "area": area, "url": link})
    return by_norm

def main():
    ways = json.loads(OSM_WAYS_PATH.read_text(encoding="utf-8"))
    elevs = json.loads(ELEV_PATH.read_text(encoding="utf-8"))
    video_lookup = load_video_lookup()

    def get_elev(lat, lon):
        k = pt_key(lat, lon)
        if k in elevs:
            return elevs[k]
        # Fallback: nearest cached point within 100m
        best_z, best_d = None, 1e9
        for ek, z in elevs.items():
            elat, elon = map(float, ek.split(","))
            d = dist_m((lat, lon), (elat, elon))
            if d < best_d:
                best_d, best_z = d, z
        return best_z if best_d < 150 else None

    # 1. Filter valid linear pistes & lifts (remove polygons, freeride, magic carpets, etc.)
    clean_ways = []
    stats = Counter()
    for w in ways:
        g = w.get("geometry", [])
        tags = w.get("tags", {})
        if len(g) < 2:
            continue
        coords = [[round(p["lat"], 6), round(p["lon"], 6)] for p in g]
        is_closed = coords[0] == coords[-1]
        if tags.get("area") == "yes" or is_closed:
            stats["dropped_polygons"] += 1
            continue

        is_funi = tags.get("railway") == "funicular"
        aerial = tags.get("aerialway", "")
        is_lift = is_funi or (aerial and aerial not in IGNORED_AERIAL)
        is_piste = tags.get("piste:type") == "downhill"

        if is_lift:
            ltype = "funicular" if is_funi else aerial
            is_drag = ltype in DRAG_TYPES
            if is_drag:
                stats["drag_lifts"] += 1
                continue  # Exclude all drag lifts from routing graph
            # Skip underground passing-loop sidings & pedestrian village funicular (Brévières elevator)
            if w["id"] in (1104054318, 1104054319, 224880916):
                stats["dropped_aux_lifts"] += 1
                continue
            name = tags.get("name") or tags.get("ref") or "Unnamed Lift"
            cat = "funicular" if is_funi else ("gondola" if ltype in ("gondola", "cable_car", "mixed_lift") else "chairlift")
            clean_ways.append({
                "osmId": w["id"],
                "kind": "lift",
                "type": cat,
                "name": name,
                "norm": norm(name),
                "coords": coords,
            })
            stats["lifts"] += 1
        elif is_piste:
            diff_raw = tags.get("piste:difficulty", "")
            name = tags.get("piste:name") or tags.get("name") or tags.get("ref") or ""
            n_low = norm(name)
            if diff_raw == "freeride":
                if n_low == "descente":
                    diff_raw = "advanced"
                elif n_low in ("triffollet", "trifollet"):
                    diff_raw = "intermediate"
                else:
                    stats["dropped_freeride"] += 1
                    continue
            diff = DIFF_MAP.get(diff_raw, "blue")
            clean_ways.append({
                "osmId": w["id"],
                "kind": "piste",
                "type": diff,
                "name": name,
                "norm": norm(name),
                "coords": coords,
            })
            stats["pistes"] += 1

    # 2. Identify all shared junction vertices + lift terminal coordinates (to split passing pistes within 35m)
    pt_counts = Counter()
    lift_terminal_pts = []
    for cw in clean_ways:
        for lat, lon in cw["coords"]:
            pt_counts[pt_key(lat, lon)] += 1
        if cw["kind"] == "lift":
            lift_terminal_pts.append(cw["coords"][0])
            lift_terminal_pts.append(cw["coords"][-1])

    # 3. Compute full piste lengths per (norm_name, zone_bucket) so partial percentages are accurate
    # Bucket by ~2km lon grid to separate duplicate names like Glacier (Grande Motte vs Solaise) or Genepy
    full_lengths = defaultdict(float)
    for cw in clean_ways:
        if cw["kind"] == "piste" and cw["name"]:
            avg_lon = sum(p[1] for p in cw["coords"]) / len(cw["coords"])
            zone = "west" if avg_lon < 6.92 else ("mid" if avg_lon < 6.97 else "east")
            full_lengths[(cw["norm"], zone)] += line_length_m(cw["coords"])

    # 4. Split each way at shared junction vertices -> build directed vertex graph
    vertices = {}  # vid -> {lat, lon, elev}
    edges = []     # list of directed atomic segments

    def ensure_vertex(lat, lon):
        vid = pt_key(lat, lon)
        if vid not in vertices:
            vertices[vid] = {"lat": lat, "lon": lon, "elev": get_elev(lat, lon)}
        return vid

    flipped_pistes = []
    flipped_lifts = []

    for cw in clean_ways:
        coords = cw["coords"]
        # Split indices: 0, len-1, any shared vertex, and closest internal vertex within 35m of a lift terminal
        split_set = {0, len(coords) - 1}
        for idx in range(1, len(coords) - 1):
            if pt_counts[pt_key(coords[idx][0], coords[idx][1])] >= 2:
                split_set.add(idx)
        if cw["kind"] == "piste" and len(coords) > 2:
            for lt in lift_terminal_pts:
                best_d, best_idx = 35.0, None
                for idx in range(1, len(coords) - 1):
                    d = dist_m(coords[idx], lt)
                    if d < best_d:
                        best_d, best_idx = d, idx
                if best_idx is not None:
                    split_set.add(best_idx)
        split_idxs = sorted(split_set)

        avg_lon = sum(p[1] for p in coords) / len(coords)
        zone = "west" if avg_lon < 6.92 else ("mid" if avg_lon < 6.97 else "east")
        full_len = round(full_lengths.get((cw["norm"], zone), line_length_m(coords)), 1)

        if cw["kind"] == "lift":
            # Lifts are single atomic bottom -> top rides (except Leissieres which is bidirectional!)
            u = ensure_vertex(coords[0][0], coords[0][1])
            v = ensure_vertex(coords[-1][0], coords[-1][1])
            eu, ev = vertices[u]["elev"], vertices[v]["elev"]
            seg_coords = coords
            if eu is not None and ev is not None and eu > ev + 5.0 and "leissieres" not in cw["norm"]:
                seg_coords = list(reversed(coords))
                u, v = v, u
                eu, ev = ev, eu
                flipped_lifts.append(cw["name"])
            length = round(line_length_m(seg_coords), 1)
            edges.append({
                "id": f"lift:{cw['osmId']}",
                "from": u,
                "to": v,
                "kind": "lift",
                "type": cw["type"],
                "name": cw["name"],
                "norm": cw["norm"],
                "length_m": length,
                "full_length_m": length,
                "elev_start": eu,
                "elev_end": ev,
                "coords": seg_coords,
            })
            # Bidirectional Roller Coaster chairlift (Leissieres)
            if "leissieres" in cw["norm"]:
                rev_coords = list(reversed(seg_coords))
                edges.append({
                    "id": f"lift:{cw['osmId']}:rev",
                    "from": v,
                    "to": u,
                    "kind": "lift",
                    "type": cw["type"],
                    "name": cw["name"],
                    "norm": cw["norm"],
                    "length_m": length,
                    "full_length_m": length,
                    "elev_start": ev,
                    "elev_end": eu,
                    "coords": rev_coords,
                })
            # Optional Toviere Gondola download back to Tignes Le Lac
            if cw["norm"] == "toviere":
                rev_coords = list(reversed(seg_coords))
                edges.append({
                    "id": f"lift:{cw['osmId']}:download",
                    "from": v,
                    "to": u,
                    "kind": "lift_download",
                    "type": cw["type"],
                    "name": "Tovière (Download)",
                    "norm": "toviere download",
                    "length_m": length,
                    "full_length_m": length,
                    "elev_start": ev,
                    "elev_end": eu,
                    "coords": rev_coords,
                })
        else:
            # Downhill piste split at every shared junction
            for si in range(len(split_idxs) - 1):
                a_idx, b_idx = split_idxs[si], split_idxs[si + 1]
                sub = coords[a_idx:b_idx + 1]
                u = ensure_vertex(sub[0][0], sub[0][1])
                v = ensure_vertex(sub[-1][0], sub[-1][1])
                if u == v:
                    continue
                eu, ev = vertices[u]["elev"], vertices[v]["elev"]
                length = round(line_length_m(sub), 1)
                if length < 3.0:
                    continue

                # Elevation-verified downhill orientation check!
                # Use 6.0m threshold so small LiDAR/tree bumps on rolling traverses (e.g. Arcosses) don't false-flip
                if eu is not None and ev is not None and ev > eu + 6.0:
                    # Drawn backwards in OSM! Flip to true downhill
                    sub = list(reversed(sub))
                    u, v = v, u
                    eu, ev = ev, eu
                    flipped_pistes.append((cw["name"] or "(unnamed)", cw["osmId"], round(eu - ev, 1)))

                edges.append({
                    "id": f"piste:{cw['osmId']}:{si}",
                    "from": u,
                    "to": v,
                    "kind": "piste",
                    "type": cw["type"],
                    "name": cw["name"] or "(connector)",
                    "norm": cw["norm"],
                    "length_m": length,
                    "full_length_m": full_len,
                    "elev_start": eu,
                    "elev_end": ev,
                    "coords": sub,
                })

                # Flat/rolling sections (|Δz| <= 5.5m) can be glided/skated in either direction
                if eu is not None and ev is not None and abs(eu - ev) <= 5.5 and length <= 260:
                    edges.append({
                        "id": f"piste:{cw['osmId']}:{si}:flatrev",
                        "from": v,
                        "to": u,
                        "kind": "piste",
                        "type": cw["type"],
                        "name": cw["name"] or "(connector)",
                        "norm": cw["norm"],
                        "length_m": length,
                        "full_length_m": full_len,
                        "elev_start": ev,
                        "elev_end": eu,
                        "coords": list(reversed(sub)),
                        "isFlatRev": True,
                    })

    # 5. Add short station-walk connectors between nearby vertices (<= 75m and |Δz| <= 18m)
    # Only connect lift terminals or endpoints so we don't create crazy shortcuts across parallel pistes
    lift_verts = set()
    piste_endpoints = set()
    for e in edges:
        if e["kind"] == "lift":
            lift_verts.add(e["from"])
            lift_verts.add(e["to"])
        elif e["kind"] == "piste":
            piste_endpoints.add(e["from"])
            piste_endpoints.add(e["to"])

    v_list = sorted(vertices.items())
    walk_count = 0
    seen_walks = set()
    for vid1 in sorted(lift_verts):
        v1 = vertices[vid1]
        for vid2, v2 in v_list:
            if vid1 == vid2:
                continue
            d = dist_m((v1["lat"], v1["lon"]), (v2["lat"], v2["lon"]))
            if d <= 125.0:
                dz = abs((v1["elev"] or 0) - (v2["elev"] or 0))
                if dz <= 25.0 and (vid1, vid2) not in seen_walks:
                    seen_walks.add((vid1, vid2))
                    seen_walks.add((vid2, vid1))
                    for a, b, va, vb in [(vid1, vid2, v1, v2), (vid2, vid1, v2, v1)]:
                        edges.append({
                            "id": f"walk:{a}->{b}",
                            "from": a,
                            "to": b,
                            "kind": "walk",
                            "type": "walk",
                            "name": "Station link",
                            "norm": "walk",
                            "length_m": round(d, 1),
                            "full_length_m": round(d, 1),
                            "elev_start": va["elev"],
                            "elev_end": vb["elev"],
                            "coords": [[va["lat"], va["lon"]], [vb["lat"], vb["lon"]]],
                        })
                    walk_count += 1

    # Also bridge small gaps (<= 45m, downhill or flat) between piste endpoints that didn't share an exact OSM node
    ep_list = sorted(piste_endpoints)
    piste_bridge = 0
    for i in range(len(ep_list)):
        vid1 = ep_list[i]
        v1 = vertices[vid1]
        for j in range(i + 1, len(ep_list)):
            vid2 = ep_list[j]
            v2 = vertices[vid2]
            d = dist_m((v1["lat"], v1["lon"]), (v2["lat"], v2["lon"]))
            if d <= 45.0 and (vid1, vid2) not in seen_walks:
                dz = (v1["elev"] or 0) - (v2["elev"] or 0)
                if abs(dz) <= 14.0:
                    seen_walks.add((vid1, vid2))
                    seen_walks.add((vid2, vid1))
                    # Allow downhill (or flat either way)
                    pairs = []
                    if dz >= -4.0:
                        pairs.append((vid1, vid2, v1, v2))
                    if dz <= 4.0:
                        pairs.append((vid2, vid1, v2, v1))
                    for a, b, va, vb in pairs:
                        edges.append({
                            "id": f"bridge:{a}->{b}",
                            "from": a,
                            "to": b,
                            "kind": "bridge",
                            "type": "bridge",
                            "name": "Piste junction",
                            "norm": "bridge",
                            "length_m": round(d, 1),
                            "full_length_m": round(d, 1),
                            "elev_start": va["elev"],
                            "elev_end": vb["elev"],
                            "coords": [[va["lat"], va["lon"]], [vb["lat"], vb["lon"]]],
                        })
                        piste_bridge += 1

    # 6. Add Resort Hubs (Tignes 2100, Val Claret, La Daille, Val d'Isere, Bellevarde, Brevieres, Fornet)
    for hid, h in HUBS.items():
        lat, lon = h["point"]
        hz = get_elev(lat, lon)
        vertices[hid] = {"lat": lat, "lon": lon, "elev": hz, "isHub": True, "name": h["name"]}
        for vid, v in list(vertices.items()):
            if vid.startswith("hub:"):
                continue
            d = dist_m((lat, lon), (v["lat"], v["lon"]))
            if d <= h["radius"]:
                dz = abs((hz or 0) - (v["elev"] or 0))
                if dz <= 65.0:
                    # Connect hub <-> lift bases & piste terminals in snowfront
                    if vid in lift_verts or vid in piste_endpoints:
                        for a, b, va, vb in [(hid, vid, vertices[hid], v), (vid, hid, v, vertices[hid])]:
                            edges.append({
                                "id": f"hublink:{a}->{b}",
                                "from": a,
                                "to": b,
                                "kind": "hub",
                                "type": "hub",
                                "name": h["name"],
                                "norm": norm(h["name"]),
                                "length_m": round(d, 1),
                                "full_length_m": round(d, 1),
                                "elev_start": va["elev"],
                                "elev_end": vb["elev"],
                                "coords": [[va["lat"], va["lon"]], [vb["lat"], vb["lon"]]],
                            })

    # Explicit Free Shuttle Bus edge: Val Claret -> Tignes 2100
    vc = vertices["hub:Val Claret"]
    tl = vertices["hub:Tignes 2100"]
    mid = [round((vc["lat"] + tl["lat"]) / 2 + 0.001, 6), round((vc["lon"] + tl["lon"]) / 2 + 0.003, 6)]
    edges.append({
        "id": "shuttle:Val Claret->Tignes 2100",
        "from": "hub:Val Claret",
        "to": "hub:Tignes 2100",
        "kind": "shuttle",
        "type": "shuttle",
        "name": "Free Resort Shuttle (Val Claret → Tignes Le Lac)",
        "norm": "shuttle",
        "length_m": round(dist_m((vc["lat"], vc["lon"]), (tl["lat"], tl["lon"])), 1),
        "full_length_m": round(dist_m((vc["lat"], vc["lon"]), (tl["lat"], tl["lon"])), 1),
        "elev_start": vc["elev"],
        "elev_end": tl["elev"],
        "coords": [[vc["lat"], vc["lon"]], mid, [tl["lat"], tl["lon"]]],
    })

    # 7. Save validated directed OSM graph deterministically (sorted keys & edges)
    sorted_vertices = dict(sorted(vertices.items()))
    sorted_edges = sorted(edges, key=lambda e: (e["id"], e["from"], e["to"]))
    graph = {
        "meta": {
            "stats": dict(sorted(stats.items())),
            "vertices": len(sorted_vertices),
            "edges": len(sorted_edges),
            "flippedPisteSegments": len(flipped_pistes),
            "flippedLifts": flipped_lifts,
            "stationWalks": walk_count,
            "pisteBridges": piste_bridge,
        },
        "vertices": sorted_vertices,
        "edges": sorted_edges,
    }
    OUT_GRAPH.write_text(json.dumps(graph, separators=(",", ":"), ensure_ascii=False, sort_keys=True), encoding="utf-8")

    print("=== Validated Directed OSM Ski Graph Built ===")
    print(f"  Ways processed: {dict(stats)}")
    print(f"  Vertices: {len(vertices)}, Directed edges: {len(edges)}")
    print(f"  Auto-flipped backwards OSM piste sub-segments: {len(flipped_pistes)}")
    if flipped_pistes:
        sample = Counter(x[0] for x in flipped_pistes).most_common(10)
        print(f"    Top flipped piste names: {sample}")
    print(f"  Auto-flipped backwards OSM lifts: {flipped_lifts}")
    print(f"  Station walk pairs: {walk_count}, Piste gap bridges: {piste_bridge}")
    print(f"  Wrote {OUT_GRAPH} ({OUT_GRAPH.stat().st_size / 1024:.1f} KB)")

if __name__ == "__main__":
    main()
