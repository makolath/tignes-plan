import csv
import heapq
import itertools
import json
import math
import re
import unicodedata
from collections import defaultdict
from pathlib import Path
from typing import Callable, Literal, Optional, Union

ROOT = Path(__file__).parent
GRAPH_PATH = ROOT / "data" / "osm_graph.json"
PLAN_PATH = ROOT / "plan.json"
CSV_PATH = ROOT / "Tignes pistes + lifts list - Pistes.csv"

def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode("ascii")
    s = s.lower()
    s = re.sub(r"\b(de l'|d'|l'|la |le |les |du |des |de |piste )\b", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s

def strip_suffix(s):
    s = re.sub(r"\s*-\s*(lift|bar|button|gondola|e|w)\s*$", "", s, flags=re.I)
    s = re.sub(r"\s*\((lift|blue)\)\s*$", "", s, flags=re.I)
    return s.strip()

def dist_m(a, b):
    dlat = (a[0] - b[0]) * 111320.0
    dlon = (a[1] - b[1]) * 111320.0 * math.cos(math.radians(45.46))
    return math.hypot(dlat, dlon)

HubRule = tuple[Literal["hub"], str]
EdgeRule = tuple[Literal["lift", "piste"], set[str], Optional[Callable[[float], bool]]]

# Explicit alias matching from plan waypoint name -> HubRule or EdgeRule
WAYPOINT_RULES: dict[str, Union[HubRule, EdgeRule]] = {
    "Tignes 2100": ("hub", "hub:Tignes 2100"),
    "Val Claret": ("hub", "hub:Val Claret"),
    "La Daille": ("hub", "hub:La Daille"),
    "Val D'Isere": ("hub", "hub:Val D'Isere"),
    "Rocher De Bellevarde": ("hub", "hub:Rocher De Bellevarde"),
    "Brevieres": ("lift", {"tcd8 brevieres"}, None),
    "Fornet": ("lift", {"fornet"}, None),

    "Aiguille Rouge": ("lift", {"tsd6 aiguille rouge"}, None),
    "Bellevarde Experess": ("lift", {"bellevarde express"}, None),
    "Boisses": ("lift", {"tcd10 boisses"}, None),
    "Bollin": ("lift", {"tsd6 bollin"}, None),
    "Chaudannes": ("lift", {"tsd6 chaudannes"}, None),
    "Col Des Ves": ("lift", {"tsf3 col ves"}, None),
    "Fontaine Froide - Lift": ("lift", {"ts fontaine"}, None),
    "Funiculaire Perce Neige": ("lift", {"funiculaire perce neige"}, None),
    "Funival": ("lift", {"funival"}, None),
    "Grand Motte - Gondola": ("lift", {"grande motte"}, None),
    "Grattalu - Lift": ("lift", {"tsd6 grattalu"}, None),
    "Leissieres - E": ("lift", {"leissieres"}, None),
    "Leissieres - W": ("lift", {"leissieres"}, None),
    "Loyes": ("lift", {"loyes express"}, None),
    "Marais (Lift)": ("lift", {"tsd6 marais"}, None),
    "Tichot": ("lift", {"tsd6 tichot"}, None),
    "Vallon de Iseran": ("lift", {"vallon iseran"}, None),

    "Colde la Madeleine": ("piste", {"col madeleine"}, None),
    "Combe Folie": ("piste", {"combe folle"}, None),
    "Cugani": ("piste", {"cugnai"}, None),
    "Face": ("piste", {"face"}, lambda lon: lon < 6.92),
    "Genepy": ("piste", {"genepy"}, lambda lon: lon < 6.915),
    "Genepy G": ("piste", {"genepy"}, lambda lon: lon >= 6.915),
    "Glacier": ("piste", {"glacier"}, lambda lon: lon < 6.92),
    "Glacier 2": ("piste", {"glacier"}, lambda lon: lon > 6.97),
    "Le Parc": ("piste", {"lac parc a moutons"}, None),
    "Marais (Blue)": ("piste", {"marais"}, lambda lon: lon > 6.96),
    "Montet": ("piste", {"cascade", "pissaillas"}, lambda lon: lon > 7.03),
    "Piste G": ("piste", {"g"}, None),
    "Saint Jacques": ("piste", {"saint jacques", "st jacques"}, None),
    "Santons Haut": ("piste", {"santons haut", "santons"}, None),
    "Semanmille": ("piste", {"ok", "criterium"}, None),
    "Stade Olympique": ("piste", {"face", "face bellevarde"}, lambda lon: lon > 6.955),
    "Verte Mont Blanc": ("piste", {"verte mont blanc", "mont blanc", "verte"}, None),
    "Verte Top": ("piste", {"verte"}, None),
    "Verte Bottom": ("piste", {"verte"}, None),
}

def load_video_lookup(plan_nodes):
    """Map normalized name + kind -> (videoUrl, videoTitle) from plan/CSV."""
    by_key = {}
    for nid, nd in plan_nodes.items():
        url = nd.get("videoUrl", "")
        title = nd.get("videoTitle", "")
        if not url:
            continue
        is_lift = nd["type"] in ("chairlift", "gondola", "funicular")
        base = norm(strip_suffix(nd["name"]))
        by_key[(base, is_lift)] = (url, title)
        # Also register alias targets
        rule = WAYPOINT_RULES.get(nid)
        if rule and rule[0] != "hub":
            kind, aliases, _ = rule
            for alias in aliases:
                by_key[(alias, kind == "lift")] = (url, title)
    return by_key

def waypoint_matcher(wp_name, plan_nodes):
    rule = WAYPOINT_RULES.get(wp_name)
    if rule:
        if rule[0] == "hub":
            return ("hub", rule[1])
        kind, names, lon_fn = rule
        def match_edge(e):
            if e["kind"] != kind:
                return False
            if e["norm"] not in names:
                return False
            if lon_fn and not lon_fn(e["coords"][0][1]):
                return False
            return True
        return ("edge", match_edge)

    nd = plan_nodes.get(wp_name, {})
    is_lift = nd.get("type") in ("chairlift", "gondola", "funicular")
    want_kind = "lift" if is_lift else "piste"
    want_norm = norm(strip_suffix(nd.get("name", wp_name)))
    def match_edge(e):
        return e["kind"] == want_kind and e["norm"] == want_norm
    return ("edge", match_edge)

def route_waypoints(start_v, waypoints, adj, vertices, plan_nodes, allow_black=False, allow_shuttle=False, allow_download=False):
    """
    State-space Dijkstra on (vertex, wp_idx) finding the shortest valid continuous ski path
    that visits waypoints[0..N-1] in order, allowing early exits / mid-piste entries at real OSM junctions!
    """
    matchers = [waypoint_matcher(w, plan_nodes) for w in waypoints]
    n_wp = len(matchers)

    # Check if start_v already satisfies initial hub waypoint(s)
    init_idx = 0
    while init_idx < n_wp and matchers[init_idx][0] == "hub" and matchers[init_idx][1] == start_v:
        init_idx += 1

    # State: (cost, seq, vertex, wp_idx, edge_list)
    pq = [(0.0, 0, start_v, init_idx, [])]
    best = {}
    seq = 0

    while pq:
        cost, _, u, idx, path = heapq.heappop(pq)
        state_key = (u, idx)
        if state_key in best:
            continue
        best[state_key] = cost

        if idx == n_wp:
            return u, path

        # Check if arriving at u satisfied a hub waypoint
        if matchers[idx][0] == "hub" and u == matchers[idx][1]:
            seq += 1
            heapq.heappush(pq, (cost, seq, u, idx + 1, path))
            continue

        # Target matcher for current step
        cur_m = matchers[idx]

        for e in adj[u]:
            if e["kind"] == "shuttle" and not allow_shuttle:
                continue
            if e["kind"] == "lift_download" and not allow_download:
                continue
            if e["kind"] == "piste" and e["type"] == "black":
                # Allow black only if allow_black OR current waypoint explicitly targets this black edge
                if not allow_black and not (cur_m[0] == "edge" and cur_m[1](e)):
                    continue

            next_idx = idx
            matched_target = False
            if cur_m[0] == "edge" and cur_m[1](e):
                next_idx = idx + 1
                matched_target = True
            elif idx > 0 and matchers[idx - 1][0] == "edge" and matchers[idx - 1][1](e):
                # Staying on the same waypoint piste/lift as we ski further down it
                matched_target = True
            elif e["kind"] == "lift_download" and allow_download and cur_m[0] == "edge" and cur_m[1]({**e, "kind": "lift", "norm": "toviere"}):
                next_idx = idx + 1
                matched_target = True

            # Also check if landing vertex hits a hub waypoint immediately
            if next_idx < n_wp and matchers[next_idx][0] == "hub" and e["to"] == matchers[next_idx][1]:
                next_idx += 1

            # Edge cost: strongly prefer staying on requested pistes/lifts, penalize detours & walks
            w = e["length_m"]
            if matched_target:
                w = e["length_m"] * 0.45
            else:
                if e["kind"] == "piste":
                    w = e["length_m"] * 2.2 + (40 if e["name"] == "(connector)" else 220)
                elif e["kind"] == "lift":
                    w = e["length_m"] * 3.0 + 1400  # Avoid unintended extra lifts!
                elif e["kind"] == "lift_download":
                    w = e["length_m"] * 0.5
                elif e["kind"] == "shuttle":
                    w = e["length_m"] * 0.5
                elif e["kind"] == "walk":
                    w = e["length_m"] * 2.5 + 35
                elif e["kind"] == "bridge":
                    w = e["length_m"] * 1.8 + 15
                elif e["kind"] == "hub":
                    w = e["length_m"] * 1.5 + 25
                if e.get("isFlatRev"):
                    w += 120

            seq += 1
            heapq.heappush(pq, (cost + w, seq, e["to"], next_idx, path + [e]))

    return None, None

def clean_display_name(name):
    # Remove OSM French technical prefixes like TSD6, TCD10, TSF3, TS for crisp UI display
    s = re.sub(r"^(TSD6|TCD10|TCD8|TSF3|TS)\s+", "", name or "").strip()
    return s or name

def _append_coords(target_coords, extra_coords, prepend=False):
    if not extra_coords:
        return
    if prepend:
        if target_coords and dist_m(extra_coords[-1], target_coords[0]) < 1.0:
            target_coords[:0] = extra_coords[:-1]
        else:
            target_coords[:0] = extra_coords
    else:
        if target_coords and dist_m(target_coords[-1], extra_coords[0]) < 1.0:
            target_coords.extend(extra_coords[1:])
        else:
            target_coords.extend(extra_coords)

def collapse_edges_to_steps(raw_edges, video_lookup, requested_norms):
    """Merge consecutive atomic OSM sub-edges of the same piste/lift into clean Ridden Steps."""
    steps = []
    for e in raw_edges:
        kind = e["kind"]
        if kind in ("walk", "bridge", "hub"):
            continue
        disp = clean_display_name(e["name"])

        # Merge consecutive segments of the same piste or same lift (e.g., Funival 2 ways, or 3 sub-edges of Diebold)
        if steps and steps[-1]["kind"] == kind and steps[-1]["norm"] == e["norm"] and e["norm"] != "":
            prev = steps[-1]
            _append_coords(prev["coords"], [list(p) for p in e["coords"]], prepend=False)
            prev["length_m"] = round(prev["length_m"] + e["length_m"], 1)
            prev["full_length_m"] = max(prev["full_length_m"], e["full_length_m"])
            if e["elev_end"] is not None:
                prev["elev_end"] = e["elev_end"]
            continue

        is_lift = kind in ("lift", "lift_download")
        vid_url, vid_title = video_lookup.get((e["norm"], is_lift), ("", ""))
        if not vid_url:
            vid_url, vid_title = video_lookup.get((norm(disp), is_lift), ("", ""))

        was_requested = (
            kind in ("shuttle", "lift_download")
            or e["norm"] in requested_norms
            or norm(disp) in requested_norms
        )

        steps.append({
            "name": disp,
            "osmName": e["name"],
            "norm": e["norm"],
            "kind": kind,
            "type": e["type"],
            "length_m": round(e["length_m"], 1),
            "full_length_m": round(e["full_length_m"], 1),
            "elev_start": e["elev_start"],
            "elev_end": e["elev_end"],
            "coords": [list(p) for p in e["coords"]],
            "videoUrl": vid_url,
            "videoTitle": vid_title,
            "autoBridged": (not was_requested) and kind == "piste",
        })

    # Absorb short unnamed connectors (< 130m) and tiny auto-bridged junction slivers (< 55m)
    # into an adjacent piste so the map track stays 100% continuous while the step list stays crisp.
    cleaned = []
    i = 0
    while i < len(steps):
        st = steps[i]
        is_short_conn = st["kind"] == "piste" and st["osmName"] == "(connector)" and st["length_m"] < 130
        is_tiny_sliver = st["kind"] == "piste" and st["autoBridged"] and st["length_m"] < 55
        if is_short_conn or is_tiny_sliver:
            if cleaned and cleaned[-1]["kind"] == "piste":
                prev = cleaned[-1]
                _append_coords(prev["coords"], st["coords"], prepend=False)
                prev["length_m"] = round(prev["length_m"] + st["length_m"], 1)
                if st["elev_end"] is not None:
                    prev["elev_end"] = st["elev_end"]
                i += 1
                continue
            if i + 1 < len(steps) and steps[i + 1]["kind"] == "piste":
                nxt = steps[i + 1]
                _append_coords(nxt["coords"], st["coords"], prepend=True)
                nxt["length_m"] = round(nxt["length_m"] + st["length_m"], 1)
                if st["elev_start"] is not None:
                    nxt["elev_start"] = st["elev_start"]
                i += 1
                continue
        cleaned.append(st)
        i += 1
    steps = cleaned

    # Replace any remaining raw "(connector)" names with clear human-readable link labels
    for i, st in enumerate(steps):
        if st["name"] == "(connector)":
            if i + 1 < len(steps):
                st["name"] = f"Link → {steps[i + 1]['name']}"
            elif i > 0:
                st["name"] = f"Link from {steps[i - 1]['name']}"
            else:
                st["name"] = "Piste Link"

    # Finalize derived metrics (partial %, vertical drop, avg grade %, turn-off junction)
    for i, st in enumerate(steps):
        st["length_m"] = round(st["length_m"])
        st["full_length_m"] = round(max(st["full_length_m"], st["length_m"]))
        if st["kind"] == "piste" and st["full_length_m"] > 0:
            pct = min(100, round((st["length_m"] / st["full_length_m"]) * 100))
            st["pct_ridden"] = pct
            st["is_partial"] = pct < 90 and (st["full_length_m"] - st["length_m"]) >= 120
        else:
            st["pct_ridden"] = 100
            st["is_partial"] = False

        es, ee = st["elev_start"], st["elev_end"]
        if es is not None and ee is not None:
            st["elev_start"] = round(es)
            st["elev_end"] = round(ee)
            st["elev_delta"] = round(ee - es)
            if st["kind"] == "piste" and st["length_m"] > 20:
                st["avg_grade_pct"] = round(abs(es - ee) / st["length_m"] * 100, 1)
            else:
                st["avg_grade_pct"] = None
        else:
            st["elev_delta"] = None
            st["avg_grade_pct"] = None

        st["junction_end"] = st["coords"][-1] if st["coords"] else None
        st["junction_start"] = st["coords"][0] if st["coords"] else None
        # Drop internal norm key from final payload
        del st["norm"]
        del st["osmName"]

    return steps

def fmt_tval(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    return str(v)

def eval_when(when, state):
    if not when:
        return True
    return state[when["toggle"]] == when["equals"]

def main():
    graph = json.loads(GRAPH_PATH.read_text(encoding="utf-8"))
    plan = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    vertices = graph["vertices"]
    adj = defaultdict(list)
    for e in graph["edges"]:
        adj[e["from"]].append(e)

    video_lookup = load_video_lookup(plan["nodes"])

    # Route EVERY toggle combination of EVERY day directly on the real OSM graph!
    # Also store pre-routed segment tracks keyed cleanly so index.html can resolve ANY toggle combo instantaneously!
    # Wait: even cleaner — because some segments' exact entry vertex depends on the previous toggle branch,
    # we check each day's segment chain per toggle combination (only 102 combos total -> fast!) OR route each segment
    # from its exact canonical entry vertex! Let's check whether every segment's entry vertex is invariant across toggles!
    all_ok = True
    bridged_summary = defaultdict(set)
    combo_count = 0
    seg_pool = {}
    seg_pool_index = {}

    for day in plan["days"]:
        print(f"\n================ Day {day['dayNumber']}: {day['title']} ================")
        toggle_keys = [t["id"] for t in day["toggles"]]
        toggle_vals = [
            [False, True] if t["kind"] == "boolean" else [o["value"] for o in t["options"]]
            for t in day["toggles"]
        ]

        # Build routed cache per (segment_index) using default state first, and verify ALL combinations!
        routed_by_combo = {}
        day_errors = 0

        for combo in itertools.product(*toggle_vals):
            combo_count += 1
            tstate = dict(zip(toggle_keys, combo))
            combo_key = "|".join(f"{k}={fmt_tval(tstate[k])}" for k in toggle_keys)

            curr_v = "hub:Tignes 2100"
            prev_last_wp = None
            combo_seg_ids = []
            failed_seg = None

            for seg_idx, seg in enumerate(day["segments"]):
                if not eval_when(seg.get("when"), tstate):
                    continue
                allow_black = seg.get("tag") == "black"
                allow_shuttle = (
                    len(seg["nodes"]) >= 2
                    and seg["nodes"][-2] == "Val Claret"
                    and seg["nodes"][-1] == "Tignes 2100"
                )
                allow_download = "Download" in seg.get("label", "")

                # Drop duplicated leading seam waypoint (already reached at the end of previous segment!)
                wps = list(seg["nodes"])
                if prev_last_wp and wps and wps[0] == prev_last_wp:
                    wps = wps[1:]

                req_norms = set()
                for wn in seg["nodes"]:
                    rule = WAYPOINT_RULES.get(wn)
                    if rule and rule[0] != "hub":
                        req_norms.update(rule[1])
                    else:
                        req_norms.add(norm(strip_suffix(wn)))

                end_v, raw_edges = route_waypoints(
                    curr_v, wps, adj, vertices, plan["nodes"],
                    allow_black=allow_black,
                    allow_shuttle=allow_shuttle,
                    allow_download=allow_download,
                )
                if end_v is None:
                    failed_seg = (seg["label"], curr_v, wps)
                    break

                steps = collapse_edges_to_steps(raw_edges, video_lookup, req_norms)
                for st in steps:
                    if st["autoBridged"] and st["name"] != "(connector)":
                        bridged_summary[day["id"]].add(f"{seg['label']}: +{st['name']} ({st['type']})")

                seg_obj = {
                    "label": seg["label"],
                    "tag": seg["tag"],
                    "steps": steps,
                }
                seg_sig = json.dumps(seg_obj, sort_keys=True, separators=(",", ":"))
                if seg_sig not in seg_pool_index:
                    sid = f"s{len(seg_pool)}"
                    seg_pool_index[seg_sig] = sid
                    seg_pool[sid] = seg_obj
                combo_seg_ids.append(seg_pool_index[seg_sig])
                curr_v = end_v
                prev_last_wp = seg["nodes"][-1]

            if failed_seg:
                day_errors += 1
                all_ok = False
                print(f"  [FAIL] {combo_key} at segment '{failed_seg[0]}' from {failed_seg[1]}: {failed_seg[2]}")
            else:
                if curr_v != "hub:Tignes 2100":
                    print(f"  [WARN] {combo_key} ended at {curr_v} instead of hub:Tignes 2100")
                routed_by_combo[combo_key] = combo_seg_ids

        # Print default route summary for this day!
        def_key = "|".join(f"{t['id']}={fmt_tval(t['default'])}" for t in day["toggles"])
        if def_key in routed_by_combo:
            segs = [seg_pool[sid] for sid in routed_by_combo[def_key]]
            all_steps = [st for s in segs for st in s["steps"]]
            ski_m = sum(st["length_m"] for st in all_steps if st["kind"] == "piste")
            drop_m = sum(abs(st["elev_delta"]) for st in all_steps if st["kind"] == "piste" and st["elev_delta"] and st["elev_delta"] < 0)
            lifts = sum(1 for st in all_steps if st["kind"] in ("lift", "lift_download"))
            partials = sum(1 for st in all_steps if st["is_partial"])
            print(f"  [OK] {len(routed_by_combo)}/{len(routed_by_combo)+day_errors} toggle combos routed cleanly!")
            print(f"  Default route: {lifts} lifts, {ski_m/1000:.1f} km skiing, -{drop_m}m vertical drop, {partials} partial pistes sliced")
            if bridged_summary[day["id"]]:
                print("  Auto-filled real OSM connectors/pistes missing from CSV:")
                for b in sorted(bridged_summary[day["id"]])[:12]:
                    print("   ", b)

        day["routedCombos"] = routed_by_combo

    plan["routedSegments"] = seg_pool
    print(f"\nTotal toggle combinations tested: {combo_count}, All succeeded? {all_ok} (unique routed segments: {len(seg_pool)})")

    out_routed = ROOT / "data" / "routed_plan.json"
    out_routed.write_text(json.dumps(plan, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {out_routed} ({out_routed.stat().st_size / 1024:.1f} KB)")

if __name__ == "__main__":
    main()
