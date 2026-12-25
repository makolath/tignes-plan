// @ts-check
/** @param {TignesAppNamespace} App */
(function (App) {
  'use strict';

  const PLAN = window.TIGNES_PLAN;
  const GEOM = window.TIGNES_GEOM;
  App.PLAN = PLAN;
  App.GEOM = GEOM;

  /** @type {Record<string, boolean | string>} */
  const DEFAULT_TOGGLES = {};
  /** @type {Record<string, string>} */
  const DEFAULT_FOOD_CHOICES = {};
  /** @type {Record<string, ToggleDef>} */
  const TOGGLE_DEFS = {};

  if (PLAN && PLAN.days) {
    PLAN.days.forEach((d) => {
      d.toggles.forEach((t) => {
        DEFAULT_TOGGLES[t.id] = t.default;
        TOGGLE_DEFS[t.id] = t;
      });
      if (d.foodStops && d.foodStops.length) {
        const defStop = d.foodStops.find((s) => s.default) || d.foodStops[0];
        DEFAULT_FOOD_CHOICES[d.id] = defStop.id;
      }
    });
  }

  App.DEFAULT_TOGGLES = DEFAULT_TOGGLES;
  App.DEFAULT_FOOD_CHOICES = DEFAULT_FOOD_CHOICES;
  App.TOGGLE_DEFS = TOGGLE_DEFS;

  App.state = {
    activeView: 'day1',
    basemap: 'ign',
    toggles: { ...DEFAULT_TOGGLES },
    foodChoices: { ...DEFAULT_FOOD_CHOICES },
    showBg: true,
    showGhosts: true,
    showScenic: true,
    showLeftPanel: true,
    showRightPanel: true,
    mobileSheet: 'peek',
    mobileSheetTab: 'options',
    stepIndex: -1,
    activeDescentId: -1,
    stepMode: 'runs',
    focusedResortPisteId: null,
    fullPisteFilter: 'all',
    playTimer: null,
    resolvedSteps: [],
    resolvedDescents: [],
    resolvedFlow: [],
    gpsWatchId: null,
    gpsCenteredOnce: false,
    lastGpsLatLng: null,
  };

  App.loadSavedState = function () {
    if (!PLAN) return;
    const state = App.state;

    try {
      const raw = localStorage.getItem(App.STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (
          saved.activeView === 'all' ||
          saved.activeView === 'full' ||
          PLAN.days.some((d) => d.id === saved.activeView)
        ) {
          state.activeView = saved.activeView;
        }
        if (saved.basemap === 'ign' || saved.basemap === 'sat' || saved.basemap === 'topo') {
          state.basemap = saved.basemap;
        }
        if (typeof saved.showBg === 'boolean') state.showBg = saved.showBg;
        if (typeof saved.showGhosts === 'boolean') state.showGhosts = saved.showGhosts;
        if (typeof saved.showScenic === 'boolean') state.showScenic = saved.showScenic;
        if (typeof saved.showLeftPanel === 'boolean') state.showLeftPanel = saved.showLeftPanel;
        if (typeof saved.showRightPanel === 'boolean') state.showRightPanel = saved.showRightPanel;
        if (saved.stepMode === 'runs' || saved.stepMode === 'steps') state.stepMode = saved.stepMode;
        if (saved.toggles && typeof saved.toggles === 'object') {
          Object.keys(DEFAULT_TOGGLES).forEach((k) => {
            if (!(k in saved.toggles)) return;
            const def = TOGGLE_DEFS[k];
            const val = saved.toggles[k];
            if (def.kind === 'boolean' && typeof val === 'boolean') {
              state.toggles[k] = val;
            } else if (def.kind === 'choice' && def.options && def.options.some((o) => o.value === val)) {
              state.toggles[k] = val;
            }
          });
        }
        if (saved.foodChoices && typeof saved.foodChoices === 'object') {
          PLAN.days.forEach((d) => {
            const val = saved.foodChoices[d.id];
            if (val && d.foodStops && d.foodStops.some((s) => s.id === val)) {
              state.foodChoices[d.id] = val;
            }
          });
        }
      }
    } catch (_) {}

    App.applyHashState();
  };

  App.applyHashState = function () {
    if (!PLAN) return false;
    const state = App.state;
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return false;
    let changed = false;
    const params = new URLSearchParams(hash);
    const dayParam = params.get('day');
    if (dayParam && (dayParam === 'all' || dayParam === 'full' || PLAN.days.some((d) => d.id === dayParam))) {
      if (state.activeView !== dayParam) {
        state.activeView = dayParam;
        changed = true;
      }
    }
    params.forEach((val, key) => {
      if (key === 'food') {
        const activeDay = PLAN.days.find((d) => d.id === state.activeView);
        if (activeDay && activeDay.foodStops && activeDay.foodStops.some((s) => s.id === val)) {
          if (state.foodChoices[activeDay.id] !== val) {
            state.foodChoices[activeDay.id] = val;
            changed = true;
          }
        }
        return;
      }
      const def = TOGGLE_DEFS[key];
      if (!def) return;
      if (def.kind === 'boolean') {
        const next = val === '1' || val === 'true';
        if (state.toggles[key] !== next) {
          state.toggles[key] = next;
          changed = true;
        }
      } else if (def.options && def.options.some((o) => o.value === val)) {
        if (state.toggles[key] !== val) {
          state.toggles[key] = val;
          changed = true;
        }
      }
    });
    return changed;
  };

  App.persistState = function () {
    if (!PLAN) return;
    const state = App.state;
    try {
      localStorage.setItem(
        App.STORAGE_KEY,
        JSON.stringify({
          activeView: state.activeView,
          basemap: state.basemap,
          showBg: state.showBg,
          showGhosts: state.showGhosts,
          showScenic: state.showScenic,
          showLeftPanel: state.showLeftPanel,
          showRightPanel: state.showRightPanel,
          stepMode: state.stepMode,
          toggles: state.toggles,
          foodChoices: state.foodChoices,
        })
      );
    } catch (_) {}

    const params = new URLSearchParams();
    params.set('day', state.activeView);
    const day = PLAN.days.find((d) => d.id === state.activeView);
    if (day) {
      day.toggles.forEach((t) => {
        if (state.toggles[t.id] !== t.default) {
          params.set(
            t.id,
            t.kind === 'boolean' ? (state.toggles[t.id] ? '1' : '0') : String(state.toggles[t.id])
          );
        }
      });
      if (state.foodChoices[day.id] && state.foodChoices[day.id] !== DEFAULT_FOOD_CHOICES[day.id]) {
        params.set('food', state.foodChoices[day.id]);
      }
    } else if (state.activeView === 'all') {
      PLAN.days.forEach((d) => {
        d.toggles.forEach((t) => {
          if (state.toggles[t.id] !== t.default) {
            params.set(
              t.id,
              t.kind === 'boolean' ? (state.toggles[t.id] ? '1' : '0') : String(state.toggles[t.id])
            );
          }
        });
      });
    }
    try {
      history.replaceState(null, '', '#' + params.toString());
    } catch (_) {}
  };

  App.getSelectedFoodStop = function (day) {
    if (!day || !day.foodStops || !day.foodStops.length) return null;
    const chosenId = App.state.foodChoices[day.id];
    return day.foodStops.find((s) => s.id === chosenId) || day.foodStops.find((s) => s.default) || day.foodStops[0];
  };

  App.selectFoodStop = function (dayId, stopId, focusOnMap = true) {
    if (!PLAN) return;
    const day = PLAN.days.find((d) => d.id === dayId);
    if (!day || !day.foodStops || !day.foodStops.some((s) => s.id === stopId)) return;
    App.state.foodChoices[dayId] = stopId;
    App.persistState();
    if (App.state.activeView === dayId) {
      App.renderPanels();
      App.renderFoodMarkers();
      if (focusOnMap) {
        if (App.isMobile()) App.setMobileSheet('peek');
        App.focusFoodStop(stopId, true);
      }
    } else if (App.state.activeView === 'all' || App.state.activeView === 'full') {
      App.renderFoodMarkers();
      if (focusOnMap) {
        App.focusFoodStop(stopId, false, dayId);
      }
    }
  };

  /** @type {ResortPiste[] | null} */
  let cachedResortPistes = null;
  /** @type {Set<string>} */
  const splitValleyPisteNames = new Set();
  const VALLEY_SPLIT_LON = 6.94;

  /** @param {L.LatLngTuple[]} coords */
  function polylineLengthM(coords) {
    if (!coords || coords.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < coords.length - 1; i++) {
      total += App.distMeters(coords[i], coords[i + 1]);
    }
    return total;
  }

  /** @param {L.LatLngTuple[] | undefined} coords */
  function avgLongitude(coords) {
    if (!coords || !coords.length) return 6.91;
    let sum = 0;
    for (let i = 0; i < coords.length; i++) sum += coords[i][1];
    return sum / coords.length;
  }

  /**
   * @param {L.LatLngTuple[]} g1
   * @param {L.LatLngTuple[]} g2
   */
  function minWayDistanceM(g1, g2) {
    let best = Infinity;
    for (let i = 0; i < g1.length; i++) {
      for (let j = 0; j < g2.length; j++) {
        const d = App.distMeters(g1[i], g2[j]);
        if (d < best) best = d;
      }
    }
    return best;
  }

  App.matchResortPisteId = function (name, coords) {
    if (!cachedResortPistes) App.getFullResortPistes();
    const k = App.normalizeText(name);
    if (!k) return '';
    if (splitValleyPisteNames.has(k)) {
      return avgLongitude(coords) < VALLEY_SPLIT_LON ? `${k}__tignes` : `${k}__valdisere`;
    }
    return k;
  };

  App.getFullResortPistes = function () {
    if (cachedResortPistes) return cachedResortPistes;
    if (!GEOM || !GEOM.background) return [];

    /** @type {Record<string, 'green' | 'blue' | 'red' | 'black'>} */
    const diffToType = {
      novice: 'green',
      easy: 'blue',
      intermediate: 'red',
      advanced: 'black',
      expert: 'black',
    };
    const diffRank = { green: 1, blue: 2, red: 3, black: 4 };

    // 1. Group OSM ways by normalized name to detect distinct same-name pistes across Tignes & Val d'Isere
    /** @type {Map<string, BackgroundPiste[]>} */
    const waysByName = new Map();
    GEOM.background.pistes.forEach((p) => {
      const rawName = (p.name || '').trim();
      if (!rawName || !p.geom || p.geom.length < 2) return;
      const k = App.normalizeText(rawName);
      if (!k) return;
      let arr = waysByName.get(k);
      if (!arr) {
        arr = [];
        waysByName.set(k, arr);
      }
      arr.push(p);
    });

    splitValleyPisteNames.clear();
    waysByName.forEach((ways, k) => {
      const tignesWays = ways.filter((w) => avgLongitude(w.geom) < VALLEY_SPLIT_LON);
      const valWays = ways.filter((w) => avgLongitude(w.geom) >= VALLEY_SPLIT_LON);
      if (!tignesWays.length || !valWays.length) return;
      let minDist = Infinity;
      for (const tw of tignesWays) {
        for (const vw of valWays) {
          const d = minWayDistanceM(tw.geom, vw.geom);
          if (d < minDist) minDist = d;
        }
      }
      if (minDist >= 1500) {
        splitValleyPisteNames.add(k);
      }
    });

    // 2. Map planned days onto each (possibly valley-split) piste ID
    /** @type {Map<string, Set<string>>} */
    const daysByKey = new Map();
    if (PLAN) {
      PLAN.days.forEach((day) => {
        const segIds = new Set();
        Object.values(day.routedCombos || {}).forEach((ids) => ids.forEach((sid) => segIds.add(sid)));
        segIds.forEach((sid) => {
          const seg = PLAN.routedSegments[sid];
          if (!seg) return;
          seg.steps.forEach((st) => {
            if (st.kind !== 'piste' || !st.name || st.name.startsWith('Link ')) return;
            const baseKey = App.normalizeText(st.name);
            const k = splitValleyPisteNames.has(baseKey)
              ? avgLongitude(st.coords) < VALLEY_SPLIT_LON
                ? `${baseKey}__tignes`
                : `${baseKey}__valdisere`
              : baseKey;
            let dset = daysByKey.get(k);
            if (!dset) {
              dset = new Set();
              daysByKey.set(k, dset);
            }
            dset.add(day.id);
          });
        });
      });
    }

    // 3. Build unified ResortPiste catalog
    /** @type {Map<string, ResortPiste>} */
    const byKey = new Map();
    GEOM.background.pistes.forEach((p) => {
      const rawName = (p.name || '').trim();
      if (!rawName || !p.geom || p.geom.length < 2) return;
      const baseKey = App.normalizeText(rawName);
      if (!baseKey) return;
      const isSplit = splitValleyPisteNames.has(baseKey);
      const isTignes = avgLongitude(p.geom) < VALLEY_SPLIT_LON;
      const id = isSplit ? (isTignes ? `${baseKey}__tignes` : `${baseKey}__valdisere`) : baseKey;
      const displayName = isSplit ? `${rawName} (${isTignes ? 'Tignes' : "Val d'Isère"})` : rawName;
      const pType = diffToType[p.diff] || 'blue';
      const len = polylineLengthM(p.geom);
      const existing = byKey.get(id);
      if (!existing) {
        const dset = daysByKey.get(id);
        byKey.set(id, {
          id,
          name: displayName,
          type: pType,
          length_m: len,
          geoms: [p.geom],
          dayIds: dset ? Array.from(dset).sort() : [],
        });
      } else {
        existing.geoms.push(p.geom);
        existing.length_m += len;
        // Prefer accented display spelling if one variant has diacritics
        if (/[^\u0000-\u007f]/.test(displayName) && !/[^\u0000-\u007f]/.test(existing.name)) {
          existing.name = displayName;
        }
        if (diffRank[pType] > diffRank[existing.type]) {
          existing.type = pType;
        }
      }
    });

    const list = Array.from(byKey.values()).map((p) => ({
      ...p,
      length_m: Math.round(p.length_m),
    }));
    list.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    cachedResortPistes = list;
    return list;
  };

  App.getComboKey = function (day) {
    return day.toggles.map((t) => `${t.id}=${String(App.state.toggles[t.id])}`).join('|');
  };

  /**
   * Compute the earliest step index in the day's current route that changes when
   * `toggle` is switched to an alternative value.
   * @param {DayPlan} day
   * @param {ToggleDef} toggle
   */
  App.getToggleStartStep = function (day, toggle) {
    if (!PLAN || !day || !day.routedCombos) return null;

    /** @param {Record<string, boolean | string>} overrides */
    const stepsFor = (overrides) => {
      const key = day.toggles
        .map((t) => `${t.id}=${String(t.id in overrides ? overrides[t.id] : App.state.toggles[t.id])}`)
        .join('|');
      const segIds = day.routedCombos[key] || [];
      /** @type {RoutedStep[]} */
      const out = [];
      segIds.forEach((sid) => {
        const seg = PLAN.routedSegments[sid];
        if (seg) seg.steps.forEach((s) => out.push(s));
      });
      return out;
    };

    const curVal = App.state.toggles[toggle.id];
    const curSteps = stepsFor({});
    /** @type {(boolean | string)[]} */
    const altVals =
      toggle.kind === 'boolean'
        ? [!curVal]
        : (toggle.options || []).map((o) => o.value).filter((v) => v !== curVal);

    /** @type {number | null} */
    let earliest = null;
    altVals.forEach((av) => {
      const altSteps = stepsFor({ [toggle.id]: av });
      const limit = Math.min(curSteps.length, altSteps.length);
      let diffIdx = limit;
      for (let i = 0; i < limit; i++) {
        const a = curSteps[i];
        const b = altSteps[i];
        if (a.name !== b.name || a.kind !== b.kind || a.length_m !== b.length_m) {
          diffIdx = i;
          break;
        }
      }
      if (earliest === null || diffIdx < earliest) earliest = diffIdx;
    });

    if (earliest === null) return null;
    if (earliest >= curSteps.length) {
      return { stepIndex: Math.max(0, curSteps.length - 1), appendsAtEnd: true };
    }
    return { stepIndex: earliest, appendsAtEnd: false };
  };

  /**
   * Estimate expected minutes for an individual piste section, lift ride (incl. mid-Jan queue/boarding),
   * or shuttle transfer for a group of 4 intermediate snowboarders.
   * @param {RoutedStep} st
   * @returns {number}
   */
  function estimateStepMinutes(st) {
    if (st.kind === 'shuttle') return 12;
    const lenM = st.length_m || 0;
    if (st.kind === 'lift' || st.kind === 'lift_download') {
      const nameL = String(st.name || '').toLowerCase();
      let speedMps = 4.5;
      let waitMin = 3.5;
      if (nameL.includes('funiculaire') || nameL.includes('funival')) {
        speedMps = 10.0;
        waitMin = 7.0;
      } else if (nameL.includes('grande motte')) {
        speedMps = 9.0;
        waitMin = 9.0;
      } else if (st.type === 'gondola') {
        speedMps = 5.5;
        waitMin = 5.0;
      } else if (
        nameL.includes('col des v') ||
        nameL.includes('panoramic') ||
        nameL.includes('céma') ||
        nameL.includes('cema') ||
        nameL.includes('cugna')
      ) {
        speedMps = 2.5;
        waitMin = 2.5;
      }
      return lenM / speedMps / 60 + waitMin;
    }
    /** @type {Record<string, number>} */
    const speedByDiff = { green: 16, blue: 20, red: 18, black: 14 };
    const speedKmh = speedByDiff[st.type] || 18;
    return Math.max(0.35, ((lenM / 1000) / speedKmh) * 60);
  }

  /**
   * Resolve active & inactive segments for a day, with safe fallback to default toggles
   * if a stored combination key is ever missing after future plan edits.
   * @param {DayPlan} day
   * @returns {ResolvedDay}
   */
  App.resolveDay = function (day) {
    if (!PLAN) {
      return {
        activeSegments: [],
        inactiveSegments: [],
        steps: [],
        descents: [],
        flowItems: [],
        stats: {
          lifts: 0,
          totalPistes: 0,
          counts: { green: 0, blue: 0, red: 0, black: 0 },
          skiKm: '0.0',
          vertDrop: 0,
          estActiveMin: 0,
          estWithLunchMin: 0,
        },
      };
    }

    const key = App.getComboKey(day);
    const defKey = day.toggles.map((t) => `${t.id}=${String(t.default)}`).join('|');
    const segIds =
      (day.routedCombos && (day.routedCombos[key] || day.routedCombos[defKey])) || [];
    const activeIdSet = new Set(segIds);

    /** @type {Set<string>} */
    const inactiveIdSet = new Set();
    if (day.routedCombos) {
      Object.values(day.routedCombos).forEach((ids) => {
        ids.forEach((sid) => {
          if (!activeIdSet.has(sid)) inactiveIdSet.add(sid);
        });
      });
    }
    const inactiveSegments = Array.from(inactiveIdSet)
      .map((sid) => PLAN.routedSegments[sid])
      .filter(Boolean);

    /** @type {IndexedRoutedSegment[]} */
    const activeSegments = [];
    /** @type {IndexedRoutedStep[]} */
    const steps = [];
    let lifts = 0;
    let skiMeters = 0;
    let vertDrop = 0;
    let totalStepMin = 0;
    const counts = { green: 0, blue: 0, red: 0, black: 0 };

    segIds.forEach((sid) => {
      const seg = PLAN.routedSegments[sid];
      if (!seg) return;
      /** @type {IndexedRoutedStep[]} */
      const segSteps = [];
      let segMin = 0;
      seg.steps.forEach((rawStep) => {
        const estMinutes = estimateStepMinutes(rawStep);
        /** @type {IndexedRoutedStep} */
        const stepObj = {
          ...rawStep,
          index: steps.length,
          segmentLabel: seg.label,
          segmentTag: seg.tag,
          descentId: -1,
          estMinutes,
        };
        steps.push(stepObj);
        segSteps.push(stepObj);
        totalStepMin += estMinutes;
        segMin += estMinutes;

        if (rawStep.kind === 'lift' || rawStep.kind === 'lift_download') {
          lifts++;
        } else if (rawStep.kind === 'piste') {
          skiMeters += rawStep.length_m || 0;
          if (rawStep.elev_delta != null && rawStep.elev_delta < 0) {
            vertDrop += Math.abs(rawStep.elev_delta);
          }
          if (rawStep.type === 'green' || rawStep.type === 'blue' || rawStep.type === 'red' || rawStep.type === 'black') {
            counts[rawStep.type]++;
          }
        }
      });
      if (segSteps.length) {
        activeSegments.push({ label: seg.label, tag: seg.tag, steps: segSteps, estMinutes: segMin });
      }
    });

    // Group consecutive piste steps between lifts/shuttles into DescentGroups & alternating FlowItems
    /** @type {DescentGroup[]} */
    const descents = [];
    /** @type {FlowItem[]} */
    const flowItems = [];
    const STRAP_REGROUP_MIN = 2.0;
    let i = 0;
    while (i < steps.length) {
      if (steps[i].kind !== 'piste') {
        flowItems.push({ kind: 'step', stepIndex: steps[i].index });
        i++;
        continue;
      }
      const startIdx = i;
      while (i < steps.length && steps[i].kind === 'piste') i++;
      const endIdx = i - 1;
      const dSteps = steps.slice(startIdx, endIdx + 1);
      const id = descents.length;
      /** @type {string[]} */
      const diffs = [];
      let dLen = 0;
      let dDrop = 0;
      let dMin = 0;
      dSteps.forEach((st) => {
        st.descentId = id;
        dLen += st.length_m || 0;
        dMin += st.estMinutes || 0;
        if (st.elev_delta != null && st.elev_delta < 0) dDrop += Math.abs(st.elev_delta);
        if (st.type && !diffs.includes(st.type)) diffs.push(st.type);
      });
      const prevStep = startIdx > 0 ? steps[startIdx - 1] : null;
      const nextStep = endIdx + 1 < steps.length ? steps[endIdx + 1] : null;
      const fromLabel = prevStep ? prevStep.name : 'Tignes Le Lac';
      const toLabel = nextStep
        ? nextStep.kind === 'shuttle'
          ? 'Val Claret'
          : nextStep.name
        : 'Tignes Le Lac';
      descents.push({
        id,
        fromLabel,
        toLabel,
        steps: dSteps,
        stepIndices: dSteps.map((s) => s.index),
        length_m: Math.round(dLen),
        vertDrop: Math.round(dDrop),
        elev_start: dSteps[0].elev_start,
        elev_end: dSteps[dSteps.length - 1].elev_end,
        difficulties: diffs,
        estMinutes: dMin + STRAP_REGROUP_MIN,
      });
      flowItems.push({ kind: 'descent', descentId: id });
    }

    // Add strap-in/regroup overhead to the segment where each descent starts so section times sum to full day
    /** @type {Set<number>} */
    const attributedDescents = new Set();
    activeSegments.forEach((seg) => {
      seg.steps.forEach((st) => {
        if (st.kind === 'piste' && st.descentId >= 0 && !attributedDescents.has(st.descentId)) {
          attributedDescents.add(st.descentId);
          seg.estMinutes += STRAP_REGROUP_MIN;
        }
      });
    });

    const totalPistes = counts.green + counts.blue + counts.red + counts.black;
    const estActiveMin = Math.round(totalStepMin + descents.length * STRAP_REGROUP_MIN);
    return {
      activeSegments,
      inactiveSegments,
      steps,
      descents,
      flowItems,
      stats: {
        lifts,
        totalPistes,
        counts,
        skiKm: (skiMeters / 1000).toFixed(1),
        vertDrop: Math.round(vertDrop),
        estActiveMin,
        estWithLunchMin: estActiveMin + 70,
      },
    };
  };

  App.computeAllDaysTotals = function () {
    /** @type {Set<string>} */
    const activePistes = new Set();
    /** @type {Set<string>} */
    const activeLifts = new Set();
    /** @type {Set<string>} */
    const allPistes = new Set();
    /** @type {Set<string>} */
    const allLifts = new Set();

    let skiMeters = 0;
    let vertDrop = 0;
    let vertAscent = 0;
    let liftRides = 0;
    let descentCount = 0;
    let pisteStepCount = 0;
    /** @type {number | null} */
    let minElev = null;
    /** @type {number | null} */
    let maxElev = null;
    const diffCounts = { green: 0, blue: 0, red: 0, black: 0 };
    const diffMeters = { green: 0, blue: 0, red: 0, black: 0 };
    let activeBlackOptions = 0;
    let activeBonusOptions = 0;

    // Initialize resort catalog first so cross-valley piste IDs (Face, Glacier, Signal) match cleanly
    const resortPistes = App.getFullResortPistes();

    if (PLAN) {
      /**
       * @param {DayPlan} day
       * @param {Record<string, boolean | string>} overrides
       */
      const countBlackPistesFor = (day, overrides) => {
        const key = day.toggles
          .map((t) => `${t.id}=${String(t.id in overrides ? overrides[t.id] : App.state.toggles[t.id])}`)
          .join('|');
        const segIds = day.routedCombos[key] || [];
        let n = 0;
        segIds.forEach((sid) => {
          const seg = PLAN.routedSegments[sid];
          if (!seg) return;
          seg.steps.forEach((st) => {
            if (st.kind === 'piste' && st.type === 'black') n++;
          });
        });
        return n;
      };

      PLAN.days.forEach((day) => {
        const res = App.resolveDay(day);
        descentCount += res.descents.length;
        const curBlackCount = res.stats.counts.black;

        day.toggles.forEach((t) => {
          const val = App.state.toggles[t.id];
          if (t.category === 'bonus' && val === true) {
            activeBonusOptions++;
            return;
          }
          const domain =
            t.kind === 'boolean' ? [false, true] : (t.options || []).map((o) => o.value);
          let minBlackCount = curBlackCount;
          domain.forEach((optVal) => {
            if (optVal === val) return;
            const c = countBlackPistesFor(day, { [t.id]: optVal });
            if (c < minBlackCount) minBlackCount = c;
          });
          if (curBlackCount > minBlackCount) {
            activeBlackOptions++;
          }
        });

        res.steps.forEach((st) => {
          if (st.elev_start != null) {
            minElev = minElev === null ? st.elev_start : Math.min(minElev, st.elev_start);
            maxElev = maxElev === null ? st.elev_start : Math.max(maxElev, st.elev_start);
          }
          if (st.elev_end != null) {
            minElev = minElev === null ? st.elev_end : Math.min(minElev, st.elev_end);
            maxElev = maxElev === null ? st.elev_end : Math.max(maxElev, st.elev_end);
          }

          if (st.kind === 'piste') {
            pisteStepCount++;
            const lm = st.length_m || 0;
            skiMeters += lm;
            if (st.elev_delta != null && st.elev_delta < 0) vertDrop += Math.abs(st.elev_delta);
            if (st.name && !st.name.startsWith('Link ')) {
              activePistes.add(App.matchResortPisteId(st.name, st.coords));
            }
            if (st.type === 'green' || st.type === 'blue' || st.type === 'red' || st.type === 'black') {
              diffCounts[st.type]++;
              diffMeters[st.type] += lm;
            }
          } else if (st.kind === 'lift' || st.kind === 'lift_download') {
            liftRides++;
            if (st.elev_delta != null && st.elev_delta > 0) vertAscent += st.elev_delta;
            if (st.kind === 'lift' && st.name) activeLifts.add(App.normalizeText(st.name));
          }
        });
      });

      Object.values(PLAN.routedSegments || {}).forEach((seg) => {
        seg.steps.forEach((st) => {
          if (st.kind === 'piste' && st.name && !st.name.startsWith('Link ')) {
            allPistes.add(App.matchResortPisteId(st.name, st.coords));
          } else if (st.kind === 'lift' && st.name) {
            allLifts.add(App.normalizeText(st.name));
          }
        });
      });
    }

    // Resort-wide denominators from OSM catalog
    const resortPisteIds = new Set(resortPistes.map((p) => p.id));
    const resortNonBlackIds = new Set(resortPistes.filter((p) => p.type !== 'black').map((p) => p.id));

    /** @type {Set<string>} */
    const resortNonDragLiftIds = new Set();
    if (GEOM && GEOM.background) {
      GEOM.background.lifts.forEach((l) => {
        const rawKind = String(l.kind || 'lift').toLowerCase();
        if (App.DRAG_LIFT_KINDS.has(rawKind)) return;
        const clean = String(l.name || '').replace(/^(TSD6|TCD10|TCD8|TSF3|TS)\s+/i, '').trim();
        if (!clean) return;
        const k = App.normalizeText(clean);
        if (k) resortNonDragLiftIds.add(k);
      });
    }

    let matchedResortPistes = 0;
    activePistes.forEach((k) => {
      if (resortPisteIds.has(k)) matchedResortPistes++;
    });
    let matchedNonBlackPistes = 0;
    activePistes.forEach((k) => {
      if (resortNonBlackIds.has(k)) matchedNonBlackPistes++;
    });
    let matchedNonDragLifts = 0;
    activeLifts.forEach((k) => {
      if (resortNonDragLiftIds.has(k)) matchedNonDragLifts++;
    });

    const dayCount = PLAN && PLAN.days.length ? PLAN.days.length : 6;
    const totalKmNum = skiMeters / 1000;

    return {
      uniquePistes: activePistes.size,
      uniqueLifts: activeLifts.size,
      totalPistesAllCombos: allPistes.size,
      totalLiftsAllCombos: allLifts.size,
      resortTotalPistes: resortPisteIds.size,
      resortNonBlackPistes: resortNonBlackIds.size,
      resortNonDragLifts: resortNonDragLiftIds.size,
      matchedResortPistes,
      matchedNonBlackPistes,
      matchedNonDragLifts,
      pisteCoveragePct: resortPisteIds.size ? Math.round((matchedResortPistes / resortPisteIds.size) * 100) : 0,
      nonBlackCoveragePct: resortNonBlackIds.size ? Math.round((matchedNonBlackPistes / resortNonBlackIds.size) * 100) : 0,
      liftCoveragePct: resortNonDragLiftIds.size ? Math.round((matchedNonDragLifts / resortNonDragLiftIds.size) * 100) : 0,
      liftRides,
      descentCount,
      pisteStepCount,
      skiKm: totalKmNum.toFixed(1),
      avgKmPerDay: (totalKmNum / dayCount).toFixed(1),
      vertDrop: Math.round(vertDrop),
      avgDropPerDay: Math.round(vertDrop / dayCount),
      vertAscent: Math.round(vertAscent),
      minElev,
      maxElev,
      diffCounts,
      diffKm: {
        green: Number((diffMeters.green / 1000).toFixed(1)),
        blue: Number((diffMeters.blue / 1000).toFixed(1)),
        red: Number((diffMeters.red / 1000).toFixed(1)),
        black: Number((diffMeters.black / 1000).toFixed(1)),
      },
      activeBlackOptions,
      activeBonusOptions,
    };
  };

  App.shareCurrentPlan = async function () {
    if (!PLAN) return;
    App.persistState();
    const url = window.location.href;
    const day = PLAN.days.find((d) => d.id === App.state.activeView);
    const title = day
      ? `Tignes Day ${day.dayNumber}: ${day.title}`
      : "Tignes & Val d'Isère 5+1 Day Plan";
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (_) {}
    }
    try {
      await navigator.clipboard.writeText(url);
      App.showToast('Link copied! Paste it in your group chat');
    } catch (_) {
      App.showToast('Copy the URL from your browser address bar');
    }
  };
})(window.TignesApp = /** @type {TignesAppNamespace} */ (window.TignesApp || {}));
