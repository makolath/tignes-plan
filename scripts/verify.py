"""Automated verification suite for Tignes & Val d'Isere 5+1 Day Snowboard Map."""
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def check_html_and_assets():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    assert "<style>" not in html, "Found inline <style> in index.html"
    assert not re.findall(r"<script>[\s\S]*?</script>", html), "Found inline <script> in index.html"
    assert "unpkg.com" not in html, "Found external CDN reference in index.html"

    # Verify every local src/href in index.html exists
    for ref in re.findall(r'(?:src|href)="([^"]+)"', html):
        if ref.startswith(("http://", "https://", "#")):
            continue
        p = ROOT / ref
        assert p.exists() and p.stat().st_size > 0, f"Missing/empty asset in index.html: {ref}"

    # Verify manifest.webmanifest icons exist
    manifest = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
    for icon in manifest.get("icons", []):
        p = ROOT / icon["src"].lstrip("./")
        assert p.exists() and p.stat().st_size > 0, f"Missing manifest icon: {icon['src']}"

    # Verify every CORE_ASSETS entry in sw.js exists AND every local index.html asset is precached
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    m = re.search(r"CORE_ASSETS\s*=\s*\[([\s\S]*?)\]", sw)
    assert m, "Could not find CORE_ASSETS in sw.js"
    sw_entries = set(re.findall(r"'([^']+)'", m.group(1)))
    for entry in sw_entries:
        if entry == "./":
            continue
        p = ROOT / entry.lstrip("./")
        assert p.exists() and p.stat().st_size > 0, f"Missing sw.js CORE_ASSETS file: {entry}"
    for ref in re.findall(r'(?:src|href)="([^"]+)"', html):
        if ref.startswith(("http://", "https://", "#")):
            continue
        norm_ref = "./" + ref.lstrip("./")
        assert norm_ref in sw_entries, f"Asset in index.html missing from sw.js CORE_ASSETS: {ref}"

    # Verify every getElementById('...') in js/*.js exists as id="..." in index.html
    html_ids = set(re.findall(r'\bid="([^"]+)"', html))
    missing_ids = []
    for jf in sorted((ROOT / "js").glob("*.js")):
        code = jf.read_text(encoding="utf-8")
        for dom_id in re.findall(r"getElementById\(['\"]([^'\"]+)['\"]\)", code):
            if dom_id not in html_ids:
                missing_ids.append(f"{jf.name}: #{dom_id}")
    assert not missing_ids, f"DOM IDs referenced in JS but missing from index.html: {missing_ids}"
    # Verify tiles_manifest.json exists and every listed tile is present on disk
    tiles_manifest_path = ROOT / "tiles_manifest.json"
    assert tiles_manifest_path.exists(), "Missing tiles_manifest.json"
    tiles_manifest = json.loads(tiles_manifest_path.read_text(encoding="utf-8"))
    tile_count = 0
    for key in ("ign", "sat"):
        entries = tiles_manifest.get(key, [])
        assert len(entries) > 0, f"Empty tiles_manifest entry for {key}"
        for rel in entries:
            tp = ROOT / rel
            assert tp.exists() and tp.stat().st_size > 0, f"Missing static tile in manifest: {rel}"
            tile_count += 1

    # Guard against placing a <button> inside a <label> across all js/*.js (hijacks checkbox/radio clicks in HTML5)
    for jf in sorted((ROOT / "js").glob("*.js")):
        code = jf.read_text(encoding="utf-8")
        for label_block in re.findall(r"<label\b[^>]*>([\s\S]*?)</label>", code):
            assert "<button" not in label_block and "stepPillHtml" not in label_block, (
                f"Found <button> inside <label> in {jf.name} — this hijacks checkbox/radio toggling"
            )

    print(f"[OK] HTML structure, local assets, manifest, sw.js precache, DOM IDs, and {tile_count} static tiles verified")

def check_js_syntax():
    js_files = sorted((ROOT / "js").glob("*.js")) + [ROOT / "sw.js", ROOT / "map_data.js"]
    for jf in js_files:
        r = subprocess.run(["node", "--check", str(jf)], capture_output=True, text=True)
        assert r.returncode == 0, f"JS syntax error in {jf.name}:\n{r.stderr}"
    print(f"[OK] JS syntax verified across {len(js_files)} files")

def check_runtime_routes():
    test_js = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = process.argv[2];

function loadApp(initialHash = '') {
  const ctx = {
    location: { hash: initialHash },
    L: { latLngBounds: (a, b) => ({ a, b }), latLng: (a, b) => ({ a, b }) },
    localStorage: { getItem: () => null, setItem: () => {} },
    history: { replaceState: () => {} },
    URLSearchParams,
  };
  ctx.window = ctx;
  for (const f of ['map_data.js', 'js/config.js', 'js/state.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
  }
  ctx.TignesApp.loadSavedState();
  return ctx.TignesApp;
}

const App = loadApp('');
const PLAN = App.PLAN;
if (!PLAN || PLAN.days.length !== 5) throw new Error('Expected 5 planned days in TIGNES_PLAN');

let totalCombos = 0;
let totalSteps = 0;
let totalPartials = 0;

function product(arrays) {
  return arrays.reduce((acc, cur) => acc.flatMap((a) => cur.map((b) => [...a, b])), [[]]);
}

const DRAG_TYPES = new Set(['t bar', 'button', 't-bar', 'platter', 'drag_lift', 'rope_tow']);

for (const day of PLAN.days) {
  const keys = day.toggles.map((t) => t.id);
  const domains = day.toggles.map((t) => (t.kind === 'boolean' ? [false, true] : t.options.map((o) => o.value)));
  if (!day.foodStops || day.foodStops.length < 2) {
    throw new Error(`Expected >= 2 foodStops on ${day.id}`);
  }
  for (const fs of day.foodStops) {
    if (!fs.id || !fs.name || !fs.mapsUrl || !fs.mapsUrl.startsWith('https://')) {
      throw new Error(`Invalid foodStop metadata on ${day.id}: ${JSON.stringify(fs)}`);
    }
    if (typeof fs.rating !== 'number' || fs.rating < 1 || fs.rating > 5) {
      throw new Error(`Invalid foodStop rating on ${day.id}: ${fs.name} (${fs.rating})`);
    }
    const [lat, lon] = fs.coord || [];
    if (!(lat >= 45.408 && lat <= 45.515 && lon >= 6.862 && lon <= 7.065)) {
      throw new Error(`FoodStop coord out of resort bounds on ${day.id}: ${fs.name} (${fs.coord})`);
    }
  }
  for (const t of day.toggles) {
    const impact = App.getToggleStartStep(day, t);
    if (!impact || impact.stepIndex < 0) {
      throw new Error(`Missing toggle start step on ${day.id}: ${t.id}`);
    }
  }
  for (const [comboKey, segIds] of Object.entries(day.routedCombos || {})) {
    for (const sid of segIds) {
      if (!PLAN.routedSegments[sid]) throw new Error(`Dangling segment ref ${sid} on ${day.id} (${comboKey})`);
    }
  }
  for (const combo of product(domains)) {
    totalCombos++;
    keys.forEach((k, i) => { App.state.toggles[k] = combo[i]; });
    const res = App.resolveDay(day);
    if (!res.steps.length) throw new Error(`Empty route on ${day.id} for ${App.getComboKey(day)}`);
    if (!res.descents || !res.descents.length) throw new Error(`No descent groups on ${day.id}`);
    if (!res.flowItems || !res.flowItems.length) throw new Error(`No flowItems on ${day.id}`);
    if (!res.stats.estActiveMin || res.stats.estActiveMin <= 0) throw new Error(`Missing day duration on ${day.id}`);
    for (const dsc of res.descents) {
      if (!dsc.steps.length || dsc.length_m <= 0 || !dsc.estMinutes || dsc.estMinutes <= 0) throw new Error(`Invalid descent group on ${day.id}`);
    }
    for (const st of res.steps) {
      totalSteps++;
      if (!st.coords || st.coords.length < 2) throw new Error(`Missing coords on ${day.id}: ${st.name}`);
      if (st.elev_start == null || st.elev_end == null) throw new Error(`Missing elevation on ${day.id}: ${st.name}`);
      if (!st.estMinutes || st.estMinutes <= 0) throw new Error(`Missing step duration on ${day.id}: ${st.name}`);
      if (DRAG_TYPES.has(String(st.type || '').toLowerCase())) throw new Error(`Drag lift found on ${day.id}: ${st.name}`);
      if (st.name === '(connector)') throw new Error(`Raw unnamed connector left on ${day.id}`);
      if (st.kind === 'piste' && st.elev_delta != null && st.elev_delta > 15) {
        throw new Error(`Uphill piste on ${day.id}: ${st.name} (+${st.elev_delta}m)`);
      }
      if (st.is_partial) totalPartials++;
    }
  }
}

// Reset to defaults to verify default coverage & cross-valley piste separation
Object.assign(App.state.toggles, App.DEFAULT_TOGGLES);
const totals = App.computeAllDaysTotals();
if (
  !totals.uniquePistes ||
  !totals.uniqueLifts ||
  Number(totals.skiKm) <= 0 ||
  totals.pisteCoveragePct <= 0 ||
  totals.pisteCoveragePct > 100 ||
  totals.liftCoveragePct <= 0 ||
  totals.liftCoveragePct > 100 ||
  totals.vertAscent <= 0 ||
  totals.activeBlackOptions !== 2
) {
  throw new Error(`Invalid dynamic All-days totals: ${JSON.stringify(totals)}`);
}

// Switching Day 3 & Day 4 returns off Crocus black should yield 0 active black options & exact non-black parity
App.state.toggles.d3_return = 'toviere_download';
App.state.toggles.d4_return = 'toviere_download';
const noBlacks = App.computeAllDaysTotals();
if (noBlacks.activeBlackOptions !== 0 || noBlacks.matchedResortPistes !== noBlacks.matchedNonBlackPistes) {
  throw new Error(`Expected 0 black options with no-black returns, got ${JSON.stringify(noBlacks)}`);
}

// Verify Day 1 black choice toggle (La Sache) is counted as an active black option
App.state.toggles.d1_sache = 'sache_arcosses';
const withSache = App.computeAllDaysTotals();
if (withSache.activeBlackOptions !== 1) {
  throw new Error(`Expected activeBlackOptions=1 with d1_sache=sache_arcosses, got ${withSache.activeBlackOptions}`);
}
Object.assign(App.state.toggles, App.DEFAULT_TOGGLES);

if (!PLAN.scenicSpots || PLAN.scenicSpots.length < 10) {
  throw new Error(`Expected >= 10 scenicSpots, got ${(PLAN.scenicSpots || []).length}`);
}
const validDayIds = new Set(PLAN.days.map((d) => d.id));
for (const sp of PLAN.scenicSpots) {
  if (!sp.id || !sp.name || !sp.mapsUrl || !sp.mapsUrl.startsWith('https://')) {
    throw new Error(`Invalid scenicSpot metadata: ${JSON.stringify(sp)}`);
  }
  const [lat, lon] = sp.coord || [];
  if (!(lat >= 45.408 && lat <= 45.515 && lon >= 6.862 && lon <= 7.065)) {
    throw new Error(`ScenicSpot coord out of resort bounds: ${sp.name} (${sp.coord})`);
  }
  if (!sp.dayIds || !sp.dayIds.length || !sp.dayIds.every((id) => validDayIds.has(id))) {
    throw new Error(`Invalid scenicSpot dayIds: ${sp.name} (${sp.dayIds})`);
  }
}

// Verify bad URL hash falls back gracefully to day1
const badApp = loadApp('#day=day99&unknown_toggle=1');
if (badApp.state.activeView !== 'day1') throw new Error('Bad URL hash did not fall back to day1');

// Verify valid URL hash restores specific day, toggles, and food choice
const goodApp = loadApp('#day=day3&d3_bellevarde=face_black&d3_bonus_daille=1&food=l_empreinte_avaline');
if (
  goodApp.state.activeView !== 'day3' ||
  goodApp.state.toggles.d3_bellevarde !== 'face_black' ||
  goodApp.state.toggles.d3_bonus_daille !== true ||
  goodApp.state.foodChoices.day3 !== 'l_empreinte_avaline'
) {
  throw new Error('Valid URL hash did not hydrate state');
}

// Verify #day=full URL hash hydrates cleanly and full resort piste catalog is populated & sorted
const fullApp = loadApp('#day=full');
if (fullApp.state.activeView !== 'full') throw new Error('Full view URL hash did not hydrate');
const fullPistes = fullApp.getFullResortPistes();
if (!fullPistes || fullPistes.length < 140) {
  throw new Error(`Expected >= 140 unique resort pistes, got ${(fullPistes || []).length}`);
}
const pisteById = new Map(fullPistes.map((p) => [p.id, p]));
if (pisteById.get('face__tignes')?.type !== 'red' || pisteById.get('face__valdisere')?.type !== 'black') {
  throw new Error('Cross-valley Face pistes were not split cleanly by valley');
}
if (pisteById.get('glacier__tignes')?.type !== 'red' || pisteById.get('glacier__valdisere')?.type !== 'blue') {
  throw new Error('Cross-valley Glacier pistes were not split cleanly by valley');
}

console.log(JSON.stringify({ days: PLAN.days.length, totalCombos, totalSteps, totalPartials, fullPistes: fullPistes.length }));
"""
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
        f.write(test_js)
        tmp = f.name
    try:
        r = subprocess.run(["node", tmp, str(ROOT)], capture_output=True, text=True)
        assert r.returncode == 0, f"Runtime route test failed:\n{r.stderr}"
        print(f"[OK] All toggle combinations & URL hash hydration verified: {r.stdout.strip()}")
    finally:
        os.unlink(tmp)

def check_typescript_if_installed():
    tsc = shutil.which("tsc")
    if not tsc:
        print("[SKIP] Local `tsc` not installed (type-checking runs in VS Code & GitHub Actions CI)")
        return
    r = subprocess.run([tsc, "--noEmit", "-p", str(ROOT / "jsconfig.json")], capture_output=True, text=True)
    assert r.returncode == 0, f"TypeScript check failed:\n{r.stdout}\n{r.stderr}"
    print("[OK] TypeScript (@ts-check) passed with 0 errors")

def main():
    check_html_and_assets()
    check_js_syntax()
    check_runtime_routes()
    check_typescript_if_installed()
    print("\nALL VERIFICATION CHECKS PASSED!")

if __name__ == "__main__":
    main()
